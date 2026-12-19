const fs = require('fs');
const path = require('path');
const os = require('os');
const zlib = require('zlib');
const crypto = require('crypto');
const { spawn } = require('child_process');
const { AAPT2_PATH, runExec, pullFile, isValidPackageName } = require('./adb');

const CACHE_ROOT = path.join(__dirname, '..', 'cache');
// Bump version when icon extraction logic improves so old fallback caches auto-refresh
const EXTRACTOR_VERSION = 3;

function ensureDir(dir) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function getCacheDir(fingerprint) {
  const hash = crypto
    .createHash('sha1')
    .update(String(fingerprint || 'default'))
    .digest('hex')
    .slice(0, 12);
  const dir = path.join(CACHE_ROOT, hash);
  ensureDir(path.join(dir, 'icons'));
  return dir;
}

// Lightweight zero-dependency ZIP Central Directory reader for APKs
function readZipEntries(buf) {
  const entries = new Map();
  const minPos = Math.max(0, buf.length - 65557);
  let eocdPos = -1;
  for (let i = buf.length - 22; i >= minPos; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdPos = i;
      break;
    }
  }
  if (eocdPos === -1) return entries;

  const cdCount = buf.readUInt16LE(eocdPos + 10);
  const cdSize = buf.readUInt32LE(eocdPos + 12);
  const cdOffset = buf.readUInt32LE(eocdPos + 16);

  let pos = cdOffset;
  const end = Math.min(buf.length, cdOffset + cdSize);

  for (let i = 0; i < cdCount && pos + 46 <= end; i++) {
    if (buf.readUInt32LE(pos) !== 0x02014b50) break;
    const compression = buf.readUInt16LE(pos + 10);
    const compressedSize = buf.readUInt32LE(pos + 20);
    const uncompressedSize = buf.readUInt32LE(pos + 24);
    const nameLen = buf.readUInt16LE(pos + 28);
    const extraLen = buf.readUInt16LE(pos + 30);
    const commentLen = buf.readUInt16LE(pos + 32);
    const localHeaderOffset = buf.readUInt32LE(pos + 42);
    const name = buf.toString('utf8', pos + 46, pos + 46 + nameLen);

    entries.set(name, {
      name,
      compression,
      compressedSize,
      uncompressedSize,
      localHeaderOffset,
    });
    pos += 46 + nameLen + extraLen + commentLen;
  }

  return entries;
}

function extractZipEntry(buf, entry) {
  if (!entry) return null;
  const lfh = entry.localHeaderOffset;
  if (lfh + 30 > buf.length || buf.readUInt32LE(lfh) !== 0x04034b50) return null;
  const nameLen = buf.readUInt16LE(lfh + 26);
  const extraLen = buf.readUInt16LE(lfh + 28);
  const dataStart = lfh + 30 + nameLen + extraLen;
  const dataEnd = dataStart + entry.compressedSize;
  if (dataEnd > buf.length) return null;

  const raw = buf.subarray(dataStart, dataEnd);
  if (entry.compression === 0) return Buffer.from(raw);
  if (entry.compression === 8) {
    try {
      return zlib.inflateRawSync(raw);
    } catch (_) {
      return null;
    }
  }
  return null;
}

function parseBadging(output) {
  let labelTr = null;
  let labelDefault = null;
  const icons = [];

  for (const rawLine of output.split(/\r?\n/)) {
    const line = rawLine.trim();

    if (line.startsWith('application-label-tr:')) {
      const m = line.match(/'([^']*)'/);
      if (m && m[1]) labelTr = m[1];
    } else if (line.startsWith('application-label-tr-TR:') && !labelTr) {
      const m = line.match(/'([^']*)'/);
      if (m && m[1]) labelTr = m[1];
    } else if (line.startsWith('application-label:') && !labelDefault) {
      const m = line.match(/'([^']*)'/);
      if (m && m[1]) labelDefault = m[1];
    } else if (line.startsWith('application:')) {
      if (!labelDefault) {
        const lm = line.match(/label='([^']*)'/);
        if (lm && lm[1]) labelDefault = lm[1];
      }
      const im = line.match(/icon='([^']*)'/);
      if (im && im[1]) {
        icons.push({ dpi: 0, path: im[1] });
      }
    } else if (line.startsWith('application-icon-')) {
      const m = line.match(/^application-icon-(\d+):'([^']+)'/);
      if (m) {
        icons.push({ dpi: parseInt(m[1], 10) || 0, path: m[2] });
      }
    }
  }

  return {
    label: labelTr || labelDefault || null,
    icons,
  };
}

