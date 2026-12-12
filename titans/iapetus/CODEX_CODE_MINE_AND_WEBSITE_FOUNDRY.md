# Codex Mission: Iapetus Code Mine + Website Foundry

**Repository:** `kairos-coder/gaia`  
**Working branch:** `main` (the live branch)  
**Mission type:** additive implementation; preserve all existing work.

## Objective

Build a local-first Python code-discovery toolkit and a small, practical website-template foundry. Connect the foundry to a clear customer-facing offer: **BUY YOUR WEBSITE** with a prominent gold CTA and Stripe Payment Link checkout.

This is a build brief, not permission to delete, overwrite, reorganize, or replace existing Gaia pages or archives.

## Non-negotiable working rules

1. Inspect the current repository, its conventions, and git status before changing anything.
2. Work on `main`; do not create a detached redesign or parallel branch.
3. Never delete or overwrite existing files. New work goes in clearly named new directories/files. If an existing file needs modification, show the proposed diff and explain why before editing it.
4. Preserve Iapetus originals byte-for-byte. Treat `titans/iapetus/originals/chats/` as read-only source material.
5. Do not scrape private repositories, bypass access controls, evade rate limits, or ignore site terms/robots policies.
6. Every harvested code artifact must retain provenance: source URL or archive file, conversation ID where applicable, message ID, date, author/role, extraction timestamp, licence evidence/status, and SHA-256.
7. Never present an unknown or absent licence as open source. Mark it `unknown` and exclude it from the redistributable catalogue until reviewed.
8. Distinguish code that was proposed, generated, tested, and actually deployed. Do not claim execution merely because a code block exists.
9. Keep dependencies light. Prefer Python standard library; make optional integrations explicit.
10. Add tests and documentation. Run tests and report exact results. Do not commit broken or untested code.

## Workstream A — Local Python Code Mine

Create a new, self-contained package under:

```
titans/iapetus/code_mine/
  README.md
  pyproject.toml
  src/code_mine/
  tests/
  examples/
  reports/
```

Do not change the existing Iapetus reader or originals.

### Sources to support

- Local Iapetus conversation JSON files, beginning with `originals/chats/`.
- Local directories selected by the operator.
- Public GitHub repositories and GitHub search/API endpoints, with conservative rate limiting and optional user-supplied token via environment variable.
- Public web pages only where access is permitted and the source/licence can be recorded.

### Core capabilities

- CLI commands such as `scan-local`, `scan-iapetus`, `scan-github`, `report`, and `export`.
- Extract fenced code blocks from conversation JSON while preserving message-level provenance.
- Detect language from fence labels and file signatures; do not mistake prose/plain blocks for code.
- Identify likely complete files, fragments, snippets, duplicate versions, and near-duplicates.
- Calculate SHA-256; retain source metadata in SQLite or JSONL (choose the simplest reliable design).
- Group versions by title, path hints, symbols, and similarity without silently merging them.
- Produce searchable HTML reports with filters for language, source, date, licence status, size, and confidence.
- Export selected, reviewed artifacts into a separate staging/export directory. Never write extracted code into live Gaia paths automatically.
- Flag secrets, credentials, tokens, private keys, and personal data. Redact them in reports and prevent unsafe exports by default.
- Provide a dry-run mode and clear progress/error summaries.

### First proving ground

Use the existing Iapetus archive to build an inventory, then deeply inspect these known candidate conversations:

- Theodophilus — `7a46b500-e5eb-4c8e-bfd5-533b0f309540.json`
- Fragmentation Algorithm Design Discussion — `6335463b-adfa-41c7-8ab6-f5aa581a07ae.json`
- Browser Native AI Orchestration Runtime — `37c429a3-5695-463e-b285-a05c91eee715.json`
- Kairos Terminal JavaScript Kernel — `b5a0f5f9-c3ac-4a0c-a01a-a0a32c19aa08.part1.json`
- AI Platform Orchestral Development Roadmap — `60e4ebae-35f5-45bc-93c4-02745b4a9175.json`

The first report should identify high-value HTML/JS/Python artifacts, duplicate/version families, dependencies, and missing pieces. Preserve all original conversation/message references.

## Workstream B — Website Template Foundry

Create new work under `templates/foundry/`; do not replace the existing `templates/index.html` or elemental templates.

Build a small family of genuinely deployable, responsive, accessible, mobile-first templates:

