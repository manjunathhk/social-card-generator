import { isImageDataUrl } from './avatar.js';
import type { Branding } from './branding.js';
import { fontFaceCss } from './fonts.js';
import { highlightPanel } from './highlight.js';
import { escapeHtml as e } from './html.js';
import {
  DIAGRAM_TOKENS,
  ILLUSTRATION_TOKENS,
  LAYOUT_RULES,
  type Card,
  type Diagram,
  type DiagramCard,
  type DiagramGroup,
  type DiagramNode,
  type IllustrationCard,
  type LayoutTokens,
  type Panel,
} from './schema.js';
import { baseCss, getTheme } from './themes/index.js';

/**
 * Builds one self-contained HTML document containing one or more cards.
 * A single card becomes a PNG; several cards become the pages of a PDF.
 * Only the fonts of the themes in use are embedded, and no external URL is
 * referenced, so the browser can render with the network blocked.
 */
export async function renderDocument(cards: Card[], branding: Branding): Promise<string> {
  const themes = [...new Set(cards.map((card) => card.theme))].map(getTheme);
  const [fonts, ...bodies] = await Promise.all([
    fontFaceCss(themes.flatMap((theme) => theme.fonts)),
    ...cards.map((card) => renderCard(card, branding)),
  ]);
  const title = cards.length === 1 ? cards[0].title : `${cards.length} cards`;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=1080">
<title>${e(title)}</title>
<style>
${fonts}
${baseCss}
${themes.map((theme) => theme.css).join('\n')}
</style>
</head>
<body>
${bodies.join('\n')}
</body>
</html>`;
}

export async function renderCard(card: Card, branding: Branding, theme = getTheme(card.theme)): Promise<string> {
  if (card.kind === 'diagram') return renderDiagramCard(card, branding);
  if (card.kind === 'illustration') return renderIllustrationCard(card, branding);
  const rule = LAYOUT_RULES[card.layout];
  const panels = await Promise.all(card.panels.map((panel) => renderPanel(panel, theme.shikiTheme)));
  const classes = ['card', `layout-${card.layout}`, `theme-${card.theme}`, `panels-${card.panels.length}`];
  const tokens = inlineTokens(rule.tokens(card.panels.length));

  return `<main class="${classes.join(' ')}" style="${tokens}" data-font-max="${rule.fontMax}" data-font-min="${rule.fontMin}">
${renderMasthead(card, branding)}
${renderIntro(card)}
<div class="panels">
${panels.join('\n')}
</div>
${renderInsight(card)}
${renderFooter(branding)}
</main>`;
}

function inlineTokens(tokens: LayoutTokens): string {
  return Object.entries(tokens)
    .map(([name, value]) => `${name}:${value}`)
    .join(';');
}

/**
 * A diagram card: the same chrome as a code card around a grid of nodes. The
 * grid is plain CSS; edges are drawn into the empty <svg> by DIAGRAM_SCRIPT
 * once the browser has measured the nodes, from the anchors in `data-edges`.
 */
function renderDiagramCard(card: DiagramCard, branding: Branding): string {
  const classes = ['card', 'kind-diagram', `theme-${card.theme}`];
  return `<main class="${classes.join(' ')}" style="${inlineTokens(DIAGRAM_TOKENS)}" data-kind="diagram">
${renderMasthead(card, branding)}
${renderIntro(card)}
${renderDiagram(card.diagram)}
${renderInsight(card)}
${renderFooter(branding)}
</main>`;
}

function renderIllustrationCard(card: IllustrationCard, branding: Branding): string {
  const classes = ['card', 'kind-illustration', `theme-${card.theme}`];
  return `<main class="${classes.join(' ')}" style="${inlineTokens(ILLUSTRATION_TOKENS)}" data-kind="illustration">
${renderMasthead(card, branding)}
${renderIntro(card)}
<section class="illustration">
  <svg class="illustration-svg" viewBox="${e(card.illustration.viewBox)}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${e(card.title)}">
    ${card.illustration.svg}
  </svg>
</section>
${renderInsight(card)}
${renderFooter(branding)}
</main>`;
}

function renderDiagram(diagram: Diagram): string {
  const tones = new Map(diagram.legend.map((entry) => [entry.id, entry]));
  const edges = diagram.edges.map((edge) => {
    const entry = tones.get(edge.type)!;
    return { ...edge, tone: entry.tone, dashed: entry.dashed };
  });
  const legend = diagram.legend.map(
    (entry) =>
      `<span class="dg-key tone-${entry.tone}${entry.dashed ? ' dashed' : ''}"><svg viewBox="0 0 34 8" aria-hidden="true"><line x1="1" y1="4" x2="33" y2="4"/></svg>${e(entry.label)}</span>`,
  );
  return `<section class="diagram">
<div class="dg-stage" style="grid-template-rows:repeat(${diagram.rows}, auto)" data-edges="${e(JSON.stringify(edges))}">
${diagram.groups.map(renderGroup).join('\n')}
${diagram.nodes.map(renderNode).join('\n')}
<svg class="dg-edges" aria-hidden="true"></svg>
</div>
<div class="dg-legend">${legend.join('')}</div>
</section>`;
}

const gridArea = (box: DiagramNode | DiagramGroup) =>
  `grid-column:${box.col} / span ${box.colSpan};grid-row:${box.row} / span ${box.rowSpan}`;

function renderNode(node: DiagramNode): string {
  const tone = node.tone ? ` tone-${node.tone}` : '';
  const eyebrow = node.eyebrow ? `<div class="dg-eyebrow">${e(node.eyebrow)}</div>` : '';
  const badge = node.badge ? `<span class="dg-badge">${e(node.badge)}</span>` : '';
  const lines = node.lines.length
    ? `<ul class="dg-lines${node.mono ? ' mono' : ''}">${node.lines.map((line) => `<li>${e(line)}</li>`).join('')}</ul>`
    : '';
  return `<div class="dg-node${tone}" data-node="${e(node.id)}" style="${gridArea(node)}">
  ${eyebrow}
  <div class="dg-title">${badge}<span>${e(node.title)}</span></div>
  ${lines}
</div>`;
}

function renderGroup(group: DiagramGroup): string {
  return `<div class="dg-group" style="${gridArea(group)}"><span>${e(group.label)}</span></div>`;
}

/** The running head carries the issue label and number; with neither there is no head. */
function renderMasthead(card: Card, branding: Branding): string {
  if (!card.issue && !branding.issueLabel) return '';
  const label = branding.issueLabel ? `<span class="issue-label">${e(branding.issueLabel)}</span>` : '';
  const separator = branding.issueLabel && card.issue ? '<span class="issue-sep">/</span>' : '';
  const number = card.issue ? `<span class="issue-no">${e(card.issue)}</span>` : '';
  return `<header class="masthead">
  <span class="issue">${label}${separator}${number}</span>
</header>`;
}

function renderIntro(card: Card): string {
  const tags = card.tags.map(e).join(' <span>/</span> ');
  const highlight = card.highlight ? `<span>${e(card.highlight)}</span>` : '';
  return `<section class="intro">
  ${card.tags.length ? `<div class="eyebrow">${tags}</div>` : ''}
  <h1>${e(card.title)}${highlight}</h1>
  <p class="subtitle">${e(card.subtitle)}</p>
</section>`;
}

async function renderPanel(panel: Panel, shikiTheme: Parameters<typeof highlightPanel>[1]): Promise<string> {
  const code = await highlightPanel(panel, shikiTheme);
  const verdictClass = panel.verdict ? ` verdict-${panel.verdict}` : '';
  const badge = panel.verdict ? `<span class="badge">${panel.verdict === 'good' ? '✓' : '✕'}</span>` : '';
  const notes = panel.notes.length
    ? `<ul class="panel-notes">${panel.notes.map((note) => `<li>${e(note)}</li>`).join('')}</ul>`
    : '';

  const weight = panel.code.split('\n').length + 3 + panel.notes.length;
  return `<section class="panel${verdictClass}" style="--weight:${weight}">
  <div class="panel-header">
    <span class="panel-title">${e(panel.label)}</span>
    <span class="panel-meta">${e(panel.language)}${badge}</span>
  </div>
  <div class="panel-code">${code}</div>
  ${notes}
</section>`;
}

function renderInsight(card: Card): string {
  if (!card.insight) return '<div class="spacer"></div>';
  return `<section class="insight">
  <div class="insight-label">Note</div>
  <p>${e(card.insight)}</p>
</section>`;
}

/** LinkedIn's "in" mark (Simple Icons, CC0), drawn in the current text colour. */
const LINKEDIN_LOGO =
  '<svg class="social-logo" viewBox="0 0 24 24" aria-label="LinkedIn" role="img"><path fill="currentColor" d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 01-2.063-2.065 2.064 2.064 0 112.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"/></svg>';

/** "https://www.linkedin.com/in/jane/", "linkedin.com/in/jane", "@jane" and "jane" all become "/jane". */
function linkedinHandle(value: string): string {
  const handle = value
    .replace(/^https?:\/\//i, '')
    .replace(/^(www\.)?linkedin\.com\//i, '')
    .replace(/^in\//i, '')
    .replace(/^[@/]+|\/+$/g, '');
  return `/${handle}`;
}

/** X's mark (Simple Icons, CC0), drawn in the current text colour. */
const X_LOGO =
  '<svg class="social-logo" viewBox="0 0 24 24" aria-label="X" role="img"><path fill="currentColor" d="M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z"/></svg>';

/** "https://x.com/jane", "twitter.com/jane", "@jane" and "jane" all become "@jane". */
function xHandle(value: string): string {
  const handle = value
    .replace(/^https?:\/\//i, '')
    .replace(/^(www\.)?(x|twitter)\.com\//i, '')
    .replace(/^[@/]+|\/+$/g, '');
  return `@${handle}`;
}

const CREDIT_URL = 'social-card.apps.manjunathhk.in';

/**
 * Author on the left. On the right, the series on its own line, then the
 * website and social handles on another, then the opt-in credit. Each line is
 * only drawn when it has something in it.
 */
function renderFooter(branding: Branding): string {
  const hasAvatar = Boolean(branding.author && branding.avatarUrl && isImageDataUrl(branding.avatarUrl));
  const author = branding.author
    ? hasAvatar
      ? `<div class="footer-author"><img class="author-avatar" src="${e(branding.avatarUrl)}" alt=""><strong class="author">${e(branding.author)}</strong></div>`
      : `<strong class="author">${e(branding.author)}</strong>`
    : '';
  const series = branding.series ? [`<span class="series-name">${e(branding.series)}</span>`] : [];
  const links = [
    branding.website ? `<span>${e(branding.website)}</span>` : '',
    branding.linkedin ? `<span class="social">${LINKEDIN_LOGO}${e(linkedinHandle(branding.linkedin))}</span>` : '',
    branding.twitter ? `<span class="social">${X_LOGO}${e(xHandle(branding.twitter))}</span>` : '',
  ].filter(Boolean);
  const credit = branding.credit ? [`<span class="credit">make yours: ${CREDIT_URL}</span>`] : [];
  const rows = [series, links, credit]
    .filter((row) => row.length)
    .map((row) => `<div class="footer-row">${row.join('')}</div>`);
  const lines = rows.length ? `<div class="footer-items">${rows.join('')}</div>` : '';
  const mark = branding.footerMark ? `<div class="footer-mark">${e(branding.footerMark)}<span>↗</span></div>` : '';
  return `<footer>
  ${author}
  <div class="footer-end">${lines}${mark}</div>
</footer>`;
}
