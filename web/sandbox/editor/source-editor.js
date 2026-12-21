import { element as $ } from '../dom.js';
export function setupSource({ source, refreshVisual, render, schedule, saveDraft }) {
  // Editor extras: line numbers and front-matter fold. The textarea stays the single
  // source of truth; folding keeps the hidden front matter in `folded` and `source.value` always
  // returns the full text, so nothing downstream (render, export, history) sees the fold.
  const gutter = $('gutter'),
    foldBtn = $('fold-fm'),
    editorEl = $('editor');
  const nativeValue = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value');
  let folded = '';
  const undo = [],
    redo = [];
  let previous,
    lastInput = 0;
  function updateRevisions() {
    $('undo-source').disabled = !undo.length;
    $('redo-source').disabled = $('desktop-redo').disabled = !redo.length;
    $('desktop-undo').disabled = !undo.length;
  }
  function snapshot() {
    return { text: source.value, cursor: folded.length + source.selectionStart };
  }
  function recordEdit(event) {
    const now = performance.now();
    if (!lastInput || now - lastInput > 650 || event.inputType !== 'insertText') {
      undo.push(previous);
      if (undo.length > 50) undo.shift();
    }
    lastInput = event.inputType === 'insertText' ? now : 0;
    previous = snapshot();
    redo.length = 0;
    updateRevisions();
  }
  function restoreEdit(from, to) {
    if (!from.length) return;
    to.push(snapshot());
    previous = from.pop();
    folded = '';
    nativeValue.set.call(source, previous.text);
    source.setSelectionRange(previous.cursor, previous.cursor);
    lastInput = 0;
    syncEditor();
    updateRevisions();
    refreshVisual();
    render();
  }
  $('undo-source').setAttribute('aria-label', 'Undo edit');
  $('redo-source').setAttribute('aria-label', 'Redo edit');
  $('undo-source').onclick = () => restoreEdit(undo, redo);
  $('redo-source').onclick = () => restoreEdit(redo, undo);
  source.addEventListener('beforeinput', () => {
    previous = snapshot();
  });
  source.addEventListener('input', recordEdit);
  source.addEventListener('blur', () => {
    lastInput = 0;
  });
  Object.defineProperty(source, 'value', {
    get() {
      return folded + nativeValue.get.call(source);
    },
    set(v) {
      folded = '';
      nativeValue.set.call(source, v);
      syncEditor();
      undo.length = redo.length = lastInput = 0;
      previous = snapshot();
      updateRevisions();
    },
  });
  const FRONT_MATTER = /^---[ \t]*\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/;
  const lineCount = (t) => (t === '' ? 0 : t.split('\n').length - (t.endsWith('\n') ? 1 : 0));
  function syncEditor() {
    const offset = lineCount(folded);
    const total = Math.max(1, nativeValue.get.call(source).split('\n').length);
    const rows = [];
    if (folded) rows.push('<div class="fold-row">⋯</div>');
    for (let i = 1; i <= total; i++) rows.push('<div>' + (offset + i) + '</div>');
    gutter.innerHTML = rows.join('');
    gutter.style.minWidth = String(offset + total).length + 3 + 'ch';
    gutter.scrollTop = source.scrollTop;
    const can = folded !== '' || FRONT_MATTER.test(source.value);
    foldBtn.disabled = !can;
    foldBtn.textContent = folded ? 'Unfold front matter (' + offset + ' lines)' : 'Fold front matter';
    foldBtn.setAttribute('aria-label', folded ? 'Unfold front matter' : 'Fold front matter');
    foldBtn.setAttribute('aria-pressed', folded ? 'true' : 'false');
  }
  foldBtn.addEventListener('click', () => {
    if (folded) {
      const full = source.value;
      folded = '';
      nativeValue.set.call(source, full);
    } else {
      const m = FRONT_MATTER.exec(source.value);
      if (!m) return;
      const full = source.value;
      folded = m[0];
      nativeValue.set.call(source, full.slice(folded.length));
    }
    syncEditor();
  });
  source.addEventListener('input', syncEditor);
  source.addEventListener('scroll', () => {
    gutter.scrollTop = source.scrollTop;
  });
  new ResizeObserver(() => {
    gutter.style.height = source.offsetHeight + 'px';
  }).observe(source);
  $('desktop-undo').onclick = () => restoreEdit(undo, redo);
  $('desktop-redo').onclick = () => restoreEdit(redo, undo);
  function applyVisual(next) {
    if (source.value === next) return;
    previous = snapshot();
    folded = '';
    nativeValue.set.call(source, next);
    syncEditor();
    recordEdit({ inputType: 'visual' });
    saveDraft();
    schedule();
  }
  source.addEventListener('input', schedule);
  source.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && ['z', 'y'].includes(e.key.toLowerCase()) && $('phone-sheet').open) {
      e.preventDefault();
      if (e.shiftKey || e.key.toLowerCase() === 'y') restoreEdit(redo, undo);
      else restoreEdit(undo, redo);
      return;
    }
    if (e.key === 'Tab' && !$('phone-sheet').open) {
      e.preventDefault();
      const s = source.selectionStart,
        t = source.selectionEnd;
      source.setRangeText('  ', s, t, 'end');
      schedule();
    }
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      render();
    }
  });

  return { applyVisual };
}
