import { expect, test } from '@playwright/test';
import {
  ann,
  closeDialogs,
  collectSignIns,
  collectVisits,
  expectBoard,
  isLocal,
  issuer,
  other,
  signInAtKeycloak,
  site,
  tenantSite
} from './helpers.js';

test('a customer signs in at their own address and works with the default boards', async ({
  page
}) => {
  const signIns = collectSignIns(page);
  await test.step("The customer's address leads to their Keycloak", async () => {
    await page.goto(tenantSite);
    await signInAtKeycloak(page, ann);
  });
  await test.step('Then the default boards open', async () => {
    await page.waitForURL(`${tenantSite}/**`);
    await expectBoard(page);
    await expect(
      page.locator('.Tile', { hasText: 'Restore' }).first()
    ).toBeVisible();
    expect(signIns).toHaveLength(1);
    expect(signIns[0].status).toBe(200);
  });
  await test.step('A folder opens', async () => {
    await closeDialogs(page);
    await page
      .getByRole('button', { name: 'food', exact: true })
      .first()
      .click();
    await expect(page).not.toHaveURL(/\/board\/root$/);
    await expectBoard(page);
  });
  await test.step('After a reload they are still signed in, without leaving the page', async () => {
    const visits = collectVisits(page);
    await page.reload();
    await expectBoard(page);
    expect(visits.filter((url) => !url.startsWith(tenantSite))).toEqual([]);
    await expect.poll(() => signIns.length).toBe(2);
    expect(signIns[1].id).toBe(signIns[0].id);
  });
  await test.step('A link to another page opens that page', async () => {
    await page.goto(`${tenantSite}/settings/about`);
    await expect(page).toHaveURL(`${tenantSite}/settings/about`);
  });
  await test.step('Signing out also ends the session at Keycloak', async () => {
    await page.goto(`${tenantSite}/settings`);
    await page
      .getByRole('button', { name: /log ?out/i })
      .first()
      .click();
    await page.waitForURL(`${issuer}/**`);
    await expect(page.locator('#username')).toBeVisible();
  });
});

test('when the session at Keycloak is over, the next person gets their own account', async ({
  context,
  page
}) => {
  test.skip(!other.name, 'needs a second user');
  const signIns = collectSignIns(page);
  await test.step('The first person signs in', async () => {
    await page.goto(tenantSite);
    await signInAtKeycloak(page, ann);
    await page.waitForURL(`${tenantSite}/**`);
    await expectBoard(page);
  });
  await test.step('Their session at Keycloak ends', async () => {
    await context.clearCookies({ domain: new URL(issuer).hostname });
    await page.reload();
  });
  await test.step('Somebody else signs in', async () => {
    await signInAtKeycloak(page, other);
    await page.waitForURL(`${tenantSite}/**`);
    await expectBoard(page);
    expect(signIns.at(-1).id).not.toBe(signIns[0].id);
  });
});

test('while Keycloak is down, people who are signed in go on', async ({
  context,
  page
}) => {
  await test.step('Signing in', async () => {
    await page.goto(tenantSite);
    await signInAtKeycloak(page, ann);
    await page.waitForURL(`${tenantSite}/**`);
    await expectBoard(page);
  });
  await test.step('Keycloak stops answering, and the board still opens', async () => {
    await context.route(`${issuer}/**`, (route) => route.abort());
    await page.reload();
    await expectBoard(page);
    await expect(page).toHaveURL(new RegExp(`^${tenantSite}/`));
  });
});

test("an unknown customer's address shows a message", async ({ page }) => {
  test.skip(!isLocal, 'needs an address that no customer has');
  const visits = collectVisits(page);
  await page.goto(tenantSite.replace('ecorp', 'nosuch'));
  await expect(page.locator('.JwtSsoContainer')).toContainText(
    'An error has occurred'
  );
  expect(visits.length).toBeLessThan(4);
});

test('without a customer in the address, nobody has to sign in', async ({
  page
}) => {
  await page.goto(site);
  await expect(page.getByText(/skip for now/i)).toBeVisible();
  await expect(page.getByText(/google|facebook|apple/i)).toHaveCount(0);
  await page.getByText(/skip for now/i).click();
  await expectBoard(page);
});
