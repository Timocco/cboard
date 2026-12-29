import React from 'react';
import PropTypes from 'prop-types';
import { connect } from 'react-redux';
import { Redirect } from 'react-router-dom';
import { FormattedMessage } from 'react-intl';
import { v4 as uuidv4 } from 'uuid';
import { isLogged } from '../../App/App.selectors';
import { getTenantRealm } from '../../../tenant';
import { followTenantSession } from './SsoLogin.actions';
import messages from './SsoLogin.messages';
import '../JwtSsoLogin/JwtSsoLogin.css';

const SIGN_IN_PATHS = ['/sso/login', '/sso/callback'];

/**
 * On a tenant's address nobody gets past this without being signed in to the tenant. Each time the
 * app starts, it asks Keycloak whether they still are.
 */
export class TenantGate extends React.Component {
  static propTypes = {
    children: PropTypes.node,
    followTenantSession: PropTypes.func.isRequired,
    isLogged: PropTypes.bool,
    location: PropTypes.object.isRequired
  };

  realm = getTenantRealm();
  state = {
    isReady: !this.realm || !this.props.isLogged || this.isSigningIn()
  };

  isSigningIn() {
    return SIGN_IN_PATHS.includes(this.props.location.pathname);
  }

  async componentDidMount() {
    if (this.state.isReady) return;
    window.cboardSessionId = uuidv4();
    if (window.navigator.onLine) await this.props.followTenantSession();
    this.setState({ isReady: true });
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
    if (this.realm && !isLogged && !this.isSigningIn()) {
      const { pathname, search } = location;
      const isPage = !/^\/(login|sso)/.test(pathname);
      const returnTo = isPage ? pathname + search : '/';
      return <Redirect to={{ pathname: '/sso/login', state: { returnTo } }} />;
    }
    return children;
  }
}

const mapStateToProps = (state) => ({ isLogged: isLogged(state) });

export default connect(mapStateToProps, { followTenantSession })(TenantGate);
