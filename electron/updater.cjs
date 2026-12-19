// Updates for the installed desktop app.
//
// Windows and the Linux AppImage update themselves: the app checks on
// start-up and every few hours, downloads a newer version in the background
// and installs it on the next restart (or right away when the user clicks
// "Restart now").
//
// macOS (not code signed, so it can't replace itself) and the Linux .deb
// (installed by the system package manager) only look for a newer release and
// offer to open its download page.
//
// Every release has the Windows files, but macOS and Linux files are only
// added to major releases. So macOS and Linux look for the newest release
// that has their own files, and never offer a release they can't install.
const { app, ipcMain, net, shell } = require('electron');

const SIX_HOURS = 6 * 60 * 60 * 1000;
const REPO = 'OpenToolHub/OpenToolPDF';
const RELEASES_PAGE = `https://github.com/${REPO}/releases/latest`;

const selfUpdating = process.platform === 'win32' || (process.platform === 'linux' && !!process.env.APPIMAGE);

/** 1.2.10 > 1.2.9 */
function newer(a, b) {
  const pa = String(a).split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b).split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0);
  return false;
}

function setupUpdates(getWindow) {
  const send = (status) => {
    const w = getWindow();
    if (w && !w.isDestroyed()) w.webContents.send('update-status', status);
  };

  ipcMain.handle('app-info', () => ({ version: app.getVersion(), canUpdate: app.isPackaged }));

  // Running from source (npm run desktop): nothing to update.
  if (!app.isPackaged) {
    ipcMain.handle('check-updates', () => send({ state: 'unsupported' }));
    ipcMain.handle('install-update', () => {});
    return;
  }

  if (!selfUpdating) return setupNotifyOnly(send);
  if (process.platform === 'linux') return setupAppImage(send);

  const { autoUpdater } = require('electron-updater');
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on('checking-for-update', () => send({ state: 'checking' }));
  autoUpdater.on('update-available', (info) => send({ state: 'downloading', version: info.version, percent: 0 }));
  autoUpdater.on('update-not-available', () => send({ state: 'latest', version: app.getVersion() }));
  autoUpdater.on('download-progress', (p) => send({ state: 'downloading', percent: Math.round(p.percent) }));
  autoUpdater.on('update-downloaded', (info) => send({ state: 'ready', version: info.version }));
  autoUpdater.on('error', (err) => {
    const message = String(err?.message || err).split('\n')[0];
    // Before the first GitHub Release exists there is nothing newer to find.
    if (/no published versions/i.test(message)) return send({ state: 'latest', version: app.getVersion() });
    send({ state: 'error', message });
  });

  const check = () => autoUpdater.checkForUpdates().catch(() => {});
  ipcMain.handle('check-updates', check);
  // Install silently (no installer window) and start the app again afterwards.
  ipcMain.handle('install-update', () => autoUpdater.quitAndInstall(true, true));

  setTimeout(check, 5_000);
  setInterval(check, SIX_HOURS);
}

/**
 * The newest published release with a file this copy can use, as
 * { version, page, tag }, or null when there is none.
 */
async function newestReleaseWith(fileName) {
  const res = await net.fetch(`https://api.github.com/repos/${REPO}/releases?per_page=50`, {
    headers: { Accept: 'application/vnd.github+json' },
  });
  if (!res.ok) throw new Error(`GitHub answered ${res.status}`);
  return pickRelease(await res.json(), fileName);
}

/** Pure part of newestReleaseWith, kept separate so it can be tested. */
function pickRelease(releases, fileName) {
  let best = null;
  for (const r of releases) {
    if (r.draft || r.prerelease) continue;
    if (!(r.assets || []).some((a) => fileName(a.name))) continue;
    const version = String(r.tag_name || '').replace(/^v/, '');
    if (!best || newer(version, best.version)) best = { version, page: r.html_url, tag: r.tag_name };
  }
  return best;
}

/** The file a release must have for this copy of the app. */
function ownFile() {
  if (process.platform === 'darwin') return (n) => n.endsWith(`-mac-${process.arch}.dmg`);
  if (process.platform === 'linux') return (n) => n.endsWith('-linux-amd64.deb');
  return () => true;
}

/**
 * Linux AppImage: find the newest release that has Linux files, then let
 * electron-updater download the AppImage from that release.
 */
function setupAppImage(send) {
  const { autoUpdater } = require('electron-updater');
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on('update-available', (info) => send({ state: 'downloading', version: info.version, percent: 0 }));
  autoUpdater.on('update-not-available', () => send({ state: 'latest', version: app.getVersion() }));
  autoUpdater.on('download-progress', (p) => send({ state: 'downloading', percent: Math.round(p.percent) }));
  autoUpdater.on('update-downloaded', (info) => send({ state: 'ready', version: info.version }));
  autoUpdater.on('error', (err) => send({ state: 'error', message: String(err?.message || err).split('\n')[0] }));

  let busy = false;
  const check = async () => {
    if (busy) return;
    busy = true;
    send({ state: 'checking' });
    try {
      const release = await newestReleaseWith((n) => n === 'latest-linux.yml');
      if (!release || !newer(release.version, app.getVersion())) {
        send({ state: 'latest', version: app.getVersion() });
      } else {
        autoUpdater.setFeedURL({
          provider: 'generic',
          url: `https://github.com/${REPO}/releases/download/${release.tag}`,
        });
        await autoUpdater.checkForUpdates();
      }
    } catch (err) {
      send({ state: 'error', message: String(err?.message || err).split('\n')[0] });
    } finally {
      busy = false;
    }
  };
  ipcMain.handle('check-updates', check);
  ipcMain.handle('install-update', () => autoUpdater.quitAndInstall(true, true));
  setTimeout(check, 5_000);
  setInterval(check, SIX_HOURS);
}

/** macOS and .deb: tell the user about a new release and link to it. */
function setupNotifyOnly(send) {
  let page = RELEASES_PAGE;
  const check = async () => {
    send({ state: 'checking' });
    try {
      const release = await newestReleaseWith(ownFile());
      if (release && newer(release.version, app.getVersion())) {
        if (release.page) page = release.page;
        send({ state: 'available', version: release.version });
      } else {
        send({ state: 'latest', version: app.getVersion() });
      }
    } catch (err) {
      send({ state: 'error', message: String(err?.message || err) });
    }
  };
  ipcMain.handle('check-updates', check);
  // "Download" opens the release page in the browser.
  ipcMain.handle('install-update', () => shell.openExternal(page));
  setTimeout(check, 5_000);
  setInterval(check, SIX_HOURS);
}

module.exports = { setupUpdates, pickRelease };
