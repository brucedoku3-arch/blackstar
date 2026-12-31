const { app, BrowserWindow, dialog, shell } = require('electron');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

let mainWindow = null;
let server = null;
let serverRoot = null;
const smokeTestMode = process.argv.includes('--smoke-test');

const hasSingleInstanceLock = app.requestSingleInstanceLock();
if (!hasSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.wasm': 'application/wasm',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ico': 'image/x-icon',
};

function countFilesWithExtension(directory, extension) {
  if (!fs.existsSync(directory)) return 0;
  let count = 0;
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) count += countFilesWithExtension(fullPath, extension);
    else if (entry.isFile() && path.extname(entry.name).toLowerCase() === extension) count += 1;
  }
  return count;
}

function requestLocalAsset(port, pathname) {
  return new Promise((resolve, reject) => {
    const request = http.get({ hostname: '127.0.0.1', port, path: pathname }, (response) => {
      const chunks = [];
      response.on('data', (chunk) => chunks.push(chunk));
      response.on('end', () => resolve({
        statusCode: response.statusCode || 0,
        body: Buffer.concat(chunks),
      }));
    });
    request.setTimeout(12000, () => request.destroy(new Error('Packaged game server timed out.')));
    request.on('error', reject);
  });
}

async function verifyPackagedGame(port) {
  const index = await requestLocalAsset(port, '/');
  if (index.statusCode !== 200) throw new Error('Packaged game did not serve its start page.');
  const html = index.body.toString('utf8');
  if (!html.includes('id="root"')) throw new Error('Packaged start page is missing the React game root.');
  const assetPaths = [...html.matchAll(/(?:src|href)=["']([^"']+\.(?:js|css)(?:\?[^"']*)?)["']/g)]
    .map((match) => new URL(match[1], 'http://127.0.0.1:' + port).pathname);
  const scripts = assetPaths.filter((asset) => asset.toLowerCase().endsWith('.js'));
  if (scripts.length === 0) throw new Error('Packaged game page has no JavaScript application bundle.');
  for (const assetPath of assetPaths) {
    const asset = await requestLocalAsset(port, assetPath);
    if (asset.statusCode !== 200 || asset.body.length < 256) {
      throw new Error('Packaged game asset failed to load: ' + assetPath);
    }
  }
  const modelCount = countFilesWithExtension(serverRoot, '.glb');
  if (modelCount < 10) throw new Error('Packaged game is missing its 3D model library.');
  console.log('[BLACKSTAR SMOKE TEST] Start page, ' + scripts.length + ' script bundle(s), ' +
    assetPaths.length + ' web asset(s), and ' + modelCount + ' GLB model(s) verified.');
}

function startLocalGameServer() {
  serverRoot = path.join(__dirname, '..', 'dist');
  if (!fs.existsSync(path.join(serverRoot, 'index.html'))) {
    throw new Error('The game files are missing. Reinstall BLACKSTAR and try again.');
  }

  server = http.createServer((request, response) => {
    const requestUrl = new URL(request.url || '/', 'http://127.0.0.1');
    let pathname;
    try {
      pathname = decodeURIComponent(requestUrl.pathname);
    } catch {
      response.writeHead(400).end('Bad request');
      return;
    }
    const relative = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    const resolved = path.resolve(serverRoot, relative);
    if (resolved !== serverRoot && !resolved.startsWith(serverRoot + path.sep)) {
      response.writeHead(403).end('Forbidden');
      return;
    }
    let filePath = resolved;
    try {
      if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
        // Vite history fallback: only route navigation-like requests to index.
        if (!path.extname(pathname)) filePath = path.join(serverRoot, 'index.html');
        else {
          response.writeHead(404).end('Not found');
          return;
        }
      }
      const stat = fs.statSync(filePath);
      response.writeHead(200, {
        'Content-Type': MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
        'Content-Length': stat.size,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': pathname.startsWith('/native/')
          ? 'no-cache'
          : (/\.(js|css|glb|wasm|png|jpg|webp)$/.test(filePath)
            ? 'public, max-age=31536000, immutable'
            : 'no-cache'),
      });
      fs.createReadStream(filePath).pipe(response);
    } catch {
      response.writeHead(500).end('Unable to read game asset');
    }
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    // A stable origin is essential: browser localStorage is scoped by port,
    // so a random port would make campaign saves appear to vanish on each launch.
    const GAME_PORT = 43127;
    server.listen(GAME_PORT, '127.0.0.1', () => resolve(GAME_PORT));
  });
}

async function createWindow() {
  const port = await startLocalGameServer();
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 960,
    minHeight: 600,
    show: false,
    backgroundColor: '#0e141b',
    autoHideMenuBar: true,
    title: 'BLACKSTAR: THE LONG WAY HOME',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.once('ready-to-show', () => mainWindow && mainWindow.show());
  mainWindow.on('closed', () => { mainWindow = null; });
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) shell.openExternal(url);
    return { action: 'deny' };
  });
  await mainWindow.loadURL('http://127.0.0.1:' + port + '/');
}

app.whenReady().then(async () => {
  try {
    if (smokeTestMode) {
      const port = await startLocalGameServer();
      await verifyPackagedGame(port);
      app.quit();
      return;
    }
    await createWindow();
  } catch (error) {
    if (smokeTestMode) {
      console.error('[BLACKSTAR SMOKE TEST FAILED]', error);
      app.exit(1);
      return;
    }
    dialog.showErrorBox(
      'BLACKSTAR could not start',
      error instanceof Error ? error.message : 'An unexpected startup error occurred.'
    );
    app.quit();
  }
});

app.on('window-all-closed', () => {
  if (server) server.close();
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow().catch((error) => {
    dialog.showErrorBox('BLACKSTAR could not start', String(error));
  });
});

app.on('before-quit', () => {
  if (server) server.close();
});
}
