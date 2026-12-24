// app.json holds the settings. This only adds the Firebase file, which lives in Expo and not in this public repo.
module.exports = ({ config }) => ({
  ...config,
  android: { ...config.android, ...(process.env.GOOGLE_SERVICES_JSON ? { googleServicesFile: process.env.GOOGLE_SERVICES_JSON } : null) },
});