function isRasterPath(p) {
  return /\.(png|webp|jpg|jpeg)$/i.test(p || '');
}

function getExtFromPath(p) {
  const m = (p || '').toLowerCase().match(/\.(png|webp|jpg|jpeg|svg)$/);
  return m ? m[1] : 'png';
}

function mimeForExt(ext) {
  if (ext === 'webp') return 'image/webp';
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
  if (ext === 'svg') return 'image/svg+xml';
  return 'image/png';
}

function scoreRasterEntry(name, size) {
  if (!isRasterPath(name)) return -1;
  const lower = name.toLowerCase();
  if (!lower.startsWith('res/')) return -1;
  if (
    lower.includes('stat_notify') ||
    lower.includes('notification') ||
    lower.includes('monochrome') ||
    lower.includes('shortcut') ||
    lower.includes('widget') ||
    lower.includes('splash') ||
    lower.includes('banner')
  ) {
    return -1;
  }
  let score = 0;
  if (lower.includes('ic_launcher_foreground')) score += 120;
  else if (lower.includes('ic_launcher')) score += 110;
  else if (lower.includes('app_icon') || lower.includes('appicon')) score += 100;
  else if (lower.includes('launcher')) score += 85;
  else if (lower.includes('icon')) score += 45;
  else return -1;

  if (lower.includes('mipmap')) score += 25;
  if (lower.includes('xxxhdpi')) score += 35;
  else if (lower.includes('xxhdpi')) score += 30;
  else if (lower.includes('xhdpi')) score += 22;
  else if (lower.includes('hdpi')) score += 15;
  else if (lower.includes('nodpi') || lower.includes('anydpi')) score += 18;
  else if (lower.includes('mdpi')) score += 8;

  if (lower.includes('background')) score -= 35;
  if (lower.includes('.9.png')) score -= 60;
  if (size > 500 && size < 400000) score += 10;

  return score;
}

