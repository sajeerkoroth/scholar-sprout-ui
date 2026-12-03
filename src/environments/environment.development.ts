// Development (ng serve). Login uses the scholarsprout-dev realm, which holds all test users.
export const environment = {
  production: false,
  apiBaseUrl: '/api/v1', // proxied to http://localhost:8080 by proxy.conf.json
  auth: {
    authority: 'https://auth.scholarstride.org/realms/scholarsprout-dev',
    clientId: 'scholarsprout-web',
  },
};
