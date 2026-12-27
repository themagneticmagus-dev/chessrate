const { app, BrowserWindow, desktopCapturer, session, shell } = require('electron');
const path = require('node:path');

const DEFAULT_APP_URL =
  'https://ais-pre-hh2gwfvg6xf4g24uzgbbuo-407962646247.asia-east1.run.app';

function resolveTargetUrl() {
  const candidate = process.env.TEMPO_APP_URL || DEFAULT_APP_URL;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // Fallback to default URL if invalid
  }
  return DEFAULT_APP_URL;
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 920,
    minHeight: 620,
    title: 'Tempo — AI Move Evaluator',
    backgroundColor: '#14161b',
    autoHideMenuBar: true,
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  // Enable seamless desktop screen sharing inside Electron for live move evaluation
  session.defaultSession.setDisplayMediaRequestHandler(
    async (_request, callback) => {
      try {
        const sources = await desktopCapturer.getSources({
          types: ['screen', 'window'],
          thumbnailSize: { width: 320, height: 180 },
        });
        if (sources.length > 0) {
          callback({ video: sources[0] });
          return;
        }
      } catch (err) {
        console.error('Desktop capture error:', err);
      }
      callback({});
    },
    { useSystemPicker: true },
  );

  // Open external links in default browser
  win.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const parsed = new URL(url);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        void shell.openExternal(url);
      }
    } catch {
      // Ignore malformed URLs
    }
    return { action: 'deny' };
  });

  void win.loadURL(resolveTargetUrl());
}

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
