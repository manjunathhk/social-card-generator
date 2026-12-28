# Techniques

A developer reference for how the generator works and why it is built this way. Read this before changing the renderer, adding a theme or layout, or debugging a card that will not fit.

## Contents

1. [The one idea](#the-one-idea)
2. [Pipeline and module map](#pipeline-and-module-map)
3. [Input: a deliberately small Markdown dialect](#input-a-deliberately-small-markdown-dialect)
4. [Validation that coerces and names the field](#validation-that-coerces-and-names-the-field)
5. [Syntax highlighting with Shiki](#syntax-highlighting-with-shiki)
6. [Self-contained HTML: embedded fonts, blocked network](#self-contained-html-embedded-fonts-blocked-network)
7. [Layout, theme and decoration as separate axes](#layout-theme-and-decoration-as-separate-axes)
8. [The fit loop: measure, don't guess](#the-fit-loop-measure-dont-guess)
9. [Diagram cards: CSS places, the browser routes](#diagram-cards-css-places-the-browser-routes)
10. [PDF carousels from one document](#pdf-carousels-from-one-document)
11. [Playwright details that matter](#playwright-details-that-matter)
12. [Testing strategy](#testing-strategy)
13. [Packaging: tsx in development, compiled JS in the binary](#packaging-tsx-in-development-compiled-js-in-the-binary)
14. [Running the core in the browser](#running-the-core-in-the-browser)
15. [History: browser-only, on purpose](#history-browser-only-on-purpose)
16. [The Docker image](#the-docker-image)
17. [Branding: one server default, read-only from the UI](#branding-one-server-default-read-only-from-the-ui)
18. [Two hosts: GitHub Pages and the Docker server](#two-hosts-github-pages-and-the-docker-server)
19. [Adding a theme](#adding-a-theme)
20. [Adding a layout](#adding-a-layout)
21. [Gotchas](#gotchas)

## The one idea

The card is an HTML page. Chromium lays it out, and Playwright screenshots it. Everything else exists to produce good HTML or to check the result.

Drawing the card with a canvas or image library would mean re-implementing text wrapping, font fallback, flexbox, shadows and rounded corners. A browser already does all of that, at production quality, from CSS anyone can read. The cost is a Chromium download and about a second of launch time per run, which is acceptable for a publishing tool.

## Pipeline and module map

See the [architecture diagrams](ARCHITECTURE.md) for the data model, runtime calls and deployment paths.

```mermaid
flowchart LR
  A[".md / .json"] --> B["markdown.ts<br>parseMarkdown"]
  A --> C["JSON.parse"]
  B --> D["validate.ts<br>validateCard → Card"]
  C --> D
  D --> E["highlight.ts<br>Shiki → HTML per panel"]
  E --> F["template.ts<br>document with fonts + theme CSS"]
  F --> G["renderer.ts<br>Chromium: load, fonts.ready"]
  G --> H["fit-script.ts<br>shrink code or report overflow"]
  H --> I["PNG screenshot"]
  H --> J["PDF print"]
```

| Module                  | Responsibility                                                                                                                                          | Depends on                                        |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| `src/schema.ts`         | The `Card` union (`CodeCard`, `DiagramCard`), `Panel` and diagram types, text limits, per-layout rules (panel counts, line limits, font range)          | nothing                                           |
| `src/markdown.ts`       | Front matter plus fences, headings, highlight specs and note bullets, into a raw object                                                                 | `yaml`                                            |
| `src/card-schema.ts`    | JSON Schema for card source, derived from `schema` limits and the theme registry; written to `schema/card.schema.json` by `npm run schema`              | `schema`, `themes`                                |
| `src/validate.ts`       | Raw object into a `Card`; coercion, defaults, limits, language alias resolution                                                                         | `schema`, `themes`, Shiki language list           |
| `src/diagram.ts`        | The `diagram` object of a diagram card into a `Diagram`: anchors, grid placement and overlap, bus rules, legend ids                                     | `schema`                                          |
| `src/content.ts`        | Picks the parser by file extension and strips a BOM                                                                                                     | `markdown`, `validate`                            |
| `src/highlight.ts`      | One cached Shiki highlighter; line highlights and underline decorations                                                                                 | `shiki`                                           |
| `src/fonts.ts`          | `@font-face` rules with WOFF2 files inlined as base64                                                                                                   | `@fontsource/*`, `@manjunathhk/design-tokens`     |
| `src/themes/`           | `base.ts` (structure and layout CSS), one file per theme (palette variables; `design-tokens.ts` holds the `light` and `dark` pair), `index.ts` registry | `@manjunathhk/design-tokens` (`design-tokens.ts`) |
| `src/template.ts`       | Cards into one HTML document                                                                                                                            | all of the above                                  |
| `src/fit-script.ts`     | The in-browser fit loop as a JavaScript string; routes diagram cards first                                                                              | `schema`, `diagram-script`                        |
| `src/diagram-script.ts` | The in-browser edge router for diagram cards, as a JavaScript string                                                                                    | nothing                                           |
| `src/renderer.ts`       | Playwright: launch, route blocking, layout, PNG, PDF                                                                                                    | `playwright`, `fit-script`                        |
| `src/branding.ts`       | `.env` loading and neutral defaults                                                                                                                     | `node:process`                                    |
| `src/cli.ts`            | Argument parsing, input expansion, orchestration, output                                                                                                | everything                                        |

Data flows one way. Nothing after `validate.ts` re-checks input, and nothing before `template.ts` knows about HTML.

## Input: a deliberately small Markdown dialect

`parseMarkdown` is a line walker, not a Markdown parser. It accepts exactly this grammar:

```
front matter
( "## " label )? fence ( "- " note )*   repeated
```

Three reasons for not using remark or markdown-it:

- A card source is not a document. Prose between panels has no place on the card, so accepting it would only hide mistakes.
- A line walker gives errors with line numbers ("Line 12: heading is not followed by a code fence"). A generic AST does not know what a "panel" is.
- Zero parsing dependencies beyond `yaml`.

The fence info string carries the language and an optional highlight spec: ` ```csharp {2,4-6} `. Heading prefixes ✅ and ❌ set the verdict and are stripped from the label. Bullets directly after a fence become notes. Token underlines are JSON-only because encoding arbitrary substrings in a fence info string would need an escaping scheme nobody would remember.

## Validation that coerces and names the field

`validateCard` is the only place that inspects raw input. Some choices worth knowing:

- **Scalars are coerced.** YAML turns `issue: 03` into the number 3. Rejecting that with "must be 1–12 characters" is a bad error; the validator accepts numbers and booleans as text and only rejects objects and arrays.
- **Languages are resolved early.** Shiki ships `bundledLanguagesInfo`, a static list of ids, display names and aliases. The validator builds a lookup from it, so `cs` becomes `csharp`, the display name becomes the default label, and an unknown language fails before a browser is launched.
- **Every error names the path.** `panels[1].underline "Lock" does not appear in the code` tells the author exactly where to look.
- **Legacy fields are rejected with a hint.** Version 1 had top-level `code`, `language` and `after`. The validator recognises them and prints the migration message rather than a generic "panels is required".

## Syntax highlighting with Shiki

Shiki runs TextMate grammars, the same ones VS Code uses, in Node. It emits `<span style="color:#…">` per token, so the output needs no stylesheet and no JavaScript in the page. That is exactly what a screenshot pipeline wants.

Three details in `highlight.ts`:

**One highlighter, lazy loading.** `createHighlighter` is expensive because it initialises the regex engine. The module creates it once, with no languages or themes, and calls `loadLanguage` and `loadTheme` on first use. A carousel with six C# cards loads the C# grammar once.

**Line highlights via a transformer.** Shiki calls the `line(node, lineNumber)` hook for every line; the transformer sets `data-highlight="true"` on the lines listed in `highlightLines`, and CSS paints the background. Doing this at the token level rather than post-processing HTML keeps the markup valid.

**Token underlines via decorations.** Shiki's `decorations` option wraps a character range in an element with the given properties. `underlineDecorations` finds every occurrence of each requested substring, converts them to `{ start, end }` character offsets, sorts them, and drops any that overlap an earlier one, because Shiki throws on overlapping decorations. The CSS class `underline` draws a thick coloured `text-decoration`.

## Self-contained HTML: embedded fonts, blocked network

The document must render identically on every machine and never wait on a network. Two mechanisms enforce that:

- `fonts.ts` reads the WOFF2 files each used theme lists from its package (for example `@fontsource/*`) and inlines them as base64 `@font-face` rules. A theme can instead name a package stylesheet (the `light` and `dark` themes use `@manjunathhk/design-tokens/fonts.css`): `fonts.ts` then embeds every normal-style face of the listed families that the stylesheet declares, and throws if a family has none. Only the fonts of the themes present in the document are embedded, and a file shared by two themes is embedded once. The document grows by roughly 100–150 KB and is completely portable.
- `renderer.ts` registers `page.route('**/*', route => route.abort())` before loading content. If anyone ever adds an `<img src="https://…">` to a template, the request fails immediately and visibly rather than sometimes working.

The renderer also awaits `document.fonts.ready` before measuring. Without that, the first measurement can happen with a fallback font and the fit loop makes decisions on the wrong metrics.

## Layout, theme and decoration as separate axes

A card's appearance is the product of three independent choices, and the code keeps them in separate places so a new one of any kind touches one file.

| Axis        | Chosen by        | Lives in                                 | Mechanism                                                         |
| ----------- | ---------------- | ---------------------------------------- | ----------------------------------------------------------------- |
| Layout      | `layout` field   | `schema.ts` rules + `themes/base.ts` CSS | `.layout-<name>` class on the card; flex or grid on `.panels`     |
| Theme       | `theme` field    | `themes/<name>.ts`                       | `.theme-<name>` class sets CSS custom properties                  |
| Decorations | per-panel fields | `template.ts` markup + `base.ts` CSS     | `.verdict-good`, `.panel-notes`, `[data-highlight]`, `.underline` |

Two token sets meet in `base.ts`, and it contains almost no literal numbers of its own:

**Layout tokens** are sizes and spacing. They live in `LAYOUT_RULES[layout].tokens(panelCount)` in `schema.ts` and the template writes them inline on the card element (`style="--h1:58px;--intro-y:26px;…"`). `base.ts` only reads them, so adding a layout means adding a row of numbers, not a block of CSS. The set is `--h1 --subtitle --intro-y --panel-gap --header-y --header-x --header-size --code-y --code-x --notes-size --notes-y --insight-y --insight-size`.

**Theme tokens** are set by each theme under `.theme-<name>`. A theme must define all of them:

```
palette  --bg --fg --muted --muted-2 --accent --accent-title --rule
         --panel --panel-border --panel-shadow --panel-header-bg --panel-header-fg --panel-rule
         --line-highlight --underline --notes-fg --good --bad --badge-fg --info
type     --font-display --font-sans --font-mono --h1-weight --h1-tracking
shape    --panel-radius
```

A theme also lists the font files it needs (`fonts`) and names the Shiki theme for code tokens, and may add small overrides scoped under its class: `light` and `dark` draw the drafting grid on the card.

**Themes from the shared design system.** `light` and `dark` hold no colour of their own. `design-tokens.ts` imports `@manjunathhk/design-tokens` (`light`, `dark`, `shared`) as the built-in fallback and fetches `https://design.manjunathhk.in/v2/tokens.json` at runtime (in both the CLI and the sandbox) so `2.x` palette changes take effect immediately without a dependency bump or redeploy. Whenever the CDN is unreachable, slow, or invalid, both fall back silently to the npm package. The contract has roles the design system doesn't name; `design-tokens.ts` documents which token each one borrows. The package's type scale and spacing are not used: they are `clamp()`/`vw` values for responsive pages, and a card's sizes come from the layout tokens and the fit loop. Fonts follow the package too: `design-tokens.ts` takes the family names from the tokens' display, sans and mono stacks and `fonts.ts` embeds their faces from the package's `fonts.css`, so a typeface change in the design system (1.2.0 moved from IBM Plex to Inter and JetBrains Mono) needs no edit here, only a re-run of `npm run samples`. Rendered card HTML itself still contains no external URLs: values and fonts are inlined before Chromium loads the document with all network requests aborted.

Why custom properties rather than a preprocessor: the values need to be live at render time (a layout override in the sandbox, a custom theme built from four colours), Chromium is the only consumer, and one build tool fewer across the CLI, the compiled binary and the browser bundle is worth more than Sass nesting. Layouts never set colours and themes never move boxes. If you find yourself writing `.theme-x .panels { grid-template-columns … }`, the change belongs in a layout instead.

## The fit loop: measure, don't guess

Character limits cannot guarantee that code fits: a line of `WWWW` is twice as wide as a line of `iiii`. So the renderer measures.

`fit-script.ts` runs inside the page after fonts are ready. For each `.card`:

1. Read the layout's font range from `data-font-max` and `data-font-min` on the card. `stack` runs 28 → 18 px, `columns` 22 → 15 px, `grid` 20 → 14 px.
2. For each `pre.shiki`, start at the maximum and step down by 0.5 px until `scrollWidth` fits the parent's inner width and the rendered height fits the parent's inner height, or the minimum is reached.
3. Apply the smallest size found to every panel on that card. Two panels at different sizes look like a mistake even when both fit.
4. Re-check every panel at that unified size, then check that the card itself does not scroll and the footer's bottom edge sits above the card's bottom margin.
5. Return `{ ok, fontSize, reason }`. The reason names the panel that does not fit, or says the prose is pushing the footer off.

The CLI turns `ok: false` into a non-zero exit and never writes the file. A clipped card that gets posted is worse than no card.

Why a step loop and not a binary search: the range has at most sixteen steps, each is one synchronous layout pass, and monotonicity is not guaranteed once text wrapping interacts with panel heights. Simple and correct beats fast here.

**Why the script is a string.** Playwright serialises a function passed to `page.evaluate` with `Function.prototype.toString`. tsx (and esbuild generally) rewrites functions to preserve their names through a `__name(...)` helper that exists only in the Node bundle, so the serialised source throws `ReferenceError: __name is not defined` inside Chromium. Compiled output from `tsc` does not have this problem, which makes it a bug that appears only in development. Keeping the script as a JavaScript string removes the failure mode in both environments at the cost of type checking on forty lines.

## Diagram cards: CSS places, the browser routes

A diagram card (`"kind": "diagram"`) keeps the chrome of a code card (masthead, intro, insight, footer, theme, branding) and replaces the panels with a diagram. `Card` is a discriminated union, `CodeCard | DiagramCard`, so nothing that handles panels has to tolerate a card without them, and a code card's markup is byte-for-byte what it was before diagrams existed. It is not a layout: layouts arrange code panels, and a diagram has no panels, no Shiki and no fit loop.

Three steps, each in the place that is best at it:

1. **Validation** (`diagram.ts`) parses anchors (`"db.right@0.2"` into `{ node, side, at }`), checks every anchor names a node and every edge type names a legend entry, rejects two nodes in one cell, and caps labels on edges between two left/right anchors at 8 characters because they sit in a 92 px column gutter. Errors name the field (`diagram.edges[3].to`).
2. **Placement is CSS.** `template.ts` writes nodes and groups as items of a three-column grid (`grid-column: 2 / span 1`), rows sized by content and spread with `align-content: space-evenly`, so a sparse diagram fills the stage instead of floating. The resolved edges (each with its legend tone) go in the stage's `data-edges` attribute, next to an empty `<svg>`.
3. **Routing is in the browser.** `DIAGRAM_SCRIPT` measures the node boxes and draws each edge as an orthogonal path with at most two bends: vertical to vertical goes out, across at the midpoint, and in; left/right to left/right does the same sideways; mixed sides take one bend; two anchors on the same side step out 34 px and come back. Several anchors on one end make a bus: a trunk, a horizontal line, and one branch per end. Arrowheads are drawn as paths rather than SVG markers, so ids never collide between cards in one PDF and `html-to-image` exports them unchanged.

There is no auto-layout and no obstacle avoidance. An auto-layout engine would be a large dependency, would move nodes when one label changed, and would still need overrides to look intentional. The anchors are the route, and the card author (usually an agent using the skill) chooses them.

Colours never appear in the script. Each edge group gets a `tone-<tone>` class, `base.ts` maps the five tones to theme tokens (`info` to `--info`, `accent`, `success` to `--good`, `danger` to `--bad`, `muted`), and the theme supplies them. `--info` was added to the theme contract for this; `light` and `dark` take it from the design tokens' `color.info`.

`FIT_SCRIPT` embeds `DIAGRAM_SCRIPT` and calls `routeDiagram(card)` for a card with `data-kind="diagram"` instead of the font loop. The router reports, in order: an edge label that leaves the stage (a default-placed label first flips to the other side; one the author placed is reported with the side to try), a node wider than its column, and a grid taller than its space ("diagram overflows by N px"). The card-level footer check then runs as for code cards. The router clears its `<svg>` first, because the sandbox runs `FIT_SCRIPT` again on every edit.

## PDF carousels from one document

LinkedIn carousels are multi-page PDFs. Rather than rendering N single-page PDFs and merging them (which needs a PDF library), the template puts every card into one HTML document and lets Chromium paginate:

- `@page { size: 1080px 1350px; margin: 0 }` makes each PDF page exactly one card.
- `.card { break-after: page }` (with the legacy `page-break-after` alias) forces one card per page. The last card resets it so there is no trailing blank page.
- `page.pdf({ width: '1080px', height: '1350px', printBackground: true, preferCSSPageSize: true })` prints backgrounds, which Chromium omits by default.
- `page.emulateMedia({ media: 'screen' })` first, so the print run uses the same stylesheet the fit loop measured. Without it, `print` media could change metrics after the fit decision.

The fit loop runs once over all cards before printing and reports per card, so the CLI can say which file in a batch overflowed.

## Playwright details that matter

- `deviceScaleFactor` on the page controls PNG resolution without touching CSS. `--scale 2` gives a 2160 × 2700 image with identical layout, which survives platform recompression noticeably better.
- The viewport is fixed at 1080 × 1350 and the screenshot is not full-page. The card is `overflow: hidden` at that exact size, so anything that escapes is a bug the fit check should have caught, not something to capture.
- One browser and one page are reused across a batch. Launch is the expensive part; `setContent` per card is cheap.
- `CARD_BROWSER_PATH` maps to `executablePath`. Playwright pins a specific Chromium revision per version, and containers or CI images often carry a different one. The override lets you use what is installed rather than downloading another 150 MB.

## Testing strategy

Two tiers, split by whether a browser is needed:

| Tier   | Command               | Covers                                                                                                                                                               | Runtime        |
| ------ | --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| Unit   | `npm test`            | Markdown grammar and error lines, validation and coercion, template markup, decorations, theme inclusion                                                             | under a second |
| Render | `npm run test:render` | Every example layout produces a 1080 × 1350 PNG (2160 × 2700 at 2x); the fit loop shrinks long code and refuses impossible code; three cards become a three-page PDF | a few seconds  |

The render tests check outputs structurally rather than by pixel comparison: the PNG header's IHDR width and height, the `%PDF-` magic bytes, and a count of `/Type /Page` objects. Pixel snapshots would break on every font hinting change across Chromium versions and would not tell you what went wrong. The committed `sample/` images are the visual regression record; a reviewer looks at the diff.

Both tiers use Node's built-in `node:test` runner. No test framework dependency.

## Packaging: tsx in development, compiled JS in the binary

- `npm run card` runs `tsx src/cli.ts` so development needs no build step.
- `npm run build` compiles `src/` to `dist/` with `tsconfig.build.json`, which excludes tests. The `bin` entry points at `dist/cli.js`, and the shebang on the first line of `cli.ts` survives compilation.
- Themes are TypeScript modules exporting CSS strings rather than `.css` or `.scss` files, so the build is a plain `tsc` with no asset copy or preprocessor step, and the compiled package resolves them the same way the source does. If a web app with its own bundler arrives, moving them to `.css` files is mechanical.
- `files` in `package.json` limits the published tarball to `dist/**/*.js`, `schema/`, the README, and the licence notices, so stray output in a local `dist/` is never shipped. `prepublishOnly` guarantees a fresh build, and CI's `npm` job is the only publisher (see CONTRIBUTING.md, "Releasing").
- Card output defaults to `out/` precisely because `dist/` is the compiled CLI.

## Running the core in the browser

[Studio architecture](STUDIO_ARCHITECTURE.md) describes how the build combines the rendering core, editor modules and styles into one file. Visual and Source share the same Markdown or JSON draft for code cards. Diagram cards use JSON in Source and ignore layout overrides. At 600 CSS pixels and below, the mobile controls open over the preview. The gallery isolates thumbnail themes in shadow roots.

`npm run sandbox` bundles the core into a single HTML page (`web/sandbox/`, built by `scripts/build-sandbox.ts`). It exists to prove that the pipeline is a rendering core with two hosts, and to give authors a fast preview. The build shows exactly where the core still leans on Node:

| Node dependency                                              | In the browser build                                                                                                                                                                                                                  |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `fonts.ts` reads WOFF2 files from disk                       | A virtual module carries the same `@font-face` CSS, generated at build time                                                                                                                                                           |
| `highlight.ts` uses Shiki's full bundle and WASM             | `browser-highlight.ts` uses `createHighlighterCore` with the JavaScript regex engine and a fixed list of grammars and Shiki themes; the build fails if an example needs a missing grammar or a card theme needs a missing Shiki theme |
| `shiki`'s language and theme tables                          | Their dynamic imports are marked external so 200 grammars are not inlined                                                                                                                                                             |
| `node:path` in `content.ts`, `node:process` in `branding.ts` | Two-line shims; these imports should move out of the core in a later refactor                                                                                                                                                         |

In the page, the preview is the real card element, not a screenshot: `renderCard` produces the markup, the page installs the base and theme CSS, and the same `FIT_SCRIPT` string runs against the document. The card is scaled for display with a CSS transform, which is removed for the instant the fit loop measures so that `getBoundingClientRect` and `clientHeight` agree. Export uses `html-to-image` to rasterise the card element at 1x or 2x; it is handed the embedded font CSS directly so it does not scan cross-origin stylesheets. The page-level rules in `base.ts` (`body`, `@page`) are stripped before the card CSS joins a host page, which is a sign they belong in the document wrapper rather than the shared stylesheet.

The sandbox's own UI (toolbar, editor, controls) is styled from the same design system: the build inlines the package's `tokens.css` as an instant offline fallback and loads `https://design.manjunathhk.in/v2/tokens.css` after it to pick up `2.x` updates live, following the OS light/dark preference and honouring `data-theme` on `<html>`; card themes likewise fetch `/v2/tokens.json` on load with the npm tokens as fallback, and the font faces travel in the virtual font module. The page's CSS names its own roles (`--surface-2`, `--rule-strong`, …) and points each at a `--mk-*` token; the comment at the top of `web/sandbox/styles/base.css` lists the three roles that borrow the nearest token because the design system has none of their own. Aside from the CDN token files (which degrade silently to the inlined npm copy) and the same-origin `api/branding` call, the page loads no external assets; even the favicon (`web/sandbox/favicon.svg`) is inlined as a `data:` URI, because neither host can serve a second file (Pages publishes only this page, the server answers only `/` and `api/*`), and declaring it stops browsers asking for `/favicon.ico`.

A theme built in the sandbox's palette editor is expanded into the full variable contract with `color-mix` and can be copied out as a `src/themes/<name>.ts` module, so the path from experiment to committed theme is paste, rename, register.

## History: browser-only, on purpose

The History panel needs the same behaviour whether the page is opened as a file, viewed as a claude.ai artifact, or served by `server/`: source, format, layout and theme overrides, the custom palette if any, the branding fields as typed (not the resolved `Branding`, so a blank field stays blank on reopen), and the exported PNG. It gets that everywhere from one rule: **the server never stores, renders, or validates anything a visitor exported.**

An earlier version of this feature did have a server-side store (`server/store.ts`, one `<id>.json` and one `<id>.png` per card under `<dataDir>/cards/`) fronted by a JSON API. That made history shared across every visitor of a deployed instance — anyone who could reach the URL could list, open, and delete anyone else's cards, because the server had no concept of "whose" a card was and no auth to hang one off of. That's fine for a single person on their own machine, but wrong the moment the URL is reachable by more than one person, which a Docker deployment is built for. So the store was removed rather than gated behind an opt-in flag: an insecure-by-default toggle is the same bug with an extra step.

[`HistoryStore`](../web/sandbox/services/history.ts) wraps IndexedDB. Its `list`, `save`, `get` and `remove` methods operate on records keyed by random ID. `imageUrl` creates an object URL for the stored PNG blob. History persists across sessions in the same browser profile and origin. Users can delete individual entries or clear site data. [Drafts, templates and favourites](STUDIO_ARCHITECTURE.md#browser-storage-and-templates) use localStorage separately.

`openHistory` restores a saved card to the editor. Exporting the edited card creates a **new entry** and leaves the original intact.

## The Docker image

The image has two stages, and the split matters more than usual here: the **build** stage needs the full dependency tree (`shiki`, `@fontsource/*`, `esbuild`, `typescript`) to produce `out/sandbox.html` and compile the server, but the **runtime** stage needs neither those dependencies nor Playwright's browser — rendering happens in the visitor's browser, and the server stores nothing at all. So the runtime stage copies exactly two things out of the build stage, `out/sandbox.html` and `dist-server/`, into a fresh `node:26-slim`, with no `npm ci` and no `node_modules` at all, and no volume — there's nothing on the container that needs to survive a restart. `PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1` in the build stage stops Playwright's postinstall from downloading Chromium for an image that will never launch a browser.

`SANDBOX_HTML_PATH` and `PORT` are the two knobs `server/index.ts` reads from the environment. The `HEALTHCHECK` calls `/api/health` with Node's own `fetch` rather than installing `curl`, so the final image stays exactly as minimal as the two-file copy above implies. The runtime process uses the image's unprivileged `node` user. On SIGTERM (`docker stop`) or SIGINT, the server stops accepting new connections and drains active requests; after two seconds it closes remaining connections and exits, so container shutdown does not wait for Docker's ten-second kill timeout.

## Branding: one server default, read-only from the UI

`GET /api/branding` (`server/index.ts`) reads `CARD_*` env vars once, at server start, and hands the resolved `Branding` back to the client. That's the server's one shared default, and it's read-only by design: nothing the client does changes it.

Editing the Branding fields in the sandbox UI only ever writes to that browser's own `localStorage` (`scs:branding`). It's a personal override, invisible to every other visitor, and it disappears the moment that browser's storage is cleared. If you didn't set `CARD_*` env vars when the container was created, every visitor who wants their own branding has to fill in the form themselves; the server's default stays whatever it was (blank, if nothing was set) until the container is recreated with new env vars.

On the GitHub Pages copy (see the next section) there is no `api/branding` to ask: the request 404s, the fields start blank, and from then on the saved `localStorage` value is the only branding a visitor has.

A UI action cannot make its values "part of the environment": a process's env vars are fixed at the moment it starts, nothing outside can mutate them afterward, and even if something could, the change wouldn't survive a restart. The equivalent that _would_ work — a `POST /api/branding` that writes a `branding.json` to a volume, with `GET /api/branding` preferring that file over the env vars — was considered and deliberately not built. This server already has no authentication; adding a write path here would mean any visitor can silently overwrite the one default every other visitor sees, with no way to tell who changed it or revert it short of editing the volume by hand. That's a bigger step than the read-only default it would replace, so it's parked until someone actually wants shared, UI-editable branding defaults badly enough to also want the access-control question that comes with it. Note this is a different question from History's isolation, above — branding defaults are meant to be one shared, server-wide value; cards are not.

## Two hosts: GitHub Pages and the Docker server

The same `out/sandbox.html` is served two ways, and they differ only in what sits behind the page:

|                                                    | GitHub Pages (`social-card.apps.manjunathhk.in`) | Docker server (`server/`)                                                          |
| -------------------------------------------------- | ------------------------------------------------ | ---------------------------------------------------------------------------------- |
| Deployed by                                        | CI's `pages` job, on every push to `main`        | CI publishes the image and [deploys releases](DEPLOYMENT.md) to the configured VPS |
| `api/branding`                                     | None (404), so branding fields start blank       | `CARD_*` env vars fill any blank field                                             |
| `api/metrics`                                      | None                                             | Prometheus text format                                                             |
| Draft, history, templates, favourites and branding | That browser's storage                           | That browser's storage                                                             |

**Docker-hosted page response headers.** The server sends `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY` and `Content-Security-Policy: frame-ancestors 'none'` for `/`. JSON API responses also send `nosniff`. This is intentionally not a full script/style CSP; the sandbox uses inline scripts and styles.

**Branding persists per browser, per origin.** The sandbox writes the Branding fields to `localStorage` (`scs:branding`) on every render and reads them back on load, whichever host served the page. A visitor on Pages types their branding once. `localStorage` is scoped to the origin, though: the Pages domain and a Docker deployment don't share it, and neither do two browsers or a private window. Nothing syncs it. If moving between browsers becomes a nuisance, a branding export/import (a JSON download and upload) is the proportionate fix, not a server write path (see the previous section for why).

**The Pages copy is deliberately unmeasured.** `/api/metrics` counts requests that reach the Node process. Pages runs none of this repository's code, and every card is rendered in the visitor's browser, so there is nothing on Pages for Prometheus to scrape. Prometheus is pull-only, so it can't receive numbers from a browser either. Even on the Docker server the counters see page loads and API calls, not cards made. Pages usage is not tracked for now; that is a choice, not a gap to fill. If it's ever wanted:

- **Cloudflare's proxy doesn't work here.** Turning the Pages CNAME's orange cloud on would give request counts without touching the page, but it blocks GitHub's certificate, and Cloudflare's free certificate doesn't cover a name two levels deep (CONTRIBUTING.md, "One-time setup for publishing").
- **A client-side analytics beacon** (Cloudflare Web Analytics or similar) works, but it would add a third-party analytics beacon beyond the design-tokens CDN and the same-origin `api/branding` call (see [Running the core in the browser](#running-the-core-in-the-browser)). It would also be a privacy change for every visitor.
- **Pushing to Prometheus** from the browser needs an internet-facing collector (a Pushgateway or similar), which is a server again.

## Adding a theme

1. Create `src/themes/<name>.ts` exporting a `Theme`: `name`, `description`, `shikiTheme` (any Shiki bundled theme id; also import it in `web/sandbox/browser-highlight.ts`, or the sandbox build fails), `fonts` (the `@fontsource` WOFF2 files the theme's `--font-*` families need) and `css` defining every token in the contract under `.theme-<name>`. The sandbox's custom palette editor can draft the CSS for you.
2. Register it in the array in `src/themes/index.ts`. `THEME_NAMES` and validation pick it up automatically. Run `npm run schema` so `schema/card.schema.json` lists it; a test fails while the committed file is stale.
3. Add an example under `examples/` that sets `theme: <name>`, add it to `SAMPLES` in `scripts/samples.ts`, run `npm run samples`, and add the image to the README gallery.
4. Add the name to the theme table in the README.

If the theme needs a structural tweak (hide the dot, show the traffic lights, change a font weight), scope it under `.theme-<name>` in the same file. If it needs a different arrangement of panels, that is a layout.

## Adding a layout

1. Add the name to `LAYOUTS` in `src/schema.ts` and a `LAYOUT_RULES` entry: panel count range, lines per panel, the font range the fit loop may use, and a `tokens` table with the layout's sizes. Lower the font range as panels get narrower. Run `npm run schema` to regenerate `schema/card.schema.json`.
2. If the panels are arranged differently from a vertical stack, add a `.layout-<name> .panels` rule to `src/themes/base.ts` (flex or grid). Sizes come from the tokens; keep colours and numbers out.
3. Add an example, regenerate samples, and extend the layout table in the README.
4. Add the example to the list in `src/render/render.test.ts` so CI proves it renders and fits.

A layout that needs new markup (a caption row, an output pane) also touches `renderCard` in `template.ts`. Keep the markup generic and let the layout class decide visibility.

A body that is not code panels at all is a card kind, not a layout; see [Diagram cards](#diagram-cards-css-places-the-browser-routes) for how `kind: diagram` was added alongside them.

## Gotchas

- **`__name is not defined` in `page.evaluate`.** See the fit loop section. Do not pass TypeScript functions that contain inner functions to `page.evaluate` under tsx; use a string or hoist to a file that is only ever run compiled.
- **Executable doesn't exist at …/chromium_headless_shell-NNNN.** Playwright and the installed Chromium revision disagree. Either `npm run browser:install` or set `CARD_BROWSER_PATH`.
- **`.env` is read from the current directory**, not the project root. Pass `--env <file>` when running from elsewhere.
- **Two inputs with the same base name** (`caching.md` and `caching.json`) would write the same PNG. The CLI refuses; render them separately or use `--out`.
- **Notes reduce code space.** Three bullets under a panel cost roughly 110 px, which is about four lines of code at 20 px. The fit loop will shrink the code to compensate and fail if it cannot.
- **Highlight lines and underlines are validated against the normalised code** (CRLF converted, trailing whitespace removed). Line numbers count from the first line of the fence, not the file.
