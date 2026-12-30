# Signing in and keeping boards

What RESTORE-Skills adds to CBoard, checked in a real browser. The other folders here have upstream's own tests.

## Watch it

```bash
npm ci
npx playwright install chromium
REACT_APP_DEV_API_URL=http://localhost:3088 npm run build
npm run test:signin:watch
```

A browser opens and goes through the checks one after the other, slowly. For a list where you choose a check and go back
and forth through its steps, use `npm run test:signin -- --ui`. To run all of them quickly, use `npm run test:signin`,
and see the videos with `npx playwright show-report playwright-report-restore`.

## What it runs against

- **Stand-ins (default):** `stand-ins.mjs` takes the place of Keycloak and the API, so nothing else has to run. GitHub does this on every push. It shows whether the web app is right, not whether the others are.
- **The real ones on this computer:** if something already serves CBoard on port 3001, the checks use that.
- **A deployed CBoard:** give its addresses and two users that are only for tests. Checks that would leave something in an account are skipped. No videos or traces are kept, unless `SLOW` is set.

```bash
export CBOARD_URL=https://cboard.stage.example.com
export CBOARD_TENANT_URL=https://customer-cboard.stage.example.com
export CBOARD_ISSUER=https://keycloak.stage.example.com/realms/customer
export CBOARD_USER=... CBOARD_PASSWORD=... CBOARD_OTHER_USER=... CBOARD_OTHER_PASSWORD=...
npm run test:signin
```

The test users need a Keycloak login without a one-time code.