function hexColorToCss(raw) {
  if (!raw) return null;
  const m = String(raw).match(/(?:0x|#)([0-9a-fA-F]{6,8})/);
  if (!m) return null;
  const hex = m[1];
  if (hex.length === 8) {
    const a = parseInt(hex.slice(0, 2), 16) / 255;
    const r = parseInt(hex.slice(2, 4), 16);
    const g = parseInt(hex.slice(4, 6), 16);
    const b = parseInt(hex.slice(6, 8), 16);
    if (a >= 0.99) return `#${hex.slice(2)}`;
    return `rgba(${r},${g},${b},${a.toFixed(2)})`;
  }
  return `#${hex}`;
}

// Stream `aapt2 dump resources` so huge APKs (Chrome, Google, Photos) never hit maxBuffer limits!
function lookupResourceIdsStreaming(apkLocalPath, targetIdsSet) {
  return new Promise((resolve) => {
    const result = new Map();
    if (!AAPT2_PATH || targetIdsSet.size === 0) return resolve(result);

    const child = spawn(AAPT2_PATH, ['dump', 'resources', apkLocalPath], {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'ignore'],
    });

    let currentId = null;
    let leftover = '';
    let finishedCount = 0;
    const seenIds = new Set();

    const timer = setTimeout(() => {
      try { child.kill(); } catch (_) {}
      resolve(result);
    }, 25000);

    const processLine = (line) => {
      const resMatch = line.match(/resource\s+(0x[0-9a-fA-F]{8})\s+/);
      if (resMatch) {
        if (currentId) {
          finishedCount++;
          if (finishedCount >= targetIdsSet.size) {
            try { child.kill(); } catch (_) {}
          }
        }
        const id = resMatch[1].toLowerCase();
        if (targetIdsSet.has(id) && !seenIds.has(id)) {
          seenIds.add(id);
          currentId = id;
          result.set(id, { files: [], colors: [], refs: [] });
        } else {
          currentId = null;
        }
        return;
      }
      if (!currentId) return;

      const bucket = result.get(currentId);
      const fileMatch = line.match(/\(([^)]*)\)\s+\(file\)\s+(\S+)/);
      if (fileMatch) {
        bucket.files.push({ qualifier: fileMatch[1], path: fileMatch[2] });
        return;
      }
      const colorMatch = line.match(/(#[0-9a-fA-F]{6,8})/);
      if (colorMatch) {
        bucket.colors.push(colorMatch[1]);
        return;
      }
      const refMatch = line.match(/@(0x[0-9a-fA-F]{8})/);
      if (refMatch) {
        bucket.refs.push(refMatch[1].toLowerCase());
      }
    };

    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (chunk) => {
      const parts = (leftover + chunk).split(/\r?\n/);
      leftover = parts.pop() || '';
      for (const line of parts) {
        processLine(line);
      }
    });

    child.on('close', () => {
      clearTimeout(timer);
      if (leftover) processLine(leftover);
      resolve(result);
    });

    child.on('error', () => {
      clearTimeout(timer);
      resolve(result);
    });
  });
}

function pickBestResourceFile(files) {
  if (!files || files.length === 0) return null;
  const dpiScore = (q, p) => {
    const s = (q || '').toLowerCase();
    let sc = 0;
    if (isRasterPath(p)) sc += 100; // Prefer raster PNG/WebP over XML when both exist
    if (s.includes('xxxhdpi')) sc += 50;
    else if (s.includes('xxhdpi')) sc += 45;
    else if (s.includes('xhdpi')) sc += 35;
    else if (s.includes('hdpi')) sc += 25;
    else if (s.includes('anydpi')) sc += 20;
    else if (s.includes('mdpi')) sc += 10;
    if (s.includes('night')) sc -= 15; // Prefer light/day default icon
    return sc;
  };
  return [...files].sort((a, b) => dpiScore(b.qualifier, b.path) - dpiScore(a.qualifier, a.path))[0];
}

// Parse <vector> xmltree output into SVG inner markup + viewBox
function parseVectorXmlTree(stdout) {
  if (!stdout || !stdout.includes('E: vector')) return null;

  const vwMatch = stdout.match(/viewportWidth\([^)]*\)=([0-9.]+)/);
  const vhMatch = stdout.match(/viewportHeight\([^)]*\)=([0-9.]+)/);
  const vw = vwMatch ? parseFloat(vwMatch[1]) : 108;
  const vh = vhMatch ? parseFloat(vhMatch[1]) : 108;

  const paths = [];
  const lines = stdout.split(/\r?\n/);
  let inPath = false;
  let curPath = null;

  const flush = () => {
    if (curPath && curPath.d) paths.push(curPath);
    curPath = null;
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith('E: path')) {
      flush();
      inPath = true;
      curPath = { d: null, fill: null, stroke: null, strokeWidth: null, fillAlpha: null };
    } else if (trimmed.startsWith('E: ')) {
      flush();
      inPath = false;
    } else if (inPath && curPath) {
      if (trimmed.includes('pathData(')) {
        const dm = trimmed.match(/="([^"]+)"/);
        if (dm) curPath.d = dm[1];
      } else if (trimmed.includes('fillColor(')) {
        const c = hexColorToCss(trimmed);
        if (c) curPath.fill = c;
      } else if (trimmed.includes('strokeColor(')) {
        const c = hexColorToCss(trimmed);
        if (c) curPath.stroke = c;
      } else if (trimmed.includes('strokeWidth(')) {
        const sw = trimmed.match(/=([0-9.]+)/);
        if (sw) curPath.strokeWidth = sw[1];
      } else if (trimmed.includes('fillAlpha(')) {
        const fa = trimmed.match(/=([0-9.]+)/);
        if (fa) curPath.fillAlpha = fa[1];
      }
    }
  }
  flush();

  if (paths.length === 0) return null;

  const pathTags = paths
    .map((p) => {
      const attrs = [`d="${p.d.replace(/"/g, '&quot;')}"`];
      attrs.push(`fill="${p.fill || '#3b82f6'}"`);
      if (p.fillAlpha) attrs.push(`fill-opacity="${p.fillAlpha}"`);
      if (p.stroke) attrs.push(`stroke="${p.stroke}"`);
      if (p.strokeWidth) attrs.push(`stroke-width="${p.strokeWidth}"`);
      return `<path ${attrs.join(' ')}/>`;
    })
    .join('');

  return { vw, vh, inner: pathTags };
}

