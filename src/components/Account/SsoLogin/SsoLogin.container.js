import React from 'react';
import PropTypes from 'prop-types';
import { connect } from 'react-redux';
import { FormattedMessage } from 'react-intl';
import { v4 as uuidv4 } from 'uuid';
import API from '../../../api';
import { SIGN_IN_CANCELLED } from '../GuestBoards/guestBoards';
import messages from './SsoLogin.messages';
import {
  forgetOrganization,
  getAuthorizationUrl,
  getLastIssuer,
  getLoginPath,
  readCallback
} from './ssoFlow';
import { isSigningOut, startSession } from './SsoLogin.actions';
import { getTenantRealm } from '../../../tenant';
import '../JwtSsoLogin/JwtSsoLogin.css';

const SIGNED_OUT = ['login_required', 'interaction_required'];

/**
 * Both ends of a single sign-on: /sso/login?iss=... leaves for the issuer, and /sso/callback is
 * where the issuer sends the browser back to.
 */
export class SsoLoginContainer extends React.Component {
  static propTypes = {
    startSession: PropTypes.func.isRequired,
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
        const params = new URLSearchParams(location.search);
        const url = await getAuthorizationUrl({
          iss: params.get('iss'),
          organization: params.get('org'),
          returnTo: location.state?.returnTo
        });
        if (!isSigningOut()) redirect(url);
      }
    } catch (error) {
      if (error.code === SIGN_IN_CANCELLED) return history.replace('/');
      console.error('Single sign-on failed:', error.code || error.message);
      this.setState({ error });
    }
  }

  async finish(callback) {
    let data;
    try {
      data = await API.oidcLogin('', callback);
    } catch (error) {
      if (error.response?.status === 401) forgetOrganization();
      throw error;
    }
    window.cboardSessionId = uuidv4();
    await this.props.startSession(data);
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
    const params = new URLSearchParams(this.props.location.search);
    const iss = getTenantRealm() || params.get('iss') || getLastIssuer();
    return (
      <div className="JwtSsoContainer">
        <p>
          <FormattedMessage
            {...(signedOut ? messages.signedOut : messages.errorMessage)}
          />
        </p>
        {iss && (
          <a
            href={getLoginPath(iss, params.get('org'))}
            style={{ color: 'inherit' }}
          >
            <FormattedMessage {...messages.retry} />
          </a>
        )}
      </div>
    );
  }
}

export default connect(null, { startSession })(SsoLoginContainer);
