// Production build (ng build). Pilot (docs#45): signs in at the scholarsprout-dev realm, which the API trusts.
// Move to the scholarsprout realm together with the API's SCHOLARSPROUT_ISSUER_URI (needs a user sub remap).
export const environment = {
  production: true,
  // Served under /scholarsprout/ on the shared app host; host Nginx strips the prefix (docs#49).
  apiBaseUrl: '/scholarsprout/api/v1',
  auth: {
    authority: 'https://auth.scholarstride.org/realms/scholarsprout-dev',
    clientId: 'scholarsprout-web',
  },
};
