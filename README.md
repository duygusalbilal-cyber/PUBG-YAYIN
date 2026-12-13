# PUBG YAYIN

PUBG Mobile TikTok canlı yayınları için Windows uygulaması. GameLoop + TikTok LIVE Studio ile birlikte çalışır.

- 🎡 **Meydan okuma çarkı:** Belirlediğin değerde hediye gelince ya da sohbette `!çark` yazılınca çark döner, görev çıkar ("Bu maç sadece tabanca", "Araç yasak"…).
- 🎯 **Kill / Chicken sayacı:** Maç kill'i, toplam kill, chicken ve maç sayısı, günlük chicken hedefi. Oyundayken kısayollar: `Ctrl+Shift+K` kill, `Ctrl+Shift+J` geri al, `Ctrl+Shift+C` chicken, `Ctrl+Shift+M` yeni maç.
- 🔊 **Sesli hediye uyarıları:** Hediye ve takipler ekranda animasyonla çıkar; Gemini anahtarı girilirse gerçekçi yapay zekâ sesiyle okunur, yoksa Windows'un Türkçe sesi kullanılır.
- 🎬 **Görsel efektler:** Kill (double/triple kill), chicken, takip ve küçük/orta/büyük hediyede ekranda efekt. Hazır animasyonlar var; kendi videonu, GIF'ini ya da sesini seçebilirsin, yeşil ekranlı videolarda yeşil otomatik silinir.
- 🗳️ **İzleyici oylaması:** Erangel, Miramar, Sanhok, Vikendi drop yerleri, silah ve mod oylaması ya da kendi seçeneklerin. İzleyiciler sohbete numara yazar.

## İndirme

[Releases → son-surum](https://github.com/duygusalbilal-cyber/PUBG-YAYIN/releases/tag/son-surum) sayfasından `PUBG-YAYIN.exe` dosyasını indir ve çalıştır; kurulum yok.

## Kullanım

1. `PUBG-YAYIN.exe`'yi aç.
2. TikTok LIVE Studio'da **Kaynak ekle (+) → Bağlantı (Link)** seç, paneldeki "LIVE Studio'ya ekleme" bölümünden bir ekranın bağlantısını yapıştır (ör. `http://127.0.0.1:4747/overlay/hepsi`, 1080×1920).
3. Yayını başlat, panelde TikTok kullanıcı adını yazıp **Bağlan**'a bas.
4. Yayın açmadan denemek için paneldeki **Test gül / Büyük hediye / Test takip / Test oy** düğmelerini kullan.

Ses bu uygulamanın penceresinden çalar; LIVE Studio'da masaüstü sesi açık olmalı.

## Notlar

- TikTok sohbet ve hediyeleri resmi olmayan [tiktok-live-connector](https://www.npmjs.com/package/tiktok-live-connector) kütüphanesiyle okunur. TikTok değişiklik yaparsa kütüphanenin güncellenmesi gerekebilir. Bağlantı sık reddedilirse panelde "Gelişmiş" bölümüne ücretsiz bir Euler Stream anahtarı girilebilir.
- Ayarlar ve anahtarlar yalnızca bu bilgisayarda (`%APPDATA%\PUBG YAYIN\ayarlar.json`) saklanır.

## Geliştirme

```bash
npm install
npm test          # sunucu testleri
npm run server    # Electron olmadan: http://127.0.0.1:4747/panel
npm start         # Electron penceresi
npm run dist      # Windows EXE (release/PUBG-YAYIN.exe)
```
