const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('receiptStudio', {
  print(receipt) {
    return ipcRenderer.invoke('receipt:print', receipt);
  },
  getDailyBriefing(options) {
    return ipcRenderer.invoke('briefing:get', options);
  },
  printDailyBriefing(options) {
    return ipcRenderer.invoke('briefing:print', options);
  }
});
