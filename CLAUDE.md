# scholar-sprout-ui

Angular PWA for ScholarSprout (zoneless, signals, service worker). Shared rules and non-negotiables:
`../scholar-sprout-docs/CLAUDE.md`. Versions: read `package.json` (Angular 22.x, Vitest); never assume them.

## Commands
- `npm ci` once; `npm start` — http://localhost:4200, `/api` proxied to the API on :8080
- `npm test` — Vitest unit tests. Check before any PR: `npm test && npx ng build`
- `npm run api:types` — regenerate `src/app/core/api/schema.ts` from `../scholar-sprout-api/openapi/scholarsprout-api.yaml`

## Layout
- `src/app/core/api/` — one service per API area; types from `schema.ts` only (see `me.service.ts`)
- `src/app/core/auth/` — Keycloak PKCE login (`angular-auth-oidc-client`); dev realm in `ng serve`, and in `ng build` too for the pilot (docs#45)
- `src/app/features/<feature>/` — standalone components, one folder per screen

## Rules
- Never hand-write API types or edit `schema.ts`. Spec changes happen in the api repo first.
- Zoneless: use signals and `inject()`; no NgModules, no `zone.js`.
- No business rules here (points, mastery, caps): show what the API returns.
- The UI is for children aged 7–11: big targets, short text, no ads or external links.
- Follow existing components for style; if no example exists, check angular.dev instead of guessing.
