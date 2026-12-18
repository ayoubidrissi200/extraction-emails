export async function fetchJobDetails(api, { url: detailUrl }) {
  if (!detailUrl) throw new Error('URL de détail ausbildung.de manquante.');
  return api.getHtml(detailUrl);
}
