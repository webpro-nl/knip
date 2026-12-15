const config = {
  name: 'Knip',
  platforms: ['android'],
  updates: {
    url: 'https://u.expo.dev/00000000-0000-0000-0000-000000000000',
  },
  androidNavigationBar: {
    visible: true,
  },
  android: {
    userInterfaceStyle: 'dark',
  },
  plugins: [
    'expo-camera',
    [
      'expo-router',
      {
        root: 'src/routes',
      },
    ],
  ],
};

export default config;
