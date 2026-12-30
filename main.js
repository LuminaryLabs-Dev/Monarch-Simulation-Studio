const { app, BrowserWindow, dialog, ipcMain } = require("electron");
const fs = require("node:fs/promises");
const path = require("node:path");

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1480,
    height: 940,
    minWidth: 1080,
    minHeight: 700,
    backgroundColor: "#101316",
    title: "Monarch Simulation Studio",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  mainWindow.loadFile(path.join(__dirname, "dist", "index.html"));
}

ipcMain.handle("monarch:save-export", async (_event, payload) => {
  if (!payload || typeof payload.content !== "string" || typeof payload.fileName !== "string" || !/\.(obj|json|monarch)$/.test(payload.fileName)) throw new Error("Invalid export payload");
  const result = await dialog.showSaveDialog(mainWindow, {
    defaultPath: path.basename(payload.fileName),
    filters: [{ name: "Studio files", extensions: [path.extname(payload.fileName).slice(1)] }]
  });
  if (result.canceled || !result.filePath) return null;
  await fs.writeFile(result.filePath, payload.content, "utf8");
  return result.filePath;
});

app.whenReady().then(createWindow);
app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
