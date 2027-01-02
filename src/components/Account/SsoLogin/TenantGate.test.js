import React from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route } from 'react-router-dom';
import { IntlProvider } from 'react-intl';
import { getTenantRealm } from '../../../tenant';
import { TenantGate } from './TenantGate';

rs.mock('../../../tenant', () => ({ getTenantRealm: rs.fn() }));

const renderAt = (path, props) =>
  render(
    <IntlProvider locale="en">
      <MemoryRouter initialEntries={[path]}>
        <Route
          render={({ location }) => (
            <TenantGate
              location={location}
              followTenantSession={rs.fn()}
              {...props}
            >
              app at {location.pathname} from {location.state?.returnTo}
            </TenantGate>
          )}
        />
      </MemoryRouter>
    </IntlProvider>
  );

describe('TenantGate', () => {
  it('lets everyone in without a tenant', () => {
    getTenantRealm.mockReturnValue(null);
    renderAt('/');
    expect(screen.getByText(/app at \//)).toBeInTheDocument();
  });

  it.each([
    ['/board/1', '/board/1'],
    ['/login-signup', '/'],
    ['/sso/jwt/x', '/']
  ])(
    'sends whoever is not signed in from %s to the tenant',
    (path, returnTo) => {
      getTenantRealm.mockReturnValue('ecorp');
      renderAt(path);
      expect(
        screen.getByText(`app at /sso/login from ${returnTo}`)
      ).toBeInTheDocument();
    }
  );

  it('shows nothing before it knows who is signed in', async () => {
    getTenantRealm.mockReturnValue('ecorp');
    let finish;
    const followTenantSession = () =>
      new Promise((resolve) => (finish = resolve));
    renderAt('/', { isLogged: true, followTenantSession });
    expect(screen.queryByText(/app at/)).not.toBeInTheDocument();
    finish(true);
    expect(await screen.findByText('app at / from')).toBeInTheDocument();
  });

  it('asks a user whose session at the tenant is over to sign in', async () => {
    getTenantRealm.mockReturnValue('ecorp');
    renderAt('/board/1', {
      isLogged: true,
      followTenantSession: async () => false
    });
    expect(
      await screen.findByText('app at /sso/login from /board/1')
    ).toBeInTheDocument();
  });

  it('does not let the last user in who left the sign-in', () => {
    getTenantRealm.mockReturnValue('ecorp');
    const props = { isLogged: true, followTenantSession: rs.fn() };
    const at = (pathname, authToken) => (
      <IntlProvider locale="en">
        <MemoryRouter>
          <TenantGate
            {...props}
            authToken={authToken}
            location={{ pathname, search: '' }}
          >
            boards
          </TenantGate>
        </MemoryRouter>
      </IntlProvider>
    );
    const { rerender } = render(at('/sso/callback', 'old'));
    rerender(at('/', 'old'));
    expect(screen.queryByText('boards')).not.toBeInTheDocument();
    rerender(at('/sso/callback', 'new'));
    rerender(at('/', 'new'));
    expect(screen.getByText('boards')).toBeInTheDocument();
  });
});
