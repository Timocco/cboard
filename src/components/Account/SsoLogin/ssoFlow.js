// Signs in at an OpenID Connect issuer: authorization code flow with PKCE. The issuer comes from
// whoever links here, and the API decides whether it is one of ours.
import API from '../../../api';

const PENDING_KEY = 'cboard.sso.pending';
const ISSUER_KEY = 'cboard.sso.issuer';
const CALLBACK_PATH = '/sso/callback';

export class SsoError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}

function base64Url(bytes) {
  return window
    .btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

const randomString = () =>
  base64Url(window.crypto.getRandomValues(new Uint8Array(32)));

export function getLoginPath(iss) {
  return `/sso/login?iss=${encodeURIComponent(iss)}`;
}

// The issuer that this browser last signed in with, to go back to when the session ends
export function getLastIssuer() {
  return window.localStorage.getItem(ISSUER_KEY);
}

export function isTokenExpired(token) {
  try {
    const payload = token
      .split('.')[1]
      .replace(/-/g, '+')
      .replace(/_/g, '/');
    return JSON.parse(window.atob(payload)).exp * 1000 < Date.now();
  } catch (e) {
    return false;
  }
}

export async function getAuthorizationUrl(iss) {
  if (!iss) throw new SsoError('missing_issuer');
  const options = await API.getOidcLogin(iss);
  const pending = {
    iss,
    state: randomString(),
    nonce: randomString(),
    codeVerifier: randomString(),
    redirectUri: window.location.origin + CALLBACK_PATH
  };
  const hash = await window.crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(pending.codeVerifier)
  );
  window.sessionStorage.setItem(PENDING_KEY, JSON.stringify(pending));

  const url = new URL(options.authorizationEndpoint);
  const params = {
    response_type: 'code',
    client_id: options.clientId,
    scope: options.scope,
    redirect_uri: pending.redirectUri,
    state: pending.state,
    nonce: pending.nonce,
    code_challenge: base64Url(hash),
    code_challenge_method: 'S256'
  };
  // Inside the RESTORE-Skills app there is no room for a login page, and Keycloak does not allow it.
  if (window.self !== window.top) params.prompt = 'none';
  Object.keys(params).forEach(key => url.searchParams.set(key, params[key]));
  return url.toString();
}

// What the API needs to finish the sign-in that this browser tab started
export function readCallback(search) {
  const params = new URLSearchParams(search);
  const pending = JSON.parse(
    window.sessionStorage.getItem(PENDING_KEY) || 'null'
  );
  window.sessionStorage.removeItem(PENDING_KEY);

  // Without this check a link could sign someone in to another person's account.
  if (!pending || params.get('state') !== pending.state) {
    throw new SsoError('invalid_state');
  }
  if (params.has('iss') && params.get('iss') !== pending.iss) {
    throw new SsoError('invalid_issuer');
  }
  if (!params.get('code')) {
    throw new SsoError(params.get('error') || 'missing_code');
  }
  window.localStorage.setItem(ISSUER_KEY, pending.iss);
  const { iss, nonce, codeVerifier, redirectUri } = pending;
  return { iss, nonce, codeVerifier, redirectUri, code: params.get('code') };
}
