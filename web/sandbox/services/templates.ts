import { detectFormat, loadRaw } from '../editor/source-sync.js';
import type { Card } from '../../../src/schema.js';

export type Palette = { bg: string; fg: string; accent: string; panel: string; code: string };
export type Draft = { source: string; layout: string; theme: string; palette?: Palette };
export type Template = Draft & { id: string; name: string; card: Card; personal: boolean };
type Saved = Draft & { id: string; name: string };
type Collection = { saved: Saved[]; favourites: string[] };
const key = 'scs:templates:v1';

export function templateCard(draft: Draft): Card {
  const raw = loadRaw(draft.source, detectFormat(draft.source), []);
  if (draft.layout && raw.kind !== 'diagram') raw.layout = draft.layout;
  if (draft.theme) raw.theme = draft.theme;
  return window.SocialCard.validateCard(raw, []);
}

function read(): Collection {
  const value = localStorage.getItem(key);
  if (!value) return { saved: [], favourites: [] };
  const data = JSON.parse(value);
  if (!Array.isArray(data?.saved) || !Array.isArray(data?.favourites)) throw Error('Invalid template collection.');
  return data;
}

export function listTemplates() {
  const items: Template[] = [];
  let collection: Collection = { saved: [], favourites: [] };
  let warning = '';
  try {
    collection = read();
  } catch {
    warning = 'Local templates are unavailable. Built-in cards still work.';
  }
  const builtins = Object.entries(window.SocialCard.examples).map(([id, example]) => ({
    id,
    name: '',
    source: example.content,
    layout: '',
    theme: '',
  }));
  for (const entry of [...collection.saved, ...builtins]) {
    try {
      const card = templateCard(entry);
      items.push({ ...entry, card, name: entry.name || card.title, personal: !!entry.name });
    } catch {
      warning = 'Some templates could not be read. Stored copies are unchanged.';
    }
  }
  return { items, favourites: new Set(collection.favourites), warning };
}

// Read again on every write so a stale gallery does not erase other tabs' additions.
function update(change: (collection: Collection) => void) {
  const data = read();
  change(data);
  localStorage.setItem(key, JSON.stringify(data));
}
export function saveTemplate(name: string, draft: Draft) {
  templateCard(draft);
  update((data) => {
    if (data.saved.some((item) => item.name.toLowerCase() === name.toLowerCase()))
      throw Error('Choose a different template name.');
    data.saved.unshift({ ...draft, id: crypto.randomUUID(), name });
  });
}
export function favourite(id: string, enabled: boolean) {
  update((data) => {
    data.favourites = data.favourites.filter((key) => key !== id);
    if (enabled) data.favourites.push(id);
  });
}
export function removeTemplate(id: string) {
  update((data) => {
    data.saved = data.saved.filter((item) => item.id !== id);
    data.favourites = data.favourites.filter((key) => key !== id);
  });
}