async function resolveLayerToSvg(apkLocalPath, apkBuf, entries, layerVal, resourcesDumpCache) {
  if (!layerVal) return null;

  // Direct inline color like 0xffffffff
  if (layerVal.startsWith('0x') || layerVal.startsWith('#')) {
    const css = hexColorToCss(layerVal);
    if (css) return { kind: 'svg', markup: `<rect x="0" y="0" width="108" height="108" fill="${css}"/>` };
    return null;
  }

  // Resource reference like @0x7f100001
  if (layerVal.startsWith('@0x')) {
    const resId = layerVal.slice(1).toLowerCase();
    let entry = resourcesDumpCache.map ? resourcesDumpCache.map.get(resId) : null;
    if (!entry) {
      const fetched = await lookupResourceIdsStreaming(apkLocalPath, new Set([resId]));
      entry = fetched.get(resId);
    }

    // Follow 1-level alias reference if needed (e.g., color/icon_bg -> color/white)
    if (entry && entry.files.length === 0 && entry.colors.length === 0 && entry.refs.length > 0) {
      const nextId = entry.refs[0];
      const nextMap = await lookupResourceIdsStreaming(apkLocalPath, new Set([nextId]));
      entry = nextMap.get(nextId) || entry;
    }

    if (!entry) return null;

    // 1. File-based layer (PNG, WebP, or Vector XML)
    if (entry.files.length > 0) {
      const best = pickBestResourceFile(entry.files);
      if (best && best.path) {
        if (isRasterPath(best.path) && entries.has(best.path)) {
          const imgBuf = extractZipEntry(apkBuf, entries.get(best.path));
          if (imgBuf && imgBuf.length > 0) {
            const mime = mimeForExt(getExtFromPath(best.path));
            const b64 = imgBuf.toString('base64');
            return {
              kind: 'raster',
              markup: `<image href="data:${mime};base64,${b64}" x="0" y="0" width="108" height="108" preserveAspectRatio="xMidYMid meet"/>`,
              rawBuf: imgBuf,
              rawExt: getExtFromPath(best.path),
            };
          }
        } else if (best.path.endsWith('.xml')) {
          try {
            const { stdout } = await runExec(AAPT2_PATH, ['dump', 'xmltree', apkLocalPath, '--file', best.path], {
              timeout: 8000,
            });
            const vec = parseVectorXmlTree(stdout);
            if (vec) {
              return {
                kind: 'svg',
                markup: `<svg x="0" y="0" width="108" height="108" viewBox="0 0 ${vec.vw} ${vec.vh}">${vec.inner}</svg>`,
              };
            }
            // Handle <inset android:drawable="@0x..."/> wrapper
            const insetMatch = stdout.match(/drawable\([^)]*\)=@(0x[0-9a-fA-F]{8})/);
            if (insetMatch) {
              return resolveLayerToSvg(apkLocalPath, apkBuf, entries, '@' + insetMatch[1], resourcesDumpCache);
            }
          } catch (_) {}
        }
      }
    }

    // 2. Color-based layer
    if (entry.colors.length > 0) {
      const css = hexColorToCss(entry.colors[0]);
      if (css) {
        return { kind: 'svg', markup: `<rect x="0" y="0" width="108" height="108" fill="${css}"/>` };
      }
    }
  }

  return null;
}

