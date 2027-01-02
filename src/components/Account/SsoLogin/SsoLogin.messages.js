import { defineMessages } from 'react-intl';

export default defineMessages({
  loading: {
    id: 'cboard.components.SsoLogin.loading',
    defaultMessage: 'Loading...'
  },
  errorMessage: {
    id: 'cboard.components.SsoLogin.errorMessage',
    defaultMessage: 'An error has occurred...'
  },
  signedOut: {
    id: 'cboard.components.SsoLogin.signedOut',
    defaultMessage:
      'You are signed out of RESTORE-Skills. Please sign in there, and open the communication board again.'
  },
  retry: {
    id: 'cboard.components.SsoLogin.retry',
    defaultMessage: 'Try again'
  }
});
