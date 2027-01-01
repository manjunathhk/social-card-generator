import { ILLUSTRATION_LIMITS, type Illustration } from './schema.js';

/**
 * Explicit allowlist for `kind: "illustration"` SVG markup.
 *
 * This module runs in both Node (CLI) and the browser sandbox, so it uses a
 * self-contained tokenizer rather than a DOM parser. Disallowed elements,
 * attributes, or URLs throw a field-specific error instead of being silently
 * stripped, so authors know exactly what to fix.
 */

const ALLOWED_ELEMENTS = new Set([
  'g',
  'circle',
  'ellipse',
  'rect',
  'line',
  'polyline',
  'polygon',
  'path',
  'text',
  'tspan',
  'defs',
  'marker',
  'pattern',
  'clipPath',
  'linearGradient',
  'radialGradient',
  'stop',
  'title',
  'desc',
]);

const SHARED_ATTRS = new Set([
  'id',
  'class',
  'transform',
  'opacity',
  'fill',
  'fill-opacity',
  'fill-rule',
  'stroke',
  'stroke-width',
  'stroke-opacity',
  'stroke-linecap',
  'stroke-linejoin',
  'stroke-miterlimit',
  'stroke-dasharray',
  'stroke-dashoffset',
  'clip-path',
  'clip-rule',
  'marker-start',
  'marker-mid',
  'marker-end',
  'vector-effect',
  'paint-order',
  'display',
  'visibility',
  'role',
  'aria-label',
  'aria-hidden',
]);

const ELEMENT_ATTRS: Record<string, ReadonlySet<string>> = {
  g: SHARED_ATTRS,
  circle: new Set([...SHARED_ATTRS, 'cx', 'cy', 'r']),
  ellipse: new Set([...SHARED_ATTRS, 'cx', 'cy', 'rx', 'ry']),
  rect: new Set([...SHARED_ATTRS, 'x', 'y', 'width', 'height', 'rx', 'ry']),
  line: new Set([...SHARED_ATTRS, 'x1', 'y1', 'x2', 'y2']),
  polyline: new Set([...SHARED_ATTRS, 'points']),
  polygon: new Set([...SHARED_ATTRS, 'points']),
  path: new Set([...SHARED_ATTRS, 'd', 'pathLength']),
  text: new Set([
    ...SHARED_ATTRS,
    'x',
    'y',
    'dx',
    'dy',
    'rotate',
    'text-anchor',
    'dominant-baseline',
    'alignment-baseline',
    'font-family',
    'font-size',
    'font-weight',
    'font-style',
    'letter-spacing',
    'word-spacing',
    'text-decoration',
  ]),
  tspan: new Set([
    ...SHARED_ATTRS,
    'x',
    'y',
    'dx',
    'dy',
    'rotate',
    'text-anchor',
    'dominant-baseline',
    'alignment-baseline',
    'font-family',
    'font-size',
    'font-weight',
    'font-style',
    'letter-spacing',
    'word-spacing',
    'text-decoration',
  ]),
  defs: new Set(['id', 'class']),
  marker: new Set([
    'id',
    'class',
    'viewBox',
    'refX',
    'refY',
    'markerWidth',
    'markerHeight',
    'markerUnits',
    'orient',
    'preserveAspectRatio',
    'overflow',
  ]),
  pattern: new Set([
    'id',
    'class',
    'x',
    'y',
    'width',
    'height',
    'viewBox',
    'patternUnits',
    'patternContentUnits',
    'patternTransform',
    'preserveAspectRatio',
  ]),
  clipPath: new Set(['id', 'class', 'clipPathUnits', 'transform']),
  linearGradient: new Set([
    'id',
    'class',
    'x1',
    'y1',
    'x2',
    'y2',
    'gradientUnits',
    'gradientTransform',
    'spreadMethod',
  ]),
  radialGradient: new Set([
    'id',
    'class',
    'cx',
    'cy',
    'r',
    'fx',
    'fy',
    'fr',
    'gradientUnits',
    'gradientTransform',
    'spreadMethod',
  ]),
  stop: new Set(['id', 'class', 'offset', 'stop-color', 'stop-opacity']),
  title: new Set(['id']),
  desc: new Set(['id']),
};

const URL_REFERENCE_ATTRS = new Set(['fill', 'stroke', 'clip-path', 'marker-start', 'marker-mid', 'marker-end']);