async function tryXmlIconToSvg(apkLocalPath, apkBuf, entries, xmlPath) {
  if (!AAPT2_PATH || !xmlPath) return null;
  try {
    const { stdout } = await runExec(AAPT2_PATH, ['dump', 'xmltree', apkLocalPath, '--file', xmlPath], {
      timeout: 8000,
    });

    // Case A: Direct <vector> drawable
    if (stdout.includes('E: vector')) {
      const vec = parseVectorXmlTree(stdout);
      if (vec) {
        return {
          buf: Buffer.from(
            `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${vec.vw} ${vec.vh}">${vec.inner}</svg>`,
            'utf8'
          ),
          ext: 'svg',
        };
      }
    }

    // Case B: <adaptive-icon> (Modern Android 8-17 standard!)
    if (stdout.includes('E: adaptive-icon')) {
      const lines = stdout.split(/\r?\n/);
      let section = null;
      let bgRef = null;
      let fgRef = null;

      for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed.startsWith('E: background')) section = 'bg';
        else if (trimmed.startsWith('E: foreground')) section = 'fg';
        else if (trimmed.startsWith('E: ')) section = null;
        else if (section && trimmed.includes('drawable(')) {
          const refM = trimmed.match(/=(@0x[0-9a-fA-F]{8}|0x[0-9a-fA-F]{6,8}|#[0-9a-fA-F]{6,8})/);
          if (refM) {
            if (section === 'bg' && !bgRef) bgRef = refM[1];
            if (section === 'fg' && !fgRef) fgRef = refM[1];
          }
        }
      }

      // Fetch both bg and fg resource IDs in a single streaming pass!
      const idsToLookup = new Set();
      if (bgRef && bgRef.startsWith('@0x')) idsToLookup.add(bgRef.slice(1).toLowerCase());
      if (fgRef && fgRef.startsWith('@0x')) idsToLookup.add(fgRef.slice(1).toLowerCase());
      const resMap = idsToLookup.size > 0
        ? await lookupResourceIdsStreaming(apkLocalPath, idsToLookup)
        : new Map();
      const resourcesDumpCache = { map: resMap };
      const bgLayer = await resolveLayerToSvg(apkLocalPath, apkBuf, entries, bgRef, resourcesDumpCache);
      const fgLayer = await resolveLayerToSvg(apkLocalPath, apkBuf, entries, fgRef, resourcesDumpCache);

      if (bgLayer || fgLayer) {
        // Android adaptive icons are 108dp with center 72dp visible viewport (18..90)
        const parts = [];
        if (bgLayer) parts.push(bgLayer.markup);
        else parts.push('<rect x="0" y="0" width="108" height="108" fill="#ffffff"/>');
        if (fgLayer) parts.push(fgLayer.markup);

        return {
          buf: Buffer.from(
            `<svg xmlns="http://www.w3.org/2000/svg" viewBox="18 18 72 72">${parts.join('')}</svg>`,
            'utf8'
          ),
          ext: 'svg',
        };
      }
    }
  } catch (_) {
    return null;
  }
  return null;
}

class IconExtractor {
  constructor() {
    this.metaCacheByDir = new Map();
    this.inFlight = new Map();
    this.activeWorkers = 0;
    this.maxWorkers = 4;
    this.queue = [];
  }

