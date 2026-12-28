# AGENTS.md

Instructions for AI coding agents (Claude Code, Codex, Cursor, or otherwise) working in this repository. If your tool looks for a different file (`CLAUDE.md`, `.cursorrules`, etc.) and doesn't find one, that's deliberate — this is the single entry point; read it first.

This file is for contributors. To write card source (not change the generator), use the card-author skill in [skills/social-card-source/SKILL.md](skills/social-card-source/SKILL.md).

## Issue-first (required)

No branch, code change, commit or PR without a GitHub issue that carries the `ready-for-dev` label.

1. Find the issue for the task. If there is none, or it is labelled `needs-refinement`, stop coding: draft the issue (Summary + Acceptance Criteria, Given / When / Then preferred), show it to the user, and create it only once they confirm.
2. Treat the issue's acceptance criteria as the contract. Extra scope goes in a new issue, not this PR.
3. Branch `<type>/<issue-number>-<slug>` (e.g. `feat/42-png-export`); commits reference `(#42)`.
4. The PR description starts with `Closes #<issue>`. The `Issue-first` workflow fails the PR otherwise.

Full process: the account-level [CONTRIBUTING](https://github.com/manjunathhk/.github/blob/main/CONTRIBUTING.md) and [docs](https://github.com/manjunathhk/.github/blob/main/docs/issue-first.md).

## What this is

A CLI (and optional self-hosted server) that renders a Markdown or JSON source file into a 1080 × 1350 PNG social card or a multi-page PDF carousel, using Shiki for syntax highlighting and Playwright/Chromium for layout and capture. The core idea: the card is an HTML page, rendered by a real browser, never a canvas/image library re-implementing text layout. See [docs/TECHNIQUES.md](docs/TECHNIQUES.md) for the full pipeline.

## Setup

```sh
npm ci
npm run browser:install   # downloads Chromium for Playwright; skip if CARD_BROWSER_PATH is set
```

Node 26+ required (`.nvmrc`).

## Before opening a PR / finishing a task

```sh
npm run format
npm run check       # tsc --noEmit
npm test             # src/*.test.ts — parser, validation, template; no browser
npm run test:render  # src/render/*.test.ts — needs Chromium
npm run test:server  # server/*.test.ts — HTTP routes; no browser
npm run samples      # only if the change affects rendering — regenerates sample/
npm run schema       # only if the change touches src/schema.ts limits or themes; regenerates schema/card.schema.json
```

CI (`.github/workflows/ci.yml`) runs the same steps on Ubuntu with Node 26, plus a Docker build/smoke-test job and `actionlint` on the workflow files. On `main` it also publishes: the npm package with its tag and GitHub Release, the Docker image, and the sandbox to GitHub Pages (see CONTRIBUTING.md, "Releasing"). If `npm run samples` changes any image under `sample/`, commit the new images — the README gallery is the visual regression record.

Before opening a PR to `main`, also:

- **Bump `version` in `package.json`** (semver: patch for fixes, minor for features, major for breaking changes) and add a `CHANGELOG.md` entry — see CONTRIBUTING.md, "Releasing". CI's `version-check` job fails the PR if the version is unchanged from `main`; if this PR genuinely ships nothing release-worthy (docs/CI/test-only), apply the `no-version-bump` label instead of bumping.
- **Skim the docs for staleness** if the change touches anything a doc describes — see "Reviewing docs for staleness" below.
- Fill in `.github/pull_request_template.md`'s checklist rather than deleting it.
- **Link the issue.** `Closes #<issue>` on the first line of the PR description; see "Issue-first" above.

## Conventions (see [CONTRIBUTING.md](CONTRIBUTING.md) for the full list)

- **TypeScript, strict, no unused symbols.** The config enforces it; don't work around it.
- **Prettier decides formatting.** Run `npm run format`, don't hand-format.
- **One statement per line.** A reviewer should understand a module in a single pass.
- **Errors name the field** (`panels[1].underline`), not just "invalid input."
- **No network at render time.** Every asset (fonts, CSS) is inlined; tests assert no external URLs in the rendered document.
- **Tests without a browser stay fast.** Parser/validation/template tests must not launch Chromium — anything that needs it belongs in `src/render/`.
- Don't add abstractions, config flags, or "just in case" error handling beyond what the task needs. This is a small, deliberately simple pipeline.

## Where things live

| Path                               | What's there                                                                                                                                                                           |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/`                             | Core pipeline: schema, markdown/JSON parsing, validation, Shiki highlighting, themes, HTML template, Playwright renderer, CLI                                                          |
| `src/render/`                      | Browser-backed tests (the only tests allowed to launch Chromium)                                                                                                                       |
| `src/themes/`                      | One file per theme (palette; `design-tokens.ts` holds the `light`/`dark` pair built from `@manjunathhk/design-tokens`) plus `base.ts` (structure/layout CSS) and `index.ts` (registry) |
| `server/`                          | The optional self-hosted HTTP server (branding endpoint, health, metrics — no history storage; that's browser-only) — Node built-ins only, no `node_modules` at runtime                |
| `web/sandbox/`                     | The single-file browser sandbox: `entry.ts` (browser build of the core), `index.template.html` (UI + inline page script), `browser-highlight.ts`                                       |
| `scripts/build-sandbox.ts`         | Bundles `web/sandbox/` into `out/sandbox.html`, injecting examples/fonts as virtual modules                                                                                            |
| `schema/card.schema.json`          | Generated JSON Schema for card source (`npm run schema`, from `src/card-schema.ts`); regenerate, don't hand-edit                                                                       |
| `examples/`                        | Source cards used by `npm run samples` and the sandbox's Templates gallery                                                                                                             |
| `sample/`                          | Generated output (PNGs, carousel PDF) — the README gallery; regenerate, don't hand-edit                                                                                                |
| `docs/TECHNIQUES.md`               | The real architecture reference — module map, fit loop, theme contract, Docker image, branding model                                                                                   |
| `docs/ARCHITECTURE.md`             | Mermaid diagrams of the hosts, data model, rendering and deployment                                                                                                                    |
| `docs/routines/`                   | Prompts of scheduled agent routines (card-author skill routines, the `ready-for-dev` coding agent); each file is the master copy of its routine's prompt                               |
| `Dockerfile`, `docker-compose.yml` | Multi-stage build for the server; `.github/workflows/ci.yml`'s `publish` job pushes it to Docker Hub from `main`                                                                       |

## Sandbox UI specifics

`web/sandbox/index.template.html` contains the markup. `web/sandbox/app.js` wires the editor, mobile controls and browser services together. The sandbox build inlines those modules and the styles into one file. It's plain, imperative DOM code — match that style rather than introducing a component pattern. Two behaviors worth knowing before touching it:

- The Templates gallery renders cards inside shadow roots to isolate theme styles and fit calculations. Browsing must leave the active draft untouched. Only Use template applies the selected source and style overrides.
- Branding fields in the UI (`#b-author` etc.) are a per-browser override only; they never write back to the server's `CARD_*` env defaults. See [docs/TECHNIQUES.md](docs/TECHNIQUES.md#branding-one-server-default-read-only-from-the-ui) if that distinction matters to a change you're making.
- The sandbox is served two ways: static on GitHub Pages (no `api/*`, no metrics) and from the Docker server. Usage of the Pages copy is deliberately not measured. Before answering a question about hosting, saved branding, or Prometheus, or proposing analytics, read [docs/TECHNIQUES.md](docs/TECHNIQUES.md#two-hosts-github-pages-and-the-docker-server).

## Adding a theme or layout

Documented step-by-step in [docs/TECHNIQUES.md](docs/TECHNIQUES.md) under "Adding a theme" / "Adding a layout." Also add an example under `examples/`, a sample under `sample/`, a row in the README gallery, and a case in `src/render/render.test.ts`.

## Reviewing docs for staleness

This is a judgment call, not something CI runs — do it when asked directly ("review the docs"), or when your own change plausibly makes something documented incorrect. Docs in scope: `README.md`, `docs/*.md`, `CONTRIBUTING.md`, this file, and `web/sandbox/index.template.html`'s in-page copy (the hint text, not just the linked docs).

Check, in roughly this order:

1. **Commands.** Every `npm run <script>` mentioned exists in `package.json`'s `scripts`; every CLI flag mentioned (`--out-dir`, `--pdf`, …) exists in `src/cli.ts`'s actual parsing/`--help` output.
2. **Facts that drift from the code, not just prose.** Layout names and panel counts (`src/themes/`, layout registry), theme names, default values (`layout: stack`, `theme: light`), field limits (character counts in the "Card fields"/"Panel fields" tables) — read the validator/schema, don't trust the last write-up.
3. **File paths and links.** Every path in backticks (`src/render/`, `docs/TECHNIQUES.md#...`) resolves to something that exists; anchor links match actual headings.
4. **Counts that go stale silently.** "16 languages", "Three layouts", table row counts — these are the first things a later PR breaks without touching the sentence that states them.
5. **Screenshots.** If a UI change renamed, moved, or removed something a `docs/images/**` screenshot shows (button labels, panel layout, field names), flag it for regeneration rather than leaving a screenshot that contradicts the live UI.
6. **Version-specific claims.** Anything that names a specific `version` (badges, the sandbox's `v/*__VERSION__*/` tag, Docker tag examples) should describe the mechanism, not hardcode a value that's already stale by the next release.

Report what you find rather than silently rewriting prose you're not confident about — a wrong fix reads as more authoritative than an admitted gap. When you do fix something, keep the diff to the stale fact; this isn't a rewrite pass.
