export function withServerAction(api, config) {
  return {
    ...api,
    postServerAction(url, nextActionId, body, referer) {
      return api.request(url, {
        method: 'POST',
        headers: {
          Accept: 'text/x-component',
          'Content-Type': 'text/plain;charset=UTF-8',
          'Next-Action': nextActionId,
          Origin: config.baseUrl,
          Referer: referer,
        },
        body: JSON.stringify(body),
      });
    },
  };
}
