# Progress — Dizimey

## Çalışan Özellikler
- **Keşif & Listeleme:** `Home` sayfasında `HeroSwiper`, `TopRankCard` (Top 10), `MovieCard`, `WatchProviders` (TR bölgesi), `Genres` filtreleme, `Tabs` (En yüksek puanlı Film/Dizi).
- **Arama:** `SearchModal` (debounce, 4 sekme, akordeon oynat/detay) ve `Search` sayfası (sayfalama).
- **Detay Sayfaları:** `MovieDetail` ve `SeriesDetail` (fragman arka planı, TMDB logo, oyuncu kadrosu, benzer içerikler, sezon/bölüm listesi ve `episode-picker`).
- **Oynatıcı:** Global `PlayerModal` (VidGold embed, `SET_TIME` ile kaldığı yerden devam, mobil scroll kilidi, tam ekran tetikleme, misafir `localStorage` ve giriş yapmış kullanıcı için 20 sn throttle + `pause`/`ended`/kapanış tabanlı `/api/watch-progress` senkronizasyonu).
- **Auth & Kullanıcı Verisi Senkronizasyonu:** `authSlice` + `AuthModal` + `Navbar` + `UserMenu` (`POST /api/auth/signup`, `POST /api/auth/login`, `GET /api/auth/me`) + `favoritesSlice` (`/api/watchlist`) + `watchProgressSlice` (`/api/watch-progress`) + `server/schema.sql` (Neon PostgreSQL + JWT).
- **CI/CD:** GitHub Actions (`.github/workflows/deploy.yml`) ile GitHub Pages dağıtımı ve `vercel.json` + `api/index.js` ile Vercel serverless backend.

## Kısmen Tamamlanan / Canlıya Alım Öncesi Manuel Adımlar
- **Neon Şema Uygulaması:** `server/schema.sql` repoya eklendi; canlı Neon veritabanında Neon SQL Editor üzerinden manuel çalıştırılması gerekiyor.
- **Google OAuth:** `984035a`'da eklenip `e5963c1`'de kaldırıldı; P0 paketiyle `src/Pages/AuthCallback/`, `OAUTH_FIX_GUIDE.md` ve `server/.env.example` kalıntıları temizlendi. Eski OAuth kullanıcıları için `users.display_name/photo` sorgusu ve `login` null-password koruması bırakıldı.

