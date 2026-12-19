import { provideAuth, withAppInitializerAuthCheck, LogLevel } from 'angular-auth-oidc-client';
import { environment } from '../../../environments/environment';

/**
 * Keycloak login with Authorization Code + PKCE (S256). The token is attached only to
 * calls to our own API (secureRoutes), never to third-party URLs.
 */
export const provideScholarSproutAuth = () =>
  provideAuth(
    {
      config: {
        authority: environment.auth.authority,
        clientId: environment.auth.clientId,
        // The app's base URL (base href), not the origin: production lives under /scholarsprout/ (docs#49).
        redirectUrl: document.baseURI,
        postLogoutRedirectUri: document.baseURI,
        // No offline_access: on shared devices a login must end with the Keycloak session.
        scope: 'openid profile',
        responseType: 'code',
        silentRenew: true,
        useRefreshToken: true,
        renewTimeBeforeTokenExpiresInSeconds: 30,
        secureRoutes: [environment.apiBaseUrl],
        logLevel: environment.production ? LogLevel.Warn : LogLevel.Debug,
      },
    },
    withAppInitializerAuthCheck(),
  );
