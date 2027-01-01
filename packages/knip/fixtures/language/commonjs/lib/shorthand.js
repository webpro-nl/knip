function normalizeUrl(rootURL) {
  return rootURL.endsWith('/') ? rootURL : `${rootURL}/`;
}

function convertObjectToString(env) {
  return JSON.stringify(env);
}

module.exports = { normalizeUrl, convertObjectToString };
