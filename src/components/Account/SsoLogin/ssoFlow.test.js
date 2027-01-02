import { webcrypto, createHash } from 'crypto';
import { TextEncoder } from 'util';
import API from '../../../api';
import {
  checkSignIn,
  getAuthorizationUrl,
  getLoginPath,
  getLogoutUrl,
  isTokenExpired,
  readCallback,
  setIdToken,
  setWorkAccount
} from './ssoFlow';

rs.mock('../../../api', () => ({
  __esModule: true,
  default: { getOidcLogin: rs.fn() }
}));

rs.mock('../../../tenant', () => ({
  getTenantRealm: () => window.localStorage.getItem('realm')
}));

const ISS = 'https://auth.example.test/realms/ecorp';

describe('ssoFlow', () => {
  beforeAll(() => {
    // jsdom has neither. Copying into its own array type is what digest() needs here.
    window.crypto = {
      getRandomValues: (array) => webcrypto.getRandomValues(array),
      subtle: {
        digest: async (name, data) =>
          createHash('sha256').update(Buffer.from(data)).digest()
      }
    };
    global.TextEncoder = TextEncoder;
  });

  beforeEach(() => {
    window.sessionStorage.clear();
    window.localStorage.clear();
    API.getOidcLogin.mockResolvedValue({
      iss: ISS,
      authorizationEndpoint: `${ISS}/auth?x=1`,
      endSessionEndpoint: `${ISS}/logout`,
      clientId: 'cboard',
      scope: 'openid'
    });
  });

  const start = async (options = { iss: ISS }) =>
    new URL(await getAuthorizationUrl(options)).searchParams;

  it('comes back with what the API needs', async () => {
    const params = await start({ iss: ISS, returnTo: '/board/1' });
    expect(API.getOidcLogin).toHaveBeenCalledWith({ iss: ISS });
    expect(params.get('x')).toBe('1');
    expect(params.get('response_type')).toBe('code');
    expect(params.get('prompt')).toBe(null);

    const { callback, returnTo } = readCallback(
      `?code=c1&state=${params.get('state')}&session_state=x`
    );
    expect(returnTo).toBe('/board/1');
    expect(callback).toEqual({
      iss: ISS,
      code: 'c1',
      nonce: params.get('nonce'),
      redirectUri: params.get('redirect_uri'),
      codeVerifier: expect.stringMatching(/^[\w-]{43}$/)
    });
    expect(params.get('code_challenge')).toBe(
      createHash('sha256').update(callback.codeVerifier).digest('base64url')
    );
    // only once
    expect(() => readCallback('?code=c1&state=')).toThrow('invalid_state');
  });

  it('keeps the chosen organization, also for signing in again', async () => {
    const signIn = async (options) => {
      const state = (await start(options)).get('state');
      return readCallback(`?code=c1&state=${state}`).callback.organization;
    };
    expect(await signIn({ iss: ISS })).toBe(undefined);
    expect(await signIn({ iss: ISS, organization: 'Clinic B' })).toBe(
      'Clinic B'
    );
    expect(await signIn({ iss: ISS })).toBe('Clinic B');
    expect(await signIn({ iss: ISS, organization: 'Clinic A' })).toBe(
      'Clinic A'
    );
    expect(getLoginPath(ISS, 'Clinic A')).toMatch(/&org=Clinic\+A$/);

    // That of one issuer means nothing at another
    API.getOidcLogin.mockResolvedValue({
      iss: 'https://api.example.test',
      authorizationEndpoint: 'https://api.example.test/auth'
    });
    expect(await signIn({ iss: 'https://api.example.test' })).toBe(undefined);

    const other = { iss: 'https://api.example.test' };
    await signIn({ ...other, organization: 'Clinic C' });
    setWorkAccount(false);
    expect(await signIn(other)).toBe(undefined);
  });

  it('refuses a callback that this tab did not ask for', async () => {
    expect(() => readCallback('?code=c1&state=s')).toThrow('invalid_state');
    expect(() => readCallback('?code=c1')).toThrow('invalid_state');
    await start();
    expect(() => readCallback('?code=c1&state=s')).toThrow('invalid_state');
  });

  it('reports what the issuer says', async () => {
    const state = async () => (await start()).get('state');
    const error = `?error=login_required&state=${await state()}`;
    expect(() => readCallback(error)).toThrow('login_required');
    const other = `?code=c&iss=https://evil.example&state=${await state()}`;
    expect(() => readCallback(other)).toThrow('invalid_issuer');
  });

  it("signs in to the tenant only, on a tenant's address", async () => {
    expect(getLoginPath(ISS)).toContain('?iss=');
    window.localStorage.setItem('realm', 'ecorp');
    expect(getLoginPath(ISS)).toBe('/sso/login');
    await start({ iss: 'https://other.example' });
    expect(API.getOidcLogin).toHaveBeenCalledWith({ realm: 'ecorp' });
  });

  it('asks in the background who is signed in', async () => {
    window.localStorage.setItem('realm', 'ecorp');
    const getFrame = async () => {
      await rs.waitFor(() =>
        expect(document.querySelector('iframe')).toBeTruthy()
      );
      const iframe = document.querySelector('iframe');
      const params = new URL(iframe.src).searchParams;
      expect(params.get('prompt')).toBe('none');
      const answer = (query, source = iframe.contentWindow) =>
        window.dispatchEvent(
          new MessageEvent('message', {
            data: `${params.get('redirect_uri')}?${query}&state=${params.get('state')}`,
            origin: window.location.origin,
            source
          })
        );
      return answer;
    };

    let check = checkSignIn();
    let answer = await getFrame();
    answer('code=forged', window);
    answer('code=c1');
    expect(await check).toMatchObject({ iss: ISS, code: 'c1' });
    expect(document.querySelector('iframe')).toBe(null);

    check = checkSignIn();
    answer = await getFrame();
    answer('error=login_required');
    await expect(check).rejects.toThrow('login_required');
  });

  it('knows where to sign out', async () => {
    expect(await getLogoutUrl()).toBe(null);
    window.localStorage.setItem('realm', 'ecorp');
    setIdToken('token');
    const url = new URL(await getLogoutUrl());
    expect(url.href.startsWith(`${ISS}/logout?`)).toBe(true);
    expect(url.searchParams.get('id_token_hint')).toBe('token');
    expect(url.searchParams.get('post_logout_redirect_uri')).toBe(
      `${window.location.origin}/`
    );
  });

  it('knows an expired token', () => {
    const token = (exp) => `x.${window.btoa(JSON.stringify({ exp }))}.x`;
    expect(isTokenExpired(token(1))).toBe(true);
    expect(isTokenExpired(token(Date.now()))).toBe(false);
    expect(isTokenExpired(token(undefined))).toBe(false);
    expect(isTokenExpired(null)).toBe(false);
  });
});
