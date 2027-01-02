import API from '../../../api';
import { checkSignIn } from './ssoFlow';
import { followTenantSession, startSession } from './SsoLogin.actions';
import { login, logout } from '../Login/Login.actions';

rs.mock('../../../api', () => ({
  __esModule: true,
  default: { oidcLogin: rs.fn() }
}));
rs.mock('./ssoFlow', () => ({ checkSignIn: rs.fn(), getLogoutUrl: rs.fn() }));
rs.mock('../Login/Login.actions', () => ({ login: rs.fn(), logout: rs.fn() }));

const user = { id: 'u1', name: 'Ann', authToken: 'old' };

// Runs a thunk, and returns the plain actions and its result
async function run(thunk, userData = user) {
  const actions = [];
  const dispatch = (action) =>
    typeof action === 'function'
      ? action(dispatch, () => ({ app: { userData } }))
      : actions.push(action);
  const result = await dispatch(thunk);
  return { actions, result };
}

describe('followTenantSession', () => {
  beforeEach(() => {
    login.mockReturnValue('login');
    logout.mockReturnValue('logout');
    checkSignIn.mockResolvedValue({ code: 'c' });
  });

  it('renews the session of the same user, and leaves the boards alone', async () => {
    API.oidcLogin.mockResolvedValue({ ...user, authToken: 'new' });
    const { actions, result } = await run(followTenantSession());
    expect(actions).toHaveLength(1);
    expect(actions[0].userData).toEqual({ ...user, authToken: 'new' });
    expect(result).toBe(true);
  });

  it('switches to another user', async () => {
    API.oidcLogin.mockResolvedValue({ id: 'u2' });
    expect(await run(followTenantSession())).toEqual({
      actions: ['logout', 'login'],
      result: true
    });
  });

  it('starts the first session on a device', async () => {
    const { actions } = await run(startSession({ id: 'u1' }), {});
    expect(actions).toEqual(['login']);
  });

  it.each([
    ['login_required', 'nobody is signed in', false],
    ['timeout', 'there is no answer', true]
  ])('%s: %s', async (code, _, expected) => {
    checkSignIn.mockRejectedValue(Object.assign(new Error(code), { code }));
    // Never signs out, which would drop changes that are not saved yet
    expect(await run(followTenantSession())).toEqual({
      actions: [],
      result: expected
    });
  });

  it.each([
    [401, false],
    [502, true],
    [undefined, true]
  ])('the API answers %s', async (status, expected) => {
    API.oidcLogin.mockRejectedValue(
      Object.assign(new Error('x'), {
        isAxiosError: true,
        code: 'ERR',
        response: status && { status }
      })
    );
    expect(await run(followTenantSession())).toEqual({
      actions: [],
      result: expected
    });
  });
});
