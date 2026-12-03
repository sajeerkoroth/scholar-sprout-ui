// Production build (ng build). The web app talks to the production realm only.
export const environment = {
  production: true,
  apiBaseUrl: '/api/v1',
  auth: {
    authority: 'https://auth.scholarstride.org/realms/scholarsprout',
    clientId: 'scholarsprout-web',
  },
};
