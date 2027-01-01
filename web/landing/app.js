const copyButton = document.getElementById('copy-cli');
const copyStatus = document.getElementById('copy-cli-status');
const cliFallback = document.getElementById('cli-fallback');
const cliInput = document.getElementById('cli-command-input');

let resetTimer = null;

function showFallback(command) {
  if (!cliFallback || !cliInput) return;
  cliInput.value = command;
  cliFallback.hidden = false;
  cliInput.focus();
  cliInput.select();
  if (copyStatus) {
    copyStatus.textContent = 'Clipboard unavailable — select and copy the command above.';
  }
}

if (copyButton) {
  copyButton.addEventListener('click', async () => {
    const command = copyButton.getAttribute('data-command') || '';
    if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') {
      showFallback(command);
      return;
    }

    try {
      await navigator.clipboard.writeText(command);
      if (cliFallback) cliFallback.hidden = true;
      copyButton.classList.add('is-copied');
      copyButton.textContent = 'Copied!';
      if (copyStatus) {
        copyStatus.textContent = `Copied "${command}" to clipboard.`;
      }
      if (resetTimer) clearTimeout(resetTimer);
      resetTimer = setTimeout(() => {
        copyButton.classList.remove('is-copied');
        copyButton.textContent = 'Copy CLI command';
      }, 2500);
    } catch {
      showFallback(command);
    }
  });
}

// Browse-only gallery filter and preview dialog (never modifies drafts or templates).
const filterButtons = Array.from(document.querySelectorAll('.filter-btn'));
const sampleCards = Array.from(document.querySelectorAll('.sample-card'));
const galleryStatus = document.getElementById('gallery-status');

function visibleCards() {
  return sampleCards.filter((card) => !card.hidden);
}

function applyFilter(filter) {
  let shown = 0;
  for (const card of sampleCards) {
    const kind = card.getAttribute('data-kind');
    const theme = card.getAttribute('data-theme');
    const match = filter === 'all' || kind === filter || theme === filter;
    card.hidden = !match;
    if (match) shown += 1;
  }
  for (const btn of filterButtons) {
    btn.setAttribute('aria-pressed', String(btn.getAttribute('data-filter') === filter));
  }
  if (galleryStatus) {
    const label = filter === 'all' ? 'all' : filter;
    galleryStatus.textContent = `Showing ${shown} ${label} example card${shown === 1 ? '' : 's'}.`;
  }
}

for (const btn of filterButtons) {
  btn.addEventListener('click', () => {
    applyFilter(btn.getAttribute('data-filter') || 'all');
  });
}

const dialog = document.getElementById('sample-dialog');
const dialogTitle = document.getElementById('sample-dialog-title');
const dialogMeta = document.getElementById('sample-dialog-meta');
const dialogImg = document.getElementById('sample-dialog-img');
const dialogCount = document.getElementById('sample-dialog-count');
const dialogPrev = document.getElementById('dialog-prev');
const dialogNext = document.getElementById('dialog-next');
const dialogClose = document.getElementById('dialog-close');

let activeCard = null;
let lastTrigger = null;

function renderDialog(card) {
  if (!dialog || !dialogTitle || !dialogMeta || !dialogImg || !dialogCount) return;
  const list = visibleCards();
  const index = list.indexOf(card);
  activeCard = card;

  const img = card.querySelector('img');
  dialogTitle.textContent = card.getAttribute('data-title') || '';
  dialogMeta.textContent = card.getAttribute('data-meta') || '';
  dialogImg.src = img ? img.getAttribute('src') || '' : '';
  dialogImg.alt = img ? img.getAttribute('alt') || '' : '';
  dialogCount.textContent = index >= 0 ? `${index + 1} / ${list.length}` : '';

  const disableNav = list.length <= 1;
  if (dialogPrev) dialogPrev.disabled = disableNav;
  if (dialogNext) dialogNext.disabled = disableNav;
}

function stepDialog(delta) {
  const list = visibleCards();
  if (list.length <= 1 || !activeCard) return;
  const current = list.indexOf(activeCard);
  const next = (current + delta + list.length) % list.length;
  renderDialog(list[next]);
}

for (const card of sampleCards) {
  card.addEventListener('click', () => {
    if (!dialog) return;
    lastTrigger = card;
    renderDialog(card);
    if (typeof dialog.showModal === 'function') dialog.showModal();
  });
}

if (dialogPrev) dialogPrev.addEventListener('click', () => stepDialog(-1));
if (dialogNext) dialogNext.addEventListener('click', () => stepDialog(1));
if (dialogClose && dialog) {
  dialogClose.addEventListener('click', () => dialog.close());
}

if (dialog) {
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      stepDialog(-1);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      stepDialog(1);
    }
  });
  dialog.addEventListener('close', () => {
    if (lastTrigger instanceof HTMLElement) lastTrigger.focus();
  });
}
