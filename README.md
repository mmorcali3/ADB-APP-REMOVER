# 🛡️ Android Güvenli Uygulama Kaldırıcı (Anti-Bootloop)

Bilgisayara USB ile bağlı Android telefonlardaki istenmeyen sistem uygulamalarını **gerçek simgeleri ve uygulama adlarıyla görerek**, **çoklu seçimle** ve telefonu **bootloop'a sokmadan** kaldırmanızı sağlayan, kurulum gerektirmeyen yerel web arayüzü.

> **Sıfır harici bağımlılık:** Saf Node.js ile çalışır (`npm install` gerekmez).

---

## ✨ Öne Çıkan Özellikler

- **Gerçek Uygulama Simgeleri ve Türkçe İsimler:** APK dosyalarından (modern Android uyarlanabilir / vektör simgeler dahil) gerçek simge ve uygulama adlarını otomatik çıkarıp yerel önbellekte saklar.
- **Çoklu Seçim & Akıllı Filtreler:** Kart veya liste görünümü, `Shift + tık` ile aralık seçimi, tek tıkla **"Güvenlileri Seç"**, canlı arama ve kategori sekmeleri (*Menüdeki Sistem Uygulamaları*, *Tüm Sistem Paketleri*, *Kullanıcı Uygulamaları*, *Kaldırılanlar*).
- **4 Katmanlı Bootloop Koruması:**
  - `/system` bölümünden doğrudan dosya silmez.
  - Kritik sistem çekirdek paketleri (`SystemUI`, `Ayarlar`, şebeke/IMS, `WebView` vb.) kilitlidir.
  - Telefondaki **tek kalan Ana Ekran (Launcher)** ve **tek kalan Klavye** otomatik tespit edilip kilitlenir.
  - Riskli (turuncu) paketlerde ekstra onay penceresi açılır.
- **Root (KernelSU / Magisk / APatch) Desteği:** Kabukta root izni varsa otomatik algılar; korumalı paketleri dondurabilir ve isteğe bağlı olarak **Systemless Modül** üzerinden sistem bölümüne dokunmadan uygulama gizleyebilir.
- **Otomatik Yedek & 1 Tıkla Geri Yükleme:** Her kaldırma işleminden önce otomatik geri yükleme noktası (`backups/`) kaydedilir. İstediğiniz tek bir uygulamayı veya tüm bir geçmiş işlemi tek tıkla geri yükleyebilirsiniz.

---

## 📋 Gereksinimler

- **Node.js** (v18 veya üzeri)
- **Android Platform Tools (`adb`)** — Sistem `PATH`'inde veya standart Android SDK konumunda (`%LOCALAPPDATA%\Android\Sdk\platform-tools\adb.exe`) otomatik algılanır.
- *(İsteğe bağlı ama önerilen)* **Android SDK Build Tools (`aapt2`)** — Gerçek uygulama simgelerini ve Türkçe adlarını çıkarmak için otomatik algılanır.
- Telefonunuzda **USB Hata Ayıklama** açık olmalıdır. Root yetkisi zorunlu değildir ancak tüm sistemless/korumalı işlemler için önerilir.

---

## 🚀 Kurulum ve Çalıştırma

### Windows (En Kolay Yol)
1. Depoyu indirin veya klonlayın:
   ```bash
   git clone https://github.com/mmorcali3/ADB-APP-REMOVER.git
   cd ADB-APP-REMOVER
   ```
2. `start.bat` dosyasına çift tıklayın.
3. Tarayıcınızda otomatik olarak `http://127.0.0.1:3847` adresi açılır.

### Terminalden Çalıştırma (Windows / Linux / macOS)
```bash
node server.js
```
Ardından tarayıcınızda **http://127.0.0.1:3847** adresine gidin.

*(Farklı port veya özel `adb`/`aapt2` yolu kullanmak için `PORT`, `ADB_PATH`, `AAPT2_PATH` ortam değişkenlerini tanımlayabilirsiniz.)*

