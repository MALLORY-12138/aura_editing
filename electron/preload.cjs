const { contextBridge, webFrame } = require('electron');

webFrame.setVisualZoomLevelLimits(1, 1);
webFrame.setZoomFactor(1);

contextBridge.exposeInMainWorld('desktopApp', {
  platform: process.platform,
  fixedWidth: 1440,
  fixedHeight: 960,
});
