// Les modules sont chargés à la demande pour isoler les erreurs propres à un site.
export const scrapers = Object.freeze({
  'arbeitsagentur': entry('Arbeitsagentur', () => import('./arbeitsagentur/index.js')),
  'azubi': entry('Azubi', () => import('./azubi/index.js')),
  'ausbildung-de': entry('Ausbildung.de', () => import('./ausbildung-de/index.js'), {
    options: ['titleInclude', 'grouped', 'nextActionId'],
  }),
  'aubi-plus': entry('AUBI-plus', () => import('./aubi-plus/index.js'), {
    options: ['titleInclude', 'variants', 'pageSize'], requireEmail: false,
  }),
});

function entry(label, load, { options = [], requireEmail = true } = {}) {
  return {
    label, options, requireEmail,
    async run(args) {
      const scraper = await load();
      return scraper.run(args);
    },
  };
}

export function getScraper(site) {
  if (!Object.hasOwn(scrapers, site)) {
    throw new Error('Site inconnu. Choisir parmi ' + Object.keys(scrapers).join(', ') + '.');
  }
  return scrapers[site];
}
