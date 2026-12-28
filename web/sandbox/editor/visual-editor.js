import { element as $ } from '../dom.js';
import { visualDocument } from './source-sync.js';
const SC = window.SocialCard;
export function setupVisual({ source, store, applyVisual }) {
  const editorEl = $('editor');
  const visual = $('visual'),
    modeNotice = $('mode-notice');
  let visualMode = store.get('scs:mode') !== 'source';
  let activePanel = 0;
  function showMode(enabled) {
    visualMode = enabled;
    visual.hidden = !enabled;
    editorEl.hidden = enabled;
    $('visual-mode').setAttribute('aria-pressed', String(enabled));
    $('source-mode').setAttribute('aria-pressed', String(!enabled));
    $('desktop-edits').hidden = !enabled;
  }
  function refreshVisual() {
    modeNotice.hidden = true;
    if (!visualMode) return;
    try {
      const doc = visualDocument(source.value);
      drawForm(doc);
      showMode(true);
    } catch (error) {
      showMode(false);
      modeNotice.textContent = 'Source mode: ' + error.message;
      modeNotice.hidden = false;
    }
  }
  function changeMode(enabled) {
    modeNotice.hidden = true;
    showMode(enabled);
    if (enabled) refreshVisual();
    store.set('scs:mode', visualMode ? 'visual' : 'source');
  }
  $('source-mode').onclick = () => changeMode(false);
  $('visual-mode').onclick = () => changeMode(true);
  function drawForm(doc) {
    const { raw } = doc;
    visual.replaceChildren();
    activePanel = Math.max(0, Math.min(activePanel, raw.panels.length - 1));
    const el = (parent, tag, text, cls) => {
      const node = document.createElement(tag);
      if (text != null) node.textContent = text;
      if (cls) node.className = cls;
      parent.append(node);
      return node;
    };
    function button(parent, label, action, title) {
      const b = el(parent, 'button', label, 'btn');
      b.type = 'button';
      b.onclick = action;
      if (title) {
        b.title = title;
        b.setAttribute('aria-label', title);
      }
      return b;
    }
    function issue(error) {
      modeNotice.textContent = error.message + ' The last valid source is preserved.';
      modeNotice.hidden = false;
    }
    function fieldChange(key, value, index, rebuild = false) {
      try {
        const current = visualDocument(source.value);
        const next = current.field(key, value, index);
        const check = visualDocument(next);
        // Refuse transformations that inadvertently change adjacent YAML or panels.
        const a = current.raw,
          b = check.raw;
        const left = index == null ? a : a.panels[index];
        const right = index == null ? b : b.panels[index];
        const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
        const expected =
          key === 'label' && current.format === 'markdown'
            ? value.trim() || (left.verdict ? 'Panel' : undefined)
            : value;
        if (!same(right[key], expected)) throw Error('Use Source for this value.');
        delete left[key];
        delete right[key];
        if (!same(a, b)) throw Error('This edit would alter other fields. Use Source.');
        applyVisual(next);
        if (rebuild) refreshVisual();
        modeNotice.hidden = true;
        return true;
      } catch (error) {
        issue(error);
        return false;
      }
    }
    function field(parent, key, label, index, kind = 'input') {
      const owner = index == null ? raw : raw.panels[index];
      const wrap = el(parent, 'label');
      el(wrap, 'span', label);
      const input = el(wrap, kind);
      input.value = owner[key] ?? '';
      if (kind === 'select') {
        for (const value of new Set([owner[key], ...SC.SANDBOX_LANGUAGES].filter(Boolean)))
          input.add(new Option(value, value));
        input.value = owner[key] ?? '';
      }
      if (key === 'code') {
        input.spellcheck = false;
        input.className = 'visual-code';
      }
      let committed = input.value;
      input.addEventListener('input', () => {
        if (fieldChange(key, input.value, index)) committed = input.value;
        else input.value = committed;
      });
      return input;
    }
    const overview = el(visual, 'div', null, 'visual-fields');
    field(overview, 'title', 'Title');
    field(overview, 'subtitle', 'Subtitle', null, 'textarea');
    const tags = raw.tags || [];
    const group = el(overview, 'div', null, 'tag-editor');
    el(group, 'span', 'Tags · ' + tags.length + '/3');
    const row = el(group, 'div', null, 'tag-row');
    tags.forEach((tag, n) =>
      button(
        row,
        tag + ' ×',
        () =>
          fieldChange(
            'tags',
            tags.filter((_, i) => i !== n),
            null,
            true,
          ),
        'Remove tag ' + tag,
      ),
    );
    if (tags.length < 3) {
      const entry = el(row, 'input');
      entry.placeholder = 'Add a tag';
      entry.maxLength = 22;
      entry.setAttribute('aria-label', 'New tag');
      const add = () => {
        const tag = entry.value.trim();
        if (tag && !tags.includes(tag)) fieldChange('tags', [...tags, tag], null, true);
      };
      entry.onkeydown = (e) => {
        if (e.key === 'Enter' && !e.isComposing) {
          e.preventDefault();
          add();
        }
      };
      button(row, 'Add', add, 'Add tag');
    }
    const extras = el(overview, 'details');
    el(extras, 'summary', 'Highlight, insight and issue');
    field(extras, 'highlight', 'Highlight');
    field(extras, 'insight', 'Insight', null, 'textarea');
    field(extras, 'issue', 'Issue');
    const section = el(visual, 'div', null, 'panel-editor');
    const bar = el(section, 'div', null, 'panel-row');
    el(bar, 'strong', 'Code panels');
    const list = raw.panels.map((_, i) => i);
    function reorder(indices, selected) {
      try {
        const current = visualDocument(source.value);
        const next = current.order(indices);
        const parsed = visualDocument(next);
        if (
          parsed.raw.panels.length !== indices.length ||
          indices.some(
            (n, i) => n !== -1 && JSON.stringify(parsed.raw.panels[i]) !== JSON.stringify(current.raw.panels[n]),
          )
        )
          throw Error('Use Source to move these panels.');
        activePanel = selected;
        applyVisual(next);
        refreshVisual();
        visual.querySelector('.panel-editor')?.scrollIntoView({ block: 'nearest' });
      } catch (error) {
        issue(error);
      }
    }
    button(bar, '+ Panel', () => reorder([...list, -1], list.length), 'Add code panel').disabled = list.length >= 4;
    if (!list.length) return;
    const tabs = el(section, 'div', null, 'panel-row panel-tabs');
    const move = (from, to) => {
      if (from === to || from < 0 || to < 0 || to >= list.length) return;
      const order = list.slice();
      order.splice(to, 0, order.splice(from, 1)[0]);
      reorder(order, to);
    };
    raw.panels.forEach((p, n) => {
      const tab = button(
        tabs,
        String(n + 1),
        () => {
          activePanel = n;
          refreshVisual();
        },
        'Panel ' + (n + 1) + ' ' + (p.label || ''),
      );
      tab.setAttribute('aria-pressed', String(activePanel === n));
      tab.dataset.index = n;
      tab.onpointerdown = (event) => {
        if (event.isPrimary) tab.setPointerCapture(event.pointerId);
      };
      tab.onpointerup = (event) => {
        const target = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-index]');
        if (target && tabs.contains(target) && target !== tab) move(n, Number(target.dataset.index));
      };
    });
    const n = activePanel;
    const fields = el(section, 'div', null, 'visual-fields');
    field(fields, 'label', 'Panel label', n);
    field(fields, 'language', 'Language', n, 'select');
    field(fields, 'code', 'Code', n, 'textarea');
    const actions = el(section, 'div', null, 'panel-row');
    button(actions, 'Earlier', () => move(n, n - 1)).disabled = !n;
    button(actions, 'Later', () => move(n, n + 1)).disabled = n === list.length - 1;
    button(actions, 'Remove', () => {
      if (confirm('Remove panel ' + (n + 1) + ' and its notes?'))
        reorder(
          list.filter((i) => i !== n),
          Math.max(0, n - 1),
        );
    }).disabled = list.length === 1;
    if (list.length > 2) el(section, 'p', 'Choose Grid in Layout for three or four panels.', 'hint');
  }
  showMode(visualMode);
  refreshVisual();

  return {
    refreshVisual,
    resetPanel() {
      activePanel = 0;
    },
    newCard() {
      activePanel = 0;
      changeMode(true);
      visual.querySelector('input')?.focus();
    },
  };
}
