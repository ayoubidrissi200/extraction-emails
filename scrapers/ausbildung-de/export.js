// Une annonce à plusieurs places produit volontairement plusieurs lignes.
export function exportRows(selected, options, searchState, logger) {
  if (searchState.complete && searchState.totalVacancies != null
    && searchState.loadedVacancies !== searchState.totalVacancies) {
    logger.error(`Écart entre les places comptées (${searchState.loadedVacancies}) `
      + `et le total du site (${searchState.totalVacancies}).`);
  }
  return options.grouped ? selected : expandOffersByVacancies(selected, options.max);
}

function expandOffersByVacancies(groups, max) {
  const places = [];
  for (const { nombre_places: count, ...offer } of groups) {
    for (let index = 0; index < (count ?? 0); index += 1) {
      places.push(offer);
      if (places.length === max) return places;
    }
  }
  return places;
}