const VIEWBOX_RE =
  /^\s*(-?\d+(?:\.\d+)?)(?:[\s,]+)(-?\d+(?:\.\d+)?)(?:[\s,]+)(\d+(?:\.\d+)?)(?:[\s,]+)(\d+(?:\.\d+)?)\s*$/;
const NAME_RE = /^[A-Za-z_:][A-Za-z0-9_.:-]*/;
const LOCAL_FRAGMENT_RE = /^#[A-Za-z_][A-Za-z0-9_.-]*$/;
const UNSAFE_SCHEME_RE = /\b(?:javascript|vbscript|data|https?|file|ftp)\s*:/i;

export function readIllustration(input: unknown): Illustration {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new Error('"illustration" must be an object with "viewBox" and "svg".');
  }
  const value = input as Record<string, unknown>;
  for (const key of Object.keys(value)) {
    if (key !== 'viewBox' && key !== 'svg') {
      throw new Error(`Unknown field illustration.${key}; expected "viewBox" and "svg".`);
    }
  }
  const viewBox = readViewBox(value.viewBox);
  const svg = readSvg(value.svg);
  return { viewBox, svg };
}

function readViewBox(input: unknown): string {
  if (typeof input !== 'string' || !input.trim()) {
    throw new Error('illustration.viewBox is required (e.g. "0 0 900 500").');
  }
  if (input.length > ILLUSTRATION_LIMITS.viewBox) {
    throw new Error(`illustration.viewBox must be at most ${ILLUSTRATION_LIMITS.viewBox} characters.`);
  }
  const match = VIEWBOX_RE.exec(input);
  if (!match) {
    throw new Error('illustration.viewBox must be four numbers: "minX minY width height".');
  }
  const width = Number(match[3]);
  const height = Number(match[4]);
  if (!(width > 0) || !(height > 0)) {
    throw new Error('illustration.viewBox width and height must be positive numbers.');
  }
  return `${match[1]} ${match[2]} ${match[3]} ${match[4]}`;
}

function readSvg(input: unknown): string {
  if (typeof input !== 'string' || !input.trim()) {
    throw new Error('illustration.svg is required.');
  }
  if (input.length > ILLUSTRATION_LIMITS.svg) {
    throw new Error(`illustration.svg must be at most ${ILLUSTRATION_LIMITS.svg} characters (got ${input.length}).`);
  }
  validateSvgMarkup(input);
  return input.trim();
}

