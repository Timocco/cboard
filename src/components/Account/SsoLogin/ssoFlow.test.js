import { webcrypto, createHash } from 'crypto';
import { TextEncoder } from 'util';
import API from '../../../api';
import { getAuthorizationUrl, readCallback, isTokenExpired } from './ssoFlow';

jest.mock('../../../api', () => ({
  __esModule: true,
  default: { getOidcLogin: jest.fn() }
}));

const ISS = 'https://auth.example.test/realms/ecorp';

describe('ssoFlow', () => {
  beforeAll(() => {
    // jsdom has neither. Copying into its own array type is what digest() needs here.
    window.crypto = {
      getRandomValues: array => webcrypto.getRandomValues(array),
      subtle: {
        digest: async (name, data) =>
          createHash('sha256')
            .update(Buffer.from(data))
            .digest()
      }
    };
    global.TextEncoder = TextEncoder;
  });

  beforeEach(() => {
    window.sessionStorage.clear();
    API.getOidcLogin.mockResolvedValue({
      authorizationEndpoint: `${ISS}/auth?x=1`,
      clientId: 'cboard',
      scope: 'openid'
    });
  });

  it('comes back with what the API needs', async () => {
    const { searchParams } = new URL(await getAuthorizationUrl(ISS));
    expect(searchParams.get('x')).toBe('1');
    expect(searchParams.get('response_type')).toBe('code');
    expect(searchParams.get('prompt')).toBe(null);

    const callback = readCallback(
      `?code=c1&state=${searchParams.get('state')}&session_state=x`
    );
    expect(callback).toEqual({
      iss: ISS,
      code: 'c1',
      nonce: searchParams.get('nonce'),
      redirectUri: searchParams.get('redirect_uri'),
      codeVerifier: expect.stringMatching(/^[\w-]{43}$/)
    });
    expect(searchParams.get('code_challenge')).toBe(
      createHash('sha256')
        .update(callback.codeVerifier)
        .digest('base64')
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace('=', '')
    );
    // only once
    expect(() => readCallback('?code=c1&state=')).toThrow('invalid_state');
  });

  it('refuses a callback that this tab did not ask for', async () => {
    expect(() => readCallback('?code=c1&state=s')).toThrow('invalid_state');
    expect(() => readCallback('?code=c1')).toThrow('invalid_state');
    await getAuthorizationUrl(ISS);
    expect(() => readCallback('?code=c1&state=s')).toThrow('invalid_state');
  });

  it('reports what the issuer says', async () => {
    const state = async () =>
      new URL(await getAuthorizationUrl(ISS)).searchParams.get('state');
    const error = `?error=login_required&state=${await state()}`;
    expect(() => readCallback(error)).toThrow('login_required');
    const other = `?code=c&iss=https://evil.example&state=${await state()}`;
    expect(() => readCallback(other)).toThrow('invalid_issuer');
  });

  it('knows an expired token', () => {
    const token = exp => `x.${window.btoa(JSON.stringify({ exp }))}.x`;
    expect(isTokenExpired(token(1))).toBe(true);
    expect(isTokenExpired(token(Date.now()))).toBe(false);
    expect(isTokenExpired(token(undefined))).toBe(false);
    expect(isTokenExpired(null)).toBe(false);
  });
});
