(() => {
  const state = {
    serial: null,
    deviceInfo: null,
    packages: [],
    activeLaunchers: [],
    activeKeyboards: [],
    backups: [],
    selected: new Set(),
    lastClickedPkg: null,
    activeTab: 'system_launcher', // system_launcher | system_all | user | removed | backups
    safetyFilter: 'all', // all | safe | caution | risky | critical
    search: '',
    viewMode: 'grid', // grid | list
    removalMode: 'uninstall_user', // uninstall_user | disable | systemless
    lastBackupId: null,
    pollTimer: null,
    loadingPackages: false,
  };

  // DOM helpers
  const $ = (id) => document.getElementById(id);

  const els = {
    devicePill: $('devicePill'),
    devicePillText: $('devicePillText'),
    btnRefresh: $('btnRefresh'),
    btnEmergency: $('btnEmergency'),
    connectScreen: $('connectScreen'),
    connectIcon: $('connectIcon'),
    connectTitle: $('connectTitle'),
    connectDesc: $('connectDesc'),
    btnRetryConnect: $('btnRetryConnect'),
    dashboard: $('dashboard'),
    rootBadge: $('rootBadge'),
    guardStats: $('guardStats'),
    systemlessModeCard: $('systemlessModeCard'),
    systemlessHint: $('systemlessHint'),
    cntSystemLauncher: $('cntSystemLauncher'),
    cntSystemAll: $('cntSystemAll'),
    cntUser: $('cntUser'),
    cntRemoved: $('cntRemoved'),
    cntBackups: $('cntBackups'),
    filterBar: $('filterBar'),
    searchInput: $('searchInput'),
    btnClearSearch: $('btnClearSearch'),
    safetyChips: $('safetyChips'),
    btnSelectSafe: $('btnSelectSafe'),
    btnClearSelection: $('btnClearSelection'),
    btnViewGrid: $('btnViewGrid'),
    btnViewList: $('btnViewList'),
    loadingBanner: $('loadingBanner'),
    appsContainer: $('appsContainer'),
    backupsContainer: $('backupsContainer'),
    emptyState: $('emptyState'),
    emptyTitle: $('emptyTitle'),
    emptyDesc: $('emptyDesc'),
    selectionBar: $('selectionBar'),
    selCountText: $('selCountText'),
    selBreakdown: $('selBreakdown'),
    btnBarClear: $('btnBarClear'),
    btnBarExecute: $('btnBarExecute'),
    confirmModal: $('confirmModal'),
    confirmTitle: $('confirmTitle'),
    confirmModeSummary: $('confirmModeSummary'),
    confirmRiskBox: $('confirmRiskBox'),
    chkConfirmRisky: $('chkConfirmRisky'),
    confirmList: $('confirmList'),
    btnConfirmRun: $('btnConfirmRun'),
    resultModal: $('resultModal'),
    resultTitle: $('resultTitle'),
    resultSummary: $('resultSummary'),
    resultList: $('resultList'),
    btnUndoLastBackup: $('btnUndoLastBackup'),
    emergencyModal: $('emergencyModal'),
    toast: $('toast'),
  };

  let toastTimer = null;
  function showToast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.add('hidden'), 3600);
  }

  async function api(path, options = {}) {
    const res = await fetch(path, {
      headers: { 'Content-Type': 'application/json' },
      ...options,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Sunucu hatası (${res.status})`);
    }
    return data;
  }

  // Lazy icon loader via IntersectionObserver + X-App-Label header extraction
  const loadedIconUrls = new Map();
  let iconObserver = null;

  function initIconObserver() {
    if (iconObserver) iconObserver.disconnect();
    iconObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const img = entry.target;
          iconObserver.unobserve(img);
          loadAppIcon(img);
        }
      },
      { rootMargin: '250px' }
    );
  }

  async function loadAppIcon(img) {
    const pkg = img.dataset.pkg;
    if (!pkg || !state.serial) return;
    const cacheKey = `${state.serial}::${pkg}`;

    if (loadedIconUrls.has(cacheKey)) {
      img.src = loadedIconUrls.get(cacheKey);
      img.classList.remove('loading-icon');
      return;
    }

    try {
      const url = `/api/icon/${encodeURIComponent(pkg)}?serial=${encodeURIComponent(state.serial)}`;
      const res = await fetch(url);
      if (!res.ok) return;

      // Update real app label live from header if extracted!
      const encodedLabel = res.headers.get('X-App-Label');
      if (encodedLabel) {
        const realLabel = decodeURIComponent(encodedLabel);
        const pkgObj = state.packages.find((p) => p.packageName === pkg);
        if (pkgObj && realLabel && pkgObj.appLabel !== realLabel) {
          pkgObj.appLabel = realLabel;
          pkgObj.labelExtracted = true;
          const card = img.closest('.app-card');
          if (card) {
            const nameEl = card.querySelector('.app-name');
            if (nameEl) nameEl.textContent = realLabel;
          }
        }
      }

      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      loadedIconUrls.set(cacheKey, objUrl);
      img.src = objUrl;
      img.classList.remove('loading-icon');
    } catch (_) {
      img.classList.remove('loading-icon');
    }
  }

  // DEVICE STATUS & POLLING
  async function checkDeviceStatus(forceReloadPackages = false) {
    try {
      const data = await api('/api/status');
      if (!data.adbFound) {
        showConnectState(
          '⚠️',
          'ADB Aracı Bulunamadı',
          'Bilgisayarda adb.exe bulunamadı. Android Platform Tools kurulu olmalıdır.'
        );
        updateDevicePill('disconnected', 'ADB bulunamadı');
        return;
      }

      const devices = data.devices || [];
      const online = data.activeDevice;

      if (online) {
        const changedDevice = state.serial !== online.serial;
        state.serial = online.serial;
        state.deviceInfo = online;

        updateDevicePill(
          'connected',
          `${online.model} (Android ${online.androidVersion})`
        );
        updateDeviceBadges(online);
        els.connectScreen.classList.add('hidden');
        els.dashboard.classList.remove('hidden');

        stopPolling();
        if (changedDevice || forceReloadPackages || state.packages.length === 0) {
          await Promise.all([loadPackages(), loadBackups()]);
        }
        return;
      }

      // Not ready yet
      state.serial = null;
      state.deviceInfo = null;
      els.dashboard.classList.add('hidden');
      els.selectionBar.classList.add('hidden');

      const unauth = devices.find((d) => d.state === 'unauthorized');
      const offline = devices.find((d) => d.state === 'offline');

      if (unauth) {
        updateDevicePill('warning', 'Onay bekleniyor...');
        showConnectState(
          '🔐',
          'Telefon Ekranında İzni Onaylayın',
          'Telefonunuz bağlandı! Şimdi telefon ekranında beliren "USB hata ayıklamasına izin verilsin mi?" penceresinde İzin Ver seçeneğine dokunun.'
        );
      } else if (offline) {
        updateDevicePill('warning', 'Cihaz çevrimdışı');
        showConnectState(
          '🔌',
          'Bağlantı Çevrimdışı Görünüyor',
          'USB kablosunu çıkarıp tekrar takın veya "Tekrar Tara" butonuna basın.'
        );
      } else {
        updateDevicePill('disconnected', 'Telefon bağlı değil');
        showConnectState(
          '📱',
          'ADB Bağlantısı Bekleniyor...',
          'Telefonunuz USB ile takılıysa Geliştirici Seçenekleri içinden "USB Hata Ayıklama" ayarını açın. Bağlandığı anda ekran otomatik açılacaktır.'
        );
      }
      startPolling();
    } catch (err) {
      updateDevicePill('disconnected', 'Bağlantı hatası');
      showConnectState('❌', 'Durum Kontrol Edilemedi', err.message);
      startPolling();
    }
  }

  function startPolling() {
    if (state.pollTimer) return;
    state.pollTimer = setInterval(() => checkDeviceStatus(false), 3000);
  }

  function stopPolling() {
    if (state.pollTimer) {
      clearInterval(state.pollTimer);
      state.pollTimer = null;
    }
  }

  function updateDevicePill(kind, text) {
    els.devicePill.className = `device-pill ${kind}`;
    els.devicePillText.textContent = text;
  }

  function showConnectState(icon, title, desc) {
    els.connectScreen.classList.remove('hidden');
    els.connectIcon.textContent = icon;
    els.connectTitle.textContent = title;
    els.connectDesc.textContent = desc;
  }

  function updateDeviceBadges(info) {
    if (info.hasRoot) {
      els.rootBadge.textContent = `⚡ Root Aktif: ${info.rootManager}`;
      els.rootBadge.className = 'badge badge-root';
    } else {
      els.rootBadge.textContent = 'Standart ADB (Root Yok — Güvenli Kaldırma yine çalışır)';
      els.rootBadge.className = 'badge badge-cat';
    }

    const sysInput = els.systemlessModeCard.querySelector('input');
    if (info.hasRoot && info.supportsSystemless) {
      els.systemlessModeCard.classList.remove('disabled-mode');
      sysInput.disabled = false;
      els.systemlessHint.textContent = `${info.rootManager} algılandı. Sistem bölümüne dokunmadan modül ile gizler.`;
    } else {
      els.systemlessModeCard.classList.add('disabled-mode');
      sysInput.disabled = true;
      if (state.removalMode === 'systemless') {
        setRemovalMode('uninstall_user');
      }
      els.systemlessHint.textContent = 'Magisk / KernelSU / APatch modül klasörü algılanmadı (Güvenli Kaldır kullanın).';
    }
  }

  async function loadPackages() {
    if (!state.serial || state.loadingPackages) return;
    state.loadingPackages = true;
    els.loadingBanner.classList.remove('hidden');
    els.appsContainer.innerHTML = '';
    els.emptyState.classList.add('hidden');

    try {
      const data = await api(`/api/packages?serial=${encodeURIComponent(state.serial)}`);
      state.packages = data.packages || [];
      state.activeLaunchers = data.activeLaunchers || [];
      state.activeKeyboards = data.activeKeyboards || [];

      // Remove selections that no longer exist in current tab context
      const existingSet = new Set(state.packages.map((p) => p.packageName));
      for (const pkg of Array.from(state.selected)) {
        if (!existingSet.has(pkg)) state.selected.delete(pkg);
      }

      els.cntSystemLauncher.textContent = data.stats.systemLauncher;
      els.cntSystemAll.textContent = data.stats.system;
      els.cntUser.textContent = data.stats.user;
      els.cntRemoved.textContent = data.stats.removed;
      els.guardStats.textContent = `Başlatıcı: ${state.activeLaunchers.length} • Klavye: ${state.activeKeyboards.length}`;

      renderCurrentTab();
    } catch (err) {
      showToast(`Uygulamalar okunamadı: ${err.message}`);
    } finally {
      state.loadingPackages = false;
      els.loadingBanner.classList.add('hidden');
    }
  }

  async function loadBackups() {
    try {
      const data = await api('/api/backups');
      state.backups = data.backups || [];
      els.cntBackups.textContent = state.backups.length;
      if (state.activeTab === 'backups') renderBackups();
    } catch (_) {}
  }

  function getFilteredPackages() {
    const q = state.search.trim().toLocaleLowerCase('tr');

    return state.packages.filter((p) => {
      if (state.activeTab === 'system_launcher') {
        if (!p.isSystem || !p.isLauncherApp || p.status !== 'enabled') return false;
      } else if (state.activeTab === 'system_all') {
        if (!p.isSystem || p.status !== 'enabled') return false;
      } else if (state.activeTab === 'user') {
        if (p.isSystem || p.status !== 'enabled') return false;
      } else if (state.activeTab === 'removed') {
        if (p.status === 'enabled') return false;
      }

      if (state.activeTab !== 'removed' && state.safetyFilter !== 'all') {
        if (p.safetyLevel !== state.safetyFilter) return false;
      }

      if (q) {
        const hay = `${p.appLabel} ${p.packageName} ${p.category} ${p.description}`.toLocaleLowerCase('tr');
        if (!hay.includes(q)) return false;
      }

      return true;
    });
  }

  function renderCurrentTab() {
    const isBackups = state.activeTab === 'backups';
    els.filterBar.classList.toggle('hidden', isBackups);
    els.appsContainer.classList.toggle('hidden', isBackups);
    els.backupsContainer.classList.toggle('hidden', !isBackups);
    els.safetyChips.classList.toggle('hidden', state.activeTab === 'removed');
    els.btnSelectSafe.classList.toggle('hidden', state.activeTab === 'removed');

    if (isBackups) {
      els.selectionBar.classList.add('hidden');
      renderBackups();
      return;
    }

    renderApps();
    updateSelectionBar();
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function statusLabel(status) {
    if (status === 'uninstalled') return 'Kaldırıldı (Geri Yüklenebilir)';
    if (status === 'disabled') return 'Donduruldu';
    if (status === 'systemless_hidden') return 'Systemless Gizli';
    return 'Aktif';
  }

  function renderApps() {
    const list = getFilteredPackages();
    els.appsContainer.className = state.viewMode === 'list' ? 'apps-grid list-view' : 'apps-grid';

    if (list.length === 0) {
      els.appsContainer.innerHTML = '';
      els.emptyState.classList.remove('hidden');
      if (state.activeTab === 'removed') {
        els.emptyTitle.textContent = 'Henüz kaldırılmış veya dondurulmuş uygulama yok';
        els.emptyDesc.textContent = 'Kaldırdığınız sistem uygulamaları burada görünür ve tek tıkla geri yüklenebilir.';
      } else {
        els.emptyTitle.textContent = 'Bu filtreye uyan uygulama bulunamadı';
        els.emptyDesc.textContent = 'Arama kutusunu temizleyin veya başka bir sekme/güvenlik filtresi seçin.';
      }
      return;
    }

    els.emptyState.classList.add('hidden');
    initIconObserver();

    const frag = document.createDocumentFragment();
    const isRestoreMode = state.activeTab === 'removed';

    for (const p of list) {
      const locked = !isRestoreMode && (p.hardBlocked || p.safetyLevel === 'critical');
      const isSelected = !locked && state.selected.has(p.packageName);

      const card = document.createElement('article');
      card.className = `app-card${isSelected ? ' selected' : ''}${locked ? ' locked' : ''}`;
      card.dataset.pkg = p.packageName;

      const cacheKey = `${state.serial}::${p.packageName}`;
      const cachedUrl = loadedIconUrls.get(cacheKey);
      const placeholderSvg =
        'data:image/svg+xml;utf8,' +
        encodeURIComponent(
          `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="16" fill="#1e293b"/><text x="32" y="38" text-anchor="middle" fill="#94a3b8" font-family="Segoe UI" font-size="20" font-weight="700">${(p.appLabel || '?').slice(0, 2).toUpperCase().replace(/[<>&"]/g, '')}</text></svg>`
        );

      const statusChip = isRestoreMode
        ? `<span class="badge badge-status">${escapeHtml(statusLabel(p.status))}</span>`
        : '';

      card.innerHTML = `
        <div class="app-select-box" aria-hidden="true">${locked ? '🔒' : isSelected ? '✓' : ''}</div>
        <div class="app-icon-wrap">
          <img class="app-icon${cachedUrl ? '' : ' loading-icon'}" src="${cachedUrl || placeholderSvg}" data-pkg="${escapeHtml(p.packageName)}" alt="" />
        </div>
        <div class="app-meta">
          <div class="app-name-row">
            <span class="app-name" title="${escapeHtml(p.appLabel)}">${escapeHtml(p.appLabel)}</span>
          </div>
          <div class="app-pkg" title="${escapeHtml(p.packageName)}">${escapeHtml(p.packageName)}</div>
          <div class="app-badges">
            <span class="badge badge-${p.safetyLevel}">${escapeHtml(p.safetyBadge)}</span>
            <span class="badge badge-cat">${escapeHtml(p.category)}</span>
            ${statusChip}
          </div>
          <p class="app-desc" title="${escapeHtml(p.description)}">${escapeHtml(p.description)}</p>
        </div>
      `;

      card.addEventListener('click', (ev) => {
        if (locked) {
          showToast(`🔒 Kilitli: ${p.appLabel} — ${p.description}`);
          return;
        }
        toggleSelection(p.packageName, ev.shiftKey, list);
      });

      const img = card.querySelector('.app-icon');
      if (!cachedUrl) {
        iconObserver.observe(img);
      }

      frag.appendChild(card);
    }

    els.appsContainer.innerHTML = '';
    els.appsContainer.appendChild(frag);
  }

  function renderBackups() {
    if (state.backups.length === 0) {
      els.backupsContainer.innerHTML = '';
      els.emptyState.classList.remove('hidden');
      els.emptyTitle.textContent = 'Henüz yedek kaydı yok';
      els.emptyDesc.textContent = 'Bir veya birden fazla uygulamayı kaldırdığınızda otomatik geri yükleme noktası burada oluşturulur.';
      return;
    }

    els.emptyState.classList.add('hidden');
    const modeNames = {
      uninstall_user: 'Güvenli Kaldırma',
      disable: 'Dondurma',
      systemless: 'Systemless Modül',
    };

    els.backupsContainer.innerHTML = state.backups
      .map((b) => {
        const dt = new Date(b.createdAt).toLocaleString('tr-TR');
        const tags = (b.packages || [])
          .map((p) => `<span class="backup-pkg-tag">${escapeHtml(p.appLabel || p.packageName)}</span>`)
          .join('');
        return `
          <div class="backup-card">
            <div class="backup-info">
              <h3>🗂️ ${escapeHtml(dt)} — ${(b.packages || []).length} Uygulama</h3>
              <p>Cihaz: ${escapeHtml(b.deviceModel)} • Yöntem: ${escapeHtml(modeNames[b.mode] || b.mode)}</p>
              <div class="backup-pkgs">${tags}</div>
            </div>
            <button class="btn btn-success" data-restore-backup="${escapeHtml(b.id)}">
              ♻️ Hepsini Geri Yükle
            </button>
          </div>
        `;
      })
      .join('');

    els.backupsContainer.querySelectorAll('[data-restore-backup]').forEach((btn) => {
      btn.addEventListener('click', () => restoreBackup(btn.dataset.restoreBackup));
    });
  }

  function toggleSelection(pkgName, isShift, visibleList) {
    const isRestoreMode = state.activeTab === 'removed';
    if (isShift && state.lastClickedPkg) {
      const idxA = visibleList.findIndex((x) => x.packageName === state.lastClickedPkg);
      const idxB = visibleList.findIndex((x) => x.packageName === pkgName);
      if (idxA !== -1 && idxB !== -1) {
        const [start, end] = idxA < idxB ? [idxA, idxB] : [idxB, idxA];
        for (let i = start; i <= end; i++) {
          const item = visibleList[i];
          const locked = !isRestoreMode && (item.hardBlocked || item.safetyLevel === 'critical');
          if (!locked) state.selected.add(item.packageName);
        }
        state.lastClickedPkg = pkgName;
        syncSelectionUI();
        return;
      }
    }

    if (state.selected.has(pkgName)) {
      state.selected.delete(pkgName);
    } else {
      state.selected.add(pkgName);
    }
    state.lastClickedPkg = pkgName;
    syncSelectionUI();
  }

  function syncSelectionUI() {
    els.appsContainer.querySelectorAll('.app-card').forEach((card) => {
      if (card.classList.contains('locked')) return;
      const pkg = card.dataset.pkg;
      const sel = state.selected.has(pkg);
      card.classList.toggle('selected', sel);
      const box = card.querySelector('.app-select-box');
      if (box) box.textContent = sel ? '✓' : '';
    });
    updateSelectionBar();
  }

  function updateSelectionBar() {
    const count = state.selected.size;
    els.btnClearSelection.classList.toggle('hidden', count === 0);

    if (count === 0 || state.activeTab === 'backups') {
      els.selectionBar.classList.add('hidden');
      return;
    }

    const selectedObjs = state.packages.filter((p) => state.selected.has(p.packageName));
    const isRestore = state.activeTab === 'removed';

    els.selCountText.textContent = `${count} uygulama seçildi`;

    if (isRestore) {
      els.selBreakdown.textContent = 'Seçilen tüm uygulamalar geri yüklenecek ve yeniden etkinleştirilecek.';
      els.btnBarExecute.className = 'btn btn-success';
      els.btnBarExecute.textContent = `♻️ Seçilenleri Geri Yükle (${count})`;
    } else {
      const cSafe = selectedObjs.filter((p) => p.safetyLevel === 'safe').length;
      const cCaution = selectedObjs.filter((p) => p.safetyLevel === 'caution').length;
      const cRisky = selectedObjs.filter((p) => p.safetyLevel === 'risky').length;
      const parts = [];
      if (cSafe) parts.push(`🟢 ${cSafe} Güvenli`);
      if (cCaution) parts.push(`🟡 ${cCaution} Dikkatli Ol`);
      if (cRisky) parts.push(`🟠 ${cRisky} Riskli`);
      els.selBreakdown.textContent = parts.join('  •  ');

      const modeVerb =
        state.removalMode === 'disable'
          ? 'Dondur'
          : state.removalMode === 'systemless'
          ? 'Systemless Gizle'
          : 'Güvenle Kaldır';
      els.btnBarExecute.className = 'btn btn-danger';
      els.btnBarExecute.textContent = `🗑️ Seçilenleri ${modeVerb} (${count})`;
    }

    els.selectionBar.classList.remove('hidden');
  }

  function setRemovalMode(mode) {
    state.removalMode = mode;
    document.querySelectorAll('.mode-card').forEach((card) => {
      const isActive = card.dataset.mode === mode;
      card.classList.toggle('active', isActive);
      const inp = card.querySelector('input');
      if (inp) inp.checked = isActive;
    });
    updateSelectionBar();
  }

  // CONFIRMATION MODAL
  function openConfirmModal() {
    const selectedObjs = state.packages.filter((p) => state.selected.has(p.packageName));
    if (selectedObjs.length === 0) return;

    const isRestore = state.activeTab === 'removed';
    const hasRisky = !isRestore && selectedObjs.some((p) => p.safetyLevel === 'risky');

    if (isRestore) {
      els.confirmTitle.textContent = `♻️ ${selectedObjs.length} Uygulamayı Geri Yükle`;
      els.confirmModeSummary.innerHTML =
        'Seçtiğiniz uygulamalar <strong>yeniden kurulacak ve etkinleştirilecek</strong>. Telefonu yeniden başlatmanız gerekmez (Systemless modül hariç).';
      els.btnConfirmRun.className = 'btn btn-success';
      els.btnConfirmRun.textContent = 'Evet, Geri Yükle';
    } else {
      const modeMap = {
        uninstall_user:
          '<strong>🛡️ Güvenli Kaldırma (Kullanıcı Katmanı):</strong> Uygulamalar menüden ve arka plandan kaldırılır. ROM dosyaları bozulmaz, bootloop olmaz ve istediğiniz an 1 tıkla geri yükleyebilirsiniz.',
        disable:
          '<strong>🧊 Dondurma (Devre Dışı):</strong> Uygulamalar silinmeden durdurulur ve gizlenir. İstediğiniz an tek tıkla açabilirsiniz.',
        systemless:
          '<strong>🧩 Systemless Modül:</strong> Magisk/KernelSU/APatch modülü oluşturulur ve uygulamalar anında dondurulur. Telefon yeniden başlatıldığında sistemden tamamen gizlenirler.',
      };
      els.confirmTitle.textContent = `🗑️ ${selectedObjs.length} Uygulamayı İşle`;
      els.confirmModeSummary.innerHTML = modeMap[state.removalMode];
      els.btnConfirmRun.className = 'btn btn-danger';
      els.btnConfirmRun.textContent = 'Evet, Güvenle Uygula';
    }

    els.confirmRiskBox.classList.toggle('hidden', !hasRisky);
    els.chkConfirmRisky.checked = false;
    els.btnConfirmRun.disabled = hasRisky;

    els.confirmList.innerHTML = selectedObjs
      .map((p) => {
        const iconUrl =
          loadedIconUrls.get(`${state.serial}::${p.packageName}`) ||
          `/api/icon/${encodeURIComponent(p.packageName)}?serial=${encodeURIComponent(state.serial)}`;
        return `
          <div class="confirm-row">
            <img src="${iconUrl}" alt="" />
            <div class="confirm-row-info">
              <strong>${escapeHtml(p.appLabel)}</strong>
              <small>${escapeHtml(p.packageName)} — ${escapeHtml(p.description)}</small>
            </div>
            <span class="badge badge-${p.safetyLevel}">${escapeHtml(p.safetyLabel)}</span>
          </div>
        `;
      })
      .join('');

    els.confirmModal.classList.remove('hidden');
  }

  async function executeBatchAction() {
    const pkgs = Array.from(state.selected);
    if (pkgs.length === 0) return;

    const isRestore = state.activeTab === 'removed';
    const mode = isRestore ? 'restore' : state.removalMode;

    els.btnConfirmRun.disabled = true;
    els.btnConfirmRun.textContent = 'İşleniyor...';

    try {
      const res = await api('/api/action', {
        method: 'POST',
        body: JSON.stringify({
          serial: state.serial,
          packages: pkgs,
          mode,
          allowRisky: els.chkConfirmRisky.checked,
        }),
      });

      els.confirmModal.classList.add('hidden');
      state.selected.clear();
      state.lastBackupId = res.backupId || null;

      showResultModal(isRestore ? 'Geri Yükleme Sonucu' : 'Kaldırma İşlemi Tamamlandı', res);
      await Promise.all([loadPackages(), loadBackups()]);
    } catch (err) {
      showToast(`⛔ ${err.message}`);
    } finally {
      els.btnConfirmRun.disabled = false;
      els.btnConfirmRun.textContent = 'Evet, Güvenle Uygula';
    }
  }

  function showResultModal(title, res) {
    els.resultTitle.textContent = title;
    const extraHint =
      res.mode === 'systemless' && res.succeeded > 0
        ? ' • Systemless modülün tam aktif olması için telefonu yeniden başlatabilirsiniz.'
        : '';
    els.resultSummary.textContent = `✅ Başarılı: ${res.succeeded}  •  ❌ Başarısız: ${res.failed}${extraHint}`;

    els.btnUndoLastBackup.classList.toggle('hidden', !res.backupId);

    els.resultList.innerHTML = (res.results || [])
      .map(
        (r) => `
        <div class="result-row ${r.ok ? 'ok' : 'fail'}">
          <span>${r.ok ? '✅' : '❌'}</span>
          <div class="confirm-row-info">
            <strong>${escapeHtml(r.appLabel || r.packageName)}</strong>
            <small>${escapeHtml(r.packageName)} — ${escapeHtml(r.message || '')}</small>
          </div>
        </div>
      `
      )
      .join('');

    els.resultModal.classList.remove('hidden');
  }

  async function restoreBackup(backupId) {
    if (!state.serial || !backupId) return;
    try {
      showToast('Yedek geri yükleniyor...');
      const res = await api(`/api/backups/${encodeURIComponent(backupId)}/restore`, {
        method: 'POST',
        body: JSON.stringify({ serial: state.serial }),
      });
      els.resultModal.classList.add('hidden');
      showResultModal('Yedek Geri Yüklendi', {
        succeeded: res.restored,
        failed: res.failed,
        results: res.results,
        backupId: null,
      });
      await loadPackages();
    } catch (err) {
      showToast(`Geri yükleme hatası: ${err.message}`);
    }
  }

  // EVENT WIRING
  els.btnRefresh.addEventListener('click', async () => {
    showToast('Cihaz ve uygulama listesi yenileniyor...');
    await checkDeviceStatus(true);
  });

  els.btnRetryConnect.addEventListener('click', async () => {
    try {
      await api('/api/adb/reconnect', { method: 'POST', body: '{}' });
    } catch (_) {}
    await checkDeviceStatus(true);
  });

  els.btnEmergency.addEventListener('click', () => {
    els.emergencyModal.classList.remove('hidden');
  });

  document.querySelectorAll('.mode-card').forEach((card) => {
    card.addEventListener('click', () => {
      if (card.classList.contains('disabled-mode')) return;
      setRemovalMode(card.dataset.mode);
    });
  });

  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.activeTab = btn.dataset.tab;
      state.selected.clear();
      state.lastClickedPkg = null;
      renderCurrentTab();
    });
  });

  els.safetyChips.querySelectorAll('.chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      els.safetyChips.querySelectorAll('.chip').forEach((c) => c.classList.remove('active'));
      chip.classList.add('active');
      state.safetyFilter = chip.dataset.level;
      renderApps();
    });
  });

  els.searchInput.addEventListener('input', () => {
    state.search = els.searchInput.value;
    els.btnClearSearch.classList.toggle('hidden', !state.search);
    renderApps();
  });

  els.btnClearSearch.addEventListener('click', () => {
    state.search = '';
    els.searchInput.value = '';
    els.btnClearSearch.classList.add('hidden');
    renderApps();
  });

  els.btnSelectSafe.addEventListener('click', () => {
    const visible = getFilteredPackages();
    let added = 0;
    for (const p of visible) {
      if (p.safetyLevel === 'safe' && !p.hardBlocked) {
        state.selected.add(p.packageName);
        added++;
      }
    }
    if (added === 0) {
      showToast('Bu görünümde seçilecek güvenli (yeşil) uygulama yok.');
    } else {
      showToast(`✨ ${added} güvenli uygulama seçildi.`);
    }
    syncSelectionUI();
  });

  const clearSelection = () => {
    state.selected.clear();
    state.lastClickedPkg = null;
    syncSelectionUI();
  };
  els.btnClearSelection.addEventListener('click', clearSelection);
  els.btnBarClear.addEventListener('click', clearSelection);

  els.btnViewGrid.addEventListener('click', () => {
    state.viewMode = 'grid';
    els.btnViewGrid.classList.add('active');
    els.btnViewList.classList.remove('active');
    renderApps();
  });

  els.btnViewList.addEventListener('click', () => {
    state.viewMode = 'list';
    els.btnViewList.classList.add('active');
    els.btnViewGrid.classList.remove('active');
    renderApps();
  });

  els.btnBarExecute.addEventListener('click', openConfirmModal);

  els.chkConfirmRisky.addEventListener('change', () => {
    els.btnConfirmRun.disabled = !els.chkConfirmRisky.checked;
  });

  els.btnConfirmRun.addEventListener('click', executeBatchAction);

  els.btnUndoLastBackup.addEventListener('click', () => {
    if (state.lastBackupId) restoreBackup(state.lastBackupId);
  });

  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.closeModal;
      $(id).classList.add('hidden');
    });
  });

  document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
    backdrop.addEventListener('click', (ev) => {
      if (ev.target === backdrop) backdrop.classList.add('hidden');
    });
  });

  // Boot
  checkDeviceStatus(true);
})();
