# Living Concordance release evidence

This is a bounded publication-status addendum, not canon, relationship, identity, or media authority. It supersedes only the Concordance machine-index/sitemap discovery limitation recorded at Operational State revision 57 on the original PR branch. The existing ledger is retained unchanged.

- Original PR #87 head `c9165374ce0abf213d65528ba03a93d1a46e758d` passed required Chromium, Firefox and WebKit CI (run 47894171335; Chromium 355 passed, 1 skipped).
- Discovery closure adds the human route, JSON index, passages, Markdown, schema and authority URLs to the generated machine index and sitemap, and publishes the versioned Concordance schema through the machine schema register. The existing endpoint schema now matches the already-generated endpoint fields, including Concordance.
- Only the machine index JSON serialization changes to compact, sorted UTF-8; all previous endpoint values, source-backed records, cache membership and 2,000,000-byte offline ceiling are retained. The full Concordance research corpus remains an online-on-demand surface; it is not precached.
- Pinned local Python environment: deterministic full build and `--check` PASS, 19 canon locks/0 violations, 604-file public-boundary PASS, 34 focused non-browser tests PASS / 9 browser tests deselected, offline precache 1,997,689 bytes.
- All source lore, existing media, relationship authority, and unknown or ambiguous states remain unchanged. No alias authority, external runtime dependency, or numbered Phase 13 is introduced.

Final protected CI, merge and live-edge verification must be checked separately on the final release commit before claiming publication. The previously verified post-program ledger reconciliation is preserved in draft PR #88; no recovery-storage details are reproduced here.
