export const fields = [
  'refnr', 'url', 'date_debut', 'ville', 'entreprise', 'type_contrat', 'temps_travail',
  'salaire', 'diplome_requis', 'metier', 'date_publication', 'date_modification',
  'description', 'adresse', 'contact_nom', 'telephone', 'email',
];

export function isComplete(offer, required = fields) {
  return Boolean(offer && required.every((name) => Object.hasOwn(offer, name))
    && Array.isArray(offer.email));
}

// Conserver le type de la référence, la précision des dates et les champs supplémentaires.
export function normalizeOffer(source, raw) {
  const { nb_places, ...offer } = raw;
  if (nb_places != null) offer.nombre_places = nb_places;
  return { source, ...offer };
}

export function legacyOffer({ source, ...offer }) {
  if (source !== 'aubi-plus' || offer.nombre_places == null) return offer;
  return Object.fromEntries(Object.entries(offer)
    .map(([key, value]) => [key === 'nombre_places' ? 'nb_places' : key, value]));
}