function validateSvgMarkup(source: string) {
  const stack: string[] = [];
  let index = 0;
  let elementCount = 0;

  while (index < source.length) {
    const open = source.indexOf('<', index);
    if (open === -1) break;

    if (source.startsWith('<!--', open)) {
      const end = source.indexOf('-->', open + 4);
      if (end === -1) throw new Error('illustration.svg has an unclosed comment.');
      index = end + 3;
      continue;
    }

    if (source.startsWith('<?', open)) {
      throw new Error('illustration.svg must not contain processing instructions.');
    }

    if (source.startsWith('<!', open)) {
      throw new Error('illustration.svg must not contain DOCTYPE, CDATA, or declarations.');
    }

    if (source.startsWith('</', open)) {
      const after = source.slice(open + 2);
      const nameMatch = NAME_RE.exec(after);
      if (!nameMatch) throw new Error('illustration.svg has a malformed closing tag.');
      const tag = nameMatch[0];
      const closeBracket = source.indexOf('>', open + 2 + tag.length);
      if (closeBracket === -1) throw new Error(`illustration.svg closing tag </${tag}> is not closed.`);
      if (source.slice(open + 2 + tag.length, closeBracket).trim()) {
        throw new Error(`illustration.svg closing tag </${tag}> has unexpected content.`);
      }
      const expected = stack.pop();
      if (expected !== tag) {
        throw new Error(
          expected
            ? `illustration.svg has mismatched closing tag </${tag}> (expected </${expected}>).`
            : `illustration.svg has unexpected closing tag </${tag}>.`,
        );
      }
      index = closeBracket + 1;
      continue;
    }

    const after = source.slice(open + 1);
    const nameMatch = NAME_RE.exec(after);
    if (!nameMatch) throw new Error('illustration.svg has a malformed opening tag.');
    const tag = nameMatch[0];
    if (tag.toLowerCase() === 'svg') {
      throw new Error(
        'illustration.svg must contain inner SVG elements only (omit the outer <svg> tag; set dimensions in illustration.viewBox).',
      );
    }
    if (!ALLOWED_ELEMENTS.has(tag)) {
      throw new Error(`illustration.svg contains disallowed element "<${tag}>".`);
    }

    elementCount += 1;
    let cursor = open + 1 + tag.length;
    const allowedAttrs = ELEMENT_ATTRS[tag];
    let selfClosing = false;

    while (cursor < source.length) {
      cursor = skipWhitespace(source, cursor);
      if (cursor >= source.length) {
        throw new Error(`illustration.svg element <${tag}> is not closed.`);
      }
      if (source.startsWith('/>', cursor)) {
        selfClosing = true;
        cursor += 2;
        break;
      }
      if (source[cursor] === '>') {
        cursor += 1;
        break;
      }

      const attrMatch = NAME_RE.exec(source.slice(cursor));
      if (!attrMatch) {
        throw new Error(`illustration.svg element <${tag}> has a malformed attribute.`);
      }
      const attrName = attrMatch[0];
      cursor += attrName.length;
      cursor = skipWhitespace(source, cursor);

      if (source[cursor] !== '=') {
        throw new Error(`illustration.svg element <${tag}> attribute "${attrName}" must have a quoted value.`);
      }
      cursor += 1;
      cursor = skipWhitespace(source, cursor);

      const quote = source[cursor];
      if (quote !== '"' && quote !== "'") {
        throw new Error(`illustration.svg element <${tag}> attribute "${attrName}" must be quoted.`);
      }
      const endQuote = source.indexOf(quote, cursor + 1);
      if (endQuote === -1) {
        throw new Error(`illustration.svg element <${tag}> attribute "${attrName}" has an unclosed quote.`);
      }
      const attrValue = source.slice(cursor + 1, endQuote);
      cursor = endQuote + 1;

      validateAttribute(tag, attrName, attrValue, allowedAttrs);
    }

    if (!selfClosing) {
      stack.push(tag);
    }
    index = cursor;
  }

  if (stack.length) {
    throw new Error(`illustration.svg has unclosed element <${stack[stack.length - 1]}>.`);
  }
  if (elementCount === 0) {
    throw new Error('illustration.svg must contain at least one SVG element.');
  }
}

function validateAttribute(tag: string, name: string, value: string, allowedAttrs: ReadonlySet<string>) {
  if (/^on/i.test(name)) {
    throw new Error(`illustration.svg element <${tag}> has disallowed event handler attribute "${name}".`);
  }
  if (name === 'style') {
    throw new Error(
      `illustration.svg element <${tag}> has disallowed attribute "style"; use SVG attributes or classes.`,
    );
  }
  if (name === 'href' || name === 'xlink:href' || name.startsWith('xmlns')) {
    throw new Error(`illustration.svg element <${tag}> has disallowed attribute "${name}".`);
  }
  if (!allowedAttrs.has(name)) {
    throw new Error(`illustration.svg element <${tag}> has disallowed attribute "${name}".`);
  }

  const decoded = decodeEntities(value);
  if (UNSAFE_SCHEME_RE.test(decoded) || /(?:^|[\s("'])(\/\/)/.test(decoded)) {
    throw new Error(
      `illustration.svg element <${tag}> attribute "${name}" must not reference external or executable URLs.`,
    );
  }
  if (/\burl\s*\(/i.test(decoded)) {
    if (!URL_REFERENCE_ATTRS.has(name)) {
      throw new Error(`illustration.svg element <${tag}> attribute "${name}" must not use url().`);
    }
    for (const match of decoded.matchAll(/\burl\s*\(([^)]*)\)/gi)) {
      const ref = match[1].trim().replace(/^(['"])(.*)\1$/, '$2');
      if (!LOCAL_FRAGMENT_RE.test(ref)) {
        throw new Error(
          `illustration.svg element <${tag}> attribute "${name}" may only use local #id references in url() (got "${match[0]}").`,
        );
      }
    }
  }
}

function skipWhitespace(source: string, index: number): number {
  let cursor = index;
  while (cursor < source.length && /\s/.test(source[cursor])) cursor += 1;
  return cursor;
}

function decodeEntities(value: string): string {
  return value
    .replace(/&#x([0-9a-f]+);?/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);?/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)));
}
