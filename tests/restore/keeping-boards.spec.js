import { expect, test } from '@playwright/test';
import {
  addTile,
  ann,
  closeDialogs,
  expectBoard,
  isLocal,
  issuer,
  other,
  signInAtKeycloak,
  site,
  skipSignIn,
  tenantSite,
  tileNamed
} from './helpers.js';

const signInLink = `${site}/sso/login?iss=${encodeURIComponent(issuer)}`;
const message = (page) =>
  page.getByRole('dialog').filter({ hasText: 'Boards on this device' });

test.describe('Boards made without signing in', () => {
  test('nobody is asked about boards they did not change', async ({ page }) => {
    await skipSignIn(page);
    await page.goto(signInLink);
    await signInAtKeycloak(page, ann);
    await page.waitForURL(`${site}/**`);
    await expectBoard(page);
    await expect(message(page)).toHaveCount(0);
  });

  for (const keep of [true, false]) {
    test(`a message comes before they are removed: ${keep ? 'cancel' : 'sign in'}`, async ({
      page
    }) => {
      let tile;
      await test.step('Somebody adds a tile without signing in', async () => {
        await skipSignIn(page);
        await closeDialogs(page);
        tile = await addTile(page);
      });
      await test.step('They sign in, and see the message', async () => {
        await page.goto(signInLink);
        await signInAtKeycloak(page, ann);
        await expect(message(page)).toBeVisible();
      });
      if (keep) {
        await test.step('After Cancel the tile is still there', async () => {
          await page.getByRole('button', { name: 'Cancel' }).click();
          await expect(message(page)).toHaveCount(0);
          await page.goto(`${site}/board/root`);
          await expect(tileNamed(page, tile)).toBeVisible();
        });
      } else {
        await test.step('After "Remove and sign in" they have their own boards', async () => {
          await page
            .getByRole('button', { name: 'Remove and sign in' })
            .click();
          await page.waitForURL(`${site}/**`);
          await expectBoard(page);
          await expect(tileNamed(page, tile)).toHaveCount(0);
        });
      }
    });
  }
});

test.describe('Changes made while offline, when the session runs out', () => {
  test.skip(!isLocal, 'would leave a tile in the account');
  const SECONDS = 20;

  // The first session gets a short life. Nothing uses its token before it is over.
  async function changeWhileOffline(page, context) {
    let expires;
    await test.step('Somebody signs in', async () => {
      await context.route('**/user/login/oidc', async (route) => {
        if (expires || route.request().method() !== 'POST') {
          return route.continue();
        }
        const response = await route.fetch();
        const user = await response.json();
        expires = Math.floor(Date.now() / 1000) + SECONDS;
        const payload = { id: user.id, email: user.email, exp: expires };
        const middle = Buffer.from(JSON.stringify(payload)).toString(
          'base64url'
        );
        await route.fulfill({
          response,
          json: { ...user, authToken: `x.${middle}.x` }
        });
      });
      await page.goto(tenantSite);
      await signInAtKeycloak(page, other);
      await page.waitForURL(`${tenantSite}/**`);
      await expectBoard(page);
      await closeDialogs(page);
      await context.setOffline(true);
    });
    const tile = await test.step('Offline, they add a tile', () =>
      addTile(page));
    await test.step('Their session runs out', () =>
      expect
        .poll(() => Date.now() / 1000 > expires + 1, { timeout: 30000 })
        .toBe(true));
    return tile;
  }

  test('the same person comes back online: the tile is there', async ({
    context,
    page
  }) => {
    const tile = await changeWhileOffline(page, context);
    await context.setOffline(false);
    await page.waitForTimeout(3000);
    await expect(tileNamed(page, tile)).toBeVisible();
  });

  test('somebody else signs in: they do not see the tile', async ({
    context,
    page
  }) => {
    const tile = await changeWhileOffline(page, context);
    await test.step('Online again, somebody else signs in', async () => {
      await context.clearCookies();
      await context.setOffline(false);
      await signInAtKeycloak(page, ann);
      await page.waitForURL(`${tenantSite}/**`);
      await expectBoard(page);
      await expect(tileNamed(page, tile)).toHaveCount(0);
    });
  });
});
