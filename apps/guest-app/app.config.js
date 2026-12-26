// EAS file variable or an ignored local file. Never bundle a Firebase service account.
module.exports = ({ config }) => {
  const enabled = process.env.EXPO_PUBLIC_ENABLE_FCM === 'true';
  if (!enabled) return config;
  return {
    ...config,
    android: { ...config.android, googleServicesFile: process.env.GOOGLE_SERVICES_JSON || './google-services.json' },
    plugins: [...config.plugins, ['expo-notifications', { defaultChannel: 'requests' }]],
  };
};
