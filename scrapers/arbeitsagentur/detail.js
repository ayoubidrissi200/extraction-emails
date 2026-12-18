export async function fetchJobDetails(api, refnr, baseUrl = 'https://rest.arbeitsagentur.de/jobboerse/jobsuche-service/pc/v4/jobdetails') {
  const encodedRefnr = encodeURIComponent(Buffer.from(refnr, 'utf8').toString('base64'));
  return api.getJson(`${baseUrl}/${encodedRefnr}`);
}
