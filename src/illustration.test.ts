import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { parseContent } from './content.js';
import { readIllustration } from './illustration.js';
import { renderDocument } from './template.js';
import { validateCard } from './validate.js';

const baseCard = {
  kind: 'illustration',
  title: 'SQL joins',
  subtitle: 'Combine rows from multiple tables.',
  illustration: {
    viewBox: '0 0 900 500',
    svg: '<circle cx="350" cy="250" r="180" fill="var(--panel)" stroke="var(--accent)" stroke-width="4" />',
  },
};

const emptyBranding = {
  author: 'Test Author',
  avatarUrl: '',
  series: '',
  website: '',
  linkedin: '',
  twitter: '',
  footerMark: '',
  issueLabel: '',
  credit: false,
};

test('accepts a valid illustration card', () => {
  const card = validateCard(baseCard);
  assert.equal(card.kind, 'illustration');
  assert.equal(card.illustration.viewBox, '0 0 900 500');
  assert.match(card.illustration.svg, /<circle /);
});

test('accepts all four reference illustration examples', async () => {
  for (const name of ['git-rebase.json', 'rate-limiting.json', 'sql-joins.json', 'webhooks.json']) {
    const raw = await readFile(new URL(`../examples/${name}`, import.meta.url), 'utf8');
    const card = parseContent(raw, 'json');
    assert.equal(card.kind, 'illustration', name);
    const html = await renderDocument([card], emptyBranding);
    assert.match(html, /class="card kind-illustration/, name);
    assert.match(html, /preserveAspectRatio="xMidYMid meet"/, name);
    assert.doesNotMatch(html, /https?:\/\//i, `${name} must not contain external URLs`);
  }
});

test('rejects illustration cards in Markdown format', () => {
  const md = `---
kind: illustration
title: Nope
subtitle: JSON only
---
`;
  assert.throws(() => parseContent(md, 'markdown'), /JSON only/);
});

test('rejects mixing code or diagram fields onto an illustration card', () => {
  assert.throws(() => validateCard({ ...baseCard, layout: 'stack' }), /"layout"/);
  assert.throws(() => validateCard({ ...baseCard, panels: [] }), /"panels"/);
  assert.throws(() => validateCard({ ...baseCard, diagram: {} }), /"diagram"/);
  assert.throws(
    () =>
      validateCard({
        title: 'Code',
        subtitle: 'With illustration',
        panels: [{ language: 'js', code: 'const x = 1;' }],
        illustration: baseCard.illustration,
      }),
    /"illustration" needs "kind": "illustration"/,
  );
});

test('validates viewBox format and positivity', () => {
  assert.throws(() => readIllustration({ viewBox: '', svg: '<circle cx="1" cy="1" r="1"/>' }), /viewBox is required/);
  assert.throws(() => readIllustration({ viewBox: '0 0 100', svg: '<circle cx="1" cy="1" r="1"/>' }), /four numbers/);
  assert.throws(
    () => readIllustration({ viewBox: '0 0 0 100', svg: '<circle cx="1" cy="1" r="1"/>' }),
    /positive numbers/,
  );
});

test('allows safe SVG primitives, markers, patterns, clipPath, and text', () => {
  const svg = [
    '<defs>',
    '<marker id="m" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L10 5L0 10z"/></marker>',
    '<pattern id="p" width="8" height="8" patternUnits="userSpaceOnUse"><line x1="0" y1="0" x2="0" y2="8" stroke="var(--accent)"/></pattern>',
    '<clipPath id="c"><ellipse cx="50" cy="50" rx="40" ry="30"/></clipPath>',
    '</defs>',
    '<rect x="0" y="0" width="100" height="100" fill="url(#p)" clip-path="url(#c)"/>',
    '<path d="M10 10 C 30 50, 70 50, 90 10" stroke="var(--fg)" stroke-dasharray="6 4" marker-end="url(#m)" fill="none"/>',
    '<polygon points="10,20 30,40 10,40" fill="var(--info)"/>',
    '<text x="50" y="80" text-anchor="middle">Hello <tspan font-weight="700">SVG</tspan></text>',
  ].join('');
  const result = readIllustration({ viewBox: '0 0 100 100', svg });
  assert.equal(result.viewBox, '0 0 100 100');
});

test('rejects disallowed SVG elements and outer svg wrapper', () => {
  const bad = [
    ['<script>alert(1)</script>', /disallowed element "<script>"/],
    ['<style>.a{fill:red}</style>', /disallowed element "<style>"/],
    ['<foreignObject width="10" height="10"><div>x</div></foreignObject>', /disallowed element "<foreignObject>"/],
    ['<image href="https://example.com/a.png" width="10" height="10"/>', /disallowed element "<image>"/],
    ['<use href="#x"/>', /disallowed element "<use>"/],
    ['<a href="https://example.com"><circle cx="1" cy="1" r="1"/></a>', /disallowed element "<a>"/],
    ['<svg viewBox="0 0 10 10"><circle cx="5" cy="5" r="2"/></svg>', /outer <svg> tag/],
  ] as const;

  for (const [svg, pattern] of bad) {
    assert.throws(() => readIllustration({ viewBox: '0 0 100 100', svg }), pattern, svg);
  }
});

test('rejects event handlers, style, external URLs, and non-local url() references', () => {
  const bad = [
    ['<circle cx="5" cy="5" r="4" onclick="alert(1)"/>', /event handler/],
    ['<circle cx="5" cy="5" r="4" onLoad="alert(1)"/>', /event handler/],
    ['<circle cx="5" cy="5" r="4" style="fill:red"/>', /disallowed attribute "style"/],
    ['<circle cx="5" cy="5" r="4" fill="url(https://example.com/x.svg#a)"/>', /external or executable URLs/],
    ['<circle cx="5" cy="5" r="4" fill="url(javascript:alert(1))"/>', /external or executable URLs/],
    ['<circle cx="5" cy="5" r="4" fill="url(other.svg#a)"/>', /local #id references/],
    ['<circle cx="5" cy="5" r="4" data-foo="https://example.com"/>', /disallowed attribute "data-foo"/],
  ] as const;

  for (const [svg, pattern] of bad) {
    assert.throws(() => readIllustration({ viewBox: '0 0 100 100', svg }), pattern, svg);
  }
});

test('rejects malformed or unclosed SVG markup', () => {
  assert.throws(
    () => readIllustration({ viewBox: '0 0 100 100', svg: '<g><circle cx="1" cy="1" r="1"/>' }),
    /unclosed/,
  );
  assert.throws(() => readIllustration({ viewBox: '0 0 100 100', svg: '<g></rect>' }), /mismatched/);
  assert.throws(
    () => readIllustration({ viewBox: '0 0 100 100', svg: '<!DOCTYPE svg><circle cx="1" cy="1" r="1"/>' }),
    /DOCTYPE/,
  );
  assert.throws(() => readIllustration({ viewBox: '0 0 100 100', svg: 'plain text only' }), /at least one SVG element/);
});
