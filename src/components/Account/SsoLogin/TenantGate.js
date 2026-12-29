import React from 'react';
import PropTypes from 'prop-types';
import { connect } from 'react-redux';
import { Redirect } from 'react-router-dom';
import { FormattedMessage } from 'react-intl';
import { v4 as uuidv4 } from 'uuid';
import { getUser, isLogged } from '../../App/App.selectors';
import { getTenantRealm } from '../../../tenant';
import { followTenantSession } from './SsoLogin.actions';
import messages from './SsoLogin.messages';
import '../JwtSsoLogin/JwtSsoLogin.css';

const SIGN_IN_PATHS = ['/sso/login', '/sso/callback'];

/**
 * On a tenant's address nobody gets past this without being signed in to the tenant. Each time the
 * app starts, it asks Keycloak whether they still are. If not, what they have on this device stays, out of sight,
 * until somebody signs in.
 */
export class TenantGate extends React.Component {
  static propTypes = {
    children: PropTypes.node,
    followTenantSession: PropTypes.func.isRequired,
    authToken: PropTypes.string,
    isLogged: PropTypes.bool,
    location: PropTypes.object.isRequired
  };

  realm = getTenantRealm();
  state = {
    isReady: !this.realm || !this.props.isLogged || this.isSigningIn(),
    mustSignIn: this.isSigningIn()
  };

  isSigningIn() {
    return SIGN_IN_PATHS.includes(this.props.location.pathname);
  }

  async componentDidMount() {
    if (this.state.isReady) return;
    window.cboardSessionId = uuidv4();
    const isSignedIn =
      !window.navigator.onLine || (await this.props.followTenantSession());
    this.setState({ isReady: true, mustSignIn: !isSignedIn });
  }

  componentDidUpdate({ authToken }) {
    // Every sign-in gives a new token
    if (this.state.mustSignIn && authToken !== this.props.authToken) {
      this.setState({ mustSignIn: false });
    }
  }

  render() {
    const { children, isLogged, location } = this.props;
    if (!this.state.isReady) {
      return (
        <div className="JwtSsoContainer">
          <FormattedMessage {...messages.loading} />
        </div>
      );
    }
    const mustSignIn = !isLogged || this.state.mustSignIn;
    if (this.realm && mustSignIn && !this.isSigningIn()) {
      const { pathname, search } = location;
      const isPage = !/^\/(login|sso)/.test(pathname);
      const returnTo = isPage ? pathname + search : '/';
      return <Redirect to={{ pathname: '/sso/login', state: { returnTo } }} />;
    }
    return children;
  }
}

const mapStateToProps = (state) => ({
  authToken: getUser(state)?.authToken,
  isLogged: isLogged(state)
});

export default connect(mapStateToProps, { followTenantSession })(TenantGate);
