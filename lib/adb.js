const { execFile } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const PKG_REGEX = /^[a-zA-Z0-9._-]+$/;

function isValidPackageName(pkg) {
  return typeof pkg === 'string' && pkg.length > 0 && pkg.length < 256 && PKG_REGEX.test(pkg);
}

function findExecutable(name, candidates) {
  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) {
      return candidate;
    }
  }
  const pathEnv = (process.env.PATH || '').split(path.delimiter);
  for (const dir of pathEnv) {
    if (!dir) continue;
    const full = path.join(dir, name);
    if (fs.existsSync(full)) return full;
  }
  return null;
}

function findAdbPath() {
  const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  const candidates = [
    process.env.ADB_PATH,
    path.join(localAppData, 'Android', 'Sdk', 'platform-tools', 'adb.exe'),
    'C:\\platform-tools\\adb.exe',
    'C:\\adb\\adb.exe',
    path.join(os.homedir(), 'platform-tools', 'adb.exe'),
    '/usr/bin/adb',
    '/usr/local/bin/adb',
  ];
  return findExecutable(process.platform === 'win32' ? 'adb.exe' : 'adb', candidates);
}

function findAapt2Path() {
  const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  const sdkBuildTools = path.join(localAppData, 'Android', 'Sdk', 'build-tools');
  const candidates = [process.env.AAPT2_PATH];

  if (fs.existsSync(sdkBuildTools)) {
    try {
      const versions = fs
        .readdirSync(sdkBuildTools)
        .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
      for (const ver of versions) {
        candidates.push(
          path.join(sdkBuildTools, ver, process.platform === 'win32' ? 'aapt2.exe' : 'aapt2')
        );
      }
    } catch (_) {
      // ignore
    }
  }

  return findExecutable(process.platform === 'win32' ? 'aapt2.exe' : 'aapt2', candidates);
}

const ADB_PATH = findAdbPath();
const AAPT2_PATH = findAapt2Path();

function runExec(exe, args, options = {}) {
  return new Promise((resolve, reject) => {
    if (!exe) {
      return reject(new Error('Gerekli araç bulunamadı (adb/aapt2).'));
    }
    const opts = {
      maxBuffer: options.maxBuffer || 32 * 1024 * 1024,
      timeout: options.timeout || 30000,
      windowsHide: true,
      encoding: options.encoding || 'utf8',
    };
    execFile(exe, args, opts, (err, stdout, stderr) => {
      if (err) {
        err.stdout = stdout;
        err.stderr = stderr;
        return reject(err);
      }
      resolve({ stdout: stdout || '', stderr: stderr || '' });
    });
  });
}

async function runAdb(args, serial = null, options = {}) {
  const fullArgs = serial ? ['-s', serial, ...args] : args;
  return runExec(ADB_PATH, fullArgs, options);
}

async function adbShell(cmd, serial = null, useRoot = false, options = {}) {
  if (useRoot) {
    // Pass command safely to su -c
    const escaped = cmd.replace(/'/g, "'\\''");
    return runAdb(['shell', `su -c '${escaped}'`], serial, options);
  }
  return runAdb(['shell', cmd], serial, options);
}

async function listDevices() {
  if (!ADB_PATH) {
    return {
      adbFound: false,
      adbPath: null,
      aapt2Path: AAPT2_PATH,
      devices: [],
    };
  }
  const { stdout } = await runAdb(['devices', '-l']);
  const lines = stdout
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('List of devices') && !l.startsWith('*'));

  const devices = lines.map((line) => {
    const parts = line.split(/\s+/);
    const serial = parts[0];
    const state = parts[1] || 'unknown';
    const props = {};
    for (const part of parts.slice(2)) {
      const idx = part.indexOf(':');
      if (idx > 0) {
        props[part.slice(0, idx)] = part.slice(idx + 1);
      }
    }
    return {
      serial,
      state, // 'device' | 'unauthorized' | 'offline' | 'recovery' | ...
      model: props.model || '',
      device: props.device || '',
      product: props.product || '',
    };
  });

  return {
    adbFound: true,
    adbPath: ADB_PATH,
    aapt2Path: AAPT2_PATH,
    devices,
  };
}

