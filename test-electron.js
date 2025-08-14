const { app, BrowserWindow } = require('electron');

console.log('Electron app:', typeof app);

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