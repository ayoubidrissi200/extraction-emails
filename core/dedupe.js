export function reference(item) {
  return item?.referenznummer || item?.refnr;
}

// L’index appartient à une seule collecte. Un groupe peut avoir plusieurs URL.
export function uniqueCards(items, { key = reference, group, onDuplicate } = {}) {
  const ids = new Set();
  const groups = new Set();
  return items.filter((item) => {
    const value = key(item) ?? item?.url;
    if (value == null || value === '') return false;
    const id = String(value);
    const cluster = group?.(item);
    if (ids.has(id) || (cluster != null && groups.has(cluster))) {
      onDuplicate?.(item);
      return false;
    }
    ids.add(id);
    if (cluster != null) groups.add(cluster);
    return true;
  });
}
