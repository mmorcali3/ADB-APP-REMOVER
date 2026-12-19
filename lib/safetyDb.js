// Safety classification database and bootloop-protection engine (Turkish)
// Levels:
//   'safe'     -> Güvenli (Önerilen)
//   'caution'  -> Dikkatli Ol (İleri Düzey)
//   'risky'    -> Riskli (Uzman)
//   'critical' -> KRİTİK — KİLİTLİ (Bootloop / Sistem Çökmesi Riski)

const HARD_BLOCKED_PACKAGES = new Set([
  'android',
  'com.android.systemui',
  'com.android.settings',
  'com.android.providers.settings',
  'com.android.shell',
  'com.android.permissioncontroller',
  'com.google.android.permissioncontroller',
  'com.android.packageinstaller',
  'com.google.android.packageinstaller',
  'com.samsung.android.packageinstaller',
  'com.android.phone',
  'com.android.server.telecom',
  'com.android.providers.telephony',
  'com.android.se',
  'com.android.keychain',
  'com.android.localtransport',
  'com.android.externalstorage',
  'com.android.providers.media',
  'com.android.providers.media.module',
  'com.google.android.providers.media.module',
  'com.android.ext.services',
  'com.google.android.ext.services',
  'com.android.networkstack',
  'com.google.android.networkstack',
  'com.android.networkstack.tethering',
  'com.google.android.networkstack.tethering',
  'com.android.networkstack.permissionconfig',
  'com.google.android.networkstack.permissionconfig',
  'com.android.resolv',
  'com.google.android.resolv',
  'com.android.art',
  'com.google.android.art',
  'com.android.conscrypt',
  'com.google.android.conscrypt',
  'com.android.modulemetadata',
  'com.google.android.modulemetadata',
  'com.android.wifi.resources',
  'com.google.android.wifi.resources',
  'com.android.bluetooth',
  'com.android.inputdevices',
  'com.android.location.fused',
  'com.android.dynsystem',
  'com.android.certinstaller',
  'com.android.proxyhandler',
  'com.android.statementservice',
  'com.android.vpndialogs',
  'com.android.webview',
  'com.google.android.webview',
  'com.sec.imsservice',
  'com.samsung.android.biometrics.app.setting',
  'com.samsung.android.authfw',
  'com.sec.android.sdhms',
  'com.samsung.android.knox.containercore',
  'com.sec.android.emergencymode.service',
  'com.samsung.android.server.wifi.mobilewips',
  'com.miui.securitycenter',
  'com.miui.rom',
  'com.miui.system',
  'com.miui.core',
  'com.xiaomi.finddevice',
]);

