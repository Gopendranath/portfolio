# Agent Discovery Pack Design

## Intent

Make `https://gopendra.is-a.dev` self-describing for agents that fetch the URL but do not execute JavaScript. The existing `llms.txt` is hand-written and stale, and `agent-catalog.json` carries page descriptions but not the profile and project facts an agent needs.

## Goals

- Generate agent-facing content from the existing `src/data` sources so it cannot drift.
- Publish a concise `llms.txt`, a complete `llms-full.txt`, and structured `agent-data.json`.
- Add schema.org JSON-LD for the person, profile page, and project list.
- Publish a real `sitemap.xml` and reference it from `robots.txt`.
- Put an HTML comment in the served `index.html` naming the agent resources.
- Keep the existing ARD manifests and WebMCP tool catalog working.

## Non-goals

- No remote MCP server in this pass.
- No new runtime service or dependency.
- No merge of `feat/ssh-app` into `main`.

## Constraints

- `main` is the target branch for the first commit and push.
- The untracked `ssh-app/` directory belongs to `feat/ssh-app` and must not be committed.
- Generated files are build artifacts, not hand-maintained source files.
- `llms.txt` is a community proposal, not a formal standard; JSON-LD and sitemap support are included because consumption is broader.

## Approaches

1. Generate static agent documents at build time from `src/data` using a pure content module and a Vite plugin. Recommended: no runtime, no dependencies, and one source of truth.
2. Add a remote MCP server. More capable for MCP clients, but adds a deployed service, protocol dependency, CORS, rate limits, and maintenance.
3. Keep editing `public/llms.txt` by hand. Rejected: already stale and will drift again.

Approach 1 is approved, plus an HTML comment in `index.html`.

## Design

- `src/lib/agent-content.ts` is a pure module that accepts site data and returns Markdown, JSON, XML, and JSON-LD strings.
- The existing Vite agent plugin serves and emits:
  - `/llms.txt`
  - `/llms-full.txt`
  - `/agent-data.json`
  - `/sitemap.xml`
  - existing `/.well-known/ard.json`, `/.well-known/ai-catalog.json`, and `/agent-catalog.json`
- `agent-catalog.json` gains a `resources` list pointing at the generated documents.
- `index.html` gains an agent comment and alternate links.
- The build-time head plugin injects the JSON-LD graph.
- `public/llms.txt` is removed; `public/robots.txt` gains the sitemap line.
- Tests cover the generated content. The build verifies the emitted files.

## Branch Workflow

1. Implement and verify on `main`.
2. Commit with explicit paths, excluding `ssh-app/`.
3. Push `main` to `origin/main`.
4. Switch to `feat/ssh-app`.
5. Cherry-pick the commit onto `feat/ssh-app`.

## Success Criteria

- `pnpm build` succeeds.
- `dist/llms.txt`, `dist/llms-full.txt`, `dist/agent-data.json`, and `dist/sitemap.xml` exist with correct content.
- `dist/index.html` contains the agent comment, alternate links, and valid JSON-LD.
- `dist/robots.txt` references the sitemap.
- The live domain serves the updated files after Vercel deploys.
