import path from 'node:path';
import withFunction from './plugins/withFunction';

const config = {
  name: 'Knip',
  notification: {
    color: '#ffffff',
  },
  userInterfaceStyle: 'automatic',
  ios: {
    backgroundColor: '#ffffff',
  },
  plugins: [
    ['@config-plugins/detox', { subdomains: '*' }],
    '@sentry/react-native/expo',
    ['expo-splash-screen', { backgroundColor: '#ffffff' }],
    [
      'expo-font',
      {
        ios: { fonts: ['@expo-google-fonts/dm-sans/400Regular/DMSans_400Regular.ttf', 'assets/fonts/local.ttf'] },
        android: {
          fonts: [
            {
              fontFamily: 'DMSans-Regular',
              fontDefinitions: [{ path: '@expo-google-fonts/inter/400Regular.ttf', weight: 400 }],
            },
          ],
        },
      },
    ],
    './plugins/withAndroidManifest',
    ['./plugins/withIosEntitlements', { team: 'knip' }],
    path.join(__dirname, 'plugins/withAbsolute'),
    withFunction,
  ],
};

export default config;
