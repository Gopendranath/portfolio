# Agent Discovery Pack Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Generate a complete agent-readable view of the portfolio at build time and publish it from the main site.

**Architecture:** A pure `src/lib/agent-content.ts` module turns existing `src/data` values into Markdown, JSON, XML, and JSON-LD strings. The Vite agent plugin emits and serves those documents. `index.html` advertises them with a comment and alternate links.

**Tech Stack:** TypeScript, Vite, Vitest, schema.org JSON-LD, llms.txt v2.1 shape, sitemaps.org XML.

**Spec:** `docs/superpowers/specs/2026-12-12-agent-discovery-design.md`

## Global Constraints

- Target branch: `main`.
- Do not commit `ssh-app/`; it is untracked work from `feat/ssh-app`.
- No new runtime dependency or serverless function.
- Generated files are build artifacts, not hand-maintained files.
- `pnpm build`, `pnpm test`, `pnpm check` must pass.
- Existing ARD manifests, `agent-catalog.json`, and WebMCP tools must keep working.

## Review Focus

- A crawler reading `index.html` without JavaScript must see the agent comment, alternate links, and JSON-LD.
- A plain HTTP agent fetching `/llms.txt` must see current profile, projects, contact details, and generated resource links.
- An agent fetching `/agent-data.json` must receive parseable JSON with absolute URLs.
- A sitemap consumer must receive XML, never the SPA fallback HTML.
- A build on another origin must generate absolute URLs for that origin, not hard-coded local or production URLs.

---

### Task 1: Agent content generator

**Files:**
- Create: `src/lib/agent-content.ts`
- Test: `src/lib/__tests__/agent-content.test.ts`

**Interfaces:**
- Consumes: structural site data passed by the caller; no imports from `src/data`.
- Produces:
  - `AgentContentInput`
  - `AgentData`
  - `createAgentData(input): AgentData`
  - `renderAgentData(input): string`
  - `renderLlmsTxt(input): string`
  - `renderLlmsFullTxt(input): string`
  - `renderSitemapXml(input): string`
  - `createJsonLd(input): string`

- [ ] **Step 1: Write the failing test**

Cover:
- `renderLlmsTxt` starts with the site H1, includes `Base URL: https://example.com/`, each page, each project, email, and links to `/llms-full.txt`, `/agent-data.json`, `/agent-catalog.json`, and `/.well-known/ard.json`.
- `renderLlmsFullTxt` includes bio paragraphs, principles, every project summary, stack groups, and contact.
- `renderAgentData` parses as JSON; profile name, project count, and page count match the fixture; resource URLs are absolute.
- `renderSitemapXml` starts with the XML declaration, contains every page URL, and does not contain `<!doctype html>`.
- `createJsonLd` parses as JSON; `@graph` contains `Person`, `ProfilePage`, and `ItemList`; person `sameAs` excludes the coffee and email links; project count matches.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm vitest run src/lib/__tests__/agent-content.test.ts`
Expected: FAIL because `@/lib/agent-content` does not exist.

- [ ] **Step 3: Implement the pure generator**

Create the interfaces and functions above. Use only the input values. Escape XML for `&`, `<`, `>`, `"`, and `'`. Return trailing newlines for all text documents. JSON-LD must escape `<` as `\u003c`.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm vitest run src/lib/__tests__/agent-content.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/agent-content.ts src/lib/__tests__/agent-content.test.ts
git commit -m "feat(agents): generate agent-readable site content"
```

### Task 2: Wire build generation and discovery

**Files:**
- Modify: `vite.config.ts`
- Modify: `index.html`
- Modify: `public/robots.txt`
- Delete: `public/llms.txt`
- Modify: `README.md`

**Interfaces:**
- Consumes: Task 1 exports.
- Produces: build and dev endpoints for `/llms.txt`, `/llms-full.txt`, `/agent-data.json`, `/sitemap.xml`, plus existing manifests. `agent-catalog.json` gains a `resources` array.

- [ ] **Step 1: Build the shared input and generated assets in `vite.config.ts`**

Create one `createAgentInput(origin)` helper from `profile`, `projects`, `principles`, `navItems`, and `pageMeta`. Extend the existing agent plugin to serve and emit all generated assets with correct content types.

- [ ] **Step 2: Inject JSON-LD into the document head**

Extend `createHeadPlugin` to insert the `createJsonLd(...)` output as a `application/ld+json` script tag before `</head>`.

- [ ] **Step 3: Add the HTML comment and alternate links**

In `index.html`, add a comment naming the generated resources and two alternate links: `text/markdown` to `/llms-full.txt` and `application/json` to `/agent-data.json`.

- [ ] **Step 4: Update robots and remove the manual llms.txt**

Add `Sitemap: https://gopendra.is-a.dev/sitemap.xml` to `public/robots.txt`. Delete `public/llms.txt`. Update the README generated-shell and content sections.

- [ ] **Step 5: Verify the build**

Run: `pnpm check && pnpm test:unit && pnpm build`
Expected: all pass.

Inspect:
```bash
Get-Content dist/llms.txt -TotalCount 20
Get-Content dist/sitemap.xml -TotalCount 5
Select-String -Path dist/index.html -Pattern 'agent-readable|application/ld\+json|llms-full|agent-data'
```

Expected: generated Markdown, XML, comment, links, and JSON-LD are present.

- [ ] **Step 6: Commit**

```bash
git add vite.config.ts index.html public/robots.txt README.md docs/superpowers/specs/2026-12-12-agent-discovery-design.md docs/superpowers/plans/2026-12-12-agent-discovery.md
git commit -m "feat(agents): publish generated discovery files and JSON-LD"
```

### Task 3: Publish and sync the feature branch

**Files:** none.

- [ ] **Step 1: Confirm only intended paths are staged**

Run: `git status --short`
Expected: no `ssh-app/` path in the commit.

- [ ] **Step 2: Push main**

Run: `git push origin main`
Expected: success.

- [ ] **Step 3: Cherry-pick onto the feature branch**

Run:
```bash
git switch feat/ssh-app
git cherry-pick <commit>
```
Expected: clean cherry-pick; SSH commits and untracked files preserved.

- [ ] **Step 4: Verify the feature branch**

Run: `pnpm build` and `git status --short`
Expected: build passes; only expected generated or untracked files remain.

## Self-Review

- Spec coverage: all items in the spec map to Task 1 or Task 2.
- Step scan: each step names a file and a checkable result.
- Type consistency: Task 2 consumes exactly the names exported by Task 1.
- Review focus: all five risks have assertions or inspection steps.
- Proportion: no implementation bodies beyond the signatures and checks the executor cannot infer.
