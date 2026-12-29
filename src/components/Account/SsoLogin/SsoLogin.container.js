import React from 'react';
import PropTypes from 'prop-types';
import { connect } from 'react-redux';
import { FormattedMessage } from 'react-intl';
import { v4 as uuidv4 } from 'uuid';
import { login, logout } from '../Login/Login.actions';
import messages from './SsoLogin.messages';
import {
  getAuthorizationUrl,
  getLastIssuer,
  getLoginPath,
  readCallback
} from './ssoFlow';
import { isSigningOut } from './SsoLogin.actions';
import { isLogged } from '../../App/App.selectors';
import { getTenantRealm } from '../../../tenant';
import '../JwtSsoLogin/JwtSsoLogin.css';

const SIGNED_OUT = ['login_required', 'interaction_required'];

/**
 * Both ends of a single sign-on: /sso/login?iss=... leaves for the issuer, and /sso/callback is
 * where the issuer sends the browser back to.
 */
export class SsoLoginContainer extends React.Component {
  static propTypes = {
    isLogged: PropTypes.bool,
    login: PropTypes.func.isRequired,
    logout: PropTypes.func.isRequired,
    history: PropTypes.object.isRequired,
    location: PropTypes.object.isRequired,
    redirect: PropTypes.func
  };

  static defaultProps = {
    redirect: (url) => window.location.replace(url)
  };

  state = { error: null };

  async componentDidMount() {
    const { history, location, redirect } = this.props;
    try {
      if (location.pathname === '/sso/callback') {
        const { callback, returnTo } = readCallback(location.search);
        await this.finish(callback);
        history.replace(returnTo || '/');
      } else {
        const iss = new URLSearchParams(location.search).get('iss');
        const url = await getAuthorizationUrl({
          iss,
          returnTo: location.state?.returnTo
        });
        if (!isSigningOut()) redirect(url);
      }
    } catch (error) {
      console.error('Single sign-on failed:', error.code || error.message);
      this.setState({ error });
    }
  }

  async finish(callback) {
    const { isLogged, login, logout } = this.props;
    if (isLogged) await logout();
    window.cboardSessionId = uuidv4();
    await login({ email: '', password: callback }, 'oidcLogin');
  }

  render() {
    const { error } = this.state;
    if (!error) {
      return (
        <div className="JwtSsoContainer">
          <FormattedMessage {...messages.loading} />
        </div>
      );
    }
    const signedOut = SIGNED_OUT.includes(error.code);
    const iss =
      getTenantRealm() ||
      new URLSearchParams(this.props.location.search).get('iss') ||
      getLastIssuer();
    return (
      <div className="JwtSsoContainer">
        <p>
          <FormattedMessage
            {...(signedOut ? messages.signedOut : messages.errorMessage)}
          />
        </p>
        {iss && (
          <a href={getLoginPath(iss)} style={{ color: 'inherit' }}>
            <FormattedMessage {...messages.retry} />
          </a>
        )}
      </div>
    );
  }
}

const mapStateToProps = (state) => ({
  isLogged: isLogged(state)
});

const mapDispatchToProps = {
  login,
  logout
};

export default connect(mapStateToProps, mapDispatchToProps)(SsoLoginContainer);
