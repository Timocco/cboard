import { createMemoryHistory } from 'history';
import { getTenantRealm, takeRealmFromPath } from './tenant';

describe('tenant', () => {
  beforeEach(() => window.localStorage.clear());

  it.each([
    ['ecorp-cboard.restoreskills.com', 'ecorp'],
    ['ecorp-cboard.stage.restoreskills.com', 'ecorp'],
    ['ecorp-cboard.localhost', 'ecorp'],
    ['cboard.restoreskills.com', null],
    ['cboard.stage.restoreskills.com', null],
    ['cboard.my-domain.com', null],
    ['127.0.0.1', null]
  ])('%s is of tenant %s', (hostname, realm) => {
    expect(getTenantRealm(hostname)).toBe(realm);
  });

  it('is chosen by the path on localhost', () => {
    expect(getTenantRealm('localhost')).toBe(null);
    for (const path of ['/', '/settings/people', '/board/x', '/favicon.ico']) {
      const history = createMemoryHistory({ initialEntries: [path] });
      takeRealmFromPath(history, 'localhost');
      expect(history.location.pathname).toBe(path);
    }
    expect(getTenantRealm('localhost')).toBe(null);

    const history = createMemoryHistory({ initialEntries: ['/ecorp'] });
    takeRealmFromPath(history, 'localhost');
    expect(history.location.pathname).toBe('/');
    expect(getTenantRealm('localhost')).toBe('ecorp');
  });
});
