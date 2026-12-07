import type { DiscoveryResult } from "./engine.mjs";
export function discoverOfficialEmails(input: { startups: readonly unknown[]; founderName: string; paths?: readonly string[]; maxPagesPerStartup?: number; fetchPage?: (url: string, domain: string, options?: { allowNotFound?: boolean }) => Promise<string>; resolveMx?: (domain: string) => Promise<unknown[]> }): Promise<{ results: DiscoveryResult[]; warnings: string[]; pagesChecked: number; pagesAttempted: number; sitesChecked: number; sitesAttempted: number }>;
export function isOfficialHostname(hostname: string, rootDomain: string): boolean;
export function getOfficialPage(url: string, rootDomain: string, options?: { redirects?: number; allowNotFound?: boolean; resolveAddresses?: (hostname: string) => Promise<Array<{ address: string; family: number }>>; request?: (url: string, addresses: Array<{ address: string; family: number }>) => Promise<{ status: number; headers: Record<string, string>; body: string }> }): Promise<string>;
export const discoveryLimits: Readonly<{ maxResponseBytes: number; requestTimeoutMs: number; maxRedirects: number; maxPagesPerStartup: number; defaultPagePaths: readonly string[] }>;
export function isPublicAddress(address: string): boolean;
export function robotsAllows(robots: string, path: string): boolean;
export function secureWebsiteUrl(raw: unknown): { origin: string; hostname: string; domain: string } | null;
