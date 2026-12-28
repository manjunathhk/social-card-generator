# Architecture

## System architecture

The CLI runs Chromium through Playwright, while Studio runs the shared rendering code in the visitor's browser on either host.

```mermaid
flowchart TB
  subgraph Node
    CLI["src/cli.ts"] --> R["src/renderer.ts"]
    R -->|Playwright| C[Chromium]
    C --> PNG[PNG]
    C --> PDF[PDF]
  end
  subgraph Core["Shared core"]
    V["src/validate.ts"]
    T["src/template.ts"]
    F["src/fit-script.ts"]
  end
  CLI --> V
  CLI --> T
  C -->|FIT_SCRIPT| F
  Pages[GitHub Pages] -->|index.html| Browser
  Docker["Docker · server/index.ts"] -->|GET /| Browser
  subgraph Browser["Browser · out/sandbox.html"]
    App["web/sandbox/app.js"] --> API["window.SocialCard"]
    App -->|HistoryStore| DB[IndexedDB]
    API -->|toBlob| Image[PNG]
  end
  API --> V
  API --> T
  API --> F
```

## Core data model

The core uses functions over plain data, modules carry the `<<module>>` stereotype, and only the classes in `server/metrics.ts` are actual classes.

```mermaid
classDiagram
  class Card {
    <<union>>
  }
  Card ..> CodeCard : code
  Card ..> DiagramCard : diagram
  CardBase <|-- CodeCard
  CardBase <|-- DiagramCard
  class CardBase {
    title
    subtitle
    tags
    theme
    insight
  }
  CodeCard *-- Panel : panels
  Panel --> Verdict : verdict
  class Panel {
    label
    language
    code
    highlightLines
    underline
    notes
  }
  CodeCard --> Layout : layout
  Layout --> LayoutRule : LAYOUT_RULES
  class LayoutRule {
    minPanels
    maxPanels
    fontMax
    fontMin
    maxLines(panelCount)
    tokens(panelCount)
  }
  DiagramCard *-- Diagram : diagram
  class Diagram {
    nodes
    groups
    edges
    legend
    rows
  }
  CardBase ..> Theme : getTheme
  Theme *-- FontFile : fonts
  Theme *-- FontStylesheet : fonts
  class Theme {
    name
    shikiTheme
    css
  }
  class FontFile {
    family
    weight
    file
  }
  class FontStylesheet {
    stylesheet
    families
  }
  class Branding {
    author
    website
    series
    footerMark
    issueLabel
    linkedin
    twitter
    credit
  }
  class FitResult {
    ok
    fontSize
    reason
  }
  class template {
    <<module>>
    renderDocument()
  }
  template ..> Card
  template ..> Branding
  class renderer {
    <<module>>
    layoutDocument()
  }
  renderer ..> FitResult
```

## Pipeline modules

These are the function exports used to parse source, build HTML and capture output under `src/`.

```mermaid
classDiagram
  class cli {
    <<module>>
    main()
  }
  class content {
    <<module>>
    formatFromPath()
    parseContent()
  }
  class markdown {
    <<module>>
    parseMarkdown()
    parseHighlightSpec()
  }
  class validate {
    <<module>>
    validateCard()
  }
  class branding {
    <<module>>
    loadBranding()
    brandingFromEnv()
  }
  class template {
    <<module>>
    renderDocument()
    renderCard()
  }
  class highlight {
    <<module>>
    highlightPanel()
    underlineDecorations()
  }
  class fonts {
    <<module>>
    fontFaceCss()
  }
  class themes {
    <<module>>
    getTheme()
    setDesignTokenThemes()
    refreshDesignTokenThemes()
    buildDesignTokenThemes()
    fetchDesignTokenThemes()
    isDesignTokenSet()
  }
  class renderer {
    <<module>>
    withBrowser()
    openPage()
    layoutDocument()
    capturePng()
    capturePdf()
  }
  cli --> content
  content --> markdown
  content --> validate
  cli --> branding
  cli --> template
  template --> highlight
  template --> fonts
  template --> themes
  cli --> renderer
```

## Server and sandbox objects

The HTTP listener records request metrics while Studio keeps each export and its editable source in the browser's IndexedDB.

```mermaid
classDiagram
  class server["server/index.ts"] {
    <<module>>
    createRequestListener()
  }
  class metrics["server/metrics.ts"] {
    <<module>>
    recordRequest()
    renderMetrics()
  }
  server --> metrics : finish and /api/metrics
  metrics --> Counter
  metrics --> Histogram
  metrics --> Gauge
  class Counter {
    inc()
    render()
  }
  class Histogram {
    observe()
    render()
  }
  class Gauge {
    render()
  }
  class app["web/sandbox/app.js"] {
    <<module>>
    render()
    openHistory()
    refreshHistory()
  }
  app ..> server : /api/branding
  app --> SocialCard
  class SocialCard["window.SocialCard"] {
    parseMarkdown()
    validateCard()
    renderCard()
    FIT_SCRIPT
    toBlob()
  }
  app --> HistoryStore
  class HistoryStore {
    list()
    save(meta, blob)
    get(id)
    remove(id)
    imageUrl(record)
  }
  HistoryStore --> ExportRecord : cards
  class ExportRecord {
    id
    createdAt
    blob
    _objectUrl
  }
  note for ExportRecord "save also stores title, format, source, layout, theme, customPalette, branding, scale, width and height"
```