---

## 🔧 Kaldırma Yöntemleri

| Yöntem | Nasıl Çalışır? | Bootloop Riski | Geri Alınabilir mi? |
| :--- | :--- | :---: | :---: |
| **🛡️ Güvenli Kaldır *(Önerilen)*** | Uygulamayı kullanıcı katmanından (`--user 0`) kaldırır ve durdurur; sistem APK'sı bozulmaz. | Yok | Evet (1 tıkla) |
| **🧊 Sadece Dondur** | Uygulamayı verilerini silmeden devre dışı bırakır (`pm disable-user`). | Yok | Evet (1 tıkla) |
| **🧩 Systemless Modül *(Root)*** | Magisk / KernelSU / APatch için `/data/adb/modules/safe_debloater` modülü oluşturup gizler. | Çok düşük | Evet (1 tıkla veya Güvenli Mod) |

---

## 🚦 Güvenlik Renk Kodları

- 🟢 **Güvenli (Önerilen):** Ön yüklü bloatware, reklam/analitik servisleri ve isteğe bağlı uygulamalar.
- 🟡 **Dikkatli Ol:** Belirli özellikleri etkileyebilecek uygulamalar (açıklamasını okuyup karar verin).
- 🟠 **Riskli (Uzman):** Başka uygulamaların veya sistem özelliklerinin bağlı olabileceği bileşenler.
- 🔴 **Kritik — Kilitli:** Sistemin açılması için zorunlu çekirdek paketler, tek başlatıcı ve tek klavye. Yanlışlıkla seçilemezler.

---

## 🚑 Acil Kurtarma

Herhangi bir uygulamayı kaldırdıktan sonra beklenmeyen bir durum yaşarsanız:

1. **Arayüzden:** **♻️ Kaldırılanlar & Geri Yükle** veya **🗂️ Yedek Geçmişi** sekmesinden tek tıkla geri yükleyin.
2. **ADB ile tek paket geri yükleme:**
   ```bash
   adb shell cmd package install-existing --user 0 PAKET_ADI
   adb shell pm enable PAKET_ADI
   ```
3. **Systemless modülü kaldırma (Magisk / KernelSU / APatch):**
   Telefonu Güvenli Modda başlatın veya ADB/Recovery üzerinden çalıştırın:
   ```bash
   adb shell su -c "rm -rf /data/adb/modules/safe_debloater"
   adb reboot
   ```

---

## 📁 Proje Yapısı

```text
UYGULAMAKALDIRICI/
├── server.js            # Yerel HTTP sunucusu ve sunucu tarafı bootloop koruması
├── start.bat            # Windows tek tıkla başlatıcı
├── lib/
│   ├── adb.js           # ADB, root (KernelSU/Magisk/APatch) ve paket yönetim modülü
│   ├── iconExtractor.js # APK simge (PNG/WebP/Adaptive/Vector) ve ad çıkarıcı
│   └── safetyDb.js      # Güvenlik veritabanı ve başlatıcı/klavye kilit kuralları
├── public/
│   ├── index.html       # Ana arayüz
│   ├── styles.css       # Koyu tema dashboard stilleri
│   └── app.js           # Çoklu seçim, filtreleme, simge yükleme ve yedek yönetimi
├── backups/             # Çalışma anında otomatik oluşan yerel yedekler (.gitignore'da)
└── cache/               # Yerel simge ve etiket önbelleği (.gitignore'da)
```

---

## ⚠️ Sorumluluk Reddi

Bu araç bootloop riskini en aza indirmek için çok katmanlı korumalar içerir; ancak her custom ROM ve cihaz üreticisi farklı paket bağımlılıklarına sahip olabilir. Özellikle **Turuncu (Riskli)** paketlerde değişiklik yapmadan önce açıklamaları kontrol etmeniz önerilir.
