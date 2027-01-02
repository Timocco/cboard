// A tenant has its own address, <tenant>-cboard.restoreskills.com, as with our other products. The tenant is also the
// name of its Keycloak realm. Without one (cboard.restoreskills.com) nobody has to sign in.
const REALM_KEY = 'realm';
const ROUTES = [
  '',
  'access',
  'activate',
  'analytics',
  'board',
  'login',
  'login-signup',
  'reset',
  'settings',
  'sso'
];

const isLocalhost = (hostname) => hostname === 'localhost';

export function getTenantRealm(
  hostname = window.location.hostname,
  storage = window.localStorage
) {
  if (isLocalhost(hostname)) return storage.getItem(REALM_KEY) || null;
  const [, realm] = /^([^.]+)-cboard\./.exec(hostname) || [];
  return realm || null;
}

// http://localhost:3001/<tenant> chooses a tenant for this browser, as in the provider portal
export function takeRealmFromPath(
  history,
  hostname = window.location.hostname
) {
  if (!isLocalhost(hostname)) return;
  const [, realm, rest] = /^\/([^/]*)(.*)$/.exec(history.location.pathname);
  if (ROUTES.includes(realm) || !/^[a-z0-9_-]+$/i.test(realm)) return;
  window.localStorage.setItem(REALM_KEY, realm);
  history.replace(rest || '/');
}