// Curated package entries: { level, category, desc, hardBlocked? }
const EXACT_DB = {
  // === CORE / CRITICAL ===
  'android': { level: 'critical', category: 'Sistem Çekirdeği', desc: 'Android işletim sisteminin temel çekirdeği. Kesinlikle kaldırılamaz.', hardBlocked: true },
  'com.android.systemui': { level: 'critical', category: 'Sistem Çekirdeği', desc: 'Bildirim çubuğu, kilit ekranı ve navigasyon arayüzü. Kaldırılırsa telefon açılmaz (bootloop).', hardBlocked: true },
  'com.android.settings': { level: 'critical', category: 'Sistem Çekirdeği', desc: 'Telefonun Ayarlar uygulaması. Kaldırılması sistemi kullanılamaz hale getirir.', hardBlocked: true },
  'com.android.providers.settings': { level: 'critical', category: 'Sistem Çekirdeği', desc: 'Sistem ayarları veritabanı. Kaldırılırsa anında bootloop olur.', hardBlocked: true },
  'com.android.shell': { level: 'critical', category: 'Sistem Çekirdeği', desc: 'ADB ve kabuk erişimi için zorunlu sistem paketi. Kaldırılırsa PC bağlantısı kesilir.', hardBlocked: true },
  'com.android.phone': { level: 'critical', category: 'Sistem Çekirdeği', desc: 'Mobil şebeke, SIM ve arama altyapısı. Kaldırılması bootloop/çökme yapar.', hardBlocked: true },
  'com.android.server.telecom': { level: 'critical', category: 'Sistem Çekirdeği', desc: 'Çağrı yönetim sistemi. Kaldırılırsa telefon görüşmesi yapılamaz ve sistem çökebilir.', hardBlocked: true },
  'com.android.permissioncontroller': { level: 'critical', category: 'Sistem Çekirdeği', desc: 'Uygulama izin yöneticisi. Kaldırılırsa sistem bootloopa girer.', hardBlocked: true },
  'com.google.android.permissioncontroller': { level: 'critical', category: 'Sistem Çekirdeği', desc: 'Google uygulama izin yöneticisi. Kaldırılırsa sistem bootloopa girer.', hardBlocked: true },
  'com.android.packageinstaller': { level: 'critical', category: 'Sistem Çekirdeği', desc: 'APK kurma ve kaldırma servisi. Kaldırılması sistemi bozar.', hardBlocked: true },
  'com.google.android.packageinstaller': { level: 'critical', category: 'Sistem Çekirdeği', desc: 'Uygulama yükleyici. Kaldırılması sistemi bozar.', hardBlocked: true },
  'com.samsung.android.packageinstaller': { level: 'critical', category: 'Sistem Çekirdeği', desc: 'Samsung uygulama yükleyici. Kaldırılması uygulama kurmayı bozar.', hardBlocked: true },
  'com.android.documentsui': { level: 'critical', category: 'Sistem Çekirdeği', desc: 'Android dosya seçici arayüzü. Kaldırılırsa uygulamalar dosya açamaz/kaydedemez.' },
  'com.google.android.documentsui': { level: 'critical', category: 'Sistem Çekirdeği', desc: 'Android dosya seçici arayüzü. Kaldırılırsa uygulamalar dosya açamaz.' },
  'com.android.externalstorage': { level: 'critical', category: 'Sistem Çekirdeği', desc: 'Depolama erişim sağlayıcısı. Kaldırılırsa depolama çalışmaz.', hardBlocked: true },
  'com.android.webview': { level: 'critical', category: 'Sistem Çekirdeği', desc: 'Uygulama içi web görüntüleyici. Kaldırılırsa çoğu uygulama çöker.', hardBlocked: true },
  'com.google.android.webview': { level: 'critical', category: 'Sistem Çekirdeği', desc: 'Android System WebView. Kaldırılırsa uygulamaların çoğu açılmaz/çöker.', hardBlocked: true },
  'com.sec.imsservice': { level: 'critical', category: 'Samsung Çekirdek', desc: 'Samsung VoLTE/Wi-Fi arama ve şebeke IMS servisi. Kaldırılması hat/arama sorununa ve çökmeye yol açar.', hardBlocked: true },
  'com.sec.android.sdhms': { level: 'critical', category: 'Samsung Çekirdek', desc: 'Samsung cihaz ısı ve pil koruma servisi. Kaldırılması sistem kararlılığını bozar.', hardBlocked: true },
  'com.samsung.android.authfw': { level: 'critical', category: 'Samsung Çekirdek', desc: 'Samsung biyometrik/kimlik doğrulama altyapısı. Kaldırılması kilit ekranı/parmak izini bozar.', hardBlocked: true },
  'com.miui.securitycenter': { level: 'critical', category: 'Xiaomi Çekirdek', desc: 'MIUI/HyperOS Güvenlik Merkezi. Kaldırılırsa Xiaomi ROM kesinlikle bootloopa girer!', hardBlocked: true },
  'com.xiaomi.finddevice': { level: 'critical', category: 'Xiaomi Çekirdek', desc: 'Xiaomi Cihazı Bul servisi. Kaldırılırsa MIUI/HyperOS bootloopa girer!', hardBlocked: true },

  // === RISKY (EXPERT) ===
  'com.google.android.gms': { level: 'risky', category: 'Google Altyapı', desc: 'Google Play Hizmetleri. Kaldırılırsa Google uygulamaları, bildirimler ve bankacılık/harita uygulamalarının çoğu çalışmaz.' },
  'com.google.android.gsf': { level: 'risky', category: 'Google Altyapı', desc: 'Google Hizmetleri Çerçevesi. Play Store ve Google hesapları için gereklidir.' },
  'com.android.vending': { level: 'risky', category: 'Google', desc: 'Google Play Store. Uygulama indirme ve lisans doğrulamalarını yönetir.' },
  'com.samsung.android.lool': { level: 'risky', category: 'Samsung', desc: 'Samsung Cihaz Bakımı (Pil ve Depolama). Kaldırılırsa Ayarlar > Pil menüsü çökebilir.' },
  'com.osp.app.signin': { level: 'risky', category: 'Samsung', desc: 'Samsung Hesabı oturum yöneticisi. Galaxy Store, Bulut, Temalar ve Find My Mobile buna bağlıdır.' },
  'com.samsung.android.knox.analytics.uploader': { level: 'safe', category: 'Samsung Analitik', desc: 'Knox kullanım verisi göndericisi. Güvenle kaldırılabilir.' },
  'com.samsung.knox.securefolder': { level: 'caution', category: 'Samsung', desc: 'Samsung Güvenli Klasör. Kullanmıyorsanız kaldırılabilir.' },
  'com.sec.android.app.launcher': { level: 'risky', category: 'Başlatıcı', desc: 'Samsung One UI Ana Ekran (Launcher). Başka bir başlatıcı (Nova, Lawnchair vb.) kurulu değilse KESİNLİKLE kaldırmayın.' },
  'com.google.android.apps.nexuslauncher': { level: 'risky', category: 'Başlatıcı', desc: 'Pixel Launcher. Başka bir başlatıcı kurulu değilse kaldırmayın.' },
  'com.miui.home': { level: 'risky', category: 'Başlatıcı', desc: 'Xiaomi Sistem Başlatıcısı. Başka bir başlatıcı kurulu değilse kaldırmayın.' },
  'com.samsung.android.honeyboard': { level: 'caution', category: 'Klavye', desc: 'Samsung Klavye. Gboard gibi alternatif bir klavyeniz varsa kaldırılabilir.' },
  'com.google.android.inputmethod.latin': { level: 'caution', category: 'Klavye', desc: 'Gboard klavye. Başka bir klavyeniz kurulu değilse kaldırmayın.' },
  'com.android.providers.downloads': { level: 'critical', category: 'Sistem Çekirdeği', desc: 'Sistem İndirme Yöneticisi. Kaldırılırsa tarayıcı ve Play Store indirme yapamaz.' },
  'com.android.providers.downloads.ui': { level: 'risky', category: 'Sistem', desc: 'İndirmeler arayüzü. Dosya indirme bildirimleri için kullanılır.' },
  'com.android.mtp': { level: 'risky', category: 'Sistem', desc: 'USB dosya aktarımı (MTP) servisi. Kaldırılırsa PC’ye dosya aktarımı çalışmaz.' },
  'com.android.stk': { level: 'safe', category: 'Operatör', desc: 'SIM Araç Takımı (operatör menüsü). Çoğu kullanıcı için gereksizdir.' },
  'com.android.stk2': { level: 'safe', category: 'Operatör', desc: 'İkinci SIM Araç Takımı. Çoğu kullanıcı için gereksizdir.' },
  'com.samsung.android.mdx.quickboard': { level: 'caution', category: 'Samsung', desc: 'Medya ve Cihazlar hızlı paneli. Kullanmıyorsanız kaldırılabilir.' },
  'com.samsung.android.app.cocktailbarservice': { level: 'caution', category: 'Samsung', desc: 'Edge Panelleri. Ekran kenarı kısayollarını kullanmıyorsanız kaldırılabilir.' },
  'com.samsung.android.goodlock': { level: 'caution', category: 'Samsung', desc: 'Samsung Good Lock özelleştirme aracı.' },
  'com.sec.android.app.camera': { level: 'risky', category: 'Kamera', desc: 'Varsayılan Kamera uygulaması. Alternatifiniz yoksa kaldırmayın.' },
  'com.android.camera2': { level: 'caution', category: 'Kamera', desc: 'AOSP Kamera uygulaması. Başka kamera uygulaması kullanıyorsanız kaldırılabilir.' },

  // === SAFE (RECOMMENDED BLOATWARE) — META / FACEBOOK ===
  'com.facebook.katana': { level: 'safe', category: 'Sosyal Medya (Bloat)', desc: 'Ön yüklü Facebook uygulaması. Güvenle kaldırılabilir.' },
  'com.facebook.system': { level: 'safe', category: 'Meta Servisleri', desc: 'Facebook App Installer (arka planda sessiz güncelleme servisi). Güvenle kaldırılabilir.' },
  'com.facebook.appmanager': { level: 'safe', category: 'Meta Servisleri', desc: 'Facebook App Manager (arka plan servisi). Güvenle kaldırılabilir.' },
  'com.facebook.services': { level: 'safe', category: 'Meta Servisleri', desc: 'Facebook arka plan servisi. Güvenle kaldırılabilir.' },
  'com.instagram.android': { level: 'safe', category: 'Sosyal Medya', desc: 'Instagram uygulaması. İsterseniz güvenle kaldırılabilir.' },
  'com.zhiliaoapp.musically': { level: 'safe', category: 'Sosyal Medya (Bloat)', desc: 'Ön yüklü TikTok uygulaması. Güvenle kaldırılabilir.' },
  'com.netflix.mediaclient': { level: 'safe', category: 'Eğlence (Bloat)', desc: 'Ön yüklü Netflix uygulaması. Güvenle kaldırılabilir.' },
  'com.netflix.partner.activation': { level: 'safe', category: 'Eğlence (Bloat)', desc: 'Netflix ön yükleme/etkinleştirme servisi. Güvenle kaldırılabilir.' },
  'com.spotify.music': { level: 'safe', category: 'Eğlence', desc: 'Spotify müzik uygulaması. Güvenle kaldırılabilir.' },
  'com.amazon.mShop.android.shopping': { level: 'safe', category: 'Alışveriş (Bloat)', desc: 'Ön yüklü Amazon alışveriş uygulaması. Güvenle kaldırılabilir.' },
  'com.amazon.appmanager': { level: 'safe', category: 'Alışveriş (Bloat)', desc: 'Amazon arka plan uygulama yöneticisi. Güvenle kaldırılabilir.' },

  // === SAFE — MICROSOFT ===
  'com.microsoft.skydrive': { level: 'safe', category: 'Microsoft (Bloat)', desc: 'Microsoft OneDrive. Kullanmıyorsanız güvenle kaldırılabilir.' },
  'com.microsoft.office.officehubrow': { level: 'safe', category: 'Microsoft (Bloat)', desc: 'Microsoft 365 / Office uygulaması. Güvenle kaldırılabilir.' },
  'com.microsoft.office.outlook': { level: 'safe', category: 'Microsoft (Bloat)', desc: 'Microsoft Outlook e-posta uygulaması. Güvenle kaldırılabilir.' },
  'com.microsoft.office.word': { level: 'safe', category: 'Microsoft (Bloat)', desc: 'Microsoft Word. Güvenle kaldırılabilir.' },
  'com.microsoft.office.excel': { level: 'safe', category: 'Microsoft (Bloat)', desc: 'Microsoft Excel. Güvenle kaldırılabilir.' },
  'com.microsoft.office.powerpoint': { level: 'safe', category: 'Microsoft (Bloat)', desc: 'Microsoft PowerPoint. Güvenle kaldırılabilir.' },
  'com.linkedin.android': { level: 'safe', category: 'Microsoft (Bloat)', desc: 'Ön yüklü LinkedIn uygulaması. Güvenle kaldırılabilir.' },
  'com.microsoft.appmanager': { level: 'caution', category: 'Microsoft', desc: 'Windows Bağlantısı (Link to Windows). Bilgisayarla Telefon Bağlantısı kullanmıyorsanız kaldırılabilir.' },
  'com.samsung.android.mdx': { level: 'caution', category: 'Samsung', desc: 'Windows Bağlantısı servisi. PC bağlantısı kullanmıyorsanız kaldırılabilir.' },

  // === SAFE — SAMSUNG BLOATWARE & BIXBY & AR ===
  'com.samsung.android.bixby.agent': { level: 'safe', category: 'Samsung Bixby', desc: 'Bixby Sesli Asistan. Kullanmıyorsanız güvenle kaldırılabilir.' },
  'com.samsung.android.bixby.wakeup': { level: 'safe', category: 'Samsung Bixby', desc: 'Bixby sesle uyandırma ("Hi Bixby"). Güvenle kaldırılabilir.' },
  'com.samsung.android.bixbyvision.framework': { level: 'safe', category: 'Samsung Bixby', desc: 'Bixby Vision (kamera nesne tanıma). Güvenle kaldırılabilir.' },
  'com.samsung.android.visionintelligence': { level: 'safe', category: 'Samsung Bixby', desc: 'Bixby Vision çekirdeği. Güvenle kaldırılabilir.' },
  'com.samsung.android.app.settings.bixby': { level: 'safe', category: 'Samsung Bixby', desc: 'Bixby ayar entegrasyonu. Güvenle kaldırılabilir.' },
  'com.samsung.android.bixby.service': { level: 'safe', category: 'Samsung Bixby', desc: 'Bixby arka plan servisi. Güvenle kaldırılabilir.' },
  'com.samsung.android.app.spage': { level: 'safe', category: 'Samsung Bloat', desc: 'Samsung Free / Ana ekran sol haber akışı. Güvenle kaldırılabilir.' },
  'com.samsung.android.arzone': { level: 'safe', category: 'Samsung AR', desc: 'AR Zone (artırılmış gerçeklik efektleri). Güvenle kaldırılabilir.' },
  'com.samsung.android.aremoji': { level: 'safe', category: 'Samsung AR', desc: 'AR Emoji. Güvenle kaldırılabilir.' },
  'com.samsung.android.aremojieditor': { level: 'safe', category: 'Samsung AR', desc: 'AR Emoji Düzenleyici. Güvenle kaldırılabilir.' },
  'com.samsung.android.ardrawing': { level: 'safe', category: 'Samsung AR', desc: 'AR Karalama. Güvenle kaldırılabilir.' },
  'com.samsung.android.livestickers': { level: 'safe', category: 'Samsung AR', desc: 'DECO PIC kamera çıkartmaları. Güvenle kaldırılabilir.' },
  'com.sec.android.mimage.avatarstickers': { level: 'safe', category: 'Samsung AR', desc: 'AR Emoji çıkartmaları. Güvenle kaldırılabilir.' },
  'com.samsung.android.game.gamehome': { level: 'safe', category: 'Samsung Oyun', desc: 'Samsung Gaming Hub / Game Launcher. Güvenle kaldırılabilir.' },
  'com.samsung.android.game.gametools': { level: 'safe', category: 'Samsung Oyun', desc: 'Game Booster oyun araçları. Kullanmıyorsanız kaldırılabilir.' },
  'com.samsung.android.game.gos': { level: 'safe', category: 'Samsung Oyun', desc: 'Game Optimizing Service (GOS). Oyunlarda performans kısıtlamasıyla bilinir; güvenle kaldırılabilir.' },
  'com.samsung.android.kidsinstaller': { level: 'safe', category: 'Samsung Bloat', desc: 'Samsung Kids yükleyici. Güvenle kaldırılabilir.' },
  'com.samsung.android.app.tips': { level: 'safe', category: 'Samsung Bloat', desc: 'Samsung İpuçları uygulaması. Güvenle kaldırılabilir.' },
  'com.samsung.android.voc': { level: 'safe', category: 'Samsung Bloat', desc: 'Samsung Members topluluk/destek uygulaması. Güvenle kaldırılabilir.' },
  'com.samsung.sree': { level: 'safe', category: 'Samsung Bloat', desc: 'Samsung Global Goals. Güvenle kaldırılabilir.' },
  'com.samsung.android.tvplus': { level: 'safe', category: 'Samsung Bloat', desc: 'Samsung TV Plus. Güvenle kaldırılabilir.' },
  'com.samsung.ecomm.global.in': { level: 'safe', category: 'Samsung Bloat', desc: 'Samsung Shop alışveriş uygulaması. Güvenle kaldırılabilir.' },
  'com.samsung.android.app.watchmanagerstub': { level: 'safe', category: 'Samsung Bloat', desc: 'Galaxy Wearable kurulum kısayolu. Samsung saat/kulaklık yoksa kaldırılabilir.' },
  'com.samsung.android.app.omcagent': { level: 'safe', category: 'Samsung Bloat', desc: 'Operatör/bölge önerilen uygulama yükleyicisi. Güvenle kaldırılabilir.' },
  'com.aura.oobe.samsung': { level: 'safe', category: 'Samsung Reklam/Bloat', desc: 'AppCloud — kurulum sonrası reklam/önerilen uygulama yükleyici. Kesinlikle kaldırılması önerilir!' },
  'com.aura.oobe.samsung.gl': { level: 'safe', category: 'Samsung Reklam/Bloat', desc: 'AppCloud reklam/önerilen uygulama yükleyici. Güvenle kaldırılabilir.' },
  'com.dti.samsung': { level: 'safe', category: 'Samsung Reklam/Bloat', desc: 'Digital Turbine / önerilen uygulama yükleyicisi. Güvenle kaldırılabilir.' },
  'com.ironsrc.aura.tmo': { level: 'safe', category: 'Reklam/Bloat', desc: 'Aura/IronSource reklam uygulama yükleyici. Güvenle kaldırılabilir.' },
  'com.samsung.android.rubin.app': { level: 'safe', category: 'Samsung Analitik', desc: 'Özelleştirme Servisi (kullanım alışkanlığı takibi). Güvenle kaldırılabilir.' },
  'com.samsung.android.beaconmanager': { level: 'safe', category: 'Samsung Bloat', desc: 'Yakındaki Samsung cihaz/işaretçi tarama servisi. Güvenle kaldırılabilir.' },
  'com.samsung.android.ipsgeofence': { level: 'safe', category: 'Samsung Bloat', desc: 'Samsung Visit In (mağaza konum bildirimleri). Güvenle kaldırılabilir.' },
  'com.samsung.android.app.sbrowseredge': { level: 'safe', category: 'Samsung Bloat', desc: 'Samsung İnternet Edge eklentisi. Güvenle kaldırılabilir.' },
  'com.sec.android.app.sbrowser': { level: 'safe', category: 'Tarayıcı', desc: 'Samsung İnternet tarayıcısı. Başka tarayıcı kullanıyorsanız güvenle kaldırılabilir.' },
  'com.samsung.android.app.notes': { level: 'caution', category: 'Samsung', desc: 'Samsung Notes. Notlarınızı burada tutmuyorsanız kaldırılabilir.' },
  'com.samsung.android.calendar': { level: 'caution', category: 'Samsung', desc: 'Samsung Takvim. Google Takvim vb. kullanıyorsanız kaldırılabilir.' },
  'com.samsung.android.spay': { level: 'safe', category: 'Samsung Bloat', desc: 'Samsung Wallet / Pay. Türkiye’de kullanmıyorsanız güvenle kaldırılabilir.' },
  'com.samsung.android.samsungpass': { level: 'caution', category: 'Samsung', desc: 'Samsung Pass şifre yöneticisi. Kullanmıyorsanız kaldırılabilir.' },
  'com.samsung.android.samsungpassautofill': { level: 'caution', category: 'Samsung', desc: 'Samsung Pass otomatik doldurma. Kullanmıyorsanız kaldırılabilir.' },
  'com.samsung.android.scloud': { level: 'caution', category: 'Samsung', desc: 'Samsung Cloud yedekleme. Kullanmıyorsanız kaldırılabilir.' },
  'com.sec.android.app.samsungapps': { level: 'caution', category: 'Samsung', desc: 'Galaxy Store uygulama mağazası. Samsung sistem uygulamalarının güncellemeleri buradan gelir.' },
  'com.samsung.android.themestore': { level: 'caution', category: 'Samsung', desc: 'Galaxy Themes tema mağazası. Tema değiştirmiyorsanız kaldırılabilir.' },
  'com.samsung.android.app.routines': { level: 'caution', category: 'Samsung', desc: 'Modlar ve Rutinler otomasyon aracı. Kullanmıyorsanız kaldırılabilir.' },
  'com.sec.android.easyMover': { level: 'safe', category: 'Samsung Bloat', desc: 'Samsung Smart Switch veri aktarım aracı. Aktarım bittiyse kaldırılabilir.' },
  'com.sec.android.easyMover.Agent': { level: 'safe', category: 'Samsung Bloat', desc: 'Smart Switch arka plan ajanı. Güvenle kaldırılabilir.' },
  'com.samsung.android.forest': { level: 'safe', category: 'Dijital Denge', desc: 'Dijital Denge ve Ebeveyn Denetimleri. Kullanmıyorsanız güvenle kaldırılabilir.' },
  'com.samsung.android.oneconnect': { level: 'safe', category: 'Samsung Bloat', desc: 'SmartThings akıllı ev uygulaması. Kullanmıyorsanız kaldırılabilir.' },
  'com.sec.android.app.shealth': { level: 'safe', category: 'Samsung Bloat', desc: 'Samsung Health. Kullanmıyorsanız güvenle kaldırılabilir.' },
  'com.samsung.android.app.reminder': { level: 'safe', category: 'Samsung Bloat', desc: 'Samsung Hatırlatıcı. Güvenle kaldırılabilir.' },
  'com.sec.android.app.voicenote': { level: 'safe', category: 'Samsung', desc: 'Samsung Ses Kaydedici. Kullanmıyorsanız kaldırılabilir.' },
  'com.sec.android.app.popupcalculator': { level: 'caution', category: 'Samsung', desc: 'Samsung Hesap Makinesi.' },
  'com.sec.android.app.clockpackage': { level: 'caution', category: 'Samsung', desc: 'Samsung Saat ve Alarm. Alternatif saat uygulamanız yoksa kaldırmayın.' },
  'com.sec.android.gallery3d': { level: 'caution', category: 'Samsung', desc: 'Samsung Galeri. Kamera önizlemesi bununla bağlantılıdır; başka galeri kullanıyorsanız dikkat edin.' },
  'com.sec.android.app.myfiles': { level: 'caution', category: 'Samsung', desc: 'Samsung Dosyalarım yöneticisi.' },
  'com.samsung.android.messaging': { level: 'caution', category: 'Samsung', desc: 'Samsung Mesajlar. Google Mesajlar kullanıyorsanız kaldırılabilir.' },
  'com.samsung.android.dialer': { level: 'risky', category: 'Samsung', desc: 'Samsung Telefon (Arama) uygulaması. Alternatif arama uygulaması ayarlı değilse kaldırmayın.' },
  'com.samsung.android.app.contacts': { level: 'caution', category: 'Samsung', desc: 'Samsung Kişiler. Alternatif Kişiler uygulamanız varsa kaldırılabilir.' },
  'com.samsung.android.app.sharelive': { level: 'caution', category: 'Samsung', desc: 'Quick Share (Hızlı Paylaşım). Kullanmıyorsanız kaldırılabilir.' },
  'com.samsung.android.app.dressroom': { level: 'caution', category: 'Samsung', desc: 'Duvar Kağıdı ve Stil seçici. Duvar kağıdı değiştirme menüsü buna bağlıdır.' },
  'com.samsung.android.dynamiclock': { level: 'safe', category: 'Samsung Bloat', desc: 'Dinamik Kilit Ekranı (otomatik değişen duvar kağıtları/haberler). Güvenle kaldırılabilir.' },
  'com.samsung.android.da.daagent': { level: 'caution', category: 'Samsung', desc: 'İkili Mesajlaşma (Dual Messenger). Kullanmıyorsanız kaldırılabilir.' },
  'com.sec.android.app.dexonpc': { level: 'safe', category: 'Samsung', desc: 'Samsung DeX PC bağlantısı. DeX kullanmıyorsanız kaldırılabilir.' },
  'com.sec.android.desktopmode.uiservice': { level: 'caution', category: 'Samsung', desc: 'Samsung DeX masaüstü modu. DeX kullanmıyorsanız kaldırılabilir.' },
  'com.samsung.android.svoiceime': { level: 'safe', category: 'Samsung Bixby', desc: 'Samsung Sesli Yazma (Bixby). Güvenle kaldırılabilir.' },
  'com.samsung.android.icecone': { level: 'safe', category: 'Samsung Bloat', desc: 'Klavye İçerik Merkezi (GIF/çıkartma). Güvenle kaldırılabilir.' },

  // === SAFE — GOOGLE APPS (OPTIONAL) ===
  'com.google.android.youtube': { level: 'safe', category: 'Google', desc: 'YouTube uygulaması. ReVanced vb. kuracaksanız veya istemiyorsanız güvenle kaldırılabilir.' },
  'com.google.android.apps.youtube.music': { level: 'safe', category: 'Google', desc: 'YouTube Music. Kullanmıyorsanız güvenle kaldırılabilir.' },
  'com.google.android.videos': { level: 'safe', category: 'Google', desc: 'Google TV / Play Filmler. Güvenle kaldırılabilir.' },
  'com.google.android.apps.tachyon': { level: 'safe', category: 'Google', desc: 'Google Meet (eski Duo). Güvenle kaldırılabilir.' },
  'com.google.android.apps.meetings': { level: 'safe', category: 'Google', desc: 'Google Meet toplantı uygulaması. Güvenle kaldırılabilir.' },
  'com.google.android.apps.magazines': { level: 'safe', category: 'Google', desc: 'Google Haberler. Güvenle kaldırılabilir.' },
  'com.google.android.apps.books': { level: 'safe', category: 'Google', desc: 'Google Play Kitaplar. Güvenle kaldırılabilir.' },
  'com.google.android.apps.podcasts': { level: 'safe', category: 'Google', desc: 'Google Podcast’ler. Güvenle kaldırılabilir.' },
  'com.google.android.apps.subscriptions.red': { level: 'safe', category: 'Google', desc: 'Google One bulut abonelik uygulaması. Güvenle kaldırılabilir.' },
  'com.google.android.apps.docs': { level: 'safe', category: 'Google', desc: 'Google Drive. Kullanmıyorsanız güvenle kaldırılabilir.' },
  'com.google.android.apps.docs.editors.docs': { level: 'safe', category: 'Google', desc: 'Google Dokümanlar. Güvenle kaldırılabilir.' },
  'com.google.android.apps.docs.editors.sheets': { level: 'safe', category: 'Google', desc: 'Google E-Tablolar. Güvenle kaldırılabilir.' },
  'com.google.android.apps.docs.editors.slides': { level: 'safe', category: 'Google', desc: 'Google Slaytlar. Güvenle kaldırılabilir.' },
  'com.google.android.keep': { level: 'safe', category: 'Google', desc: 'Google Keep notlar. Güvenle kaldırılabilir.' },
  'com.google.android.gm': { level: 'caution', category: 'Google', desc: 'Gmail e-posta uygulaması. Başka e-posta istemcisi kullanıyorsanız kaldırılabilir.' },
  'com.google.android.apps.maps': { level: 'caution', category: 'Google', desc: 'Google Haritalar. Kullanmıyorsanız kaldırılabilir.' },
  'com.google.android.apps.photos': { level: 'caution', category: 'Google', desc: 'Google Fotoğraflar. Kullanmıyorsanız kaldırılabilir.' },
  'com.google.android.calendar': { level: 'caution', category: 'Google', desc: 'Google Takvim. Başka takvim uygulamanız varsa kaldırılabilir.' },
  'com.android.chrome': { level: 'safe', category: 'Tarayıcı', desc: 'Google Chrome tarayıcısı. Firefox/Brave vb. kullanıyorsanız güvenle kaldırılabilir.' },
  'com.google.android.googlequicksearchbox': { level: 'caution', category: 'Google', desc: 'Google Arama ve Asistan (Lens, sesli arama, Gemini entegrasyonu buna bağlıdır).' },
  'com.google.android.apps.googleassistant': { level: 'safe', category: 'Google', desc: 'Google Asistan kısayolu. Güvenle kaldırılabilir.' },
  'com.google.android.apps.bard': { level: 'safe', category: 'Google', desc: 'Google Gemini uygulaması. İstemiyorsanız güvenle kaldırılabilir.' },
  'com.google.android.apps.wellbeing': { level: 'safe', category: 'Dijital Denge', desc: 'Google Dijital Denge. Güvenle kaldırılabilir.' },
  'com.google.android.projection.gearhead': { level: 'caution', category: 'Google', desc: 'Android Auto (araç ekranı bağlantısı). Araçta kullanmıyorsanız kaldırılabilir.' },
  'com.google.android.feedback': { level: 'safe', category: 'Google Analitik', desc: 'Google Hata Bildirimi / Geri Bildirim ajanı. Güvenle kaldırılabilir.' },
  'com.google.android.partnersetup': { level: 'safe', category: 'Google Bloat', desc: 'Google Partner Kurulum aracı. Kurulum sonrası gereksizdir.' },
  'com.google.android.printservice.recommendation': { level: 'safe', category: 'Google Bloat', desc: 'Yazıcı servisi önerileri. Güvenle kaldırılabilir.' },
  'com.google.android.tts': { level: 'caution', category: 'Google', desc: 'Google Konuşma Hizmetleri (metinden sese / navigasyon sesi). Navigasyon sesli yönlendirme için gerekebilir.' },
  'com.google.ar.core': { level: 'safe', category: 'Google AR', desc: 'Google ARCore (Artırılmış Gerçeklik servisi). AR uygulaması kullanmıyorsanız kaldırılabilir.' },
  'com.google.android.apps.turbo': { level: 'safe', category: 'Google', desc: 'Cihaz Sağlık Hizmetleri (pil tahmini). Güvenle kaldırılabilir.' },
  'com.google.android.as': { level: 'caution', category: 'Google', desc: 'Android System Intelligence (canlı altyazı, akıllı yanıtlar, ekrandan metin seçme).' },
  'com.google.android.apps.messaging': { level: 'caution', category: 'Google', desc: 'Google Mesajlar (SMS/RCS). Alternatif SMS uygulamanız varsa kaldırılabilir.' },
  'com.google.android.dialer': { level: 'risky', category: 'Google', desc: 'Google Telefon (Arama). Başka arama uygulamanız yoksa kaldırmayın.' },
  'com.google.android.contacts': { level: 'caution', category: 'Google', desc: 'Google Kişiler.' },
  'com.google.android.deskclock': { level: 'caution', category: 'Google', desc: 'Google Saat ve Alarm.' },
  'com.google.android.calculator': { level: 'safe', category: 'Google', desc: 'Google Hesap Makinesi. Güvenle kaldırılabilir.' },
  'com.google.android.apps.nbu.files': { level: 'safe', category: 'Google', desc: 'Files by Google dosya yöneticisi. Güvenle kaldırılabilir.' },
  'com.google.android.apps.walletnfcrel': { level: 'safe', category: 'Google', desc: 'Google Cüzdan (Wallet). Kullanmıyorsanız güvenle kaldırılabilir.' },
  'com.google.android.marvin.talkback': { level: 'safe', category: 'Erişilebilirlik', desc: 'Android Erişilebilirlik Paketi (TalkBack). Görme engelli erişilebilirlik kullanmıyorsanız kaldırılabilir.' },
  'com.google.android.apps.restore': { level: 'safe', category: 'Kurulum', desc: 'Android Kurulum / Veri Geri Yükleme sihirbazı. Kurulum bittiyse güvenle kaldırılabilir.' },
  'com.google.android.setupwizard': { level: 'caution', category: 'Kurulum', desc: 'Google İlk Kurulum Sihirbazı. İlk kurulum bittiyse genelde gerekmez ama fabrika ayarında kullanılır.' },

  // === SAFE — XIAOMI / MIUI / HYPEROS BLOAT ===
  'com.miui.analytics': { level: 'safe', category: 'Xiaomi Analitik', desc: 'MIUI/HyperOS reklam ve kullanım analitiği. Kaldırılması kesinlikle önerilir.' },
  'com.miui.msa.global': { level: 'safe', category: 'Xiaomi Reklam', desc: 'MIUI Sistem Reklamları (MSA). Kaldırılması kesinlikle önerilir.' },
  'com.miui.daemon': { level: 'safe', category: 'Xiaomi Analitik', desc: 'MIUI arka plan veri toplama servisi. Güvenle kaldırılabilir.' },
  'com.miui.miservice': { level: 'safe', category: 'Xiaomi Bloat', desc: 'Xiaomi Hizmetler ve Geri Bildirim. Güvenle kaldırılabilir.' },
  'com.miui.bugreport': { level: 'safe', category: 'Xiaomi Bloat', desc: 'Xiaomi Hata Bildirimi. Güvenle kaldırılabilir.' },
  'com.miui.yellowpage': { level: 'safe', category: 'Xiaomi Bloat', desc: 'Xiaomi Sarı Sayfalar. Güvenle kaldırılabilir.' },
  'com.miui.videoplayer': { level: 'safe', category: 'Xiaomi Bloat', desc: 'Mi Video (reklamlı video oynatıcı). Güvenle kaldırılabilir.' },
  'com.miui.player': { level: 'safe', category: 'Xiaomi Bloat', desc: 'Mi Müzik (reklamlı müzik çalar). Güvenle kaldırılabilir.' },
  'com.android.browser': { level: 'safe', category: 'Tarayıcı', desc: 'Varsayılan sistem/Mi Tarayıcı. Güvenle kaldırılabilir.' },
  'com.mi.globalbrowser': { level: 'safe', category: 'Xiaomi Bloat', desc: 'Mi Tarayıcı. Güvenle kaldırılabilir.' },
  'com.xiaomi.mipicks': { level: 'safe', category: 'Xiaomi Bloat', desc: 'GetApps (Xiaomi uygulama mağazası). Güvenle kaldırılabilir.' },
  'com.xiaomi.glgm': { level: 'safe', category: 'Xiaomi Bloat', desc: 'Xiaomi Oyun Merkezi. Güvenle kaldırılabilir.' },
  'com.miui.hybrid': { level: 'safe', category: 'Xiaomi Bloat', desc: 'Hızlı Uygulamalar (Quick Apps) veri toplayıcı servis. Güvenle kaldırılabilir.' },
  'com.miui.hybrid.accessory': { level: 'safe', category: 'Xiaomi Bloat', desc: 'Hızlı Uygulamalar eklentisi. Güvenle kaldırılabilir.' },
  'com.mi.globalminusscreen': { level: 'safe', category: 'Xiaomi Bloat', desc: 'App Vault (ana ekran sol haber/widget sayfası). Güvenle kaldırılabilir.' },
  'com.miui.android.fashiongallery': { level: 'safe', category: 'Xiaomi Bloat', desc: 'Duvar Kağıdı Döngüsü (Wallpaper Carousel). Güvenle kaldırılabilir.' },
  'com.xiaomi.joyose': { level: 'caution', category: 'Xiaomi', desc: 'Joyose oyun/termal bulut kontrol servisi. Kaldırılabilir ama bazı oyunlarda ısınma kontrolü değişebilir.' },

  // === SAFE — AOSP MISC ===
  'com.android.bips': { level: 'safe', category: 'Yazdırma', desc: 'Yerleşik Yazdırma Servisi. Yazıcı kullanmıyorsanız kaldırılabilir.' },
  'com.android.printspooler': { level: 'safe', category: 'Yazdırma', desc: 'Yazdırma Biriktiricisi. Telefonla yazıcı kullanmıyorsanız kaldırılabilir.' },
  'com.android.dreams.basic': { level: 'safe', category: 'Görsel', desc: 'Temel Ekran Koruyucular. Güvenle kaldırılabilir.' },
  'com.android.dreams.phototable': { level: 'safe', category: 'Görsel', desc: 'Fotoğraf Ekran Koruyucusu. Güvenle kaldırılabilir.' },
  'com.android.wallpaper.livepicker': { level: 'safe', category: 'Görsel', desc: 'Canlı Duvar Kağıdı Seçici. Canlı duvar kağıdı kullanmıyorsanız kaldırılabilir.' },
  'com.android.egg': { level: 'safe', category: 'AOSP', desc: 'Android Sürüm Sürpriz Yumurtası (Easter Egg). Güvenle kaldırılabilir.' },
  'com.android.bookmarkprovider': { level: 'safe', category: 'AOSP', desc: 'Tarayıcı yer imi sağlayıcısı. Güvenle kaldırılabilir.' },
  'com.android.providers.partnerbookmarks': { level: 'safe', category: 'AOSP', desc: 'Ön yüklü partner yer imleri. Güvenle kaldırılabilir.' },
  'com.android.traceur': { level: 'safe', category: 'Geliştirici', desc: 'Sistem İzleme (System Tracing) geliştirici aracı. Güvenle kaldırılabilir.' },
  'com.android.hotwordenrollment.okgoogle': { level: 'safe', category: 'Google', desc: '"Ok Google" sesle uyandırma servisi. Kullanmıyorsanız kaldırılabilir.' },
  'com.android.hotwordenrollment.xgoogle': { level: 'safe', category: 'Google', desc: '"Hey Google" sesle uyandırma servisi. Kullanmıyorsanız kaldırılabilir.' },
};

