interface JsonRange {
  start: number;
  end: number;
  fields: Map<string, JsonRange>;
  items: JsonRange[];
}
const SC = window.SocialCard;
export function detectFormat(text: string) {
  return /^\uFEFF?\s*\{/.test(text) ? 'json' : 'markdown';
}
export function loadRaw(text: string, format: 'json' | 'markdown', warnings: string[]): Record<string, unknown> {
  return format === 'json' ? JSON.parse(text.replace(/^﻿/, '')) : SC.parseMarkdown(text, warnings);
}
// Visual edits operate on source ranges. Never serialize the validated card:
// validation normalizes values and drops fields owned by other tools.
export function visualDocument(text: string) {
  const format = detectFormat(text);
  const raw = loadRaw(text, format, []);
  if (raw.kind === 'diagram') throw Error('Edit diagram cards in Source using JSON.');
  if (!Array.isArray(raw.panels) || raw.panels.some((p) => !p || typeof p !== 'object' || Array.isArray(p))) {
    throw Error('Use Source to supply a panels array.');
  }
  if (raw.tags != null && (!Array.isArray(raw.tags) || raw.tags.some((t) => typeof t !== 'string'))) {
    throw Error('Use Source to correct the tags array.');
  }
  const replace = (start: number, end: number, value: string) => text.slice(0, start) + value + text.slice(end);
  function manual(): never {
    throw Error('This field uses advanced syntax. Edit it in Source to keep its formatting.');
  }
  if (format === 'json') {
    // JSON.parse above checks syntax. Index tokens to preserve whitespace, unknown
    // keys and even integers that would lose precision on a stringify round trip.
    const tokens = Array.from(text.matchAll(/"(?:\\.|[^"\\])*"|[{}\[\],:]|[^\s{}\[\],:"]+/g));
    let i = 0;
    function read(): JsonRange {
      const token = tokens[i++],
        start = token.index,
        fields = new Map<string, JsonRange>(),
        items: JsonRange[] = [];
      if (token[0] === '{' || token[0] === '[') {
        while (!['}', ']'].includes(tokens[i][0])) {
          if (token[0] === '{') {
            const key = JSON.parse(tokens[i++][0]);
            if (fields.has(key)) manual();
            i++;
            fields.set(key, read());
          } else items.push(read());
          if (tokens[i][0] === ',') i++;
        }
        i++;
      }
      return { start, end: tokens[i - 1].index + tokens[i - 1][0].length, fields, items };
    }
    const root = read(),
      panels = root.fields.get('panels')!;
    return {
      raw,
      format,
      field(key: string, value: string | string[], index?: number | null) {
        const owner = index == null ? root : panels.items[index];
        const node = owner.fields.get(key),
          data = JSON.stringify(value);
        return node
          ? replace(node.start, node.end, data)
          : replace(
              owner.start + 1,
              owner.start + 1,
              JSON.stringify(key) + ': ' + data + (owner.fields.size ? ',' : ''),
            );
      },
      order(indices: number[]) {
        const blocks = indices.map((n) =>
          n === -1 ? JSON.stringify(newPanel()) : text.slice(panels.items[n].start, panels.items[n].end),
        );
        return replace(panels.start, panels.end, '[\n    ' + blocks.join(',\n    ') + '\n  ]');
      },
    };
  }
  const front = text.match(/^---\n([\s\S]*?)\n---(?:\n|$)/);
  if (!front) manual();
  const lines = text.split('\n');
  const originalLines = lines;
  const base = front[0].split('\n').length - 1;
  const blocks: { start: number; open: number; end: number }[] = [];
  let heading = null;
  for (let i = base; i < lines.length; i++) {
    if (/^##\s/.test(lines[i])) heading = i;
    if (!lines[i].startsWith('```')) continue;
    let end = i + 1;
    while (end < lines.length && !/^```\s*$/.test(lines[end])) end++;
    if (end === lines.length) manual();
    blocks.push({ start: heading ?? i, open: i, end });
    heading = null;
    i = end;
  }
  if (blocks.length !== raw.panels.length) manual();
  return {
    raw,
    format,
    field(key: string, value: string | string[], index?: number | null) {
      const lines = originalLines.slice();
      if (index == null) {
        const line = lines.findIndex((l, n) => n > 0 && n < base - 1 && l.startsWith(key + ':'));
        if (line < 0) {
          if (Object.hasOwn(raw, key)) manual();
          lines.splice(base - 1, 0, key + ': ' + JSON.stringify(value));
        } else {
          let next = line + 1;
          while (next < base - 1 && /^\s+\S/.test(lines[next])) {
            if (lines[next].includes('#')) manual();
            next++;
          }
          const old = lines[line].slice(key.length + 1);
          const comment = old.match(/(?:^\s*"(?:\\.|[^"\\])*"|^\s*'(?:''|[^'])*'|^[^#]*?)(\s+#.*)$/)?.[1] || '';
          if (/\s#/.test(old) && !comment && !/^\s*".*"\s*$/.test(old)) manual();
          lines.splice(line, next - line, key + ': ' + JSON.stringify(value) + comment);
        }
      } else {
        if (typeof value !== 'string') manual();
        const { start, open, end } = blocks[index];
        if (key === 'code') {
          if (/^```\s*$/m.test(value)) throw Error('Use Source for nested code fences.');
          lines.splice(open + 1, end - open - 1, value);
        } else if (key === 'language') {
          lines[open] = lines[open].replace(/^```[^\s{]+/, '```' + value);
        } else {
          const badge = start === open ? '' : lines[start].match(/^##\s+((?:✅|✔️?|❌|✖|✗)\s*)/)?.[1] || '';
          const label = value.trim() || (badge ? 'Panel' : '');
          lines.splice(start, open - start, ...(label ? ['## ' + badge + label] : []));
        }
      }
      return lines.join('\n');
    },
    order(indices: number[]) {
      const prefix = lines.slice(0, blocks[0].start).join('\n');
      return (
        prefix +
        '\n' +
        indices
          .map((n) =>
            n === -1
              ? '## Example\n```typescript\nconst example = true;\n```'
              : lines
                  .slice(blocks[n].start, blocks[n + 1]?.start ?? lines.length)
                  .join('\n')
                  .trimEnd(),
          )
          .join('\n\n') +
        '\n'
      );
    },
  };
}
const newPanel = () => ({ label: 'Example', language: 'typescript', code: 'const example = true;' });
