# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [5.7.0] - 2027-01-02

### Added

- New `kind: "illustration"` card type (JSON only) for free-form, theme-aware vector explanations rendered with `preserveAspectRatio="xMidYMid meet"` inside the standard 1080 × 1350 card chrome. (#136)
- Strict allowlist SVG validator (`src/illustration.ts`) shared between CLI and browser sandbox. Allows safe SVG primitives, markers, patterns, clipPath, gradients, and text; restricts `url(...)` to local `#id` references; rejects scripts, `<style>`, `<foreignObject>`, `<image>`, `<use>`, `<a>`, outer `<svg>`, `on*` event handlers, inline `style`, and external/executable URLs with field-specific errors. (#136)
- Four reference illustration examples (`git-rebase`, `rate-limiting`, `sql-joins`, `webhooks`) with generated samples, updated `sample/carousel.pdf` (17 pages), updated JSON Schema (`schema/card.schema.json`), and **Illustration** filters in both Studio's Templates gallery and the landing page Example cards section. (#136)
- Documented illustration cards (fields, SVG allowlist, theme CSS variables, authoring lessons, and a tested JSON example) in `skills/social-card-source/SKILL.md` and `README.md`. (#136)

## [5.6.1] - 2027-01-02

### Fixed

- Kept Studio's phone app shell, bottom tool dock, and Help/Settings/Content sheets active in phone landscape orientation (`(max-width: 960px) and (max-height: 500px)`) with a compact horizontal dock, fitted preview height, single-column layout on wide phones (`> 900px`), and properly styled `.nav-icon-link` icons in the mobile Help sheet, without affecting tablet or desktop layouts. (#139)

## [5.6.0] - 2027-01-02

### Added

- Responsive Social Card Studio landing page built from `@manjunathhk/design-tokens` with self-hosted MK Display, MK Sans, and MK Mono fonts, light/dark theme toggle (without modifying card settings), hero Markdown-to-card preview, copy CLI command with selectable fallback, and browse-only filterable Example cards gallery with preview lightbox. (#135)
- `npm run landing` builds `out/landing.html`, served at `/` by default alongside Studio at `/studio` and allowlisted sample PNGs at `/samples/:file`. Updated `Dockerfile`, `deploy/compose.yml` Traefik rules, and GitHub Pages staging in `.github/workflows/ci.yml`. (#135)
- Spark Studio Card brand icon (and updated v2 design-token favicon), centered `1440px` framing matching `/` and `/studio`, header icon links on both pages, and a back-to-home link from Studio. (#135)

### Changed

- Removed the version tag from Studio's header and mobile Help sheet now that it displays in the landing page footer. (#135)

## [5.5.0] - 2027-01-02

### Added

- Optional author avatar in the card footer (`CARD_AVATAR_URL` for CLI and self-hosted deployments, plus an **Avatar URL** field below Author in sandbox branding settings). The image is embedded as a data URL before rendering so no network requests happen at render time, rendered as a 64 × 64 px circular center-cropped avatar with a 12px gap before the author name when both are set, and warns while falling back to the existing footer if loading fails. (#137)

## [5.4.2] - 2026-12-28

### Changed

- Production deployments now use the `apps` Compose project and the `social-card-studio` service. The container name stays `social-card-studio`. Existing hosts need a [one-time migration](https://github.com/manjunathhk/social-card-generator/blob/v5.4.2/docs/DEPLOYMENT.md#migrate-an-existing-deployment-to-apps-and-social-card-studio) before deployment. (#130, #131)

## [5.4.1] - 2026-12-28

### Fixed

- Studio now finishes PNG exports with the original filename and History details even if you edit the draft during export. The edited draft stays unsaved. (#95)

## [5.4.0] - 2026-12-28

### Added

- Diagram cards. A JSON card with `"kind": "diagram"` keeps the masthead, title, subtitle, insight, footer, theme and branding, and replaces the code panels with an architecture diagram: up to 10 nodes on a three-column grid (eyebrow, badge, title, up to 3 lines, optional tone), up to 14 orthogonal edges between named anchors such as `"db.right@0.2"`, bus edges for fan-out and fan-in, up to 2 dashed group frames, and a legend whose entries map to theme tones (`info`, `accent`, `success`, `danger`, `muted`). Edges are routed in the browser from the measured node boxes; there is no auto-layout. Validation names the field for unknown nodes or anchors, edge types missing from the legend, two nodes in one cell, and over-long labels on left/right edges (8 characters, since they sit in a column gutter). A diagram that overflows its space, or an explicitly placed edge label that leaves it, fails the render like code that cannot fit; a default-placed label flips sides instead. Markdown cannot declare a diagram card. New examples `background-workers.json` and `cache-aside.json` are in `sample/`, the Studio template gallery and the carousel; the JSON Schema, README, `docs/TECHNIQUES.md` and the `social-card-source` skill document the format. (#62)
- Three more diagram templates demonstrate parallel CI checks with fan-in, order state transitions and a retry decision tree. (#62)
- `--info` joins the theme contract, for the HTTP-style diagram tone. `light` and `dark` take it from the design tokens' `color.info`; the sandbox's custom palette sets it too.

### Changed

- Internally, a validated card is a union of `CodeCard` and `DiagramCard`, told apart by `kind` (default `code`). Existing code cards need no change and render exactly as before, pixel for pixel.

### Fixed

- Diagram labels now stay within the top and bottom edges of the stage. Fan-out arrows remain visible at zero and small bus offsets. (#62)

## [5.3.0] - 2026-12-28

### Added

- Edit cards on phones with a live preview and bottom controls for Content, Layout, Style, History and Export. Import files, focus on source, zoom, undo edits, recover drafts and share PNGs on supported devices. (#112, #113, #114)
- Edit card fields and code panels in Visual mode or switch to Markdown or JSON in Source. Both modes share the same draft on desktop and mobile. (#115)
- Search the template gallery, filter by layout, mark favourites and save personal templates in your browser. The gallery replaces the examples dropdown. (#117)

### Changed

- Split Studio into editor, mobile, storage and styling modules while keeping the single-file sandbox build. Updated the navigation guide and screenshots for both layouts. (#116)

## [5.2.0] - 2026-12-06

### Changed

- Fetch `@manjunathhk/design-tokens` `/v2/` from `design.manjunathhk.in` at runtime by default with silent fallback to the bundled npm package when offline, slow, or invalid. Both the CLI (`v2/tokens.json` before rendering, keeping zero external URLs in generated card HTML) and the sandbox (`v2/tokens.css` after the inlined fallback stylesheet plus `v2/tokens.json` for live card previews and PNG exports) pick up `2.x` palette updates immediately without a code change or redeploy. (#108)

## [5.1.0] - 2026-12-06

### Changed

- `@manjunathhk/design-tokens` updated to 2.1.0. The `light` and `dark` themes and the sandbox UI now use the Steel and orange (light) and Warm black and gold (dark) palettes, light `danger` moves to `#9F1239`, and the sandbox theme switch picks up the `controls.js` `MutationObserver` `addedNodes` fix. Fonts and token names are unchanged; `sample/*` and `docs/images/guide/*` are regenerated. (#107)

## [5.0.0] - 2026-12-03

### Changed

- **Breaking: the `light` and `dark` themes take the clay and pine palette from `@manjunathhk/design-tokens` 2.0.0** (was 1.x, amber on stone), so every card's colours change. Cards are now set in MK Display (Familjen Grotesk), MK Sans (Figtree) and MK Mono (Spline Sans Mono) instead of Inter and JetBrains Mono. Card source is unchanged. Heading letter-spacing is `-0.01em`, looser than the tokens' display value, which is too tight for the new display face. The sample images, the sandbox guide screenshots (`docs/images/guide/*`), README gallery, font notices and docs are updated to match. (#99)
- Sandbox: the preview fits the screen (with a Fit / 100% toggle) so the whole card and the Export bar stay visible; Export PNG 2160 × 2700 is the one highlighted button; layout and theme are labelled segmented controls ("Use card setting"); New card asks before discarding edits; the stage and card have their own surface and hairline in light mode; `lang="en"` and accessible names added. (#101)
- The sandbox is usable on a phone and its help is quieter: under 600px, Edit and Preview become tabs and Export is a sticky bottom bar. The syntax help moves into a "Syntax help" disclosure with the check and cross emoji spelled out in words, the non-interactive Markdown and language-count pills are gone, the status line is a Fits/Overflow chip with a Details toggle, the Export hint reads "Browser exports can differ slightly from the CLI render", and an empty History shows a single line. (#102)
- The sandbox editor has line numbers, a fold toggle for the front matter, and accepts a dropped `.md` or `.json` file (asking before it replaces unsaved edits, as New does now too). Ctrl/Cmd+E exports the 2× PNG, and every button and select is at least 44px tall. (#103)

## [4.0.0] - 2026-12-02

### Changed

- **Breaking: Node 26 or newer is required.** `engines.node` is now `>=26` (was `>=24`), and installing on Node 24 prints an engine warning. Development (`.nvmrc`), CI and both Docker stages (`node:26-slim`) run Node 26 LTS, and `@types/node` follows the 26.x line. No card source, CLI or server behaviour changes. (#93)

## [3.4.0] - 2026-10-31

### Added

- Warn about unknown card and panel fields, including ignored Markdown front-matter panels. Unknown fields will become errors in the next major version. (#72)

## [3.3.9] - 2026-10-30

### Security

- Add baseline anti-framing, no-referrer and MIME-sniffing protection headers to the Docker-hosted sandbox page, and `nosniff` to JSON API responses. (#71)

## [3.3.8] - 2026-10-30

### Fixed

- Run the Docker server as the unprivileged `node` user and shut down cleanly on SIGTERM or SIGINT, with a two-second fallback for hung connections; verify shutdown timing and exit status in CI. (#70)

## [3.3.7] - 2026-10-30

### Security

- Pin actionlint's release installer and npm's publishing version, disable dependency lifecycle scripts in the privileged npm publishing job, minimize default workflow token permissions, and set job timeouts. (#69)

## [3.3.6] - 2026-10-30

### Fixed

- Preserve existing Docker Hub version tags while continuing to publish latest and commit tags; stop publishing if the registry check is inconclusive. (#68)

## [3.3.5] - 2026-10-30

### Fixed

- Publish Docker images from the verified workflow commit rather than moving `main`; restrict manual Docker publishing to `main` and serialize publish jobs to prevent overlapping pushes. (#67)

## [3.3.4] - 2026-10-29

### Fixed

- Reject a missing branding file explicitly passed with `--env <file>` instead of silently continuing without branding; keep the default `.env` optional. (#66)

## [3.3.3] - 2026-10-29

### Fixed

- Reject Markdown code-fence highlight ranges above the largest layout line limit before expanding them, preventing oversized ranges from exhausting memory or freezing the sandbox. (#65)

## [3.3.2] - 2026-10-29

### Fixed

- Reject `--out` when a directory expands to multiple cards before parsing or rendering, preventing silent overwrites. A directory with one card still accepts `--out`. Clarify that output replacement after validation and fit checking is guaranteed per file, not across a batch. (#64)

## [3.3.1] - 2026-10-13

### Fixed

- The sandbox's Branding fields no longer get squeezed and cut off on phones. At 600px and below each field takes a full row; above that the two columns stay equal width, where before the Credit Line select's natural width pushed its column wider and cut off Author, Series, Issue Label and Twitter. The custom palette's colour pickers keep their three columns. (#57)

## [3.3.0] - 2026-10-09

### Changed

- `@manjunathhk/design-tokens` updated to 1.6.0. No token changed, so cards render exactly as before.
- The sandbox header's sun/moon button is now a System / Light / Dark switch. It is the design system's `controls.js`, inlined in `<head>` at build time, so a saved choice applies before first paint and the page still makes no network request. System follows the OS again, which the old button could not return to once it had been used. The choice is now stored under `mk-theme` instead of `scs:app-theme`, so anyone who saved one picks it again once. `docs/images/guide/*` screenshots showing the header are updated. (#55)

## [3.2.3] - 2026-10-09

### Added

- The sandbox has a favicon: a small card with three code lines in the design-token accent, following the browser's light/dark scheme. It is inlined in the page as an SVG `data:` URI, so it works on both GitHub Pages and the Docker server, and browsers no longer request `/favicon.ico` (which the server answered with a 404).

## [3.2.2] - 2026-10-09

### Changed

- `@manjunathhk/design-tokens` updated to 1.5.1. Its palette moves the neutrals from grey to warm stone in both modes: dark panels are lighter (`surface` `#292524` on `bg` `#0C0A09`) and the dark accent is `#FBBF24`; in light, `success` is green (`#15803D`, was grey), so "good" verdict badges and headers now read as green. Fonts and the token API used here are unchanged. `sample/*` and `docs/images/guide/*` are regenerated (the guide screenshots had also gone stale: they showed v3.1.1 without the 3.2.0 credit-line field).

## [3.2.1] - 2026-10-05

### Fixed

- The "stack · dark, notes" sandbox example no longer overflows once the footer carries a full set of branding (series, links, credit line): its subtitle and insight are shorter, leaving the code panels room.

## [3.2.0] - 2026-10-05

### Added

- Opt-in credit line: `CARD_CREDIT=true` (or the sandbox's Branding → "Credit line" dropdown) adds a small "make yours: social-card.apps.manjunathhk.in" row at the bottom of the card footer. It is off by default, so existing cards render unchanged.
- The sandbox has a footer: "Crafted with TypeScript, Shiki and Playwright".

## [3.1.1] - 2026-10-05

### Changed

- `@manjunathhk/design-tokens` updated to 1.3.0, whose light palette has a distinct accent colour. `sample/*` and `docs/images/guide/*` are regenerated (the guide screenshots now use the dark app theme).
- The sandbox wordmark's "Studio" is back to the heading weight: the lighter weight added in 3.1.0 compensated for a light accent that matched the text colour, which 1.3.0 no longer does.

## [3.1.0] - 2026-10-05

### Added

- The sandbox header has a sun/moon icon button that switches the app chrome between light and dark by setting `data-theme` on `<html>`. It follows the OS setting until it is used, and the choice is remembered in the browser (`scs:app-theme`). It does not affect the card, which keeps its own Theme picker. The "Studio" half of the wordmark is now set in a lighter weight: the design system's light palette uses one colour for accent and text, so the accent colour alone showed only in dark. (#36)

### Fixed

- The Layout and Theme pickers no longer split across two lines on a phone: each label sits above its select and the two share the row. (#36)

## [3.0.1] - 2026-10-05

### Changed

- `docs/images/guide/*` screenshots regenerated from the 3.0 sandbox (they still showed v2.4.0, IBM Plex and the retired themes).
- The sandbox's "custom…" palette starts from the `light` theme's colours and the `github-light` code palette instead of the old `print` colours.
- The two examples that were both labelled "stack · light, verdicts" in the picker are now distinguishable (the JSON one reads "stack · light, verdicts (JSON)"). A stale `print` example in a `build-sandbox.ts` comment is corrected.

## [3.0.0] - 2026-10-05

Feedback from first readers: card text was unreadable at feed size on LinkedIn, and the card carried duplicated and default-filled chrome.

### Changed

- **Breaking: two themes, `light` and `dark`.** The Paper & Denim themes `denim` and `denim-dark` are renamed `light` and `dark`, and `light` is the default theme (it was `print`). The sandbox's custom palette editor is unchanged, minus its typeface picker, since one typeface set remains. The examples and samples use the new names.
- **Readable at feed size.** LinkedIn shows the 1080 × 1350 image about 550 px wide on desktop, less on a phone. Panel headers, tags, notes, the insight label and the footer grow to 17–26 px, the subtitle and insight to 24–26 px, and the code font range rises to `stack` 28 → 18 px, `columns` 22 → 15 px and `grid` 20 → 14 px (was 20 → 16, 18 → 13 and 16 → 12). Stack panels share the height by line count, so a short panel no longer holds empty space the longer one needs and short snippets render large.
- **Breaking: lower line ceilings**, because the floors are higher: `stack` 18 lines with one panel and 9 with two (was 22 and 14), `columns` 16 (was 18), `grid` 10 (was 12). A card that was valid can now fail `--check`.
- **Breaking: `issue` is optional with no default.** It used to default to `01`, so every card showed a number. Now a card shows an issue number only when its source sets `issue`. The running head holding the number and the `CARD_ISSUE_LABEL` text appears when either is set, and the label shows on its own when the card has no number.
- The footer puts the author on the left and the series, website, LinkedIn, X handle and optional mark on the right. The series appears only in the footer (it was also in the running head).
- LinkedIn renders as its logo and `/handle`, and X as its logo and `@handle`. `CARD_LINKEDIN` and `CARD_TWITTER` accept a profile URL, a path, an `@handle` or the bare handle. The right of the footer is two lines, the series on its own and then the website and social handles, spaced apart rather than joined by dots, so a full footer no longer wraps in the middle of a list.
- The app is renamed "Social Card Studio" in the sandbox header and tab title ("Studio" in the accent colour), the README title, the server's startup message and the card-author skill. The repository, npm package and Docker image names are unchanged. Sandbox: larger type throughout the page, and a new card no longer starts with `issue: '01'`.

### Removed

- **Breaking: the `print` and `vesper` themes**, and the Bricolage Grotesque, Commit Mono and Geist faces and `@fontsource/*` dependencies they needed. A card that names either is rejected, as is a card that names the old `denim` or `denim-dark`.
- **Breaking: the author-initials monogram.** `CARD_MONOGRAM`, the Monogram field in the sandbox and the `monogram` field of `/api/branding` are gone.

## [2.6.0] - 2026-10-05

### Changed

- `@manjunathhk/design-tokens` is now `^1.2.0`, which replaced IBM Plex with Inter and JetBrains Mono. The `denim` and `denim-dark` themes and the sandbox UI therefore render in those typefaces, and the `denim` samples are regenerated.
- The denim themes and the sandbox no longer list the package's font files. Their families come from the tokens' display, sans and mono stacks, and `fonts.ts` embeds every normal-style face of those families declared in the package's `fonts.css`, so a future typeface change in the design system needs only a dependency bump. The build fails with a message naming the family if the stylesheet has no face for one. Italic faces are not embedded.

### Fixed

- `npm run sandbox` failed with ENOENT on the removed `IBMPlex*.woff2` files after the design-tokens bump (#31).

## [2.5.3] - 2026-09-26

### Added

- CI: an `npm` job publishes the package to npm after a verified push to `main`, from a clean checkout, whenever `package.json`'s version is not on npm yet. It uses npm trusted publishing (GitHub OIDC), so no token is stored, and `publishConfig` sets `access: public` and `provenance: true`, which also makes a manual `npm publish` fail outside CI. It then creates the `vX.Y.Z` tag and a GitHub Release with that version's CHANGELOG section as its notes, and fails before publishing if the section is missing.
- CI: a `pages` job deploys the browser sandbox to GitHub Pages on every push to `main`.
- CI: an `actionlint` job checks the workflow files on every PR and push.

### Fixed

- The npm package now ships only `dist/**/*.js` rather than the whole `dist/` folder. 2.5.2, published by hand, also contained two rendered draft cards (PNG and HTML) that happened to be in the local `dist/`.
- README and the card-author skill no longer describe the package as unpublished, and say that rendering needs Chromium once, installed with the package's own Playwright (`npx -p @manjunathhk/social-card-generator playwright install chromium`), while `--check` and `--schema` do not. "Publish to npm" is off the roadmap.
- CI's Docker smoke test no longer declares an unused loop variable (shellcheck SC2034, now enforced by `actionlint`).

## [2.5.2] - 2026-09-26

### Added

- Sandbox highlighter: bundled the `jsonc` grammar (17 languages). A panel with `language: jsonc`, the right choice for JSON with comments, threw "not bundled in this sandbox" in the browser even though the CLI rendered it. The card-author skill's sandbox language list is updated to match.

## [2.5.1] - 2026-09-26

### Added

- `skills/social-card-source/SKILL.md`: an [Agent Skill](https://agentskills.io) for card authors, installable with `npx skills add manjunathhk/social-card-generator`. Covers the Markdown and JSON formats, card and panel fields, per-layout limits, themes, authoring lessons, why branding never goes in the source, and how to verify a card (`--check`, or the hosted sandbox). `src/skill.test.ts` fails if its limits, layout, theme or sandbox language tables drift from `src/schema.ts` and the registries, or if its examples stop validating.
- README "Use with AI agents" section; `AGENTS.md` points card authors to `skills/`.

## [2.5.0] - 2026-09-26

### Added

- `schema/card.schema.json`: a JSON Schema (draft 2020-12) for card source, generated by `npm run schema` (`scripts/build-schema.ts`) from the limits in `src/schema.ts` and the theme registry, never hand-written. Per-layout panel counts are `if`/`then` rules on `layout`; lines per panel and the code font range, which JSON Schema cannot express, are `x-maxLines` / `x-fontRange` on each layout and in its description. The file ships in the npm package and a test fails if the committed copy differs from a fresh generation. JSON cards may carry a `$schema` property pointing at it for editor autocomplete.
- CLI `--schema`: prints the schema to stdout and exits.
- CLI `--check`: parses and validates every input (text limits, panel counts, line counts) without launching Chromium, reports each invalid input with the field that failed, and exits non-zero if any failed. Whether the code fits at the minimum font size still needs a real render.

## [2.4.0] - 2026-09-26

### Added

- Themes `denim` and `denim-dark`: the Paper & Denim palette and IBM Plex type from the shared design system [`@manjunathhk/design-tokens`](https://github.com/manjunathhk/design-tokens) (new dependency, `^1.1.0`), with the design system's drafting grid on the card. Every colour, font family, weight and radius is read from the package at build time and inlined, so a palette release reaches these themes with a dependency bump, and cards still render with no network. Code uses Shiki's `github-light` / `github-dark`. `print` stays the default theme.
- Examples `semantic-tokens.md` (`denim`) and `theme-switch.json` (`denim-dark`), with samples and README gallery entries.
- Sandbox build: fails if a card theme's Shiki theme isn't bundled in the browser highlighter, the same way it already fails for a missing grammar.

### Changed

- Sandbox UI restyled with the same design system: its colours come from the package's `tokens.css` (inlined; follows the OS light/dark setting and honours `data-theme` on `<html>`), its type is IBM Plex, and the two coloured background glows are replaced by the drafting grid. The Google Fonts request for Inter and JetBrains Mono is gone, so the sandbox page makes no network request at all. The palette editor offers the new Shiki themes and "Denim faces". `docs/images/guide/*` screenshots regenerated.

### Fixed

- Sandbox page declares `<meta charset="utf-8">`. Opened as a local file (or served without a charset header), its curly quotes, `×` and ✅/❌ were decoded as Windows-1252 and showed as mojibake.

## [2.3.3] - 2026-09-26

### Fixed

- `npm run serve` (and `node dist-server/server/index.js`) exited immediately with code 0 on Windows without listening. The entry-point check compared `import.meta.url` with a hand-built `` `file://${process.argv[1]}` ``, which never matches a Windows path (`D:\...` vs `file:///D:/...`); it now uses `pathToFileURL(process.argv[1])`. The Docker image was unaffected, since Linux paths happened to line up.

## [2.3.2] - 2026-09-16

### Added

- CI: a `version-check` job fails a PR to `main` if `package.json`'s version is unchanged from `main`; a `no-version-bump` label is the explicit opt-out for changes that ship nothing release-worthy. Never auto-commits a bump — see `CONTRIBUTING.md` ("Releasing").
- `AGENTS.md`: a "Reviewing docs for staleness" checklist for any AI coding agent (or contributor) to follow on request.
- `.github/pull_request_template.md`: Summary / Test plan / Checklist, including the two items above.

## [2.3.1] - 2026-09-16

### Added

- `docs/PORTAL_NAVIGATION_GUIDE.md`: a screenshot-driven walkthrough of the sandbox for non-technical visitors. Linked from the sandbox header as "Guide", alongside Repository and Techniques.

## [2.3.0] - 2026-09-16

### Changed

- Sandbox page renamed "Social Card Generator" (was "Social Card Sandbox"). The header now shows the package version instead of the git branch/sha build tag.

### Fixed

- Markdown parser: a heading written with the wrong number of `#`'s (or with no label yet, mid-typing) always reports the line's actual text — never a hard-coded `"## "` that could imply a character was dropped.
- Sandbox source editor: disabled font ligatures, so two consecutive `#` characters can no longer render as a single merged glyph on fonts/platforms that apply a ligature there.
- Sandbox highlighter: bundled the `nginx` grammar. `examples/nginx-rate-limit.md` — one of the shipped "Load from Example" entries — threw a runtime error when picked, since the browser highlighter's fixed grammar set didn't include it. The sandbox build now also validates every shipped example's panel languages against the bundled set, failing the build if one is missing instead of surfacing only when a visitor picks that example.

## [2.2.0] - 2026-09-16

### Added

- **server:** Prometheus metrics, card retention, and subpath-safe API paths ([f47406c](https://github.com/manjunathhk/social-card-generator/commit/f47406c42c8e45174ccb372ab7c5058a6716180c))

## [2.1.1] - 2026-09-15

### Fixed

- Two consecutive semantic-release runs (see the 2.1.0 entry below) mis-anchored again because the bad `v1.0.0`/`v1.0.1` tags they created were still the highest tags in the repo. Deleted those tags and their GitHub Releases, and hand-corrected `version` to `2.1.1` — `2.1.0` plus the one `fix:` commit since (#7). Seeded `v2.0.0`/`v2.1.0`/`v2.1.1` tags so future runs anchor correctly.

## [2.1.0] - 2026-09-15

### Added

- CI now bumps `version` here and in `package.json` automatically via [semantic-release](https://semantic-release.gitbook.io/), driven by [Conventional Commits](https://www.conventionalcommits.org/) on `main`. See `CONTRIBUTING.md` for the commit format.

### Fixed

- semantic-release's first run on this repo had no prior `v2.0.0` git tag to anchor to, so it treated the project as unreleased and reset `version` to `1.0.0` (and published a `:1.0.0`-tagged, `:latest` image to Docker Hub). This restores `2.1.0` — the correct next version given the one `feat:` commit since `2.0.0` — and seeds a `v2.0.0`/`v2.1.0` git tag so future releases compute correctly.

## [2.0.0] - 2026-09-09

### Added

- `columns` layout: two panels side by side, for comparisons.
- `grid` layout: three or four panels in a two-column grid.
- Themes `print` (Flexoki paper and ink, light code panels, Bricolage Grotesque, Inter, Commit Mono) and `vesper` (near-black, peach accent, Geist Sans and Mono). Each theme declares its own fonts; only the fonts of the themes in use are embedded.
- Layout sizes are tokens in `LAYOUT_RULES`, written inline on the card by the template; the base stylesheet reads tokens and contains no per-layout numbers.
- Panel decorations: `verdict` (✓ / ✕ badge and header tint), `notes` (bullets under the code) and `underline` (token underlines via Shiki decorations).
- Markdown shorthands: `{1,3-5}` highlight lines on the fence, ✅ / ❌ heading prefixes for verdicts, `- ` bullets after a fence for notes.
- `--pdf` writes every input, in order, as a multi-page PDF carousel; `--pdf-only` skips the PNGs.
- `--scale` for 2x and 3x PNG output, `--out-dir`, `--html`, `--env`, directory inputs, `--help`, `--version`.
- `CARD_BROWSER_PATH` to use an existing Chromium binary.
- `social-card` binary (`npm run build`), GitHub Actions CI, Prettier, browser-backed render tests, `npm run samples`.
- `docs/TECHNIQUES.md` developer reference, `CONTRIBUTING.md`, this changelog.
- `npm run sandbox`: a single-file browser sandbox built from the same core, with a live editor, layout and theme pickers, a custom palette editor that exports a theme module, and PNG export.
- A **New** button and a **History** panel in the sandbox: every export is kept (source, settings and the PNG) and can be reopened for further editing. History is append-only — reopening and exporting again adds a new entry.
- `server/`: a dependency-free `node:http` server that serves the sandbox at `/` (never at a `.html` path) and a small JSON API backing the History panel with plain files on disk. Opened without a server (a file, or the claude.ai artifact), history falls back to the browser's own IndexedDB automatically.
- A two-stage `Dockerfile` and `docker-compose.yml` for self-hosting: `docker compose up --build`, then `http://localhost:8787`. The runtime image needs no `node_modules` and no browser, since rendering still happens client-side. No authentication — see the README for the caveat.
- `npm run serve`, `npm run build:server`, `npm run test:server`.

### Changed

- Branding defaults are neutral placeholders; personal values live in `.env` (see `.env.sample`). The monogram defaults to the author's initials.
- The original `editorial` and `midnight` looks are replaced by `print` and `vesper`; the default theme is `print`. JetBrains Mono is no longer embedded.
- Default PNG output directory is `out/` (was `dist/`, which is now the compiled CLI). HTML previews are opt-in with `--html`.
- Language ids accept Shiki aliases (`cs`, `ts`) and are normalised to the canonical id; unknown languages fail at validation, before a browser starts.
- Numeric YAML scalars such as `issue: 03` are accepted as text instead of failing with a length error.
- Markdown parse errors report the line number and what was found.
- Overflow errors name the panel that does not fit.
- Source split into focused modules (`markdown`, `validate`, `highlight`, `template`, `renderer`, `themes/`).

### Removed

- **Breaking:** top-level `code`, `language`, `filename` and `after` fields. Every card describes its code in `panels`; the validator prints a migration hint if it sees the old fields.
- Committed sample HTML files (each embedded 100 KB of fonts). PNGs and the carousel PDF remain.

## [1.0.0]

- Initial release: single and before / after cards from Markdown or JSON, editorial theme, fit-or-fail rendering.
