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
    backgroundColor: "#0b1018",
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

ipcMain.handle("monarch:open-project", async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ["openFile"],
    filters: [{ name: "Monarch projects", extensions: ["monarch", "nexus", "json"] }]
  });
  if (result.canceled || !result.filePaths[0]) return null;
  const filePath = result.filePaths[0];
  const content = await fs.readFile(filePath, "utf8");
  return { filePath, fileName: path.basename(filePath), content };
});

ipcMain.handle("monarch:open-data", async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ["openFile", "multiSelections"],
    filters: [
      { name: "Simulation data", extensions: ["json", "csv", "ndjson"] },
      { name: "All files", extensions: ["*"] }
    ]
  });
  if (result.canceled) return [];
  return Promise.all(result.filePaths.map(async filePath => ({
    filePath,
    fileName: path.basename(filePath),
    content: await fs.readFile(filePath, "utf8")
  })));
});

ipcMain.handle("monarch:save-export", async (_event, payload) => {
  if (!payload || typeof payload.content !== "string") throw new Error("Invalid export payload");
  const result = await dialog.showSaveDialog(mainWindow, {
    defaultPath: payload.fileName || "monarch-export.json",
    filters: [{ name: "JSON", extensions: ["json"] }]
  });
  if (result.canceled || !result.filePath) return null;
  await fs.writeFile(result.filePath, payload.content, "utf8");
  return result.filePath;
});

app.whenReady().then(createWindow);
app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