// Pattern rules for packages not listed verbatim
const PATTERN_RULES = [
  // Critical / Bootloop-prone patterns
  { regex: /^com\.android\.providers\./, level: 'critical', category: 'Sistem Sağlayıcı', desc: 'Android sistem veritabanı/içerik sağlayıcısı. Kaldırılması sistem çökmelerine yol açabilir.' },
  { regex: /^com\.google\.android\.providers\./, level: 'critical', category: 'Sistem Sağlayıcı', desc: 'Sistem içerik sağlayıcısı. Kaldırılması sistem çökmelerine yol açabilir.' },
  { regex: /^com\.android\.internal\./, level: 'critical', category: 'Sistem Çekirdeği', desc: 'Dahili Android sistem bileşeni. Kaldırılması önerilmez.' },
  { regex: /\.overlay(\.|$)|^com\.android\.theme\./, level: 'risky', category: 'Sistem Teması / Overlay', desc: 'Sistem arayüz kaplaması (RRO/Overlay). Kaldırılması arayüz hatalarına yol açabilir.' },
  { regex: /^com\.qualcomm\.|^com\.qti\.|^com\.mediatek\.|^com\.sec\.modem|^vendor\./, level: 'risky', category: 'Donanım / Yonga Servisi', desc: 'Donanım/modem/işlemci sürücü bileşeni. Ne yaptığından emin değilseniz dokunmayın.' },
  { regex: /^com\.samsung\.android\.knox\./, level: 'risky', category: 'Samsung Knox', desc: 'Samsung Knox güvenlik bileşeni. Bazı Samsung servisleri buna bağımlı olabilir.' },
  { regex: /^com\.samsung\.android\.biometrics/, level: 'critical', category: 'Biyometrik Güvenlik', desc: 'Parmak izi / yüz tanıma güvenlik altyapısı. Kaldırılması kilit ekranını bozar.' },

  // Safe bloatware patterns
  { regex: /^com\.facebook\./, level: 'safe', category: 'Meta Servisleri', desc: 'Meta / Facebook ön yüklü servisi. Güvenle kaldırılabilir.' },
  { regex: /^com\.microsoft\./, level: 'safe', category: 'Microsoft', desc: 'Microsoft uygulaması/servisi. Kullanmıyorsanız güvenle kaldırılabilir.' },
  { regex: /bixby/i, level: 'safe', category: 'Samsung Bixby', desc: 'Samsung Bixby bileşeni. Bixby kullanmıyorsanız güvenle kaldırılabilir.' },
  { regex: /aremoji|arzone|ardrawing/i, level: 'safe', category: 'Samsung AR', desc: 'Samsung AR / Emoji eğlence bileşeni. Güvenle kaldırılabilir.' },
  { regex: /analytics|telemetry|bugreport|feedback|logagent|diagmon|metrics/i, level: 'safe', category: 'Analitik / Telemetri', desc: 'Veri toplama, hata raporu veya analiz servisi. Güvenle kaldırılabilir.' },
  { regex: /retail|demo|preload|stub|appcloud|oobe\.samsung|ironsrc|digitalturbine/i, level: 'safe', category: 'Ön Yüklü / Reklam', desc: 'Demo, reklam veya önerilen uygulama yükleyicisi. Güvenle kaldırılabilir.' },
  { regex: /^com\.amazon\./, level: 'safe', category: 'Amazon (Bloat)', desc: 'Ön yüklü Amazon bileşeni. Güvenle kaldırılabilir.' },
  { regex: /^com\.netflix\./, level: 'safe', category: 'Netflix (Bloat)', desc: 'Ön yüklü Netflix bileşeni. Güvenle kaldırılabilir.' },
  { regex: /carrier|vzw|att\.|tmobile|sprint|vodafone|turkcell|turktelekom|orange\./i, level: 'safe', category: 'Operatör Uygulaması', desc: 'Operatör ön yüklü uygulaması/servisi. Kullanmıyorsanız kaldırılabilir.' },
];

