export function element(id: string): HTMLElement {
  const node = document.getElementById(id);
  if (!node) throw new Error('Missing Studio element #' + id);
  return node;
}
