# Contributing

Thanks for taking a look. This is a small, focused tool; the bar for changes is "keeps the pipeline simple and the output deterministic".

## Setup

```sh
npm ci
npm run browser:install   # or export CARD_BROWSER_PATH=/path/to/chromium
```

## Start with an issue

Every change starts with a GitHub issue, opened from the Feature or Bug form. It needs a **Summary** and **Acceptance Criteria** (Given / When / Then preferred, free text accepted). A bot labels it `ready-for-dev` or `needs-refinement`; start work only on `ready-for-dev`.

The PR must say `Closes #<issue>`. The `Issue-first` check fails a PR with no linked issue, or one linked to an incomplete issue. The full process is in the account-level [CONTRIBUTING](https://github.com/manjunathhk/.github/blob/main/CONTRIBUTING.md).

## Before you open a pull request

```sh
npm run format
npm run check
npm test
npm run test:render
npm run samples           # if your change affects rendering
```

CI runs the same steps on Ubuntu with Node 26. If `npm run samples` changed any image in `sample/`, commit the new images; the gallery in the README is the visual regression record.

CI also runs a `version-check` job on every PR (see "Releasing" below) and the PR description is expected to follow `.github/pull_request_template.md`.

## Commit messages

No tooling parses these — write clear, conventional messages (`fix:`, `feat:`, `chore:`, ...) because they're what a human reads in `git log` and PR titles, not because anything derives a version from them.

## Releasing

There is no automated version _inference_ — nothing reads commit messages or diffs to decide the bump size or writes it for you. `version` in `package.json` and `CHANGELOG.md` stay hand-edited, by you, in the PR itself. (This project tried commit-driven auto-versioning once, via semantic-release; it mis-fired twice and got reverted — see the 2.1.0/2.1.1 entries in `CHANGELOG.md`. What follows is deliberately simpler: a human or agent decides the bump, CI only checks that one happened.)

1. Bump `version` in `package.json` yourself in the same PR (semver: patch for fixes, minor for features, major for breaking changes) whenever the change warrants a release.
2. Add a `CHANGELOG.md` entry for it.
3. CI's `version-check` job fails the PR if `package.json`'s version is unchanged from `main`. If the PR genuinely ships nothing release-worthy (docs, CI config, test-only changes), apply the `no-version-bump` label instead of bumping — don't bump just to satisfy the check.
4. Once the PR merges to `main`, the `publish` job in [`.github/workflows/ci.yml`](.github/workflows/ci.yml) always publishes `:latest` and `:<git-sha>`. It also publishes `:<version>` from `package.json` only if that tag does not already exist on Docker Hub. Version tags are immutable: a merge under `no-version-bump` updates only `:latest`/`:<git-sha>` when the version tag already exists. An inconclusive registry check fails publishing rather than risking an overwrite. The `npm` job in the same workflow publishes the package to npm when `package.json`'s version is not on npm yet, from a clean checkout, using npm trusted publishing (no token is stored, provenance attached), then creates the `vX.Y.Z` tag and a GitHub Release whose notes are that version's `## [X.Y.Z]` section of `CHANGELOG.md`. The job fails before publishing if that section is missing or empty. Never run `npm publish` by hand: `publishConfig.provenance` makes it fail outside CI, and a local `dist/` can hold files that are not in the repository.
5. Every push to `main` also redeploys the browser sandbox to GitHub Pages (the `pages` job), whether or not the version changed.

### One-time setup for publishing

These live outside the repository, so a fresh fork or a transferred repo needs them again. Each missing piece fails its job on `main`, not on the PR, except the Docker Hub secrets: without them the `publish` job skips pushing and stays green.

- **npm trusted publisher.** On npmjs.com, the package's Settings → Trusted publishing: publisher GitHub Actions, user `manjunathhk`, repository `social-card-generator`, workflow `ci.yml` (the file name only), environment empty. The entry must also be allowed to run `npm publish`. Without that permission the job reaches npm but fails with `E403 OIDC permission denied for this action`; with a wrong repository or workflow name it fails with `E404`.
- **GitHub Pages.** Repository Settings → Pages → Source: GitHub Actions. The custom domain `social-card.apps.manjunathhk.in` is set on that page too (no `CNAME` file, since the site deploys from Actions), with a Cloudflare CNAME to `manjunathhk.github.io` on DNS only: Cloudflare's proxy would block GitHub's certificate, and its free certificate does not cover a name two levels deep.
- **Docker Hub.** The `DOCKERHUB_USERNAME` and `DOCKERHUB_TOKEN` secrets; see README.md, "Publishing to Docker Hub".
- **VPS deployment.** Configure the [production environment and Traefik](docs/DEPLOYMENT.md). CI calls `deploy.yml` after creating a release and publishing its image. Use the manual workflow for retries.

## Conventions

- **TypeScript, strict, no unused symbols.** The config enforces it.
- **Prettier decides formatting.** Do not argue with it in review.
- **One statement per line.** Readability over cleverness; a reviewer should understand a module in a single pass.
- **Errors name the field.** Anything that rejects user input must say which field (`panels[1].underline`) and what was expected.
- **No network at render time.** Every asset is inlined. Tests assert there are no external URLs in the document.
- **Tests without a browser stay fast.** Parser, validation and template tests must not launch Chromium. Anything that needs Chromium goes in `src/render/`.

## Adding a theme or layout

The steps are documented in [docs/TECHNIQUES.md](docs/TECHNIQUES.md) under "Adding a theme" and "Adding a layout". Add an example card under `examples/`, a sample under `sample/`, a row in the README gallery, and a case in `src/render/render.test.ts`.

## Reporting a card that will not fit

Run with `--html`, open the HTML next to the PNG in a browser at 1080 px wide, and include it with the issue along with the source file. The overflow message names the panel; the HTML shows why.
