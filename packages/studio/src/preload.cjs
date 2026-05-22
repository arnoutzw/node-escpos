const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('receiptStudio', {
  print(receipt) {
    return ipcRenderer.invoke('receipt:print', receipt);
  }
});