1. Local service business
2. Creator / portfolio
3. Product or simple shop landing page
4. Event / campaign landing page
5. Personal link hub
6. Custom one-page website starter

Each template should include:
- Semantic HTML, responsive CSS, minimal vanilla JavaScript.
- Clear content placeholders and a short README explaining what to customize.
- Accessible contrast, keyboard navigation, reduced-motion support, descriptive metadata, and working navigation.
- No fake testimonials, invented reviews, fake scarcity, or fabricated business details.
- A consistent shared design system, but enough variation that these are distinct useful starting points.
- A preview/index page that lets a customer inspect the templates.

Include a simple local preview workflow and a validation script that checks links, required metadata, and basic file completeness. Keep templates portable and easy to deploy to a suitable static host. GitHub Pages may be used only for personal, organizational, or project showcase sites that comply with its terms; do not use it as free hosting for customers' online businesses or e-commerce sites.

## Workstream C — BUY YOUR WEBSITE storefront

Build a new storefront page in a new directory, initially as a preview. Do not silently replace the Gaia homepage or Ealdforn flagship.

The page should make the offer unmistakable:
- A large, high-contrast **golden BUY YOUR WEBSITE button** above the fold.
- Plain language: choose a template or request a custom website; mobile-friendly; deployment platform selected to fit the site's purpose and the host's acceptable-use terms.
- Show template previews and explain what is included.
- Clear delivery tiers can be configured later; do not invent final prices.
- Include a Stripe Payment Link integration using configuration placeholders, never hard-code secret keys.
- Use Stripe Payment Links (hosted checkout) for the simplest first release. Never collect card data directly.
- If a link is not configured, the CTA must clearly say preview / coming soon and must not imply payment works.
- Capture only information genuinely required for fulfilment. Do not create a backend or collect sensitive data unnecessarily.

## Deployment and ownership model

Use GitHub as the source-code and handoff platform, but do not assume GitHub Pages is suitable hosting for every customer site. GitHub's current Pages terms say it is not intended or allowed as free web hosting for an online business, e-commerce site, or site primarily facilitating commercial transactions. Some limited monetization, such as donation and crowdfunding links, is permitted. See https://docs.github.com/en/site-policy/github-terms/github-terms-for-additional-products-and-features.

- Default source ownership: the customer's own GitHub account and repository whenever the customer wants that and can use GitHub.
- Ealdforn's GitHub account: template previews, demos, open-source projects, and our own portfolio/project showcase pages.
- GitHub Pages: only for personal, organizational, or project showcase sites that comply with GitHub's terms; do not promise it for commercial business sites or checkout-oriented storefronts.
- Commercial customer sites and the BUY YOUR WEBSITE storefront must use a static host whose current terms permit that use. Keep the site source portable so it can be moved between hosts.
- Document repository ownership, deployment, custom-domain options, HTTPS, access handoff, and ongoing maintenance responsibilities.
- Do not promise permanent hosting or maintenance unless a service agreement says so.
- Do not configure production DNS or publish a customer site as part of this task.

## Suggested delivery sequence

1. Repository reconnaissance and short implementation plan.
2. Local Iapetus parser + tests + first HTML inventory report.
3. GitHub/public-source discovery adapter with rate limits and licence metadata.
4. Template foundry and preview gallery.
5. BUY YOUR WEBSITE storefront preview and configurable Stripe Payment Link CTA.
6. Deployment/subdomain documentation and validation.

Keep each workstream independently usable. Do not block the code mine on the storefront or vice versa.

## Definition of done

- All new code lives in the new directories described above.
- Iapetus originals and existing templates remain unchanged.
- Local code mining works offline against a copy or read-only view of Iapetus.
- Public-source scanning records source and licence evidence and respects rate limits.
- HTML report is usable locally and links every artifact to its provenance.
- At least the six template categories have previewable, deployable examples.
- Storefront preview has the golden BUY YOUR WEBSITE CTA and safely handles an unconfigured Stripe link.
- Tests and validation scripts pass; limitations are documented.
- Final report lists files created, tests run, results, unresolved risks, and the exact git diff.

## First action for Codex

Do not start coding immediately. Inspect the repo, current `main` status, existing `templates/`, current site navigation, and Iapetus schemas. Then return a concise plan and identify any proposed edits to existing files. Start implementation only in the new directories above.
