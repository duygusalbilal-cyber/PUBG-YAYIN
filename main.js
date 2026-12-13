"use strict";
/* PUBG YAYIN — Windows uygulaması (Electron) */
const { app, BrowserWindow, globalShortcut, dialog, shell, Menu } = require("electron");
const { createServer, PORT } = require("./src/server");

app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required");
if (!app.requestSingleInstanceLock()) app.quit();

let win = null, server = null;

function createWindow() {
  win = new BrowserWindow({
    width: 1280, height: 900, minWidth: 900, minHeight: 600, backgroundColor: "#0b0c0f", title: "PUBG YAYIN",
    autoHideMenuBar: true, webPreferences: { backgroundThrottling: false, contextIsolation: true }
  });
  Menu.setApplicationMenu(null);
  win.loadURL(`http://127.0.0.1:${PORT}/panel`);
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: "deny" }; });
  win.on("closed", () => { win = null; });
}

app.on("second-instance", () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });

app.whenReady().then(async () => {
  server = createServer({ dataDir: app.getPath("userData") });
  try { await server.listen(); }
  catch (e) {
    dialog.showErrorBox("PUBG YAYIN açılamadı", e.code === "EADDRINUSE" ? `${PORT} numaralı bağlantı noktası kullanımda. Uygulama zaten açık olabilir; görev çubuğunu kontrol et.` : e.message);
    app.quit(); return;
  }
  const keys = { "CommandOrControl+Shift+K": { cmd: "kill", delta: 1 }, "CommandOrControl+Shift+J": { cmd: "kill", delta: -1 }, "CommandOrControl+Shift+C": { cmd: "chicken", delta: 1 }, "CommandOrControl+Shift+M": { cmd: "newMatch" } };
  for (const [acc, m] of Object.entries(keys)) globalShortcut.register(acc, () => server.command(m));
  createWindow();
});

app.on("will-quit", () => { globalShortcut.unregisterAll(); });
app.on("window-all-closed", async () => { if (server) await server.close().catch(() => { }); app.quit(); });
