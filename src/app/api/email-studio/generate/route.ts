import { NextResponse } from "next/server";
import { backgroundFromSaved, scoreFounder } from "@/lib/matching/founder-match.mjs";
import { loadProfile } from "@/components/onboarding/profile-storage";
import { getDirectoryFounder } from "@/lib/directory/read";
import { createClient } from "@/lib/supabase/server";
import type { DirectoryFounderWithStartups } from "@/types/directory";
import { generateWithOpenAI } from "@/lib/email-generation/openai-provider.mjs";
import {
  generateEmail,
  resolveEmailGenerationProvider,
  sanitizeUserBackground,
  validateGenerationInput,
} from "@/lib/email-generation/generator.mjs";

type JsonBody = Record<string, unknown>;
const generationWindows = new Map<string, number[]>();

function jsonError(message: string, status: number, code: string) {
  return NextResponse.json({ ok: false, error: message, code }, { status, headers: { "Cache-Control": "no-store" } });
}

function selectedFounderContext(founder: DirectoryFounderWithStartups, startupSlug: string, profile: ReturnType<typeof backgroundFromSaved> | null) {
  const relationship = founder.startups.find((item) => item.slug === startupSlug);
  if (!relationship) return { context: {}, match: null, warning: "The selected founder is not linked to that startup in the directory." };

  const founderVerified = founder.verification_status === "verified";
  const startupVerified = relationship.verification_status === "verified";
  const linkVerified = relationship.link_verification_status === "verified";
  const usableCompany = startupVerified && linkVerified;
  const candidate = {
    founder_id: founder.id,
    startup_id: relationship.id,
    full_name: founderVerified ? founder.full_name : null,
    founder_bio: founderVerified ? founder.bio : null,
    founder_verification_status: founder.verification_status,
    role: linkVerified ? relationship.role : null,
    link_verification_status: relationship.link_verification_status,
    startup_name: usableCompany ? relationship.name : null,
    startup_description: usableCompany ? relationship.description : null,
    industry: usableCompany ? relationship.industry : null,
    sub_industry: usableCompany ? relationship.sub_industry : null,
    startup_verification_status: relationship.verification_status,
  };
  const match = scoreFounder(profile, candidate);
  const overlaps = (factorId: string) => match.factors.find((factor) => factor.id === factorId)?.overlaps.map((item) => item.text) ?? [];
  return {
    context: {
      founderName: founderVerified ? founder.full_name : "",
      role: linkVerified ? relationship.role : "",
      bio: founderVerified ? founder.bio : "",
      startupName: usableCompany ? relationship.name : "",
      industry: usableCompany ? [relationship.industry, relationship.sub_industry].filter(Boolean).join(" · ") : "",
      description: usableCompany ? relationship.description : "",
      verifiedFounder: founderVerified,
      verifiedStartup: startupVerified,
      verifiedLink: linkVerified,
      matchingSkills: overlaps("skill"),
      matchingInterests: overlaps("industry"),
      matchingProjects: overlaps("project"),
    },
    match,
    warning: "",
  };
}

export async function POST(request: Request) {
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > 16000) return jsonError("This generation request is too large.", 413, "request_too_large");
  let raw: JsonBody;
  try {
    const value: unknown = await request.json();
    if (!value || typeof value !== "object" || Array.isArray(value)) return jsonError("The generation request is invalid.", 400, "invalid_request");
    raw = value as JsonBody;
  } catch {
    return jsonError("The generation request is invalid.", 400, "invalid_request");
  }

  const checked = validateGenerationInput(raw);
  if (!checked.valid) return NextResponse.json({ ok: false, error: "Review the generation options and try again.", code: "invalid_input", fields: checked.errors }, { status: 400, headers: { "Cache-Control": "no-store" } });

  const provider = resolveEmailGenerationProvider(process.env.EMAIL_GENERATION_PROVIDER, process.env);

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = typeof auth?.claims?.sub === "string" ? auth.claims.sub : "";
  if (!userId) return jsonError("Your session expired. Sign in again to generate an email.", 401, "session_required");

  const now = Date.now();
  const recent = (generationWindows.get(userId) ?? []).filter((stamp) => now - stamp < 10 * 60_000);
  if (recent.length >= 30) return jsonError("You’ve reached the temporary writing limit. Try again in a few minutes.", 429, "rate_limited");
  recent.push(now);
  generationWindows.set(userId, recent);
  if (!provider.ok && process.env.EMAIL_GENERATION_FALLBACK !== "local") return jsonError(provider.message, 503, provider.code);

  const saved = await loadProfile(supabase, userId);
  const profile = saved.ok ? backgroundFromSaved(saved.saved) : null;
  const minimalProfile = sanitizeUserBackground(profile ?? {});
  let context: Record<string, unknown> = {};
  let contextWarning = "";

  if (checked.input.founderSlug || checked.input.startupSlug) {
    if (!checked.input.founderSlug || !checked.input.startupSlug) {
      contextWarning = "Select both a founder and startup to use directory context.";
    } else {
      const result = await getDirectoryFounder(checked.input.founderSlug);
      if (result.ok && result.data) {
        const selection = selectedFounderContext(result.data, checked.input.startupSlug, profile);
        context = selection.context;
        contextWarning = selection.warning;
      } else {
        contextWarning = "The selected founder could not be verified from the current directory.";
      }
    }
  }

  let generated = generateEmail(checked.input, minimalProfile, context);
  if (!generated.ok) return jsonError(generated.error, 400, generated.code);
  const warnings = [...generated.warnings];
  if (!saved.ok) warnings.push("Your saved profile could not be read; this suggestion uses a general introduction.");
  if (contextWarning) warnings.push(contextWarning);
  let source = "ReachForge local factual generator";
  if (provider.ok && provider.name === "openai") {
    try {
      const ai = await generateWithOpenAI({ ...checked.input, groundedDraft: generated.body ?? "" }, minimalProfile, context);
      if (checked.input.operation === "subject_lines") {
        const subjectLines = ai.text.split(/\n+/).map((line: string) => line.replace(/^\s*(?:[-*\d.)]+\s*)/, "").trim()).filter(Boolean).slice(0, 3);
        if (!subjectLines.length) throw new Error("provider_invalid_response");
        generated = { ...generated, subjectLines, provider: "openai" };
      } else if (checked.input.operation === "generate") {
        generated = { ...generated, body: ai.text, provider: "openai" };
      } else {
        generated = { ...generated, text: ai.text, provider: "openai" };
      }
      source = "OpenAI Responses API";
      if (ai.usage) console.info("email_generation_usage", { provider: "openai", model: process.env.OPENAI_MODEL || "gpt-5.4-mini", input_tokens: ai.usage.input_tokens, output_tokens: ai.usage.output_tokens });
    } catch {
      if (process.env.EMAIL_GENERATION_FALLBACK !== "local") return jsonError("The AI writing service is temporarily unavailable. Try again or switch to the local provider.", 503, "provider_unavailable");
      warnings.push("The AI provider was unavailable, so this suggestion was generated locally.");
      generated = { ...generated, provider: "local" };
      source = "ReachForge local factual generator (fallback)";
    }
  } else if (!provider.ok) {
    warnings.push("The selected AI provider is unavailable; this suggestion was generated locally.");
    generated = { ...generated, provider: "local" };
  }
  return NextResponse.json({ ...generated, warnings, source }, { headers: { "Cache-Control": "no-store" } });
}