function guessFallbackName(packageName) {
  const parts = packageName.split('.');
  let last = parts[parts.length - 1] || packageName;
  if (['android', 'app', 'client', 'mobile', 'global', 'service', 'overlay'].includes(last.toLowerCase()) && parts.length > 1) {
    last = parts[parts.length - 2] + ' ' + last;
  }
  return last
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function classifyPackage(pkgInfo, context = {}) {
  const { packageName, apkPath = '', isSystem, isLauncherApp, isHomeLauncher, isInputMethod } = pkgInfo;
  const { activeLaunchers = [], activeKeyboards = [] } = context;

  let result = null;
  let hardBlocked = HARD_BLOCKED_PACKAGES.has(packageName);

  if (EXACT_DB[packageName]) {
    result = { ...EXACT_DB[packageName] };
    if (result.hardBlocked) hardBlocked = true;
  } else {
    for (const rule of PATTERN_RULES) {
      if (rule.regex.test(packageName)) {
        result = { level: rule.level, category: rule.category, desc: rule.desc };
        break;
      }
    }
  }

  // Heuristic fallback for unclassified packages
  if (!result) {
    if (!isSystem) {
      result = {
        level: 'safe',
        category: 'Kullanıcı Uygulaması',
        desc: 'Sonradan yüklenmiş uygulama. Kaldırılması sistem kararlılığını etkilemez.',
      };
    } else if (apkPath.startsWith('/apex/') || apkPath.startsWith('/vendor/') || apkPath.startsWith('/odm/')) {
      result = {
        level: 'risky',
        category: 'Donanım / APEX Modülü',
        desc: 'Düşük seviye sistem/donanım modülü. Kaldırılması önerilmez.',
      };
    } else if (!isLauncherApp && (apkPath.includes('/priv-app/') || apkPath.includes('/framework/'))) {
      result = {
        level: 'risky',
        category: 'Gizli Sistem Bileşeni',
        desc: 'Arayüzü olmayan ayrıcalıklı sistem servisi. Ne işe yaradığından emin değilseniz kaldırmayın.',
      };
    } else if (isLauncherApp) {
      result = {
        level: 'caution',
        category: 'ROM Uygulaması',
        desc: 'ROM ile gelen menü uygulaması. Kullanmıyorsanız güvenli kaldırma ile test edip gerekirse 1 tıkla geri yükleyebilirsiniz.',
      };
    } else {
      result = {
        level: 'risky',
        category: 'Arka Plan Servisi',
        desc: 'Veritabanında tanımlı olmayan arka plan sistem paketi. Dikkatli inceleyin.',
      };
    }
  }

  // Dynamic Safety Guards: Last Launcher & Last Keyboard
  let guardWarning = null;
  if (isHomeLauncher && activeLaunchers.length <= 1 && activeLaunchers.includes(packageName)) {
    result = {
      ...result,
      level: 'critical',
      desc: 'TELEFONDAKİ TEK ANA EKRAN (LAUNCHER)! Bunu kaldırırsanız telefonun ana ekranı açılmaz. Önce başka bir başlatıcı kurun.',
    };
    hardBlocked = true;
    guardWarning = 'Son kalan Ana Ekran (Launcher) koruması aktif';
  } else if (isInputMethod && activeKeyboards.length <= 1 && activeKeyboards.includes(packageName)) {
    result = {
      ...result,
      level: 'critical',
      desc: 'TELEFONDAKİ TEK KLAVYE! Bunu kaldırırsanız şifre/yazı yazamazsınız. Önce başka bir klavye (örn. Gboard) kurun.',
    };
    hardBlocked = true;
    guardWarning = 'Son kalan Klavye koruması aktif';
  }

  const levelMeta = {
    safe: { label: 'Güvenli', badge: 'Güvenli (Önerilen)', rank: 1 },
    caution: { label: 'Dikkatli Ol', badge: 'Dikkatli Ol', rank: 2 },
    risky: { label: 'Riskli', badge: 'Riskli (Uzman)', rank: 3 },
    critical: { label: 'Kritik', badge: 'KRİTİK — KİLİTLİ', rank: 4 },
  }[result.level];

  return {
    safetyLevel: result.level,
    safetyLabel: levelMeta.label,
    safetyBadge: levelMeta.badge,
    safetyRank: levelMeta.rank,
    category: result.category,
    description: result.desc,
    hardBlocked,
    guardWarning,
    fallbackName: guessFallbackName(packageName),
  };
}

module.exports = {
  classifyPackage,
  HARD_BLOCKED_PACKAGES,
  guessFallbackName,
};
