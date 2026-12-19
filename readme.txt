====================================================================
  ANDROID GÜVENLİ UYGULAMA KALDIRICI (ANTI-BOOTLOOP) - KULLANIM KILAVUZU
====================================================================

Bu araç, bilgisayara USB ile bağlı Android telefonunuzdaki istemediğiniz
sistem uygulamalarını GERÇEK SİMGELERİYLE görüp toplu olarak ve telefonunuzu
bootloop'a (açılış döngüsüne) sokmadan kaldırmanız için hazırlanmıştır.


1. PROGRAMI NASIL BAŞLATIRIM?
--------------------------------------------------------------------
1) Bu klasördeki "start.bat" dosyasına çift tıklayın.
2) Siyah küçük bir pencere açılır ve tarayıcınızda otomatik olarak şu adres
   açılır:
      http://127.0.0.1:3847
3) Programı kullandığınız sürece açılan siyah pencereyi KAPATMAYIN.
   İşiniz bittiğinde o pencereyi kapatarak programı sonlandırabilirsiniz.

Not: Bilgisayarınızda Node.js ve Android ADB (platform-tools) kurulu olduğu
için ekstra bir kurulum yapmanıza gerek yoktur.


2. TELEFONU BAĞLAMA ADIMLARI
--------------------------------------------------------------------
1) Telefonunuzu USB kablosu ile bilgisayara bağlayın.
2) Telefonunuzda USB Hata Ayıklama açık olsun:
   Ayarlar -> Geliştirici Seçenekleri -> USB Hata Ayıklama
3) Telefon ekranında "USB hata ayıklamasına izin verilsin mi?" uyarısı
   çıkarsa "Her zaman izin ver" diyerek onaylayın.
4) Root yetkisi (KernelSU / Magisk / APatch) üzerinden kabuğa (Shell) root
   izni verdiyseniz program bunu otomatik algılar ve üstte "Root Aktif"
   rozeti görünür.


3. RENKLER VE GÜVENLİK SEVİYELERİ NE ANLAMA GELİR?
--------------------------------------------------------------------
Her uygulama, telefonunuza zarar vermemeniz için otomatik sınıflandırılır:

- YEŞİL (Güvenli - Önerilen):
  Gereksiz ön yüklü uygulamalar, reklam/analitik servisleri veya isteğe bağlı
  uygulamalar. Kaldırılması sistemi bozmaz.

- SARI (Dikkatli Ol):
  Belirli özellikleri kullanan uygulamalar (ör. Takvim, Galeri, Bulut vb.).
  Kartın altındaki kısa açıklamaya bakıp kullanmıyorsanız kaldırabilirsiniz.

- TURUNCU (Riskli - Uzman):
  Başka uygulamaların veya bazı sistem özelliklerinin bağlı olabileceği
  paketler. Bunlardan birini seçerseniz kaldırmadan önce ekstra onay kutusu
  çıkar.

- KIRMIZI (KRİTİK - KİLİTLİ):
  Telefonun açılması için zorunlu çekirdek paketler (SystemUI, Ayarlar,
  şebeke/arama servisi, WebView vb.) ile telefondaki TEK Ana Ekran (Launcher)
  ve TEK Klavye kilitlidir. Bootloop olmaması için yanlışlıkla seçilemezler.


4. UYGULAMALARI SEÇME VE KALDIRMA
--------------------------------------------------------------------
1) Üstteki sekmelerden bakmak istediğiniz listeyi seçin:
   - "Menüdeki Sistem Uygulamaları": Ana ekranda/menüde simgesi görünen
     sistem uygulamaları (çoğu zaman sadece burası yeterlidir).
   - "Tüm Sistem Paketleri": Arka planda çalışan servisler dahil hepsi.
   - "Kullanıcı Uygulamaları": Sizin sonradan yüklediğiniz uygulamalar.
   - "Kaldırılanlar & Geri Yükle": Daha önce kaldırdığınız veya dondurduğunuz
     uygulamalar.
   - "Yedek Geçmişi": Önceki kaldırma işlemlerinizin otomatik yedekleri.

2) Kaldırmak istediğiniz uygulamaların kartlarına tıklayarak birden fazla
   seçim yapabilirsiniz.
   - İpucu: "Shift" tuşuna basılı tutup iki karta tıklarsanız aradaki tüm
     uygulamaları topluca seçer.
   - İpucu: "Güvenlileri Seç" butonu ekrandaki tüm yeşil uygulamaları tek
     tıkla işaretler.

3) Üst kısımdan kaldırma yöntemini seçin:
   - GÜVENLİ KALDIR (Önerilen / Varsayılan):
     Uygulamayı kullanıcı katmanından tamamen kaldırır ve durdurur. Telefonun
     ana sistem dosyalarına (/system) dokunmadığı için bootloop yapmaz ve
     istediğiniz zaman 1 tıkla geri yüklenebilir.
   - SADECE DONDUR (En Güvenli):
     Uygulamayı verilerini silmeden devre dışı bırakır ve gizler. Emin
     olmadığınız uygulamaları önce dondurup test edebilirsiniz.
   - SYSTEMLESS MODÜL (Root - KernelSU / Magisk / APatch):
     Sistem bölümüne dokunmadan "/data/adb/modules/safe_debloater" modülü
     üzerinden uygulamayı gizler. Telefonu yeniden başlattığınızda sistemden
     tamamen gizlenmiş olur.

4) Altta beliren "Seçilenleri Güvenle Kaldır" butonuna basın, açılan onay
   penceresinde listeyi kontrol edip onaylayın.


5. KALDIRDIĞIM BİR UYGULAMAYI NASIL GERİ GETİRİRİM?
--------------------------------------------------------------------
Program her kaldırma işleminden önce "backups" klasörüne otomatik yedek alır.

- Tek tek veya seçerek geri getirmek için:
  "Kaldırılanlar & Geri Yükle" sekmesine girin, istediğiniz uygulamaları
  seçin ve "Seçilenleri Geri Yükle" butonuna basın.

- Bir önceki işlemin tamamını geri almak için:
  "Yedek Geçmişi" sekmesine girin ve ilgili tarihin yanındaki
  "Hepsini Geri Yükle" butonuna basın.


6. ACİL KURTARMA (BİR SORUN YAŞARSANIZ)
--------------------------------------------------------------------
Bu araç /system bölümünü silmediği için normal şartlarda bootloop olmaz.
Yine de bir sorunda bilgisayar üzerinden şu komutlarla her şeyi geri
alabilirsiniz:

- Tek bir uygulamayı geri getirmek için:
    adb shell cmd package install-existing --user 0 PAKET_ADI
    adb shell pm enable PAKET_ADI

- Systemless Modül kullandıysanız ve telefon açılışta sorun yaşarsa:
  Telefonu Güvenli Modda açın (tüm modülleri otomatik kapatır) veya ADB ile:
    adb shell su -c "rm -rf /data/adb/modules/safe_debloater"
    adb reboot


7. KLASÖRDEKİ DOSYALAR NE İŞE YARAR?
--------------------------------------------------------------------
- start.bat   : Programı başlatan dosya (buna çift tıklayın).
- server.js   : Yerel sunucu ve güvenlik kontrolleri.
- lib/        : ADB bağlantısı, simge çıkarıcı ve güvenlik veritabanı.
- public/     : Tarayıcıda gördüğünüz görsel arayüz dosyaları.
- backups/    : Otomatik alınan geri yükleme yedekleriniz (SİLMEYİN).
- cache/      : Hızlı açılış için önbelleğe alınan uygulama simgeleri.
====================================================================