  loadMetaStore(fingerprint) {
    const dir = getCacheDir(fingerprint);
    if (this.metaCacheByDir.has(dir)) {
      return { dir, store: this.metaCacheByDir.get(dir) };
    }
    const metaFile = path.join(dir, 'meta.json');
    let store = {};
    if (fs.existsSync(metaFile)) {
      try {
        store = JSON.parse(fs.readFileSync(metaFile, 'utf8'));
      } catch (_) {
        store = {};
      }
    }
    this.metaCacheByDir.set(dir, store);
    return { dir, store };
  }

  saveMetaStore(dir, store) {
    const metaFile = path.join(dir, 'meta.json');
    try {
      fs.writeFileSync(metaFile, JSON.stringify(store, null, 2), 'utf8');
    } catch (_) {}
  }

  getCachedMeta(fingerprint, packageName) {
    const { dir, store } = this.loadMetaStore(fingerprint);
    const item = store[packageName];
    if (!item) return null;
    // Re-extract if cached by an older extractor version and had no real icon
    if ((item.version || 1) < EXTRACTOR_VERSION && !item.iconFile) {
      return null;
    }
    if (item.iconFile) {
      const iconFullPath = path.join(dir, 'icons', item.iconFile);
      if (fs.existsSync(iconFullPath)) {
        return { ...item, iconFullPath };
      }
    }
    return { ...item, iconFullPath: null };
  }

  getAllCachedLabels(fingerprint) {
    const { store } = this.loadMetaStore(fingerprint);
    const map = {};
    for (const [pkg, info] of Object.entries(store)) {
      map[pkg] = {
        label: info.label || null,
        hasIcon: Boolean(info.iconFile),
      };
    }
    return map;
  }

  enqueue(taskFn) {
    return new Promise((resolve, reject) => {
      this.queue.push({ taskFn, resolve, reject });
      this._drain();
    });
  }

  _drain() {
    while (this.activeWorkers < this.maxWorkers && this.queue.length > 0) {
      const job = this.queue.shift();
      this.activeWorkers++;
      Promise.resolve()
        .then(() => job.taskFn())
        .then(job.resolve, job.reject)
        .finally(() => {
          this.activeWorkers--;
          this._drain();
        });
    }
  }

