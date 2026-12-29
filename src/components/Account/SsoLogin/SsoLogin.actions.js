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

// Starts the session of the user in data. If it is the one who was here before, everything on this device stays,
// also what is not saved on the server yet.
export function startSession(data) {
  return async (dispatch, getState) => {
    const user = getUser(getState());
    if (user.id === data.id) {
      dispatch(updateUserData({ ...user, authToken: data.authToken }));
      return;
    }
    if (user.id) await dispatch(logout());
    await dispatch(login({ activatedData: data }, 'oidcLogin'));
  };
}

// Makes our session follow the one at the tenant's Keycloak. Returns false if the user has to sign in there.
export function followTenantSession() {
  return async (dispatch) => {
    let data;
    try {
      data = await API.oidcLogin('', await checkSignIn());
    } catch (error) {
      const isRefused =
        error.response?.status === 401 ||
        (!!error.code && !error.isAxiosError && error.code !== 'timeout');
      // If a server can't be reached, go on with the session that there is
      if (!isRefused)
        console.error('Could not check the sign-in:', error.message);
      return !isRefused;
    }
    await dispatch(startSession(data));
    return true;
  };
}
