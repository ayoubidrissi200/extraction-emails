export async function request(route, data) {
  const response = await fetch('/api' + route, data === undefined ? {} : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Requête impossible.');
  return result;
}

export const labels = {
  running: 'En cours', completed: 'Terminée', paused: 'En pause', stopped: 'Arrêtée', failed: 'Échec',
};
export const num = (n) => (n ?? 0).toLocaleString('fr-FR');
export const stamp = (date) => new Date(date).toLocaleString('fr-FR', {
  day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
});
export const time = (date) => new Date(date).toLocaleTimeString('fr-FR');

export function nameOf(job) {
  const { searchParams: params, pathname } = new URL(job.url);
  let title = ['was', 'text', 'mSuggest', 'search'].map((key) => params.get(key)).find(Boolean);
  let place = params.get('wo') || params.get('location');
  if (job.source === 'azubi') {
    const label = (slug) => slug?.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase());
    title ||= label(pathname.match(/\/(?:beruf|bereich|duales-studium)\/([^/]+)/)?.[1])
      || label(pathname.match(/^\/(ausbildungsplaetze-\d{4}|duales-studium-\d{4}|duale-studienplaetze)\b/)?.[1]);
    place ||= label(pathname.match(/\/(?:stadt|bundesland)\/([^/]+)/)?.[1]);
  }
  return [title?.replace(/\|$/, ''), place].filter(Boolean).join(' · ')
    || 'Toutes les offres';
}

export const examples = {
  arbeitsagentur: 'https://www.arbeitsagentur.de/jobsuche/suche?was=Pflegefachmann&wo=Berlin&suchbereich=ausbildung',
  azubi: 'https://www.azubi.de/beruf/ausbildung-pflegefachfrau/ausbildungsplaetze',
  'ausbildung-de': 'https://www.ausbildung.de/suche/?search=Pflegefachmann%2F-frau%7C',
  'aubi-plus': 'https://www.aubi-plus.de/suchmaschine/suche/?mSuggest=Pflegefachmann',
};
export const domains = {
  arbeitsagentur: 'arbeitsagentur.de', azubi: 'azubi.de', 'ausbildung-de': 'ausbildung.de', 'aubi-plus': 'aubi-plus.de',
};

export const links = {
  new: 'Nouvelle collecte', live: 'Suivi en direct', results: 'Résultats', history: 'Historique',
};

export function go(page, id) {
  location.hash = page + (id ? '/' + id : '');
}

export function route() {
  const [page, id] = location.hash.slice(1).split('/');
  return { page: Object.hasOwn(links, page) ? page : 'new', id };
}
