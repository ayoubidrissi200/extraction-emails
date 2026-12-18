// Insérer des séparateurs empêche de coller une adresse au texte voisin.
export function readableText(root) {
  root.find('br, p, div, li, section, h1, h2, h3, h4, a, span, td').before(' ').after(' ');
  return root.text().replace(/\s+/g, ' ').trim();
}

export function repairMojibake(value) {
  if (typeof value !== 'string') return value;
  if (!/[ÃÂ]/.test(value)) return value;
  try {
    const repaired = Buffer.from(value, 'latin1').toString('utf8');
    return repaired.includes('�') ? value : repaired;
  } catch {
    return value;
  }
}
