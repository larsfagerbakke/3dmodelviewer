const { app, BrowserWindow, Menu, dialog, ipcMain } = require('electron');
const fs = require('fs');
const path = require('path');

// Must match the .desktop file name so GNOME/Wayland can pick up the icon.
app.setName('3dmodelviewer');
app.setDesktopName('3dmodelviewer.desktop');
app.commandLine.appendSwitch('ozone-platform-hint', 'auto');

let win;
const SUPPORTED = ['stl', 'gcode', 'gco', 'nc'];

function readModel(filePath) {
  const buf = fs.readFileSync(filePath);
  return { name: path.basename(filePath), ext: path.extname(filePath).slice(1).toLowerCase(), data: buf };
}

async function openDialog() {
  const { canceled, filePaths } = await dialog.showOpenDialog(win, {
    title: 'Open 3D model',
    properties: ['openFile'],
    filters: [{ name: '3D models', extensions: SUPPORTED }, { name: 'All files', extensions: ['*'] }],
  });
  if (!canceled && filePaths[0]) sendFile(filePaths[0]);
}

function sendFile(filePath) {
  try {
    win.webContents.send('model:loaded', readModel(filePath));
  } catch (e) {
    dialog.showErrorBox('Could not open file', String(e.message || e));
  }
}

function createWindow() {
  win = new BrowserWindow({
    width: 1200, height: 800, backgroundColor: '#1e1f24', title: '3D Model Viewer', icon: path.join(__dirname, 'assets', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false,
    },
  });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));

  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'File', submenu: [
      { label: 'Open…', accelerator: 'CmdOrCtrl+O', click: openDialog },
      { type: 'separator' }, { role: 'quit' } ] },
    { label: 'View', submenu: [
      { label: 'Reset camera', accelerator: 'CmdOrCtrl+R', click: () => win.webContents.send('view:reset') },
      { role: 'togglefullscreen' }, { role: 'toggleDevTools' } ] },
  ]));

  const arg = process.argv.slice(app.isPackaged ? 1 : 2).find(a => !a.startsWith('-') && fs.existsSync(a));
  if (arg) win.webContents.once('did-finish-load', () => sendFile(path.resolve(arg)));
}

ipcMain.on('dialog:open', openDialog);
ipcMain.on('file:open-path', (_e, p) => sendFile(p));

app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