  async extractMetadata(serial, fingerprint, packageName, apkPath, hasRoot = false, rootMethod = 'su') {
    if (!isValidPackageName(packageName)) {
      return { label: null, iconFile: null, iconFullPath: null };
    }

    const cached = this.getCachedMeta(fingerprint, packageName);
    if (cached && cached.extracted) {
      return cached;
    }

    const key = `${fingerprint}::${packageName}`;
    if (this.inFlight.has(key)) {
      return this.inFlight.get(key);
    }

    const promise = this.enqueue(async () => {
      const { dir, store } = this.loadMetaStore(fingerprint);
      const tmpApk = path.join(
        os.tmpdir(),
        `sdb_${packageName.replace(/[^a-zA-Z0-9._-]/g, '_')}_${Date.now()}.apk`
      );

      let label = null;
      let iconFile = null;
      let iconFullPath = null;

      try {
        if (!apkPath) throw new Error('APK yolu yok');
        const pulled = await pullFile(serial, apkPath, tmpApk, hasRoot, rootMethod);
        if (!pulled) throw new Error('APK çekilemedi');

        let badging = { label: null, icons: [] };
        if (AAPT2_PATH) {
          try {
            const { stdout } = await runExec(AAPT2_PATH, ['dump', 'badging', tmpApk], {
              timeout: 12000,
            });
            badging = parseBadging(stdout);
            label = badging.label;
          } catch (_) {}
        }

        const apkBuf = fs.readFileSync(tmpApk);
        const entries = readZipEntries(apkBuf);

        let iconBuf = null;
        let iconExt = 'png';

        // 1. Highest-DPI raster icon reported directly by aapt2 badging
        const rasterIcons = badging.icons
          .filter((ic) => isRasterPath(ic.path) && entries.has(ic.path))
          .sort((a, b) => b.dpi - a.dpi);

        if (rasterIcons.length > 0) {
          const chosen = rasterIcons[0];
          iconBuf = extractZipEntry(apkBuf, entries.get(chosen.path));
          iconExt = getExtFromPath(chosen.path);
        }

        // 2. Adaptive Icon / Vector XML reported directly by aapt2 badging (handles obfuscated res/xx.xml!)
        if (!iconBuf) {
          const xmlCandidates = [];
          for (const ic of badging.icons) {
            if (ic.path && ic.path.endsWith('.xml') && !xmlCandidates.includes(ic.path)) {
              xmlCandidates.push(ic.path);
            }
          }
          for (const xmlPath of xmlCandidates.slice(0, 3)) {
            const rendered = await tryXmlIconToSvg(tmpApk, apkBuf, entries, xmlPath);
            if (rendered && rendered.buf) {
              iconBuf = rendered.buf;
              iconExt = rendered.ext;
              break;
            }
          }
        }

        // 3. Fallback: scan APK zip entries for best launcher raster icon
        if (!iconBuf) {
          let bestEntry = null;
          let bestScore = -1;
          for (const entry of entries.values()) {
            const sc = scoreRasterEntry(entry.name, entry.uncompressedSize);
            if (sc > bestScore) {
              bestScore = sc;
              bestEntry = entry;
            }
          }
          if (bestEntry && bestScore >= 70) {
            iconBuf = extractZipEntry(apkBuf, bestEntry);
            iconExt = getExtFromPath(bestEntry.name);
          }
        }

        // 4. Fallback: scan APK zip for named launcher XMLs
        if (!iconBuf) {
          const namedXmls = [];
          for (const name of entries.keys()) {
            const lower = name.toLowerCase();
            if (
              lower.endsWith('.xml') &&
              (lower.includes('ic_launcher_foreground') ||
                lower.includes('ic_launcher') ||
                lower.includes('app_icon'))
            ) {
              namedXmls.push(name);
            }
          }
          for (const xmlPath of namedXmls.slice(0, 3)) {
            const rendered = await tryXmlIconToSvg(tmpApk, apkBuf, entries, xmlPath);
            if (rendered && rendered.buf) {
              iconBuf = rendered.buf;
              iconExt = rendered.ext;
              break;
            }
          }
        }

        // 5. Last raster fallback with lower score threshold
        if (!iconBuf) {
          let bestEntry = null;
          let bestScore = -1;
          for (const entry of entries.values()) {
            const sc = scoreRasterEntry(entry.name, entry.uncompressedSize);
            if (sc > bestScore) {
              bestScore = sc;
              bestEntry = entry;
            }
          }
          if (bestEntry && bestScore > 0) {
            iconBuf = extractZipEntry(apkBuf, bestEntry);
            iconExt = getExtFromPath(bestEntry.name);
          }
        }

        if (iconBuf && iconBuf.length > 0) {
          iconFile = `${packageName}.${iconExt}`;
          iconFullPath = path.join(dir, 'icons', iconFile);
          fs.writeFileSync(iconFullPath, iconBuf);
        }

        store[packageName] = {
          label,
          iconFile,
          extracted: true,
          version: EXTRACTOR_VERSION,
          updatedAt: Date.now(),
        };
        this.saveMetaStore(dir, store);
      } catch (_) {
        store[packageName] = {
          label: store[packageName]?.label || null,
          iconFile: store[packageName]?.iconFile || null,
          extracted: true,
          version: EXTRACTOR_VERSION,
          updatedAt: Date.now(),
        };
        this.saveMetaStore(dir, store);
      } finally {
        try {
          if (fs.existsSync(tmpApk)) fs.unlinkSync(tmpApk);
        } catch (_) {}
      }

      return { label, iconFile, iconFullPath };
    }).finally(() => {
      this.inFlight.delete(key);
    });

    this.inFlight.set(key, promise);
    return promise;
  }
}

module.exports = new IconExtractor();
