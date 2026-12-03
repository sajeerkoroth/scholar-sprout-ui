# ScholarSprout Web

Angular 22 PWA for ScholarSprout (zoneless, signals, service worker). One client of the ScholarSprout API; native apps come later as separate repos.

## Run it on your Mac

```bash
npm ci
npm start            # http://localhost:4200, /api proxied to the API on :8080
npm test             # unit tests (Vitest)
npx ng build         # production build in dist/
```

Run the API next to it (`../scholar-sprout-api`, `./mvnw spring-boot:run`).

**Testing on a tablet over home Wi-Fi:** PKCE needs the browser's Web Crypto API, which works only on `localhost` or HTTPS. So for a tablet, run `npm start -- --ssl` and open `https://<your-mac-ip>:4200` (accept the certificate warning once). Add that address as a redirect URI and web origin on the `scholarsprout-web` client in the dev realm.

## Login

Authorization Code + PKCE against Keycloak:

- `ng serve` (development): realm **`scholarsprout-dev`**, which holds all test users
- `ng build` (production): realm **`scholarsprout`**

The access token is attached only to calls to `/api/v1`.

## API types

Types come from the API's OpenAPI spec, never written by hand. After the API spec changes:

```bash
npm run api:types    # reads ../scholar-sprout-api/openapi/scholarsprout-api.yaml
```

Commit the regenerated `src/app/core/api/schema.ts` with the screens that use it.

## Delivery

On a pull request, CI tests and builds. On merge to `main`, CI also pushes `ghcr.io/<owner>/scholarsprout-web:<sha>`. The infra repo decides which tag runs on the VPS.
