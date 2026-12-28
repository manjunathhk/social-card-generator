# Portal Navigation Guide

Open [Social Card Studio](https://social-card.apps.manjunathhk.in/) to turn a code snippet or diagram into a PNG. No account or installation is required. For a code card, follow the Angular example. For a flow of boxes and arrows, skip to [Edit a diagram](#edit-a-diagram). You can follow the same steps with your own Markdown or JSON file.

## Find your way around

**On a phone**, the card takes centre stage. Tap the card or **Content** to edit it. Use **Layout** to arrange code panels and **Style** to change the card theme. **History** reopens past exports. **Export** saves or shares the current card. The question mark opens **Help**, and the gear opens **Settings**.

| First visit                                                                     | After applying a template                                                                |
| ------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| ![Starter card with five tools along the bottom](images/guide/mobile/start.png) | ![Angular card with Fit, full-screen and zoom controls](images/guide/mobile/preview.png) |

Drag a panel's header down, select **Close** or press **Esc** to return to the preview. Pinch to zoom or use **100%** for a closer look. Select **Fit** to see the whole card again. The four-corner icon opens the full-screen preview.

**On a desktop**, edit on the left and watch the preview on the right. The first visit starts with a sample title and code. Returning to the same browser can restore your last draft.

![Desktop starter card with Visual fields beside the preview](images/guide/desktop/start.png)

## Choose a starting point

1. Open **Templates** on desktop or **Content → Templates** on mobile.
2. Search for `Angular`, a tag or a programming language. You can also filter by layout.
3. Select a thumbnail to inspect the card, then **Use template**. If asked to replace your draft, confirm only when you're ready to lose those edits.

Select the star to bookmark a template under **Favourites**. To reuse your own work, choose **Save current**, give it a name and find it under **My templates**. This saves the source and styling. Branding stays separate.

![Desktop gallery with search, layout filter and template thumbnails](images/guide/desktop/gallery.png)

[See the phone gallery](images/guide/mobile/gallery.png)

**Already have a file?** Drop a `.md` or `.json` file onto the desktop Source editor. On a phone, open **Content → Source → Import**.

## Edit a code card

Open **Content** on a phone. In **Visual**, change the **Title** and watch the preview update. Scroll to **Code panels** to edit code, language and labels. Choose **+ Panel** to add an example, or **Earlier** and **Later** to reorder panels. Use the curved arrows to undo and redo edits.

| Visual                                                                                | Source                                                                                      |
| ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| ![Phone title, subtitle and tags beneath the preview](images/guide/mobile/visual.png) | ![The same card in Markdown with Import and Focus controls](images/guide/mobile/source.png) |

Switch to **Source** to see the same title in Markdown or JSON. On a phone, **Focus** gives the text editor more room. Select **Done** or press **Esc** to leave focus mode. If Visual can't edit a field, follow the message in Source to correct it.

Compare the desktop [Visual editor](images/guide/desktop/visual.png) and [Source editor](images/guide/desktop/source.png) for the same card.

## Edit a diagram

Diagrams use JSON. Start with a diagram template because **New card** opens a Markdown code example. If you want to keep your current draft, save it with **Templates → Save current** first.

1. Open **Templates** on desktop or **Content → Templates** on a phone. In the **Layouts** menu beside the search box, choose **Diagram**.
2. Choose **Run CI checks in parallel.** and select **Use template**. The top box shows the build. Follow the arrows to the three checks, then down to the release gate. The legend below the boxes explains each arrow colour.
3. Open **Source** on desktop or **Content → Source** on a phone. Find `"title": "Unit tests"` and replace just `Unit tests` with `Component tests`. Keep the quotation marks and comma. The first box in the row of three changes as you type.
4. Check for **Fits**, then [export the card](#export-and-reopen-a-card). To change the colours, use **Theme** on desktop or **Style** on a phone. **Layout** only arranges code panels, so it has no effect on a diagram.

![Desktop gallery filtered to the five diagram templates, including the CI example](images/guide/desktop/diagrams.png)

![Desktop Source editor with Component tests selected and the updated box in the preview](images/guide/desktop/diagram-card.png)

| Phone gallery                                                                             | Phone editor                                                                                                   |
| ----------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| ![Diagram filter showing the five templates on a phone](images/guide/mobile/diagrams.png) | ![Component tests highlighted in Source below the updated phone preview](images/guide/mobile/diagram-card.png) |

For another starting point, search for `State machine` to show how an order changes or `Decision tree` to show when to retry a request. See [Diagram cards](../README.md#diagram-cards) for the full JSON format.

## Choose the layout, colours and branding

- **Layout** offers Stack, Columns and Grid for code cards. **Style** offers Light, Dark and Custom. On desktop, use the Layout and Theme controls above the editor. Choose **Use card setting** to follow the source again.
- **Branding** adds optional footer details such as your name and website. Open **Settings → Branding** on mobile or expand [Branding below the desktop editor](images/guide/desktop/branding.png).
- To change Studio's appearance without changing the exported image, use **App appearance** in Settings or the desktop header's theme switch.

| Layout                                            | Style                                           | Settings → Branding                                         |
| ------------------------------------------------- | ----------------------------------------------- | ----------------------------------------------------------- |
| ![Layout choices](images/guide/mobile/layout.png) | ![Theme choices](images/guide/mobile/style.png) | ![Optional footer fields](images/guide/mobile/branding.png) |

## Export and reopen a card

Check for **Fits** below the preview. If export is disabled, open **Details** and resolve errors or shorten overflowing content. Use **Export** on mobile or the [buttons under the desktop preview](images/guide/desktop/export.png).

- **PNG 1080 × 1350** saves a standard image. **Export PNG 2160 × 2700** doubles both dimensions.
- **Share PNG** opens the device's share menu where supported. If the option is missing, download a PNG and share the file from your device.

Open **History** on mobile or scroll to [History on desktop](images/guide/desktop/history.png). Select a thumbnail to reopen its editable card. Exporting again adds a separate entry.

| Export                                                                                      | History                                                             |
| ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| ![Phone download options on a browser without file sharing](images/guide/mobile/export.png) | ![Saved thumbnail ready to reopen](images/guide/mobile/history.png) |

## Start another card

Choose **New card** on desktop or **Content → New card** on mobile to return to the [starter card](images/guide/desktop/start.png) in Visual mode. Confirm if prompted to discard edits. Previous exports remain in History.

**Keep a copy of important work.** The draft, personal templates, favourites, branding and history stay in this browser for this site across ordinary sessions. Clearing site data removes them. To edit on another device, keep a separate copy of the Markdown or JSON from Source.
