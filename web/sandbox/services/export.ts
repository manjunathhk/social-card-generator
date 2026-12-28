import { element as $ } from '../dom.js';

interface Downloads {
  save(input: { filename: string; data: Blob }): Promise<void>;
}
declare global {
  interface Window {
    claude?: { use(name: 'downloads'): Promise<Downloads> };
  }
}
interface ExportOptions {
  stage: HTMLElement;
  host: HTMLElement;
  fitScale(): void;
  toast(message: string): void;
  prepareHistory(scale: number): (blob: Blob) => Promise<void>;
  state: { readonly ready: boolean; readonly revision: number; readonly card: { title: string } | null };
  markClean(): void;
}
export function setupExport({ stage, host, fitScale, toast, prepareHistory, state, markClean }: ExportOptions) {
  const SC = window.SocialCard;
  const FONT_CSS = SC.FONT_CSS;
  let downloads: Downloads | null = null;
  document.addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== 'e') return;
    e.preventDefault();
    if (($('export-2') as HTMLButtonElement).disabled) {
      toast('Nothing to export yet: the card does not fit.');
      return;
    }
    exportPng(2);
  });
  async function rasterise(scale: number) {
    const card = host.querySelector<HTMLElement>('.card')!;
    stage.style.transform = 'none';
    try {
      return await SC.toBlob(card, {
        width: 1080,
        height: 1350,
        pixelRatio: scale,
        cacheBust: false,
        skipAutoScale: true,
        fontEmbedCSS: FONT_CSS,
      });
    } finally {
      fitScale();
    }
  }
  function filename(scale: number) {
    const stem =
      (state.card?.title || 'card')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 40) || 'card';
    return stem + (scale > 1 ? '@' + scale + 'x' : '') + '.png';
  }
  $('share-card').addEventListener('click', () => exportPng(1, true));
  async function exportPng(scale: number, share = false) {
    if (!state.ready) return;
    const revision = state.revision;
    const name = filename(scale);
    const title = state.card?.title;
    const saveToHistory = prepareHistory(scale);
    const btn = $(share ? 'share-card' : 'export-' + scale) as HTMLButtonElement;
    const label = btn.textContent;
    btn.setAttribute('aria-busy', 'true');
    btn.disabled = true;
    btn.textContent = 'Rendering…';
    try {
      const blob = await rasterise(scale);
      if (!blob) throw new Error('The browser could not rasterise the card.');
      if (share) {
        const file = new File([blob], name, { type: 'image/png' });
        try {
          if (navigator.canShare({ files: [file] })) {
            await navigator.share({ files: [file], title });
            void saveToHistory(blob);
            toast('Shared PNG');
            return;
          }
        } catch (error) {
          if (error instanceof Error && error.name === 'AbortError') return;
        }
        // Unsupported file sharing falls through to the standard PNG download.
      }
      if (revision === state.revision) markClean();
      void saveToHistory(blob);
      if (downloads) {
        try {
          await downloads.save({ filename: name, data: blob });
          toast('Saved ' + name);
          return;
        } catch (e) {
          if (e && typeof e === 'object' && 'code' in e && e.code === 'declined') return;
        }
      } else if (!window.claude) {
        // Plain browser (npm run sandbox): a normal download link works.
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = name;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 5000);
        toast('Downloaded ' + name);
        return;
      }
      const img = $('preview-img') as HTMLImageElement;
      if (img.src) URL.revokeObjectURL(img.src);
      img.src = URL.createObjectURL(blob);
      $('preview-hint').textContent =
        'Right-click or long-press the image to save it (' + scale * 1080 + ' × ' + scale * 1350 + ').';
      ($('preview') as HTMLDialogElement).showModal();
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e));
    } finally {
      btn.removeAttribute('aria-busy');
      btn.disabled = !state.ready;
      btn.textContent = label;
    }
  }
  async function copyPng() {
    try {
      const blob = await rasterise(1);
      if (!blob) throw new Error('PNG unavailable');
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      toast('Copied 1080 × 1350 PNG');
    } catch (e) {
      toast('Copy is not available in this browser; use Export instead.');
    }
  }
  $('export-1').addEventListener('click', () => exportPng(1));
  $('export-2').addEventListener('click', () => exportPng(2));
  $('copy').addEventListener('click', copyPng);
  $('preview-close').addEventListener('click', () => ($('preview') as HTMLDialogElement).close());

  if (window.claude && typeof window.claude.use === 'function') {
    window.claude
      .use('downloads')
      .then((d) => {
        downloads = d;
        if (d)
          $('export-hint').textContent =
            'Exports save as PNG files. Browser exports can differ slightly from the CLI render.';
      })
      .catch(() => {});
  }
}
