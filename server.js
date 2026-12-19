const http = require('http');
const fs = require('fs');
const path = require('path');
const url = require('url');

const adb = require('./lib/adb');
const iconExtractor = require('./lib/iconExtractor');
const { classifyPackage } = require('./lib/safetyDb');

const PORT = parseInt(process.env.PORT || '3847', 10);
const HOST = '127.0.0.1';
const PUBLIC_DIR = path.join(__dirname, 'public');
const BACKUPS_DIR = path.join(__dirname, 'backups');

if (!fs.existsSync(BACKUPS_DIR)) {
  fs.mkdirSync(BACKUPS_DIR, { recursive: true });
}

// In-memory cache of the latest device info and package list per serial
const deviceStateCache = new Map();

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.ico': 'image/x-icon',
};

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
      if (data.length > 5 * 1024 * 1024) {
        reject(new Error('İstek boyutu çok büyük'));
        req.destroy();
      }
    });
    req.on('end', () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch (e) {
        reject(new Error('Geçersiz JSON verisi'));
      }
    });
    req.on('error', reject);
  });
}

function generateFallbackSvg(packageName, label, safetyLevel) {
  const text = (label || packageName.split('.').pop() || '?').trim();
  const initials = text.slice(0, 2).toUpperCase();
  const palettes = {
    safe: ['#065f46', '#10b981'],
    caution: ['#78350f', '#f59e0b'],
    risky: ['#7c2d12', '#f97316'],
    critical: ['#7f1d1d', '#ef4444'],
  };
  // Deterministic hue for variety
  let hash = 0;
  for (let i = 0; i < packageName.length; i++) {
    hash = (hash * 31 + packageName.charCodeAt(i)) | 0;
  }
  const hue = Math.abs(hash) % 360;
  const bg1 = palettes[safetyLevel] ? `hsl(${hue}, 42%, 26%)` : '#1e293b';
  const bg2 = palettes[safetyLevel] ? `hsl(${(hue + 28) % 360}, 50%, 38%)` : '#334155';
  const safeInitials = initials.replace(/[<>&"']/g, '');

  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">` +
      `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">` +
      `<stop offset="0%" stop-color="${bg1}"/><stop offset="100%" stop-color="${bg2}"/>` +
      `</linearGradient></defs>` +
      `<rect width="64" height="64" rx="16" fill="url(#g)"/>` +
      `<text x="32" y="39" text-anchor="middle" fill="#f8fafc" font-family="Segoe UI,system-ui,sans-serif" font-size="22" font-weight="700">${safeInitials}</text>` +
      `</svg>`,
    'utf8'
  );
}

async function ensureDeviceSnapshot(serial) {
  const existing = deviceStateCache.get(serial);
  if (existing && Date.now() - existing.updatedAt < 60000) {
    return existing;
  }
  const deviceInfo = await adb.getDeviceInfo(serial);
  const pkgResult = await adb.listAllPackages(serial, deviceInfo.hasRoot);
  const pkgMap = new Map();
  for (const p of pkgResult.packages) {
    pkgMap.set(p.packageName, p);
  }
  const state = {
    deviceInfo,
    pkgMap,
    activeLaunchers: pkgResult.activeLaunchers,
    activeKeyboards: pkgResult.activeKeyboards,
    updatedAt: Date.now(),
  };
  deviceStateCache.set(serial, state);
  return state;
}

function saveBackupSnapshot(deviceInfo, mode, items) {
  const now = new Date();
  const id = now.toISOString().replace(/[:.]/g, '-');
  const payload = {
    id,
    createdAt: now.toISOString(),
    deviceModel: deviceInfo.model,
    deviceSerial: deviceInfo.serial,
    androidVersion: deviceInfo.androidVersion,
    mode,
    packages: items,
  };
  const filePath = path.join(BACKUPS_DIR, `${id}.json`);
  fs.writeFileSync(filePath, JSON.stringify(payload, null, 2), 'utf8');
  return payload;
}

function listBackups() {
  if (!fs.existsSync(BACKUPS_DIR)) return [];
  const files = fs
    .readdirSync(BACKUPS_DIR)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .reverse();

  const out = [];
  for (const f of files.slice(0, 50)) {
    try {
      const data = JSON.parse(fs.readFileSync(path.join(BACKUPS_DIR, f), 'utf8'));
      out.push(data);
    } catch (_) {}
  }
  return out;
}

async function handleApi(req, res, parsedUrl) {
  const pathname = parsedUrl.pathname;
  const query = parsedUrl.query || {};

  // 1. GET /api/status
  if (req.method === 'GET' && pathname === '/api/status') {
    const devList = await adb.listDevices();
    let activeDevice = null;

    const online = devList.devices.find((d) => d.state === 'device');
    if (online) {
      try {
        activeDevice = await adb.getDeviceInfo(online.serial);
      } catch (err) {
        return sendJson(res, 200, {
          ...devList,
          activeDevice: null,
          error: `Cihaz bilgisi okunamadı: ${err.message}`,
        });
      }
    }

    return sendJson(res, 200, {
      ...devList,
      activeDevice,
    });
  }

  // 2. POST /api/adb/reconnect
  if (req.method === 'POST' && pathname === '/api/adb/reconnect') {
    try {
      await adb.runAdb(['reconnect'], null, { timeout: 8000 }).catch(() => {});
      deviceStateCache.clear();
      const devList = await adb.listDevices();
      return sendJson(res, 200, { ok: true, ...devList });
    } catch (err) {
      return sendJson(res, 500, { ok: false, error: err.message });
    }
  }

  // 3. GET /api/packages
  if (req.method === 'GET' && pathname === '/api/packages') {
    let serial = query.serial;
    if (!serial) {
      const devList = await adb.listDevices();
      const online = devList.devices.find((d) => d.state === 'device');
      if (!online) {
        return sendJson(res, 404, { error: 'Bağlı ADB cihazı bulunamadı.' });
      }
      serial = online.serial;
    }

    const deviceInfo = await adb.getDeviceInfo(serial);
    const { packages, activeLaunchers, activeKeyboards } = await adb.listAllPackages(
      serial,
      deviceInfo.hasRoot
    );

    const pkgMap = new Map();
    const cachedLabels = iconExtractor.getAllCachedLabels(deviceInfo.fingerprint);

    const enriched = packages.map((pkg) => {
      pkgMap.set(pkg.packageName, pkg);
      const safety = classifyPackage(pkg, { activeLaunchers, activeKeyboards });
      const cached = cachedLabels[pkg.packageName];
      return {
        ...pkg,
        ...safety,
        appLabel: (cached && cached.label) || safety.fallbackName,
        labelExtracted: Boolean(cached && cached.label),
        iconReady: Boolean(cached && cached.hasIcon),
      };
    });

    // Sort: launcher apps first, then by safety rank (safe -> caution -> risky -> critical), then alphabetically
    enriched.sort((a, b) => {
      if (a.isLauncherApp !== b.isLauncherApp) return a.isLauncherApp ? -1 : 1;
      if (a.safetyRank !== b.safetyRank) return a.safetyRank - b.safetyRank;
      return a.appLabel.localeCompare(b.appLabel, 'tr');
    });

    deviceStateCache.set(serial, {
      deviceInfo,
      pkgMap,
      activeLaunchers,
      activeKeyboards,
      updatedAt: Date.now(),
    });

    const stats = {
      total: enriched.length,
      system: enriched.filter((p) => p.isSystem && p.status === 'enabled').length,
      systemLauncher: enriched.filter((p) => p.isSystem && p.isLauncherApp && p.status === 'enabled').length,
      user: enriched.filter((p) => !p.isSystem && p.status === 'enabled').length,
      removed: enriched.filter((p) => p.status !== 'enabled').length,
      safe: enriched.filter((p) => p.isSystem && p.status === 'enabled' && p.safetyLevel === 'safe').length,
      caution: enriched.filter((p) => p.isSystem && p.status === 'enabled' && p.safetyLevel === 'caution').length,
      risky: enriched.filter((p) => p.isSystem && p.status === 'enabled' && p.safetyLevel === 'risky').length,
      critical: enriched.filter((p) => p.isSystem && p.status === 'enabled' && p.safetyLevel === 'critical').length,
    };

    return sendJson(res, 200, {
      deviceInfo,
      activeLaunchers,
      activeKeyboards,
      stats,
      packages: enriched,
    });
  }

  // 4. GET /api/icon/:pkg
  if (req.method === 'GET' && pathname.startsWith('/api/icon/')) {
    const pkg = decodeURIComponent(pathname.slice('/api/icon/'.length));
    if (!adb.isValidPackageName(pkg)) {
      res.writeHead(400);
      return res.end('Invalid package');
    }

    const serial = query.serial;
    let state = serial ? deviceStateCache.get(serial) : null;
    if (!state && serial) {
      try {
        state = await ensureDeviceSnapshot(serial);
      } catch (_) {}
    }

    const fingerprint = state?.deviceInfo?.fingerprint || serial || 'default';
    const pkgEntry = state?.pkgMap?.get(pkg);
    const safety = pkgEntry
      ? classifyPackage(pkgEntry, {
          activeLaunchers: state.activeLaunchers,
          activeKeyboards: state.activeKeyboards,
        })
      : { safetyLevel: 'caution', fallbackName: pkg };

    let meta = iconExtractor.getCachedMeta(fingerprint, pkg);
    if ((!meta || !meta.extracted) && serial && pkgEntry && pkgEntry.apkPath) {
      meta = await iconExtractor.extractMetadata(
        serial,
        fingerprint,
        pkg,
        pkgEntry.apkPath,
        state.deviceInfo.hasRoot,
        state.deviceInfo.rootMethod
      );
    }

    const labelHeader = meta?.label ? encodeURIComponent(meta.label) : '';

    if (meta && meta.iconFullPath && fs.existsSync(meta.iconFullPath)) {
      const ext = path.extname(meta.iconFullPath).toLowerCase();
      const mime = MIME_TYPES[ext] || 'image/png';
      const data = fs.readFileSync(meta.iconFullPath);
      res.writeHead(200, {
        'Content-Type': mime,
        'Cache-Control': 'public, max-age=86400',
        'X-App-Label': labelHeader,
        'X-Icon-Source': 'apk',
      });
      return res.end(data);
    }

    const svg = generateFallbackSvg(pkg, meta?.label || safety.fallbackName, safety.safetyLevel);
    res.writeHead(200, {
      'Content-Type': 'image/svg+xml; charset=utf-8',
      'Cache-Control': 'public, max-age=300',
      'X-App-Label': labelHeader,
      'X-Icon-Source': 'fallback',
    });
    return res.end(svg);
  }

  // 5. POST /api/action (Batch Safe Removal / Disable / Systemless / Restore)
  if (req.method === 'POST' && pathname === '/api/action') {
    const body = await readJsonBody(req);
    const { serial, packages: targetPackages, mode, allowRisky = false } = body;

    if (!serial || !Array.isArray(targetPackages) || targetPackages.length === 0) {
      return sendJson(res, 400, { error: 'Geçerli cihaz ve en az 1 uygulama seçilmelidir.' });
    }
    if (!['uninstall_user', 'disable', 'systemless', 'restore'].includes(mode)) {
      return sendJson(res, 400, { error: 'Geçersiz işlem modu.' });
    }

    const state = await ensureDeviceSnapshot(serial);
    const { deviceInfo, pkgMap, activeLaunchers, activeKeyboards } = state;

    // Server-side anti-bootloop enforcement
    if (mode !== 'restore') {
      const selectedSet = new Set(targetPackages);

      // Check 1: Hard-blocked critical packages
      const blocked = [];
      const riskyUnconfirmed = [];

      for (const pkgName of targetPackages) {
        const entry = pkgMap.get(pkgName) || { packageName: pkgName, isSystem: true };
        const safety = classifyPackage(entry, { activeLaunchers, activeKeyboards });
        if (safety.hardBlocked || safety.safetyLevel === 'critical') {
          blocked.push({ packageName: pkgName, reason: safety.description });
        } else if (safety.safetyLevel === 'risky' && !allowRisky) {
          riskyUnconfirmed.push(pkgName);
        }
      }

      if (blocked.length > 0) {
        return sendJson(res, 403, {
          error: 'Bootloop koruması devreye girdi! Kritik sistem paketleri kaldırılamaz.',
          blocked,
        });
      }

      if (riskyUnconfirmed.length > 0) {
        return sendJson(res, 400, {
          error: 'Riskli paketler için açık onay gerekiyor.',
          riskyUnconfirmed,
        });
      }

      // Check 2: Would this batch wipe out ALL active Home Launchers?
      if (activeLaunchers.length > 0) {
        const remainingLaunchers = activeLaunchers.filter((l) => !selectedSet.has(l));
        if (remainingLaunchers.length === 0) {
          return sendJson(res, 403, {
            error:
              'Bootloop / Kilitlenme Koruması: Telefondaki tüm Ana Ekran (Launcher) uygulamalarını aynı anda kaldıramazsınız! En az 1 başlatıcı kalmalıdır.',
          });
        }
      }

      // Check 3: Would this batch wipe out ALL active Keyboards?
      if (activeKeyboards.length > 0) {
        const remainingKeyboards = activeKeyboards.filter((k) => !selectedSet.has(k));
        if (remainingKeyboards.length === 0) {
          return sendJson(res, 403, {
            error:
              'Kilitlenme Koruması: Telefondaki tüm Klavye uygulamalarını aynı anda kaldıramazsınız! En az 1 klavye kalmalıdır.',
          });
        }
      }
    }

    const results = [];
    const succeededForBackup = [];

    for (const pkgName of targetPackages) {
      const entry = pkgMap.get(pkgName);
      const cached = iconExtractor.getCachedMeta(deviceInfo.fingerprint, pkgName);
      const r = await adb.performPackageAction(serial, pkgName, mode, {
        hasRoot: deviceInfo.hasRoot,
        rootMethod: deviceInfo.rootMethod,
        apkPath: entry?.apkPath || '',
      });
      results.push({
        packageName: pkgName,
        appLabel: cached?.label || pkgName,
        ...r,
      });
      if (r.ok) {
        succeededForBackup.push({
          packageName: pkgName,
          appLabel: cached?.label || pkgName,
          appliedAction: r.appliedAction,
          apkPath: entry?.apkPath || '',
        });
      }
    }

    let backup = null;
    if (mode !== 'restore' && succeededForBackup.length > 0) {
      backup = saveBackupSnapshot(deviceInfo, mode, succeededForBackup);
    }

    // Invalidate device snapshot cache so next list reflects new states
    deviceStateCache.delete(serial);

    return sendJson(res, 200, {
      ok: true,
      mode,
      backupId: backup?.id || null,
      succeeded: results.filter((r) => r.ok).length,
      failed: results.filter((r) => !r.ok).length,
      results,
    });
  }

  // 6. GET /api/backups
  if (req.method === 'GET' && pathname === '/api/backups') {
    return sendJson(res, 200, { backups: listBackups() });
  }

  // 7. POST /api/backups/:id/restore
  if (req.method === 'POST' && pathname.startsWith('/api/backups/') && pathname.endsWith('/restore')) {
    const id = pathname.slice('/api/backups/'.length, -'/restore'.length);
    const safeId = id.replace(/[^a-zA-Z0-9._-]/g, '');
    const filePath = path.join(BACKUPS_DIR, `${safeId}.json`);
    if (!fs.existsSync(filePath)) {
      return sendJson(res, 404, { error: 'Yedek kaydı bulunamadı.' });
    }
    const body = await readJsonBody(req);
    const backup = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    const serial = body.serial || backup.deviceSerial;
    const state = await ensureDeviceSnapshot(serial);

    const results = [];
    for (const item of backup.packages || []) {
      const r = await adb.performPackageAction(serial, item.packageName, 'restore', {
        hasRoot: state.deviceInfo.hasRoot,
        rootMethod: state.deviceInfo.rootMethod,
      });
      results.push({ packageName: item.packageName, appLabel: item.appLabel, ...r });
    }

    deviceStateCache.delete(serial);
    return sendJson(res, 200, {
      ok: true,
      restored: results.filter((r) => r.ok).length,
      failed: results.filter((r) => !r.ok).length,
      results,
    });
  }

  sendJson(res, 404, { error: 'API uç noktası bulunamadı.' });
}

function serveStatic(req, res, pathname) {
  let relPath = pathname === '/' ? '/index.html' : pathname;
  const fullPath = path.normalize(path.join(PUBLIC_DIR, relPath));
  if (!fullPath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }
  if (!fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
    res.writeHead(404);
    return res.end('Not found');
  }
  const ext = path.extname(fullPath).toLowerCase();
  const mime = MIME_TYPES[ext] || 'application/octet-stream';
  res.writeHead(200, { 'Content-Type': mime });
  fs.createReadStream(fullPath).pipe(res);
}

const server = http.createServer(async (req, res) => {
  const parsedUrl = url.parse(req.url, true);
  try {
    if (parsedUrl.pathname.startsWith('/api/')) {
      await handleApi(req, res, parsedUrl);
    } else {
      serveStatic(req, res, parsedUrl.pathname);
    }
  } catch (err) {
    console.error('[Server Error]', err);
    if (!res.headersSent) {
      sendJson(res, 500, { error: err.message || 'Beklenmeyen sunucu hatası' });
    }
  }
});

server.on('error', (err) => {
  if (err && err.code === 'EADDRINUSE') {
    console.log(`Uygulama zaten calisiyor: http://${HOST}:${PORT}`);
    console.log('Tarayicinizdaki acik sekmeyi kullanabilirsiniz.');
    process.exit(0);
  }
  console.error('[Sunucu Hatasi]', err);
  process.exit(1);
});

server.listen(PORT, HOST, () => {
  console.log(`Android Guvenli Uygulama Kaldirici hazir: http://${HOST}:${PORT}`);
  console.log(`ADB yolu   : ${adb.ADB_PATH || 'BULUNAMADI'}`);
  console.log(`AAPT2 yolu : ${adb.AAPT2_PATH || 'BULUNAMADI'}`);
});
