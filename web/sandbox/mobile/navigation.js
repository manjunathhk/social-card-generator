import { element as $ } from '../dom.js';
import { store } from '../services/drafts.js';
import { setupGestures } from './gestures.js';
export function setupNavigation({
  source,
  editorEl,
  stage,
  stagebox,
  layoutSel,
  themeSel,
  palette,
  refreshHistory,
  canExport,
}) {
  const gutter = $('gutter');
  (() => {
    const editor = document.getElementById('editor');
    const focus = document.getElementById('focus-editor');
    const mobile = matchMedia('(max-width: 600px)');
    function setFocusMode(active) {
      editor.classList.toggle('focused', active);
      focus.setAttribute('aria-pressed', String(active));
      focus.textContent = active ? 'Done' : 'Focus';
      // Keep keyboard navigation inside the editor while it covers the workspace.
      for (let node = editor; node.parentElement && node !== document.body; node = node.parentElement) {
        for (const sibling of node.parentElement.children) {
          if (sibling !== node && !sibling.matches('script, [role="status"]')) sibling.inert = active;
        }
      }
      if (active) document.getElementById('source').focus();
      else focus.focus();
    }
    focus.addEventListener('click', () => setFocusMode(!editor.classList.contains('focused')));
    mobile.addEventListener('change', () => {
      if (editor.classList.contains('focused')) setFocusMode(false);
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && editor.classList.contains('focused')) {
        event.preventDefault();
        setFocusMode(false);
      }
    });
  })();
  // Reuse the live controls, restoring their original positions on dismissal.
  const sheet = $('phone-sheet'),
    panel = $('sheet-body');
  const restoreControls = [];
  function moveControl(node) {
    const marker = document.createComment('mobile control');
    node.replaceWith(marker);
    panel.append(node);
    restoreControls.push(() => marker.replaceWith(node));
  }
  const phone = matchMedia('(max-width: 600px)');

  const { fitScale, selectZoom, stagearea } = setupGestures(stage, stagebox, sheet, phone);
  function sizeWorkspace() {
    const height = Math.round(window.visualViewport?.height || innerHeight);
    const root = document.documentElement.style;
    root.setProperty('--screen-height', height + 'px');
    root.setProperty('--edit-height', Math.min(height - 94, Math.max(280, Math.round(height * 0.56))) + 'px');
    sheet.style.bottom = Math.max(0, innerHeight - height - (window.visualViewport?.offsetTop || 0)) + 'px';
  }
  window.visualViewport?.addEventListener('resize', sizeWorkspace);
  window.addEventListener('resize', sizeWorkspace);
  const handle = sheet.querySelector('header');
  let drag = null;
  handle.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.target.closest('button')) return;
    handle.setPointerCapture(event.pointerId);
    drag = { y: event.clientY, id: event.pointerId };
  });
  handle.addEventListener('pointermove', (event) => {
    if (drag?.id !== event.pointerId) return;
    sheet.style.translate = '0 ' + Math.max(0, event.clientY - drag.y) + 'px';
  });
  handle.addEventListener('lostpointercapture', () => {
    sheet.style.translate = '';
    drag = null;
  });
  handle.addEventListener('pointerup', (event) => {
    if (drag?.id === event.pointerId && event.clientY - drag.y > 68) dismissSheet();
  });
  function dismissSheet() {
    sheet.style.translate = '';
    drag = null;
    if (editorEl.classList.contains('focused')) $('focus-editor').click();
    sheet.close();
    for (const restore of restoreControls.splice(0)) restore();
    panel.replaceChildren();
    delete sheet.dataset.view;
    if (phone.matches) selectZoom('fit');
  }
  $('sheet-close').onclick = dismissSheet;
  sheet.addEventListener('cancel', (event) => {
    event.preventDefault();
    dismissSheet();
  });
  sheet.addEventListener('click', (event) => {
    if (event.target === sheet && event.clientY < sheet.getBoundingClientRect().top) dismissSheet();
  });
  matchMedia('(max-width: 600px)').addEventListener('change', dismissSheet);
  const prefs = document.createElement('div');
  prefs.innerHTML =
    '<label class="pref">Wrap long lines<input type="checkbox"></label>' +
    '<label class="pref">Line numbers<input type="checkbox"></label>' +
    '<p class="hint">Line numbers are available when wrapping is off.</p>';
  const [wrap, lines] = prefs.querySelectorAll('input');
  wrap.checked = store.get('scs:wrap') === 'true';
  lines.checked = store.get('scs:lines') !== 'false';
  function applyEditorPrefs() {
    lines.disabled = wrap.checked;
    editorEl.classList.toggle('wrap', wrap.checked);
    editorEl.classList.toggle('no-lines', !lines.checked);
    gutter.scrollTop = source.scrollTop;
  }
  applyEditorPrefs();
  prefs.onchange = () => {
    store.set('scs:wrap', String(wrap.checked));
    store.set('scs:lines', String(lines.checked));
    applyEditorPrefs();
  };
  for (const trigger of document.querySelectorAll('[data-sheet]')) {
    trigger.onclick = () => {
      const name = trigger.dataset.sheet;
      $('sheet-title').textContent = name;
      sheet.dataset.view = name;
      sizeWorkspace();
      if (name === 'Content') {
        selectZoom('fit');
        moveControl($('edit-pane'));
      } else if (name === 'Preview') {
        moveControl(stagearea);
        moveControl($('zoom'));
      } else if (name === 'History') {
        moveControl($('past-cards'));
        refreshHistory();
      } else if (name === 'Export') {
        moveControl($('export-actions'));
        $('share-card').hidden = !navigator.share || !navigator.canShare;
      } else if (name === 'Help') {
        const links = $('studio-links').querySelectorAll('a');
        for (const link of Array.from(links).reverse()) moveControl(link);
        const report = document.createElement('a');
        report.href = 'https://github.com/manjunathhk/social-card-generator/issues/new/choose';
        report.target = '_blank';
        report.rel = 'noopener';
        report.textContent = 'Report an issue';
        panel.append(report);
        moveControl($('help'));
        const version = document.createElement('p');
        version.className = 'hint';
        version.textContent = 'Social Card Studio ' + $('version-tag').textContent;
        panel.append(version);
      } else if (name === 'Settings') {
        panel.append('App appearance');
        moveControl(document.querySelector('.theme-switch'));
        panel.append(prefs);
        for (const option of ['Layout', 'Style']) {
          const shortcut = document.createElement('button');
          shortcut.type = 'button';
          shortcut.className = 'btn';
          const value = option === 'Layout' ? layoutSel.value : themeSel.value;
          shortcut.textContent = option + ' · ' + (value || 'From card');
          shortcut.onclick = () => {
            dismissSheet();
            document.querySelector('[data-sheet="' + option + '"]').click();
          };
          panel.append(shortcut);
        }
        moveControl($('brandbox'));
      } else {
        const selector = $(name === 'Style' ? 'theme-sel' : 'layout-sel');
        selector.setAttribute('aria-label', name);
        moveControl(selector);
        if (name === 'Style') moveControl(palette);
      }
      const feedback = document.createElement('div');
      feedback.id = 'sheet-feedback';
      feedback.setAttribute('role', 'status');
      panel.append(feedback);
      if (name === 'Export' && !canExport()) feedback.textContent = 'Wait for a valid card that fits before exporting.';
      sheet.showModal();
      sheet.scrollTop = 0;
    };
  }

  return { sheet, panel, dismissSheet, fitScale };
}