## Son Git Kilometre Taşları
- `0603b5f` — Player modal üst başlığı kaldırıldı.
- `641a4af` / `7377fcd` — Player modal mobil responsive düzenlemeleri (yatay modda bilinen sorun mevcut).
- `49952c8` — Vidcore ikinci kaynak kaldırıldı (hizmet kapanması nedeniyle).
- `e5963c1` — Kart hover fragman CSS güncellemesi; Google OAuth kaldırıldı.
- `2026-12-23` — Tam kod denetimi, `AGENTS.md` ve `.memory-bank/` kurulumu tamamlandı.
- `2026-12-23` — P0 güvenlik, auth, OAuth kalıntı temizliği, GitHub Pages logout yönlendirmesi ve `PlayerModal` Vidking origin doğrulaması tamamlandı (`3e51e95`).
- `2026-12-23` — P1.1 frontend bug'ları (watchlist `id`/`media_type`/`try-catch`, `genreMovieList` ayrımı, TMDB `append_to_response` + lazy `HeroSwiper` logoları, stale state & `useTrailerHover` race düzeltmesi, global `autoNext`) tamamlandı.
- `2026-12-24` — P1.2 backend watchlist & watch-progress senkronizasyonu (`authSlice`, `watchProgressSlice`, çift modlu `favoritesSlice`, 20 sn throttle'lı `PlayerModal`), backend IDOR/input sertleştirmesi, serverless `pg.Pool` optimizasyonu ve `server/schema.sql` idempotent Neon migration tamamlandı (`7f4e80c`).
- `2026-12-24` — P2 TMDB görsel boyut optimizasyonu ve çift slash temizliği (`buildTmdbImageUrl`), `CardTrailerOverlay` YouTube origin sınırlaması, ölü UI/rota temizliği, kullanılmayan dosya/6 npm paketi temizliği, auth rate-limit/global JSON hata middleware ve Redux error state + UI fallback tamamlandı.
- `2026-12-24` — Video oynatıcı altyapısı Vidking'den tamamen **VidGold** (`https://player.vidgold.net/embed`) sistemine geçirildi: yeni embed URL/tema parametreleri (`primarycolor`, `secondarycolor`, `iconcolor`, `showNextEpisode`), VidGold origin doğrulaması, tek seferlik `SET_TIME` kaldığı yerden devam mekanizması ve proje geneli Vidking temizliği tamamlandı.

## Öncelikli Backlog (Denetim Sonucu)
- **P0 (Güvenlik & Kırık Akış — Tamamlandı):**
  - [x] `server/index.js`: CORS exact-origin kontrolü, üretimde zorunlu `JWT_SECRET`, `req.query.token` kaldırılması, `user.password` null koruması, `!process.env.VERCEL` düzeltmesi, CORS error handler.
  - [x] `PlayerModal.jsx`: `postMessage` için Vidking origin doğrulaması ve `referrerPolicy='strict-origin-when-cross-origin'` (oynatmayı bozmayan ayarlar).
  - [x] `UserMenu.jsx` / `navbar.jsx`: Logout `window.location.href = '/'` yerine `HashRouter` uyumlu `navigate(HOME, { replace: true })`.
  - [x] Google OAuth kalıntılarının temizlenmesi (`OAUTH_FIX_GUIDE.md`, `src/Pages/AuthCallback/`, `server/.env.example`).
- **P1.1 (Frontend Bug'ları & TMDB Optimizasyonu — Tamamlandı):**
  - [x] `favoritesSlice.jsx` / `MovieDetail.jsx` / `SeriesDetail.jsx`: `String(id)` + `media_type` eşleşmesi, `SeriesDetail` favorisine `media_type: 'tv'` eklenmesi ve `JSON.parse` `try/catch`.
  - [x] `Home.jsx` / `Genres.jsx` / `movieListSlice.jsx` / `HeroSwiper.jsx`: Ayrı `genreMovieList` alanı (TOP 10'u ezmez), tekil `tr-TR` liste istekleri, lazy/cache'li hero logo çekimi ve `append_to_response=credits,similar,videos,images` (EN fallback korunarak).
  - [x] `MovieDetail.jsx` / `SeriesDetail.jsx` / `useTrailerHover.jsx`: `:id` değişiminde `trailerKey`/`logoPath` sıfırlanması, unmount timer & yarış durumu koruması.
  - [x] `playerSlice.jsx` / `App.jsx` / `PlayerModal.jsx` / `SeriesDetail.jsx`: Global `autoNext` bölüm geçişi.
- **P1.2 (Backend Senkronizasyon & DB — Tamamlandı):**
  - [x] Neon DB idempotent migration/schema SQL dosyası (`server/schema.sql`: `users`, `watchlist`, `watch_progress`, unique constraint + indexler) ve serverless `pg.Pool` optimizasyonu (`max: 3/5`, `idleTimeoutMillis`, güvenli TLS SSL).
  - [x] Backend `/api/watchlist` & `/api/watch-progress` IDOR koruması (`enforceOwnUserScope` + JWT-only `sessionId`) ve input doğrulama.
  - [x] Frontend misafir/girişli çift modlu `authSlice`, `favoritesSlice`, `watchProgressSlice` senkronizasyonu ve `PlayerModal` 20 sn throttle + `pause`/`ended`/kapanış kota koruması.
- **P2 (Temizlik, Görsel Performans, Ölü Kod & Sunucu Sertleştirme — Tamamlandı):**
  - [x] Çift slash (`${API_IMG}/${path}`) temizliği ve `buildTmdbImageUrl` ile uygun TMDB görsel boyutları (`w185`/`w342`/`w500`/`w1280`).
  - [x] `CardTrailerOverlay` `postMessage` hedefinin `'https://www.youtube.com'` ile sınırlandırılması, kırık `/history` rotası ve no-op `UserMenu`/`MovieDetail` öğelerinin temizlenmesi.
  - [x] Kullanılmayan `src/components/movieList/`, `server/test-connection.js` ve 6 npm paketinin (`@mui/material`, `@emotion/*`, `react-loading`, `mssql`, `ngrok`) kaldırılması.
  - [x] `server/index.js` serverless uyumlu auth rate-limiter (`/api/auth/login`, `/api/auth/signup`), temel güvenlik başlıkları ve global JSON hata/404 middleware; Redux slice `pending`/`rejected` hata yönetimi ve UI fallback.
