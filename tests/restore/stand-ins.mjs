// Stands in for Keycloak and the API, and serves ./build as CloudFront does, so that the sign-in checks run anywhere,
// without secrets. With --web-only it just serves ./build, next to a real Keycloak and API. It has just enough of both for these checks, and no security at all: never put it on a network.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

const KEYCLOAK = 'http://localhost:8083';
const REALM = `${KEYCLOAK}/realms/ecorp`;
const OPENID = '/realms/ecorp/protocol/openid-connect';
const BUILD = path.resolve('build');
const TYPES = {
  '.css': 'text/css',
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml'
};
const users = {
  ann: { id: '6b0000000000000000000001', name: 'Ann Test' },
  newbie: { id: '6b0000000000000000000002', name: 'New Person' }
};
const codes = new Map();
const base64Url = (value) =>
  Buffer.from(JSON.stringify(value)).toString('base64url');

function isExpired(authorization = '') {
  const [, payload] = authorization.split('.');
  if (!payload) return false;
  return JSON.parse(Buffer.from(payload, 'base64url')).exp * 1000 < Date.now();
}

async function readBody(req) {
  let body = '';
  for await (const chunk of req) body += chunk;
  return body;
}

function listen(port, handle) {
  http
    .createServer((req, res) => {
      const url = new URL(req.url, `http://${req.headers.host}`);
      handle(req, res, url).catch((error) => {
        console.error(req.method, url.pathname, error);
        res.writeHead(500).end();
      });
    })
    .listen(port);
}

listen(3001, async (req, res, url) => {
  let file = path.join(BUILD, path.normalize(decodeURIComponent(url.pathname)));
  if (
    !file.startsWith(BUILD) ||
    !fs.existsSync(file) ||
    fs.statSync(file).isDirectory()
  ) {
    file = path.join(BUILD, 'index.html');
  }
  const type = TYPES[path.extname(file)] || 'application/octet-stream';
  res.writeHead(200, { 'content-type': type, 'cache-control': 'no-cache' });
  fs.createReadStream(file).pipe(res);
});

if (process.argv.includes('--web-only')) {
  console.log('Serving ./build on http://localhost:3001');
} else {
  standIn();
}

function standIn() {
  listen(8083, async (req, res, url) => {
    const query = url.searchParams;
    const redirect = (to, headers = {}) =>
      res.writeHead(302, { location: to, ...headers }).end();
    if (url.pathname === `${OPENID}/logout`) {
      return redirect(query.get('post_logout_redirect_uri'), {
        'set-cookie': 'user=; Path=/; Max-Age=0'
      });
    }
    if (url.pathname !== `${OPENID}/auth`) return res.writeHead(404).end();

    const answer = (params, headers) => {
      const to = new URL(query.get('redirect_uri'));
      const all = { ...params, state: query.get('state'), iss: REALM };
      Object.entries(all).forEach(([k, v]) => to.searchParams.set(k, v));
      redirect(to.href, headers);
    };
    const signIn = (user, headers) => {
      const code = randomUUID();
      codes.set(code, user);
      answer({ code }, headers);
    };
    const [, session] = /user=(\w+)/.exec(req.headers.cookie || '') || [];
    if (users[session]) return signIn(session);
    if (query.get('prompt') === 'none') {
      return answer({ error: 'login_required' });
    }
    if (req.method === 'POST') {
      const form = new URLSearchParams(await readBody(req));
      const user = form.get('username');
      if (users[user] && form.get('password') === 'pw') {
        // As Keycloak does, so that CBoard can ask in a frame who is signed in
        const cookie = `user=${user}; Path=/; HttpOnly; SameSite=None; Secure`;
        return signIn(user, { 'set-cookie': cookie });
      }
    }
    res.writeHead(200, { 'content-type': 'text/html' }).end(`<!doctype html>
    <title>Sign in to ecorp</title><h1>Stand-in for Keycloak: ecorp</h1>
    <form method="post"><input id="username" name="username">
    <input id="password" name="password" type="password">
    <button id="kc-login">Sign In</button></form>`);
  });

  listen(3088, async (req, res, url) => {
    const send = (status, body) =>
      res
        .writeHead(status, {
          'access-control-allow-origin': req.headers.origin || '*',
          'access-control-allow-headers':
            req.headers['access-control-request-headers'] || '*',
          'access-control-allow-methods': 'GET,POST,PUT,DELETE',
          'content-type': 'application/json'
        })
        .end(JSON.stringify(body));
    if (req.method === 'OPTIONS') return send(200, {});
    const route = `${req.method} ${url.pathname}`;
    const body = await readBody(req);
    if (isExpired(req.headers.authorization)) {
      return send(403, { message: 'Error: Access Denied' });
    }

    if (route === 'GET /user/login/oidc') {
      const { iss, realm } = Object.fromEntries(url.searchParams);
      if (iss !== REALM && realm !== 'ecorp') {
        return send(401, { message: 'Unknown issuer' });
      }
      return send(200, {
        iss: REALM,
        clientId: 'cboard',
        scope: 'openid profile email',
        authorizationEndpoint: `${KEYCLOAK}${OPENID}/auth`,
        endSessionEndpoint: `${KEYCLOAK}${OPENID}/logout`
      });
    }
    if (route === 'POST /user/login/oidc') {
      const { code } = JSON.parse(body);
      const user = users[codes.get(code)];
      codes.delete(code);
      if (!user) return send(401, { message: 'Could not sign in' });
      const email = `${user.name.split(' ')[0].toLowerCase()}@example.test`;
      const exp = Math.floor(Date.now() / 1000) + 12 * 3600;
      return send(200, {
        ...user,
        email,
        role: 'user',
        boards: [],
        communicators: [],
        settings: {},
        isFirstLogin: false,
        authToken: `x.${base64Url({ id: user.id, email, exp })}.x`,
        idToken: 'x.y.z'
      });
    }
    // What people make is kept in the browser, and sent here again when it changes
    if (req.method === 'POST' || req.method === 'PUT') {
      const sent = body ? JSON.parse(body) : {};
      return send(200, { ...sent, id: sent.id || randomUUID() });
    }
    return send(200, { data: [], total: 0 });
  });
}
