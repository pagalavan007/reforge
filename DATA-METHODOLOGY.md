# ReachForge data methodology

## Current directory scope and seed counts

The local migrations describe 204 distinct founders across 103 startups and 218 founder-to-startup links before the 2026-12-07 ecosystem expansion. That additive batch contributes five startups, 13 founder records and 13 relationships, for a local total of 217 founders, 108 startups and 231 relationships if all migrations are applied. These are counts from local seed files, not a live Supabase count. `tests/founder-directory-seed.test.mjs` checks batch counts, provenance, and duplicate guards.

The IIT Madras batch is transcribed from three public IIT Madras Incubation Cell portfolio pages. Much of that portfolio content is historical (entries reference events and funding from 2015–2021). The cross-ecosystem batch adds Postman (Bengaluru), Skyroot Aerospace (Hyderabad), Fynd (Mumbai), OfBusiness (Gurugram), and FirstCry (Pune), based on company pages, public filings, and published funding materials. It includes bootstrapped, later-stage, and public-company examples; early-stage classifications remain unknown when evidence is absent. Record review dates do not mean each company or biography is continuously monitored. Current stage is left blank when the source does not establish it; location and stage values carry field-level citations. The directory now spans more Indian hubs but is not balanced or comprehensive.

ReachForge does not claim that the directory is comprehensive, continuously monitored, or a complete census of Indian startups.

## Sourcing and founder identification

- Records are added from publicly accessible company, founder, filing, or other cited pages; sources are recorded on each directory row.
- The Set 7A seed, IIT Madras portfolio batch, and cross-ecosystem batch are manually curated from the linked pages. No site crawler or background scraping process is implemented. The repeatable importer accepts JSON from `data/directory/`, validates identifiers, source URLs, website domains, duplicate names, founder links and contact-data guards, and generates a transactional additive migration. It only fills empty metadata on slug conflicts and merges provenance; it does not replace populated facts or delete records. Example: `node scripts/generate-directory-migration.mjs supabase/migrations/<new-file>.sql data/directory/ecosystem-expansion-20261207.json`.
- Founder names and company relationships are transcribed only where the source explicitly labels them as founders. Source abbreviations and initials are retained as published instead of being expanded by guesswork. No private contact data is imported.
- A founder record represents a publicly identified person. Their role is stored on the founder-to-startup relationship because one person may be linked to more than one startup and roles can differ.
- A missing field stays blank. The app does not infer an email, phone number, founder qualification, company fact, or relationship.

## Verification

`directory_startups`, `directory_founders`, and `directory_startup_founders` store source URLs, verification status, and last-verified dates. A record marked `verified` must satisfy database constraints requiring a source URL and verification date. The database verifies that evidence metadata is present; it does not independently validate that a source is current or accurate. Re-check the cited page before consequential outreach.

Search results and match explanations use the stored data. The deterministic matching engine reports only supported overlaps and marks incomplete information; a score is not an endorsement or proof of a relationship.

## Email discovery and verification

The public directory intentionally contains no founder email or phone columns. A separate, user-triggered discovery feature checks a bounded set of verified startup websites for publicly listed founder-associated addresses. Results are private to the signed-in user, retain source evidence, and are deduplicated per user/founder/address. The feature does not guess addresses. MX lookup reports only domain-level mail configuration; it does not validate inbox existence or deliverability. Email Studio's syntax validation likewise cannot confirm that an address belongs to a founder or accepts mail. See [FOUNDER-EMAIL-DISCOVERY.md](FOUNDER-EMAIL-DISCOVERY.md) for the scan limits and evidence labels.

Email generation defaults to the deterministic local provider, which makes no external AI call. If an operator sets `EMAIL_GENERATION_PROVIDER=openai`, the server sends bounded approved profile fields and verified founder/startup context to the OpenAI Responses API; the resume file is never sent. Provider failure either returns an explicit error or uses local generation only when `EMAIL_GENERATION_FALLBACK=local` is configured. The API labels the provider used and logs token counts without prompt text. Generated claims remain suggestions and users must review them. The app has no Gmail/SMTP integration and sends no cold emails.

## Matching methodology

The deterministic scoring engine compares saved skills (30% default weight), interests/preferred domains (25%), education and work-history text against a verified founder biography (20%), projects/career goals (15%), and preferred locations against recorded founder/startup city or state (10%). These weights are configurable in code and documented in `src/lib/matching/founder-match.mjs`. For comparable text factors, one/two/three-or-more distinct overlaps score 55/80/100; a comparable factor with no overlap scores 0. Location scores 100 for any match and 0 for none. Overall score is the weighted mean of factors with available, positive-weight data. Missing or unverified information is omitted and listed as a gap; stage compatibility is explained but does not affect score. Strong match requires score ≥60, at least two overlap factors, and at least 45 points of scored weight.

Candidate retrieval OR-searches up to 32 profile-derived terms in the directory's indexed `tsvector`, then pages through matching cards (100 per request, batches of ten) and deduplicates founder/startup pairs. Ranking covers up to 10,000 candidates; the UI explicitly reports when that safety ceiling truncates results. It does not scan and transfer the entire directory for each profile.

## Cost per 1,000 founder records

There is no measured all-in cost per 1,000 records. Separate one-time data curation (researcher hours and any source/license fees) from recurring infrastructure. At one OpenAI generation per founder, assuming 1,000 input tokens and 250 output tokens per draft, current GPT-5.4 mini standard rates of $0.75/1M input and $4.50/1M output imply about **$1.88 USD per 1,000 drafts** (1M input + 0.25M output tokens). Three operations per founder at the same token assumptions imply about **$5.63**. Local generation costs $0 in provider tokens. Rates can change; see [OpenAI API pricing](https://developers.openai.com/api/docs/pricing). These estimates exclude retries, taxes, storage, hosting, database egress, and email-scan infrastructure.

Email discovery can attempt up to 27 small HTTPS requests plus redirects and DNS lookups per founder, or 27,000 requests for 1,000 unique founders before caching and early exits. Actual bandwidth, serverless execution and Supabase/Vercel charges vary by deployment and cannot be inferred from this repository. Human research time and data-license fees remain unmeasured; treat them as one-time costs per batch and record actual hours/invoices before setting a total.

To produce a defensible estimate, record researcher hours and any source/license fees for a representative batch, then add attributable database and hosting usage from the actual provider billing reports.

## Limitations and ethical practices

- The dataset is small and can become stale; stored verification dates are not continuous monitoring.
- Public availability does not imply that a person expects unsolicited contact. Keep outreach relevant, identify yourself honestly, respect non-response, and honor requests not to be contacted.
- Do not use the directory to infer private contact details or sensitive traits.
- Use source material in accordance with its terms and applicable law. The current process favors direct public sources and records provenance instead of silently copying unsupported claims.
- Replies, delivery, and sending are user-recorded tracker states. They are not independently observed by ReachForge.
