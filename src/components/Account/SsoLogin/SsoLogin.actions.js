import API from '../../../api';
import { updateUserData } from '../../App/App.actions';
import { getUser } from '../../App/App.selectors';
import { login, logout } from '../Login/Login.actions';
import { checkSignIn, getLogoutUrl } from './ssoFlow';

let signingOut = false;
export const isSigningOut = () => signingOut;

const leave = (url) => window.location.replace(url);

// The user's own sign-out. On a tenant's address it also ends the session at Keycloak, or they would be signed in
// again right away.
export function signOut(redirect = leave) {
  return async (dispatch) => {
    let url = null;
    try {
      url = await getLogoutUrl();
    } catch (error) {
      console.error('Could not sign out of the tenant:', error.message);
    }
    signingOut = !!url;
    await dispatch(logout());
    if (url) redirect(url);
  };
}

// Makes our session follow the one at the tenant's Keycloak: same user, other user, or nobody.
export function followTenantSession() {
  return async (dispatch, getState) => {
    let data;
    try {
      data = await API.oidcLogin('', await checkSignIn());
    } catch (error) {
      const isRefused =
        error.response?.status === 401 ||
        (!!error.code && !error.isAxiosError && error.code !== 'timeout');
      // If a server can't be reached, go on with the session that there is
      if (isRefused) await dispatch(logout());
      else console.error('Could not check the sign-in:', error.message);
      return;
    }
    const user = getUser(getState());
    if (user.id === data.id) {
      dispatch(updateUserData({ ...user, authToken: data.authToken }));
    } else {
      await dispatch(logout());
      await dispatch(login({ activatedData: data }, 'oidcLogin'));
    }
  };
}
