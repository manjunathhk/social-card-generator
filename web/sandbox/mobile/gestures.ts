import { element as $ } from '../dom.js';

export function setupGestures(
  stage: HTMLElement,
  stagebox: HTMLElement,
  sheet: HTMLDialogElement,
  phone: MediaQueryList,
) {
  // "Fit" scales the card to the stage: by height as well as width where the page is one screen
  // (the same media query as the CSS), by width alone when the page scrolls. "100%" shows it unscaled.
  const stagearea = $('stagearea'),
    oneScreen = matchMedia('(min-width: 901px) and (min-height: 700px)');
  let zoom = 'fit',
    pinchScale = 1;
  function selectZoom(value: string) {
    zoom = value;
    for (const button of $('zoom').querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(button.dataset.zoom === value));
    }
    fitScale();
  }
  let pinch: { distance: number; scale: number } | null = null,
    ignoreTapUntil = 0;
  const distance = ([a, b]: TouchList) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
  stagearea.addEventListener(
    'touchstart',
    (event) => {
      if (!phone.matches || event.touches.length !== 2) return;
      event.preventDefault();
      pinch = { distance: Math.max(1, distance(event.touches)), scale: stagebox.offsetWidth / 1080 };
    },
    { passive: false },
  );
  stagearea.addEventListener(
    'touchmove',
    (event) => {
      if (!pinch || event.touches.length !== 2) return;
      event.preventDefault();
      const oldWidth = stagebox.offsetWidth;
      pinchScale = Math.min(2, (pinch.scale * distance(event.touches)) / pinch.distance);
      selectZoom('pinch');
      const ratio = stagebox.offsetWidth / Math.max(1, oldWidth);
      stagearea.scrollLeft = (stagearea.scrollLeft + stagearea.clientWidth / 2) * ratio - stagearea.clientWidth / 2;
      stagearea.scrollTop = (stagearea.scrollTop + stagearea.clientHeight / 2) * ratio - stagearea.clientHeight / 2;
    },
    { passive: false },
  );
  function endPinch() {
    if (pinch) ignoreTapUntil = performance.now() + 400;
    pinch = null;
  }
  stagearea.addEventListener('touchend', endPinch);
  stagearea.addEventListener('touchcancel', endPinch);
  stagebox.addEventListener('click', (event) => {
    if (
      !phone.matches ||
      sheet.open ||
      performance.now() < ignoreTapUntil ||
      (event.target instanceof Element && event.target.closest('a'))
    )
      return;
    document.querySelector<HTMLButtonElement>('[data-sheet="Content"]')?.click();
  });
  phone.addEventListener('change', () => selectZoom('fit'));
  function fitScale() {
    const cs = getComputedStyle(stagearea);
    const w = stagearea.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const h = stagearea.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    let s = 1;
    const fit = Math.min(1, w / 1080, oneScreen.matches || phone.matches ? h / 1350 : Infinity);
    if (zoom === 'fit') s = fit;
    if (zoom === 'pinch') s = Math.max(fit, pinchScale);
    s = Math.max(s, 0.05);
    stagebox.style.width = 1080 * s + 'px';
    stagebox.style.height = 1350 * s + 'px';
    stage.style.transform = 'scale(' + s + ')';
  }
  new ResizeObserver(fitScale).observe(stagearea);
  for (const b of document.querySelectorAll('#zoom button')) {
    b.addEventListener('click', () => {
      selectZoom(b.getAttribute('data-zoom') ?? 'fit');
    });
  }

  return { fitScale, selectZoom, stagearea };
}
