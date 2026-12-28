# Social Card Studio architecture

Studio uses a single editable document across Visual, Source and the phone and desktop layouts. The Markdown or JSON text is the source of truth. The preview, form fields and exported image are derived from it.

For a walkthrough, see the [Portal Navigation Guide](PORTAL_NAVIGATION_GUIDE.md). For the renderer and its browser-specific substitutions, see [Running the core in the browser](TECHNIQUES.md#running-the-core-in-the-browser).

## Build and deployment

Run `npm run sandbox` after changing branches or editing Studio. Open the newly built `out/sandbox.html`. Switching branches leaves previously generated HTML in place. The [hosted site](https://social-card.apps.manjunathhk.in/) follows `main`.

[build-sandbox.ts](../scripts/build-sandbox.ts) bundles [entry.ts](../web/sandbox/entry.ts) for the rendering core and [app.js](../web/sandbox/app.js) for the interface. It inserts both bundles and the ordered [stylesheets](../web/sandbox/styles) into [index.template.html](../web/sandbox/index.template.html). The output remains one HTML file, including the example cards, fonts and fallback design tokens.

## From an edit to a preview

1. [Visual](../web/sandbox/editor/visual-editor.js) builds fields from the document. [Source sync](../web/sandbox/editor/source-sync.ts) patches the relevant text ranges. Serializing the validated card would discard unknown metadata and normalize formatting. When a safe edit is unavailable, the editor directs the user to Source.
2. [The source editor](../web/sandbox/editor/source-editor.js) tracks undo and redo for both modes, with up to 50 undo entries. Folding front matter hides it in the editor while keeping the full document available for rendering and export.
3. [The application](../web/sandbox/app.js) saves the draft, parses the text, applies overrides, validates the card and updates the preview. A leading opening brace after optional whitespace or a byte order mark selects JSON. Other input follows the Markdown path.
4. [Export](../web/sandbox/services/export.ts) checks the current render before producing a PNG. The phone share action uses a 1× PNG. Unsupported file sharing falls back to a download. Cancelling the share dialog ends the action.

Diagram cards use JSON in Source. Visual directs authors to Source because the panel controls require a code card. Both the live preview and saved templates ignore layout overrides for diagrams and still apply theme overrides. The gallery offers Diagram alongside the layout filters, using the card’s `kind` to identify it. The shared [fit script](../src/fit-script.ts) routes the arrows after measuring the boxes in each preview.

## Responsive navigation

At **600 CSS pixels or less**, [mobile styles](../web/sandbox/styles/mobile.css) show a preview with five bottom actions. [Navigation](../web/sandbox/mobile/navigation.js) moves the existing controls into a dialog and restores them on dismissal. Crossing the breakpoint closes the dialog. This keeps edits in the same controls as the viewport changes.

[Gestures](../web/sandbox/mobile/gestures.ts) handles taps and pinch zoom. Content, Fit and 100% provide button alternatives. A panel can be dismissed by dragging its header down, pressing Escape or using Close. In Source focus mode, the rest of the interface becomes inert. Escape exits focus mode first.

## Browser storage and templates

| Data                                                                      | Location                                                                                        | Behaviour                                                                                                        |
| ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| [Draft](../web/sandbox/services/drafts.ts)                                | localStorage, `scs:source`                                                                      | A single working copy. Changes are also saved when the page hides. An unchanged tab skips the write.             |
| Preferences and branding                                                  | localStorage, including `scs:mode`, `scs:layout`, `scs:theme`, `scs:palette` and `scs:branding` | Stored separately from the source. New card selects Visual and retains a custom theme if active.                 |
| [Personal templates and favourites](../web/sandbox/services/templates.ts) | localStorage, `scs:templates:v1`                                                                | Named copies include source and styling. Branding stays separate.                                                |
| [Export history](../web/sandbox/services/history.ts)                      | IndexedDB, `social-card-sandbox` database, `cards` store                                        | Each saved export has its own editable snapshot and PNG. Reopening it and exporting again creates another entry. |

The [gallery](../web/sandbox/gallery.ts) searches bundled and personal templates. It renders thumbnails as they come into view. Each thumbnail gets a shadow root so its theme styles stay isolated from the current preview and neighbouring cards.

Storage belongs to the browser profile and origin. A local file, GitHub Pages and a self-hosted deployment can have separate data. Clearing site data removes local copies. See [hosting and branding](TECHNIQUES.md#two-hosts-github-pages-and-the-docker-server) for server defaults.

## Design history

The original goal was to reach editing on a phone without scrolling through settings. Two later decisions changed the initial screen and editing mode.

| Issue                                                                   | Decision                                                                                                                                                  |
| ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [#112](https://github.com/manjunathhk/social-card-generator/issues/112) | Compact navigation and collapsed settings made room for source editing. Import and Focus made file-based work easier on phones.                           |
| [#113](https://github.com/manjunathhk/social-card-generator/issues/113) | The preview became the first phone screen. Help and Settings replaced the single menu. Content, Layout, Style, History and Export moved to the bottom.    |
| [#114](https://github.com/manjunathhk/social-card-generator/issues/114) | Live editing, gestures, zoom and undo let users inspect and revise a card without leaving the workspace.                                                  |
| [#115](https://github.com/manjunathhk/social-card-generator/issues/115) | New cards open in Visual. **Content → Source** retains direct Markdown and JSON editing. This supersedes the initial source visibility requested in #112. |
| [#116](https://github.com/manjunathhk/social-card-generator/issues/116) | Editor, mobile, storage and style modules replaced the inline implementation while retaining single-file deployment.                                      |
| [#117](https://github.com/manjunathhk/social-card-generator/issues/117) | A searchable gallery with favourites and reusable personal templates replaced the examples dropdown.                                                      |

## Regression checks

Run `npm run test:render` for the [sandbox browser tests](../src/render/sandbox.test.ts) and renderer tests. For a quick manual check, open the rebuilt page at 390 × 844, change the title in **Content → Visual**, verify it in **Source**, then close the panel. Resize from 600 to 601 CSS pixels and check that the bottom actions disappear and the edit survives. At desktop width, verify the split view. Reload to check draft recovery, then export and reopen the card from History.
