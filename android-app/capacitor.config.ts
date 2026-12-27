import type { CapacitorConfig } from '@capacitor/cli';

const appUrl =
  process.env.TEMPO_APP_URL ||
  'https://ais-pre-hh2gwfvg6xf4g24uzgbbuo-407962646247.asia-east1.run.app';

const config: CapacitorConfig = {
  appId: 'com.tempo.moveevaluator',
  appName: 'Tempo',
  webDir: 'www',
  server: {
    url: appUrl,
    cleartext: false,
  },
  android: {
    backgroundColor: '#14161b',
  },
};

export default config;