## CLI render with PNGs and `--pdf`

The CLI fits each card separately for PNG output and checks the combined document again before writing a carousel.

```mermaid
sequenceDiagram
  participant CLI as src/cli.ts
  participant Content as src/content.ts
  participant Themes as src/themes/index.ts
  participant Template as src/template.ts
  participant Renderer as src/renderer.ts
  participant Page as Chromium
  CLI->>CLI: loadBranding
  par loadCards
    CLI->>Content: parseContent
    Content-->>CLI: Card
  and refresh themes
    CLI->>Themes: refreshDesignTokenThemes
  end
  CLI->>Renderer: withBrowser, openPage
  Renderer->>Page: newPage
  loop Each input
    CLI->>Template: renderDocument([card], branding)
    Template-->>CLI: HTML
    CLI->>Renderer: layoutDocument
    Renderer->>Page: setContent, document.fonts.ready, FIT_SCRIPT
    Renderer-->>CLI: FitResult[]
    break fit failed
      CLI->>CLI: throw Error
    end
    CLI->>Renderer: capturePng
    Renderer->>Page: screenshot
    Renderer-->>CLI: PNG
    CLI->>CLI: writeFile
  end
  opt --pdf
    CLI->>Template: renderDocument(cards, branding)
    Template-->>CLI: HTML
    CLI->>Renderer: layoutDocument
    Renderer->>Page: setContent, document.fonts.ready, FIT_SCRIPT
    Renderer-->>CLI: FitResult[]
    break any fit failed
      CLI->>CLI: throw Error
    end
    CLI->>Renderer: capturePdf
    Renderer->>Page: emulateMedia, pdf
    Renderer-->>CLI: PDF
    CLI->>CLI: writeFile
  end
```

## Studio edit, preview and export

A source edit invalidates the preview immediately, and only the latest fitting render enables PNG export.

```mermaid
sequenceDiagram
  actor Author
  participant App as web/sandbox/app.js
  participant SC as window.SocialCard
  participant Export as services/export.ts
  participant History as HistoryStore
  Author->>App: input
  App->>App: schedule, allowExport(false)
  App->>App: render, loadRaw
  App->>SC: validateCard
  App->>SC: renderCard
  SC-->>App: HTML
  alt renderToken changed
    App->>App: return
  else current render
    App->>App: host.innerHTML, FIT_SCRIPT
    App->>App: allowExport(fit.ok)
    opt Fits
      Author->>Export: exportPng
      Export->>SC: toBlob
      SC-->>Export: PNG
      opt browser download
        Export->>History: save(meta, blob)
        Export-->>Author: PNG
      end
    end
  end
```

## Sandbox preview states

A new edit supersedes earlier render tokens, and finishing an export cannot enable an invalid preview.

```mermaid
stateDiagram-v2
  [*] --> Rendering
  Rendering --> Invalid : renderError
  Rendering --> Overflow : fit.ok is false
  Rendering --> Fits : fit.ok is true
  Fits --> Pending : schedule
  Invalid --> Pending : schedule
  Overflow --> Pending : schedule
  Rendering --> Pending : schedule
  Pending --> Rendering : render
  Fits --> Rendering : render
  Invalid --> Rendering : render
  Overflow --> Rendering : render
  note right of Pending
    allowExport(false)
  end note
  note right of Fits
    allowExport(true)
  end note
```

## Fit loop

For each card, `src/fit-script.ts` checks code or diagram geometry before checking the footer.

```mermaid
flowchart TD
  K{"dataset.kind is diagram?"} -->|yes| D["routeDiagram(card)"]
  D -->|reason| Fail["ok = false"]
  D -->|no reason| Footer["cardReason(card)"]
  K -->|no| Start["Set next pre to fontMax"]
  Start --> Fits{"fits(pre, box)?"}
  Fits -->|no| Min{"fontSize - STEP >= fontMin?"}
  Min -->|yes| Shrink["Subtract STEP"] --> Fits
  Min -->|no| Keep["size = Math.min(size, fontSize)"]
  Fits -->|yes| Keep
  Keep --> More{"More pre.shiki elements?"}
  More -->|yes| Start
  More -->|no| Apply["Apply size to every pre"]
  Apply --> Check{"overflowing?"}
  Check -->|yes| Fail
  Check -->|no| Footer
  Footer -->|reason| Fail
  Footer -->|no reason| Pass["ok = true"]
```

## Build, CI and deployment

The jobs in `.github/workflows/ci.yml` check pull requests and publish from `main` using the dependencies shown here.

```mermaid
flowchart TD
  PR[pull_request] --> version-check
  PR --> actionlint
  PR --> verify
  PR --> docker
  Main[main] --> actionlint
  Main --> verify
  Main --> docker
  verify -->|needs| npm
  verify -->|needs| pages
  verify -->|needs| publish
  docker -->|needs| publish
  npm -->|npm publish| Registry[npm registry]
  npm -->|gh release create| Release[GitHub Release]
  pages -->|npm run sandbox| Site["_site/index.html"] --> Pages[GitHub Pages]
  publish --> Hub[Docker Hub]
  npm -->|new release| deploy
  publish -->|image published| deploy
  deploy --> VPS[Production VPS]
  docker --> Build
  publish --> Build
  subgraph Dockerfile
    Build["build · npm run sandbox + npm run build:server"]
    Build -->|out/sandbox.html and dist-server| Runtime[runtime]
  end
```
