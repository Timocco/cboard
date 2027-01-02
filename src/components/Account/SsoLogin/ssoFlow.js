// Signs in at an OpenID Connect issuer: authorization code flow with PKCE. The issuer comes from
// whoever links here, or is the realm of the tenant whose address this is. The API decides whether
// it is one of ours.
import API from '../../../api';
import { getTenantRealm } from '../../../tenant';

const PENDING_KEY = 'cboard.sso.pending';
const ISSUER_KEY = 'cboard.sso.issuer';
const ORGANIZATION_KEY = 'cboard.sso.organization';
const ID_TOKEN_KEY = 'cboard.sso.idToken';
const WORK_ACCOUNT_KEY = 'cboard.sso.workAccount';
const CALLBACK_PATH = '/sso/callback';
const SILENT_CALLBACK_PATH = '/silent-check-sso.html';
const SILENT_TIMEOUT_MS = 5000;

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

// On a tenant's address there is only one place to sign in
export function getLoginPath(iss, organization) {
  const params = new URLSearchParams();
  if (!getTenantRealm()) params.set('iss', iss);
  if (organization) params.set('org', organization);
  const query = params.toString();
  return query ? `/sso/login?${query}` : '/sso/login';
}

// The issuer that this browser last signed in with, to go back to when the session ends
export function getLastIssuer() {
  return window.localStorage.getItem(ISSUER_KEY);
}

// The organization that someone who is in several chose in the RESTORE-Skills app, for signing in again at the same
// issuer. Without one, the API takes the first organization in their Keycloak token, as that app does.
function getLastOrganization(iss) {
  return iss === getLastIssuer()
    ? window.localStorage.getItem(ORGANIZATION_KEY)
    : null;
}

// Signed in through RESTORE-Skills or the tenant. Deleting the CBoard account would only lose the boards, because the
// next sign-in makes a new one.
export const hasWorkAccount = () =>
  !!window.localStorage.getItem(WORK_ACCOUNT_KEY);

export function setWorkAccount(isWorkAccount) {
  if (isWorkAccount) window.localStorage.setItem(WORK_ACCOUNT_KEY, 'true');
  else {
    window.localStorage.removeItem(WORK_ACCOUNT_KEY);
    forgetOrganization();
  }
}

export function isTokenExpired(token) {
  try {
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(window.atob(payload)).exp * 1000 < Date.now();
  } catch (e) {
    return false;
  }
}

// The next one here may be somebody else, who is not in it
export function forgetOrganization() {
  window.localStorage.removeItem(ORGANIZATION_KEY);
}

async function startLogin({
  iss,
  realm,
  organization,
  callbackPath,
  isSilent
}) {
  if (!iss && !realm) throw new SsoError('missing_issuer');
  const options = await API.getOidcLogin(realm ? { realm } : { iss });
  const pending = {
    iss: options.iss,
    organization: organization || getLastOrganization(options.iss) || undefined,
    state: randomString(),
    nonce: randomString(),
    codeVerifier: randomString(),
    redirectUri: window.location.origin + callbackPath
  };
  const hash = await window.crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(pending.codeVerifier)
  );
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
  if (isSilent) params.prompt = 'none';
  Object.keys(params).forEach((key) => url.searchParams.set(key, params[key]));
  return { url: url.toString(), pending };
}

export async function getAuthorizationUrl({
  iss,
  organization,
  returnTo = '/'
}) {
  const { url, pending } = await startLogin({
    iss,
    organization,
    realm: getTenantRealm(),
    callbackPath: CALLBACK_PATH,
    // Inside the RESTORE-Skills app there is no room for a login page, and Keycloak does not allow it.
    isSilent: window.self !== window.top
  });
  window.sessionStorage.setItem(
    PENDING_KEY,
    JSON.stringify({ ...pending, returnTo })
  );
  return url;
}

function readAnswer(search, pending) {
  const params = new URLSearchParams(search);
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
  const { iss, organization, nonce, codeVerifier, redirectUri } = pending;
  return {
    iss,
    organization,
    nonce,
    codeVerifier,
    redirectUri,
    code: params.get('code')
  };
}

// What the API needs to finish the sign-in that this browser tab started, and where to go then
export function readCallback(search) {
  const pending = JSON.parse(
    window.sessionStorage.getItem(PENDING_KEY) || 'null'
  );
  window.sessionStorage.removeItem(PENDING_KEY);
  const callback = readAnswer(search, pending);
  window.localStorage.setItem(ISSUER_KEY, pending.iss);
  if (pending.organization) {
    window.localStorage.setItem(ORGANIZATION_KEY, pending.organization);
  } else {
    forgetOrganization();
  }
  return { callback, returnTo: pending.returnTo };
}

// Asks Keycloak, without leaving the page, who is signed in to the tenant. Fails with "timeout" if there is no answer,
// and with what Keycloak says if nobody is.
export async function checkSignIn() {
  const { url, pending } = await startLogin({
    realm: getTenantRealm(),
    callbackPath: SILENT_CALLBACK_PATH,
    isSilent: true
  });
  const iframe = document.createElement('iframe');
  iframe.style.display = 'none';
  iframe.title = 'sign-in check';
  let onMessage;
  let timer;
  try {
    const href = await new Promise((resolve, reject) => {
      onMessage = (event) => {
        if (
          event.origin === window.location.origin &&
          event.source === iframe.contentWindow &&
          typeof event.data === 'string'
        ) {
          resolve(event.data);
        }
      };
      window.addEventListener('message', onMessage);
      timer = setTimeout(
        () => reject(new SsoError('timeout')),
        SILENT_TIMEOUT_MS
      );
      iframe.src = url;
      document.body.appendChild(iframe);
    });
    return readAnswer(new URL(href).search, pending);
  } finally {
    clearTimeout(timer);
    window.removeEventListener('message', onMessage);
    iframe.remove();
  }
}

export function setIdToken(idToken) {
  if (idToken) window.localStorage.setItem(ID_TOKEN_KEY, idToken);
}

// Where to end the session at the tenant's Keycloak, or null if this is not a tenant's address
export async function getLogoutUrl() {
  forgetOrganization();
  const realm = getTenantRealm();
  if (!realm) return null;
  const { endSessionEndpoint, clientId } = await API.getOidcLogin({ realm });
  if (!endSessionEndpoint) return null;
  const url = new URL(endSessionEndpoint);
  url.searchParams.set('client_id', clientId);
  url.searchParams.set(
    'post_logout_redirect_uri',
    `${window.location.origin}/`
  );
  // With it, Keycloak does not ask whether the user is sure
  const idToken = window.localStorage.getItem(ID_TOKEN_KEY);
  if (idToken) url.searchParams.set('id_token_hint', idToken);
  window.localStorage.removeItem(ID_TOKEN_KEY);
  return url.toString();
}
