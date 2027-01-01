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
        fonts: ['./node_modules/@expo-google-fonts/inter/400Regular/Inter_400Regular.ttf', 'assets/fonts/local.ttf'],
        ios: { fonts: ['@expo-google-fonts/dm-sans/400Regular/DMSans_400Regular.ttf'] },
        android: {
          fonts: [
            '@expo-google-fonts/lora/400Regular/Lora_400Regular.ttf',
            {
              fontFamily: 'Geist',
              path: '@expo-google-fonts/geist/400Regular/Geist_400Regular.ttf',
              fontDefinitions: [
                { weight: 400 },
                {
                  path: '../../node_modules/@expo-google-fonts/geist-mono/700Bold/GeistMono_700Bold.ttf',
                  weight: 700,
                },
              ],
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
