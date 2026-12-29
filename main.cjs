const { app, BrowserWindow, dialog, ipcMain, shell } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

function createWindow() {
  const win = new BrowserWindow({ width: 1120, height: 820, minWidth: 760, minHeight: 600,
    backgroundColor: '#f2f5f8', title: 'Camera Daybook', webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false } });
  win.loadFile('index.html');
}
app.whenReady().then(() => { createWindow(); app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) createWindow(); }); });
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });

ipcMain.handle('pick-folder', async () => {
  const result = await dialog.showOpenDialog({ properties: ['openDirectory'] });
  return result.canceled ? null : result.filePaths[0];
});
ipcMain.handle('scan-folder', async (_event, folder) => {
  const videos = [];
  const allowed = new Set(['.mp4', '.m4v', '.mov', '.avi', '.mkv', '.webm', '.wmv', '.mpg', '.mpeg']);
  async function walk(dir, depth = 0) {
    if (depth > 12 || videos.length >= 12000) return;
    let entries;
    try { entries = await fs.readdir(dir, { withFileTypes: true }); } catch { return; }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) await walk(full, depth + 1);
      else if (entry.isFile() && allowed.has(path.extname(entry.name).toLowerCase())) {
        // DVR files can contain both a start and end timestamp, for example
        // 20261220000000_20261220235959. Use the first date only so each file
        // appears once, and accept compact or separated YYYYMMDD dates.
        const dateSource = `${entry.name} ${path.relative(folder, full)}`;
        const match = dateSource.match(/((?:19|20)\d{2})[-_.]?(0[1-9]|1[0-2])[-_.]?(0[1-9]|[12]\d|3[01])/);
        if (match) {
          const channel = entry.name.match(/(?:^|[_\W])ch(\d+)(?=[_\W]|$)/i);
          videos.push({
            date: `${match[1]}-${match[2]}-${match[3]}`,
            path: full,
            name: entry.name,
            camera: channel ? `CAM${channel[1]}` : null
          });
        }
      }
    }
  }
  await walk(folder);
  return videos;
});
ipcMain.handle('open-video', async (_event, file) => {
  try { await fs.access(file); return pathToFileURL(file).href; } catch { return null; }
});
ipcMain.handle('open-external', async (_event, url) => { await shell.openExternal(url); });
