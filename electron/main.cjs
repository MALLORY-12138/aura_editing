const { app, BrowserWindow, Menu } = require('electron');
const path = require('path');

const FIXED_WIDTH = 1440;
const FIXED_HEIGHT = 960;

let mainWindow = null;

function configureApplicationMenu() {
  if (process.platform === 'darwin') {
    const template = [
      { role: 'appMenu' },
      {
        label: 'Edit',
        submenu: [
          { role: 'undo' },
          { role: 'redo' },
          { type: 'separator' },
          { role: 'cut' },
          { role: 'copy' },
          { role: 'paste' },
          { role: 'selectAll' },
        ],
      },
    ];
    Menu.setApplicationMenu(Menu.buildFromTemplate(template));
  } else {
    Menu.setApplicationMenu(null);
  }
}

function createMainWindow() {
  const win = new BrowserWindow({
    width: FIXED_WIDTH,
    height: FIXED_HEIGHT,
    minWidth: FIXED_WIDTH,
    minHeight: FIXED_HEIGHT,
    maxWidth: FIXED_WIDTH,
    maxHeight: FIXED_HEIGHT,
    useContentSize: true,
    resizable: false,
    minimizable: true,
    maximizable: false,
    fullscreenable: false,
    frame: true,
    autoHideMenuBar: true,
    backgroundColor: '#0b0b0f',
    title: 'Tidal Bloom',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  if (process.platform !== 'darwin') {
    win.setMenuBarVisibility(false);
  }

  win.setResizable(false);
  win.setMaximizable(false);
  win.setFullScreenable(false);

  win.on('will-resize', (event) => {
    event.preventDefault();
  });

  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

  win.webContents.on('did-finish-load', () => {
    win.webContents.setVisualZoomLevelLimits(1, 1);
    win.webContents.setZoomFactor(1);
  });

  win.webContents.on('before-input-event', (event, input) => {
    const mod = input.control || input.meta;
    if (input.key === 'F11') {
      event.preventDefault();
      return;
    }
    if (mod && (input.key === '+' || input.key === '-' || input.key === '=' || input.key === '0')) {
      event.preventDefault();
      return;
    }
    if (process.platform === 'darwin' && input.control && input.meta && input.key.toLowerCase() === 'f') {
      event.preventDefault();
    }
  });

  win.once('ready-to-show', () => {
    win.setContentSize(FIXED_WIDTH, FIXED_HEIGHT);
    win.center();
    win.show();
  });

  const devServerUrl = process.env.VITE_DEV_SERVER_URL;
  if (devServerUrl) {
    win.loadURL(devServerUrl);
  } else {
    win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  win.on('closed', () => {
    mainWindow = null;
  });

  mainWindow = win;
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) {
        mainWindow.restore();
      }
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    configureApplicationMenu();
    createMainWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createMainWindow();
      }
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
