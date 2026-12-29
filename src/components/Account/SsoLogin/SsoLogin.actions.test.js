import API from '../../../api';
import { checkSignIn } from './ssoFlow';
import { followTenantSession } from './SsoLogin.actions';
import { login, logout } from '../Login/Login.actions';

rs.mock('../../../api', () => ({
  __esModule: true,
  default: { oidcLogin: rs.fn() }
}));
rs.mock('./ssoFlow', () => ({ checkSignIn: rs.fn(), getLogoutUrl: rs.fn() }));
rs.mock('../Login/Login.actions', () => ({ login: rs.fn(), logout: rs.fn() }));

const user = { id: 'u1', name: 'Ann', authToken: 'old' };

async function follow() {
  const dispatch = rs.fn();
  await followTenantSession()(dispatch, () => ({ app: { userData: user } }));
  return dispatch.mock.calls.map(([action]) => action);
}

describe('followTenantSession', () => {
  beforeEach(() => {
    login.mockReturnValue('login');
    logout.mockReturnValue('logout');
    checkSignIn.mockResolvedValue({ code: 'c' });
  });

  it('renews the session of the same user, and leaves the boards alone', async () => {
    API.oidcLogin.mockResolvedValue({ ...user, authToken: 'new' });
    const [action, ...rest] = await follow();
    expect(action.userData).toEqual({ ...user, authToken: 'new' });
    expect(rest).toEqual([]);
  });

  it('switches to another user', async () => {
    API.oidcLogin.mockResolvedValue({ id: 'u2' });
    expect(await follow()).toEqual(['logout', 'login']);
  });

  it.each([
    ['login_required', 'nobody is signed in', ['logout']],
    ['timeout', 'there is no answer', []]
  ])('%s: %s', async (code, _, expected) => {
    checkSignIn.mockRejectedValue(Object.assign(new Error(code), { code }));
    expect(await follow()).toEqual(expected);
  });

  it.each([
    [401, ['logout']],
    [502, []],
    [undefined, []]
  ])('the API answers %s', async (status, expected) => {
    API.oidcLogin.mockRejectedValue(
      Object.assign(new Error('x'), {
        isAxiosError: true,
        code: 'ERR',
        response: status && { status }
      })
    );
    expect(await follow()).toEqual(expected);
  });
});
