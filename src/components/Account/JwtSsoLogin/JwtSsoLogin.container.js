import React from 'react';
import PropTypes from 'prop-types';
import { connect } from 'react-redux';
import { FormattedMessage } from 'react-intl';
import { v4 as uuidv4 } from 'uuid';
import { login, logout } from '../Login/Login.actions';
import { SIGN_IN_CANCELLED } from '../GuestBoards/guestBoards';
import messages from './JwtSsoLogin.messages';
import { getUser } from '../../App/App.selectors';
import './JwtSsoLogin.css';

export class JwtSsoLoginContainer extends React.Component {
  static propTypes = {
    user: PropTypes.object,
    login: PropTypes.func.isRequired,
    logout: PropTypes.func.isRequired,
    history: PropTypes.object.isRequired,
    match: PropTypes.object.isRequired
  };

  type = 'ssoLogin';
  token = this.props.match.params.token;
  state = { hasErrors: false };

  async componentDidMount() {
    const { history, login, logout, user } = this.props;
    window.cboardSessionId = uuidv4();
    if (user.email) await logout();
    try {
      await login({ email: this.type, password: this.token }, this.type);
      history.replace('/');
    } catch (error) {
      if (error.code === SIGN_IN_CANCELLED) return history.replace('/');
      this.setState({ hasErrors: true });
      setTimeout(() => history.replace('/'), 3000);
    }
  }

  render() {
    return (
      <div className="JwtSsoContainer">
        <FormattedMessage
          {...(this.state.hasErrors ? messages.errorMessage : messages.loading)}
        />
      </div>
    );
  }
}

const mapStateToProps = (state) => ({
  user: getUser(state)
});

const mapDispatchToProps = {
  login,
  logout
};

export default connect(
  mapStateToProps,
  mapDispatchToProps
)(JwtSsoLoginContainer);
