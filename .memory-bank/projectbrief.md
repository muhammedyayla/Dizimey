# Project Brief — Dizimey

## 1. Proje Amacı
**Dizimey**, TMDB API v3 verilerini kullanarak 7 dilde film ve dizi keşfi, orijinal dilinde afişlerle içerik sergileme, detay inceleme, YouTube fragman önizleme, sürükle-bırak destekli izleme listesi (watchlist), üçüncü parti **VidGold** embed oynatıcı üzerinden izleme/kaldığı yerden devam etme ve **Watch Together** (canlı sohbetli, şifreli/açık, senkronize çok oyunculu sinema lobisi) deneyimi sunan tam yığın (React/Vite + Express/Vercel + Neon PostgreSQL) web uygulamasıdır.

Uygulama sunucularında hiçbir medya dosyası barındırılmaz; yalnızca TMDB üst verileri ve harici embed oynatıcı/fragman bağlantıları kullanılır (`README.md`, `src/components/footer/footer.jsx`).

## 2. Çözdüğü Problem
- **Derin ve çok dilli katalog keşfi:** Trendler, Top 10, en yüksek puanlılar, bölgesel yayın platformları, tüm TMDB türleri için ayrı 20'şer filmlik slider'lar, filtreli tür arşiv sayfası (`/genre/:genreId`), 7 yaygın dil desteği (`TR`, `EN`, `ES`, `FR`, `DE`, `RU`, `AR`) ve "Ne İzlesem?" sinema ruletini tek modern arayüzde toplar.
- **Orijinal dilde afiş bütünlüğü:** Yabancı filmlerin yerelleştirilmiş (ör. Türkçe) afişler yerine kendi orijinal dilindeki afişleriyle gösterilmesini sağlar.
- **Sosyal ve kesintisiz izleme:** Hem bireysel kaldığı yerden devam etme (`localStorage` + PostgreSQL) hem de arkadaşlarla aynı anda şifreli/açık lobide canlı sohbet, emoji tepkileri, anketler ve sürükle-bırak izleme sırasıyla senkronize izleme (Watch Together) imkânı verir.

## 3. Hedef Kitle
- Kod ve arayüz kapsamından gözlemlenen kullanım profili: Masaüstü ve mobil tarayıcılardan 7 dilde film/dizi keşfetmek, kişisel izleme listesini yönetmek ve arkadaşlarıyla çevrimiçi senkronize film gecesi düzenlemek isteyen bireysel izleyiciler (ticari/bölgesel strateji kodda tanımlı değildir — **Doğrulanmalı**).

## 4. Proje Kapsamı ve Sınırlar
### Kapsam İçi (Kodda Mevcut)
- **Keşif, Tür Arşivi & Arama:** Uzun tür-bazlı `Home` (her TMDB türü için 20 filmlik lazy slider + "Daha Fazla Göster"), filtreli/sayfalı `GenrePage` (`/genre/:genreId`), `SearchModal` (`Ctrl+K`) ve `/search` sayfası.
- **7 Dil & Orijinal Afiş:** Top-fixed navbar üzerinden 7 dil (`TR`, `EN`, `ES`, `FR`, `DE`, `RU`, `AR`) seçimi + `tmdbService.jsx` ve `originalPoster.jsx` ile orijinal dil afiş garantisi.
- **Sürükle-Bırak & Sinema Ruleti:** Kartları ekran altındaki yüzen `DragActionDock`'a sürükleyip Watchlist veya Watch Together başlatma, `MyList` / `Home` Watchlist sıralama, Watch Together kuyruk sıralama ve "Ne İzlesem?" rulet modalı.
- **Oynatıcı & Watch Together:** Engelsiz global `PlayerModal` (VidGold embed) ve `/watch-together` + `/watch-together/:roomCode` (şifreli/açık lobi, host senkron oynat/duraklat/sar, sağ panel canlı sohbet, tepkiler, canlı anketler, izleme sırası, Sinema Modu).
- **Kullanıcı Hesabı & Veritabanı:** JWT + `bcryptjs` auth, çift modlu watchlist/watch-progress ve `server/schema.sql` (6 tablo: `users`, `watchlist`, `watch_progress`, `watch_rooms`, `watch_room_participants`, `watch_room_messages`).

### Kapsam Dışı / Mevcut Sınırlar
- Video barındırma veya DRM akışı yapılmaz.
- Otomatik test paketi (unit/integration/E2E) yoktur.
- Google OAuth aktif kodda yer almaz (`e5963c1`'de kaldırıldı).
- Profil düzenleme ve şifre sıfırlama akışları yoktur.

## 5. Dağıtım Topolojisi ve Ana Giriş Noktaları
- **Frontend (GitHub Pages):** `index.html` -> `src/main.jsx` -> `src/App.jsx` (`vite.config.js` `base: '/Dizimey/'`, `HashRouter`).
- **Backend (Vercel Serverless):** `vercel.json` -> `api/index.js` -> `server/index.js`.
- **Yerel Backend:** `server/index.js` (varsayılan port `3001`, `!process.env.VERCEL` korumalı).
- **Veritabanı:** Neon PostgreSQL (`DATABASE_URL`, şema `server/schema.sql`). Canlı dağıtım ve Neon şema uygulama durumu: **Doğrulanmalı**.
