# Tech Context — Dizimey

## 1. Diller ve Çalışma Ortamı
- **Diller:** JavaScript (ESM — `"type": "module"`), JSX, CSS3, PostgreSQL SQL.
- **Node.js Sürümü:** GitHub Actions akışında `Node.js 18` kullanılır (`.github/workflows/deploy.yml`); Vercel runtime sürümü konfigürasyonda sabitlenmemiştir (**Doğrulanmalı**).

## 2. Bağımlılık Envanteri
### Kök `package.json` (`movie-app@0.0.0` — Frontend + Vercel Serverless Runtime)
- **Frontend Çekirdek & Derleme:** `react@^18.2.0`, `react-dom@^18.2.0`, `vite@^5.2.0`, `@vitejs/plugin-react@^4.2.1`
- **Routing & State:** `react-router-dom@^6.23.0` (`HashRouter`), `@reduxjs/toolkit@^2.2.3`, `react-redux@^9.1.2`
- **HTTP & UI:** `axios@^1.6.8`, `swiper@^12.0.3` (`Navigation`, `Autoplay`, `EffectFade`, `FreeMode`), `react-icons@^5.5.0`, `react-paginate@^8.2.0`
- **Backend / Serverless (kökte tekrarlı):** `express@^4.21.2`, `pg@^8.11.3`, `bcryptjs@^2.4.3`, `jsonwebtoken@^9.0.2`, `cors@^2.8.5`, `dotenv@^16.6.1`, `uuid@^13.0.0`
- **Dev / Lint / Deploy:** `eslint@^8.57.0`, `eslint-plugin-react@^7.34.1`, `eslint-plugin-react-hooks@^4.6.0`, `eslint-plugin-react-refresh@^0.4.6`, `gh-pages@^6.3.0`, `@types/react@^18.2.66`, `@types/react-dom@^18.2.22`

### `server/package.json` (`dizimey-server@1.0.0` — Yerel Backend)
- `"type": "module"`, bağımlılıklar: `express@^4.21.2`, `pg@^8.11.3`, `bcryptjs@^2.4.3`, `jsonwebtoken@^9.0.2`, `cors@^2.8.5`, `dotenv@^16.6.1`, `uuid@^13.0.0` (artı Node dahili `crypto`).

## 3. Veritabanı Yapılandırması
- **Veritabanı:** PostgreSQL (`pg.Pool`), hedef Neon PostgreSQL.
- **Şema (`server/schema.sql`):** İdempotent 6 tablo (`users`, `watchlist`, `watch_progress`, `watch_rooms`, `watch_room_participants`, `watch_room_messages`) ve indexler. Otomatik migration runner yoktur; Neon SQL Editor üzerinden manuel uygulanır.
- **Bağlantı Havuzu (`server/index.js`):** `max`: Vercel `3` / lokal `5` (`DB_POOL_MAX` ile 1–10 arası), `idleTimeoutMillis`: `10000`/`20000`, `connectionTimeoutMillis`: `10000`, `allowExitOnIdle`: `Boolean(process.env.VERCEL)`, TLS/SSL `resolveSslConfig()`.

## 4. Derleme, Lint ve Çalıştırma Komutları
- **Kök (Frontend):**
  - `npm ci` / `npm install` — Bağımlılıkları kurar
  - `npm run dev` — Vite geliştirme sunucusu (`http://localhost:5173/Dizimey/`)
  - `npm run build` — `dist/` üretim derlemesi (`public/icon.png` dahil)
  - `npm run preview` — Derleme önizlemesi
  - `npm run lint` — `eslint . --ext js,jsx --report-unused-disable-directives --max-warnings 0` (`.eslintrc.cjs` içinde `react/prop-types: off`)
  - `npm run deploy` — `npm run build && gh-pages -d dist`
- **Backend (`server/`):**
  - `npm start` — `node index.js` (varsayılan port `3001`)
  - `npm run dev` — `node --watch index.js`

## 5. Konfigürasyon Dosyaları
- `vite.config.js`: `base: '/Dizimey/'`, `outDir: 'dist'`, `assetsDir: 'assets'`.
- `vercel.json`: `@vercel/node` ile `api/index.js`; `/api/(.*)` ve `/(.*)` yönlendirmeleri.
- `.github/workflows/deploy.yml`: Node 18, `npm ci`, `npm run build`, GitHub Pages deploy.
- `.eslintrc.cjs`: ESLint 8 (`browser`, `es2020`, `react/jsx-runtime`, `react-hooks`, `react-refresh`, `react/prop-types: off`).
- `index.html`: `public/icon.png` (`image/png`), SEO `meta description`, Google Fonts (`Outfit` + `Plus Jakarta Sans`).

## 6. Ortam Değişkenleri (Yalnızca Adlar)
### Frontend (`import.meta.env.*`)
- `VITE_API_KEY` — Zorunlu TMDB v3 API anahtarı (`src/constants/api.jsx`, `deploy.yml`).
- `VITE_API_BASE_URL` — Backend API taban URL'si (varsayılan `http://localhost:3001/api`, `src/services/backendApi.jsx`, `deploy.yml`).
- `VITE_PLAYER_BASE_URL` — Opsiyonel VidGold embed taban URL'si (varsayılan `https://player.vidgold.net/embed`, `PlayerModal.jsx` & `WatchTogether.jsx`).

### Backend (`server/index.js` `process.env.*`)
- `DATABASE_URL` (veya fallback `DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_PORT`, `DB_NAME`)
- `DB_SSL`, `DB_SSL_REJECT_UNAUTHORIZED`, `DB_POOL_MAX`
- `JWT_SECRET` (üretim/Vercel'de zorunlu; hem kullanıcı oturumu hem Watch Together `X-Room-Token` imzalamasında kullanılır)
- `CORS_ORIGIN`, `FRONTEND_URL`, `PORT`, `NODE_ENV`, `VERCEL`
- Canlı GitHub Secrets ve Vercel ortam değişkenlerinin durumu: **Doğrulanmalı**.

## 7. Harici Servisler ve CDN'ler
- **TMDB API v3 (`https://api.themoviedb.org/3/*`):** Doğrudan istemciden çağrılır.
- **TMDB Image CDN (`https://image.tmdb.org/t/p/*`):** Tüm kartlar ve detay sayfaları `buildTmdbImageUrl` üzerinden doğrudan orijinal dil afişlerini kullanır (`w185`, `w342`, `w500`, `w1280`).
- **VidGold Embed (`https://player.vidgold.net/embed`):** Bireysel `PlayerModal` ve Watch Together odası video oynatıcısı (`PLAYER_EVENT`, `SET_TIME`; `PAUSE`/`PLAY` postMessage davranışı **Doğrulanmalı** — Watch Together misafirlerinde duraklatma garantisi için senkron duraklatma kapısı bulunur).
- **YouTube Embed (`https://www.youtube.com/embed/*`):** Detay arka plan fragmanı ve kart hover önizlemesi.
- **Google Fonts:** `Outfit` ve `Plus Jakarta Sans`.
