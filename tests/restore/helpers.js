import { randomUUID } from 'node:crypto';
import { expect } from '@playwright/test';

const env = process.env;
// Without CBOARD_URL, everything is on this computer
export const site = (env.CBOARD_URL || 'http://localhost:3001').replace(
  /\/$/,
  ''
);
export const tenantSite = (
  env.CBOARD_TENANT_URL || 'http://ecorp-cboard.localhost:3001'
).replace(/\/$/, '');
export const issuer = env.CBOARD_ISSUER || 'http://localhost:8083/realms/ecorp';
export const isLocal = !env.CBOARD_URL;
export const ann = {
  name: env.CBOARD_USER || 'ann',
  password: env.CBOARD_PASSWORD || 'pw'
};
export const other = {
  name: env.CBOARD_OTHER_USER || (isLocal ? 'newbie' : ''),
  password: env.CBOARD_OTHER_PASSWORD || (isLocal ? 'pw' : '')
};

export async function signInAtKeycloak(page, user) {
  await page.waitForURL(`${issuer}/**`);
  await page.fill('#username', user.name);
  await page.fill('#password', user.password);
  await page.click('#kc-login');
}

export async function expectBoard(page) {
  await expect(page.locator('.Tile').first()).toBeVisible();
}

// Every sign-in that the API answers, also those in the background
export function collectSignIns(page) {
  const signIns = [];
  page.on('response', async (response) => {
    const request = response.request();
    if (
      request.method() === 'POST' &&
      new URL(response.url()).pathname.endsWith('/user/login/oidc')
    ) {
      const user = response.ok() ? await response.json() : {};
      signIns.push({ status: response.status(), id: user.id });
    }
  });
  return signIns;
}

// Addresses that the tab itself opened, not its frames
export function collectVisits(page) {
  const visits = [];
  page.on('request', (request) => {
    if (request.isNavigationRequest() && request.frame() === page.mainFrame()) {
      visits.push(request.url());
    }
  });
  return visits;
}

// Tours and notices open on top of the board whenever they like. The last one is on top of the others.
export async function closeDialogs(page) {
  const close = page
    .getByRole('button', { name: /^(close tour|got it|continue editing)$/i })
    .last();
  await page.addLocatorHandler(close, () => close.click());
}

export async function skipSignIn(page) {
  await page.goto(site);
  await page.getByText(/skip for now/i).click();
  await expectBoard(page);
}

// The lock against children wants four clicks in quick succession
export async function unlock(page) {
  const lock = page.locator('.Navbar button').last();
  await expect(async () => {
    if ((await lock.getAttribute('aria-label')) !== 'Lock') {
      await lock.click({ clickCount: 4, timeout: 8000 });
    }
    await expect(lock).toHaveAttribute('aria-label', 'Lock', { timeout: 1500 });
  }).toPass();
}

// Returns its name, which no other check uses: accounts keep the tiles of earlier runs
export async function addTile(page) {
  const name = `Check ${randomUUID().slice(0, 8)}`;
  await unlock(page);
  await page.getByRole('button', { name: 'Add Tile' }).click();
  const dialog = page.getByRole('dialog').first();
  await dialog.locator('input#label, input[name=label]').first().fill(name);
  await dialog.getByRole('button', { name: /^save$/i }).click();
  await expect(tileNamed(page, name)).toBeVisible();
  return name;
}

export const tileNamed = (page, name) =>
  page.locator('.Tile', { hasText: name });
