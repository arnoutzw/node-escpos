const path = require('node:path');
const { app, BrowserWindow, ipcMain } = require('electron');

function createWindow() {
  const window = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1180,
    minHeight: 760,
    backgroundColor: '#f4f1e8',
    title: 'Receipt Studio',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  window.loadFile(path.join(__dirname, 'index.html'));
}

ipcMain.handle('receipt:print', async (_event, receipt) => {
  const { sendReceiptToPrinter } = await import('./printer-client.js');
  return sendReceiptToPrinter(receipt);
});

ipcMain.handle('briefing:get', async (_event, options = {}) => {
  const { getDailyBriefing } = await import('./daily-briefing.js');
  return getDailyBriefing(options);
});

ipcMain.handle('briefing:print', async (_event, options = {}) => {
  const { printDailyBriefing } = await import('./briefing-printer.js');
  return printDailyBriefing(options);
});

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