async function getDeviceInfo(serial) {
  const propCmd = [
    'echo "MODEL=$(getprop ro.product.model)"',
    'echo "MARKET=$(getprop ro.product.marketname)"',
    'echo "MANUFACTURER=$(getprop ro.product.manufacturer)"',
    'echo "BRAND=$(getprop ro.product.brand)"',
    'echo "ANDROID=$(getprop ro.build.version.release)"',
    'echo "SDK=$(getprop ro.build.version.sdk)"',
    'echo "DISPLAY=$(getprop ro.build.display.id)"',
    'echo "FINGERPRINT=$(getprop ro.build.fingerprint)"',
    'echo "SHELL_ID=$(id)"',
  ].join('; ');

  const { stdout } = await adbShell(propCmd, serial, false, { timeout: 10000 });
  const info = {};
  for (const line of stdout.split(/\r?\n/)) {
    const idx = line.indexOf('=');
    if (idx > 0) {
      info[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
    }
  }

  let hasRoot = (info.SHELL_ID || '').includes('uid=0');
  let rootMethod = hasRoot ? 'adb_root' : 'none';
  let rootManager = 'Yok';
  let supportsSystemless = false;

  if (!hasRoot) {
    try {
      const rootRes = await adbShell('id', serial, true, { timeout: 8000 });
      if ((rootRes.stdout || '').includes('uid=0')) {
        hasRoot = true;
        rootMethod = 'su';
      }
    } catch (_) {
      hasRoot = false;
    }
  }

  if (hasRoot) {
    try {
      const mgrCmd = [
        'if [ -d /data/adb/modules ]; then echo "HAS_MODULES=1"; fi',
        'if command -v magisk >/dev/null 2>&1; then echo "MAGISK=$(magisk -v 2>/dev/null)"; fi',
        'if command -v ksud >/dev/null 2>&1; then echo "KSU=$(ksud -V 2>/dev/null)"; fi',
        'if command -v apd >/dev/null 2>&1; then echo "APATCH=$(apd -V 2>/dev/null)"; fi',
      ].join('; ');
      const mgrRes = await adbShell(mgrCmd, serial, rootMethod === 'su', { timeout: 8000 });
      const lines = (mgrRes.stdout || '').split(/\r?\n/);
      for (const l of lines) {
        if (l.startsWith('HAS_MODULES=1')) supportsSystemless = true;
        if (l.startsWith('MAGISK=')) rootManager = `Magisk (${l.slice(7).trim() || 'kurulu'})`;
        if (l.startsWith('KSU=')) rootManager = `KernelSU (${l.slice(4).trim() || 'kurulu'})`;
        if (l.startsWith('APATCH=')) rootManager = `APatch (${l.slice(7).trim() || 'kurulu'})`;
      }
      if (rootManager === 'Yok') rootManager = 'Root (su)';
    } catch (_) {
      rootManager = 'Root (su)';
    }
  }

  return {
    serial,
    model: info.MARKET || info.MODEL || serial,
    modelCode: info.MODEL || '',
    manufacturer: info.MANUFACTURER || info.BRAND || '',
    androidVersion: info.ANDROID || '?',
    sdk: parseInt(info.SDK, 10) || 0,
    buildId: info.DISPLAY || '',
    fingerprint: info.FINGERPRINT || serial,
    hasRoot,
    rootMethod,
    rootManager,
    supportsSystemless,
  };
}

function parsePackagePathLine(line) {
  // Format: package:/system/app/Foo/Foo.apk=com.example.foo
  const trimmed = line.trim();
  if (!trimmed.startsWith('package:')) return null;
  const body = trimmed.slice('package:'.length);
  const lastEq = body.lastIndexOf('=');
  if (lastEq === -1) return null;
  const apkPath = body.slice(0, lastEq).trim();
  const packageName = body.slice(lastEq + 1).trim();
  if (!isValidPackageName(packageName)) return null;
  return { packageName, apkPath };
}

function parseSimplePackageLine(line) {
  const trimmed = line.trim();
  if (!trimmed.startsWith('package:')) return null;
  const pkg = trimmed.slice('package:'.length).trim();
  return isValidPackageName(pkg) ? pkg : null;
}

function parseBriefActivityPackages(lines) {
  const set = new Set();
  for (const line of lines) {
    const t = line.trim();
    if (!t || t.startsWith('priority=') || t.startsWith('Activity') || t.startsWith('No ')) continue;
    const slash = t.indexOf('/');
    if (slash > 0) {
      const pkg = t.slice(0, slash).trim();
      if (isValidPackageName(pkg)) set.add(pkg);
    }
  }
  return set;
}

async function listAllPackages(serial, hasRoot = false) {
  const script = [
    'echo "===ALL_U==="',
    'pm list packages -f -u 2>/dev/null',
    'echo "===INSTALLED==="',
    'pm list packages 2>/dev/null',
    'echo "===SYSTEM_U==="',
    'pm list packages -s -u 2>/dev/null',
    'echo "===THIRD_U==="',
    'pm list packages -3 -u 2>/dev/null',
    'echo "===DISABLED==="',
    'pm list packages -d 2>/dev/null',
    'echo "===LAUNCHERS==="',
    'cmd package query-activities --brief -a android.intent.action.MAIN -c android.intent.category.LAUNCHER 2>/dev/null',
    'echo "===HOMES==="',
    'cmd package query-activities --brief -a android.intent.action.MAIN -c android.intent.category.HOME 2>/dev/null',
    'echo "===IMES==="',
    'ime list -s 2>/dev/null',
    'echo "===SYSTEMLESS==="',
    hasRoot
      ? 'cat /data/adb/modules/safe_debloater/packages.txt 2>/dev/null || true'
      : 'true',
    'echo "===END==="',
  ].join('; ');

  const { stdout } = await adbShell(script, serial, hasRoot, { timeout: 30000 });

  const sections = {};
  let current = null;
  for (const line of stdout.split(/\r?\n/)) {
    const match = line.trim().match(/^===([A-Z_]+)===$/);
    if (match) {
      current = match[1];
      sections[current] = [];
    } else if (current) {
      sections[current].push(line);
    }
  }

  const installedSet = new Set(
    (sections.INSTALLED || []).map(parseSimplePackageLine).filter(Boolean)
  );
  const systemSet = new Set(
    (sections.SYSTEM_U || []).map(parseSimplePackageLine).filter(Boolean)
  );
  const thirdPartySet = new Set(
    (sections.THIRD_U || []).map(parseSimplePackageLine).filter(Boolean)
  );
  const disabledSet = new Set(
    (sections.DISABLED || []).map(parseSimplePackageLine).filter(Boolean)
  );
  const launcherSet = parseBriefActivityPackages(sections.LAUNCHERS || []);
  const homeSet = parseBriefActivityPackages(sections.HOMES || []);
  const imeSet = parseBriefActivityPackages(sections.IMES || []);
  const systemlessSet = new Set(
    (sections.SYSTEMLESS || [])
      .map((l) => l.trim().split('|')[0])
      .filter((p) => isValidPackageName(p))
  );

  const packagesMap = new Map();
  for (const line of sections.ALL_U || []) {
    const parsed = parsePackagePathLine(line);
    if (!parsed) continue;
    const { packageName, apkPath } = parsed;
    const isSystem = systemSet.has(packageName) || !thirdPartySet.has(packageName);
    const isInstalledForUser = installedSet.has(packageName);
    const isDisabled = disabledSet.has(packageName);
    const isSystemlessHidden = systemlessSet.has(packageName);

    let status = 'enabled';
    if (isSystemlessHidden) {
      status = 'systemless_hidden';
    } else if (!isInstalledForUser) {
      status = 'uninstalled';
    } else if (isDisabled) {
      status = 'disabled';
    }

    packagesMap.set(packageName, {
      packageName,
      apkPath,
      isSystem,
      status,
      isLauncherApp: launcherSet.has(packageName),
      isHomeLauncher: homeSet.has(packageName),
      isInputMethod: imeSet.has(packageName),
    });
  }

  // Also include packages that were hidden by systemless module (and thus no longer appear in pm list after reboot)
  for (const line of sections.SYSTEMLESS || []) {
    const parts = line.trim().split('|');
    const pkg = parts[0];
    const apkPath = parts[1] || '';
    if (isValidPackageName(pkg) && !packagesMap.has(pkg)) {
      packagesMap.set(pkg, {
        packageName: pkg,
        apkPath,
        isSystem: true,
        status: 'systemless_hidden',
        isLauncherApp: false,
        isHomeLauncher: false,
        isInputMethod: false,
      });
    }
  }

  const NON_REAL_HOME_PKGS = new Set([
    'com.android.settings',
    'com.android.provision',
    'com.google.android.setupwizard',
    'com.android.setupwizard',
  ]);

  const packages = Array.from(packagesMap.values());
  const activeLaunchers = packages
    .filter((p) => p.isHomeLauncher && p.status === 'enabled' && !NON_REAL_HOME_PKGS.has(p.packageName))
    .map((p) => p.packageName);
  const activeKeyboards = packages
    .filter((p) => p.isInputMethod && p.status === 'enabled')
    .map((p) => p.packageName);

  return {
    packages,
    activeLaunchers,
    activeKeyboards,
  };
}

function getSystemlessTargetDir(apkPath) {
  if (!apkPath || typeof apkPath !== 'string') return null;
  const dir = path.posix.dirname(apkPath);
  // Only allow dedicated app folder under standard system partitions
  // e.g. /system/app/Foo, /system/priv-app/Foo, /product/app/Foo, /product/priv-app/Foo, /system_ext/app/Foo, /vendor/app/Foo
  const match = dir.match(
    /^\/(system|product|system_ext|vendor|odm)\/(app|priv-app)\/([A-Za-z0-9._-]+)$/
  );
  if (!match) return null;
  const partition = match[1];
  const appType = match[2];
  const folder = match[3];
  // In Magisk/KernelSU modules, /product, /system_ext, /vendor, /odm mount under /system/<partition>
  if (partition === 'system') {
    return `/system/${appType}/${folder}`;
  }
  return `/system/${partition}/${appType}/${folder}`;
}

async function performPackageAction(serial, pkg, action, options = {}) {
  if (!isValidPackageName(pkg)) {
    throw new Error(`Geçersiz paket adı: ${pkg}`);
  }
  const { hasRoot = false, rootMethod = 'su', apkPath = '' } = options;
  const useSu = hasRoot && rootMethod === 'su';

  if (action === 'uninstall_user') {
    // Stop app first
    try {
      await adbShell(`am force-stop ${pkg}`, serial, useSu, { timeout: 8000 });
    } catch (_) {}

    // Safely uninstall for user 0 (preserves APK in ROM partition -> 100% bootloop safe & restorable!)
    try {
      const res = await adbShell(`pm uninstall --user 0 ${pkg}`, serial, useSu, { timeout: 15000 });
      const out = (res.stdout + ' ' + res.stderr).trim();
      if (/Success/i.test(out)) {
        return { ok: true, appliedAction: 'uninstalled', message: 'Kullanıcıdan güvenle kaldırıldı (geri yüklenebilir)' };
      }
      // Fallback to disable-user if Android blocks uninstall (e.g. protected system app)
      const disRes = await adbShell(`pm disable-user --user 0 ${pkg}`, serial, useSu, { timeout: 12000 });
      const disOut = (disRes.stdout + ' ' + disRes.stderr).trim();
      if (/new state:\s*disabled/i.test(disOut)) {
        return {
          ok: true,
          appliedAction: 'disabled',
          message: 'Korumalı uygulama olduğu için güvenle donduruldu (devre dışı bırakıldı)',
        };
      }
      return { ok: false, message: out || disOut || 'Kaldırılamadı' };
    } catch (err) {
      // Try disable fallback
      try {
        const disRes = await adbShell(`pm disable-user --user 0 ${pkg}`, serial, useSu, { timeout: 12000 });
        const disOut = (disRes.stdout + ' ' + disRes.stderr).trim();
        if (/new state:\s*disabled/i.test(disOut)) {
          return {
            ok: true,
            appliedAction: 'disabled',
            message: 'Korumalı uygulama olduğu için güvenle donduruldu (devre dışı bırakıldı)',
          };
        }
      } catch (_) {}
      return {
        ok: false,
        message: ((err.stdout || '') + ' ' + (err.stderr || '') || err.message).trim(),
      };
    }
  }

  if (action === 'disable') {
    try {
      await adbShell(`am force-stop ${pkg}`, serial, useSu, { timeout: 8000 });
      const res = await adbShell(`pm disable-user --user 0 ${pkg}`, serial, useSu, { timeout: 12000 });
      const out = (res.stdout + ' ' + res.stderr).trim();
      if (/new state:\s*disabled/i.test(out)) {
        return { ok: true, appliedAction: 'disabled', message: 'Güvenle donduruldu (devre dışı)' };
      }
      return { ok: false, message: out || 'Dondurulamadı' };
    } catch (err) {
      return {
        ok: false,
        message: ((err.stdout || '') + ' ' + (err.stderr || '') || err.message).trim(),
      };
    }
  }

  if (action === 'systemless') {
    if (!hasRoot) {
      return { ok: false, message: 'Systemless modül için root yetkisi gerekiyor.' };
    }
    const targetDir = getSystemlessTargetDir(apkPath);
    if (!targetDir) {
      // Fallback to uninstall_user if APK is not in a standard replaceable folder (e.g. /data/app or /apex)
      const fallback = await performPackageAction(serial, pkg, 'uninstall_user', options);
      return {
        ...fallback,
        message: fallback.ok
          ? `APK yolu systemless modüle uygun değil, bunun yerine: ${fallback.message}`
          : fallback.message,
      };
    }

    const modBase = '/data/adb/modules/safe_debloater';
    const fullModTarget = `${modBase}${targetDir}`;
    const cmd = [
      `mkdir -p "${modBase}" "${fullModTarget}"`,
      `if [ ! -f "${modBase}/module.prop" ]; then printf "id=safe_debloater\\nname=Safe Debloater (Systemless)\\nversion=1.0\\nversionCode=1\\nauthor=SafeDebloater\\ndescription=Sistem bolumune dokunmadan secilen uygulamalari gizler\\n" > "${modBase}/module.prop"; fi`,
      `touch "${fullModTarget}/.replace"`,
      `grep -v "^${pkg}|" "${modBase}/packages.txt" 2>/dev/null > "${modBase}/packages.tmp" || true`,
      `echo "${pkg}|${apkPath}|${targetDir}" >> "${modBase}/packages.tmp"`,
      `mv "${modBase}/packages.tmp" "${modBase}/packages.txt"`,
      `am force-stop ${pkg} 2>/dev/null || true`,
      `pm disable-user --user 0 ${pkg} 2>/dev/null || true`,
    ].join('; ');

    try {
      await adbShell(cmd, serial, useSu, { timeout: 15000 });
      return {
        ok: true,
        appliedAction: 'systemless_hidden',
        message: 'Systemless modüle eklendi ve hemen donduruldu (yeniden başlatınca sistemden tamamen gizlenir)',
      };
    } catch (err) {
      return { ok: false, message: (err.stderr || err.message || 'Modül hatası').trim() };
    }
  }

  if (action === 'restore') {
    const modBase = '/data/adb/modules/safe_debloater';
    const cmds = [];
    if (hasRoot) {
      // Remove any systemless hide entry for this package if it exists
      cmds.push(
        `if [ -f "${modBase}/packages.txt" ]; then ` +
          `TDIR=$(grep "^${pkg}|" "${modBase}/packages.txt" | head -n 1 | cut -d'|' -f3); ` +
          `if [ -n "$TDIR" ]; then rm -rf "${modBase}$TDIR"; fi; ` +
          `grep -v "^${pkg}|" "${modBase}/packages.txt" > "${modBase}/packages.tmp" 2>/dev/null || true; ` +
          `mv "${modBase}/packages.tmp" "${modBase}/packages.txt"; ` +
          `fi`
      );
    }
    cmds.push(`cmd package install-existing --user 0 ${pkg} 2>&1 || pm install-existing ${pkg} 2>&1 || true`);
    cmds.push(`pm enable ${pkg} 2>&1 || true`);

    try {
      const res = await adbShell(cmds.join('; '), serial, useSu, { timeout: 15000 });
      const out = (res.stdout || '').trim();
      if (/installed|enabled/i.test(out) || out.length > 0) {
        return { ok: true, appliedAction: 'enabled', message: 'Uygulama geri yüklendi ve etkinleştirildi' };
      }
      return { ok: true, appliedAction: 'enabled', message: 'Geri yükleme komutu çalıştırıldı' };
    } catch (err) {
      return {
        ok: false,
        message: ((err.stdout || '') + ' ' + (err.stderr || '') || err.message).trim(),
      };
    }
  }

  throw new Error(`Bilinmeyen işlem: ${action}`);
}

async function pullFile(serial, remotePath, localPath, hasRoot = false, rootMethod = 'su') {
  try {
    await runAdb(['pull', remotePath, localPath], serial, { timeout: 30000 });
    if (fs.existsSync(localPath) && fs.statSync(localPath).size > 0) {
      return true;
    }
  } catch (_) {
    // Fallback via root cat to /data/local/tmp if file isn't directly readable
    if (hasRoot) {
      const tmpRemote = `/data/local/tmp/sdb_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.apk`;
      const useSu = rootMethod === 'su';
      try {
        await adbShell(`cp "${remotePath}" "${tmpRemote}" && chmod 644 "${tmpRemote}"`, serial, useSu, {
          timeout: 20000,
        });
        await runAdb(['pull', tmpRemote, localPath], serial, { timeout: 30000 });
        await adbShell(`rm -f "${tmpRemote}"`, serial, useSu, { timeout: 8000 }).catch(() => {});
        return fs.existsSync(localPath) && fs.statSync(localPath).size > 0;
      } catch (__) {
        await adbShell(`rm -f "${tmpRemote}"`, serial, useSu, { timeout: 5000 }).catch(() => {});
      }
    }
  }
  return false;
}

module.exports = {
  ADB_PATH,
  AAPT2_PATH,
  isValidPackageName,
  runExec,
  runAdb,
  adbShell,
  listDevices,
  getDeviceInfo,
  listAllPackages,
  performPackageAction,
  pullFile,
};
