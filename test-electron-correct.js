// This is the correct way to import electron in a main process file
const { app, BrowserWindow } = require('electron/main');

console.log('Electron app:', typeof app);

if (app) {
  app.whenReady().then(() => {
    console.log('Electron app is ready');
    const mainWindow = new BrowserWindow({
      width: 800,
      height: 600,
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true
      }
    });

    mainWindow.loadURL('https://www.google.com');
  });
} else {
  console.error('Electron app is not available');
}