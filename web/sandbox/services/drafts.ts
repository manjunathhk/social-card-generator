// Persistence (per-browser convenience only).
export const store = {
  get(k: string) {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set(k: string, v: string) {
    try {
      localStorage.setItem(k, v);
    } catch {}
  },
};

export function watchDraft(source: HTMLTextAreaElement) {
  // An unchanged second tab must not overwrite another tab's edits on pagehide.
  let lastDraft = source.value;
  function saveDraft() {
    const current = source.value;
    if (current === lastDraft) return;
    store.set('scs:source', current);
    lastDraft = current;
  }
  window.addEventListener('pagehide', saveDraft);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) saveDraft();
  });
  return saveDraft;
}
