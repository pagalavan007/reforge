# Founder Email Discovery

ReachForge checks up to the first three verified startup websites linked to the selected founder. For each site it requests `robots.txt`, then prioritizes `/contact`, `/contact-us`, `/team`, `/leadership`, `/about`, `/company`, `/`, and `/founders` (up to eight pages). The path list and per-site cap can be overridden by the service caller. Duplicate paths and unsafe path forms are rejected. It does not crawl search engines, LinkedIn, social networks, login-only sources, or third-party email-finder APIs. Addresses are returned only when they use the company's own domain and the founder's name appears near the address or in its local part. Generic support/sales addresses are excluded.

Each request is capped at 1 MB per page, 4 seconds per HTTP request, two same-site redirects, and three websites per founder. `www` and apex hostnames are normalized for same-site comparisons. DNS results are checked and pinned to public IP addresses; non-HTTPS URLs, private/internal destinations, off-site redirects, and oversized responses are rejected. The website's robots rules are honored. A 24-hour per-user cache and a short concurrent-request lock limit repeat work.

## Evidence labels

- **DISCOVERED** means the address was publicly listed on a page at the verified startup's own website. It does not prove the address belongs to the founder.
- **DOMAIN_VALID** means the address's domain published MX records when checked. This does not prove the mailbox exists.
- **UNVERIFIED** means MX evidence was unavailable. ReachForge does not perform SMTP mailbox checks and never labels syntax or MX results as **VERIFIED**.
- **UNAVAILABLE** means the supported pages did not disclose a founder-associated address. **FAILED** means the source could not be safely or reliably checked.
- Address inference is intentionally disabled. No guessed patterns are generated or saved.

Findings are saved as per-user discovery runs and deduplicated contact records with RLS; shared directory seed data is unchanged. A unique in-progress run prevents duplicate concurrent work for the same user/founder, and a unique normalized email key prevents duplicate saved contacts for that pair. Runs retain each scan's evidence snapshot; contact rows keep the latest source/check details. No discovery history is shared across users.

## Cost and operational limits

There are no paid APIs or added runtime dependencies. A completed scan makes up to 27 HTTP requests (three sites, each with robots plus eight pages), before redirects, and zero or more DNS MX lookups. Each run records websites checked and page attempts/completions for operational cost estimates. For 1,000 unique founders, the upper bound is roughly 27,000 small HTTPS requests plus redirects and DNS queries; bandwidth and function execution still have infrastructure cost, so this is not claimed to be free. Results cache for 24 hours per user. This is a bounded, best-effort public-source scan, not a broad internet search or deliverability service.
