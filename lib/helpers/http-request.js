'use strict';

// Minimal replacement for the subset of request-promise that this project used, built on the native fetch API.
// Supported options: url, method, headers, body, form (urlencoded body) and json (parse the response as JSON).
// Like request-promise, a non-2xx response rejects the promise.
async function httpRequest(options) {
  const headers = Object.assign({}, options.headers);
  let body = options.body;

  if (options.form) {
    body = new URLSearchParams(options.form).toString();
    if (!Object.keys(headers).some((name) => name.toLowerCase() === 'content-type')) {
      headers['Content-Type'] = 'application/x-www-form-urlencoded';
    }
  }

  const response = await fetch(options.url, {
    method: options.method || 'GET',
    headers,
    body
  });
  const text = await response.text();

  if (!response.ok) {
    const error = new Error(`${response.status} ${response.statusText} from ${options.url}`);
    error.statusCode = response.status;
    error.body = text;
    throw error;
  }

  if (!options.json) {
    return text;
  }

  try {
    return JSON.parse(text);
  } catch (e) {
    return text;
  }
}

module.exports = httpRequest;
