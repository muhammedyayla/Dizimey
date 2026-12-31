# Tech Context — Dizimey

## 1. Diller ve Çalışma Ortamı
- **Diller:** JavaScript (ESM — `"type": "module"`), JSX, CSS3, PostgreSQL SQL. TypeScript kaynak dosyası yoktur.
- **Node.js Sürümü:** GitHub Actions dağıtım akışında `Node.js 18` kullanılır (`.github/workflows/deploy.yml`). Vercel Node runtime sürümü proje konfigürasyonunda sabitlenmemiştir (**Doğrulanmalı**).

## 2. Bağımlılık Envanteri

### Kök `package.json` (`movie-app@0.0.0` — Frontend + Vercel Serverless Runtime)
> Backend bağımlılıkları Vercel `@vercel/node` derlemesinin kök `package.json` dosyasını çözmesi nedeniyle kökte tekrarlıdır.

- **Frontend Çekirdek & Derleme:** `react@^18.2.0`, `react-dom@^18.2.0`, `vite@^5.2.0`, `@vitejs/plugin-react@^4.2.1`
- **Routing & State Yönetimi:** `react-router-dom@^6.23.0` (`HashRouter`), `@reduxjs/toolkit@^2.2.3`, `react-redux@^9.1.2`
- **HTTP & UI Kütüphaneleri:** `axios@^1.6.8`, `swiper@^12.0.3`, `react-icons@^5.5.0`, `react-paginate@^8.2.0`
- **Backend / Serverless:** `express@^4.21.2`, `pg@^8.11.3`, `bcryptjs@^2.4.3`, `jsonwebtoken@^9.0.2`, `cors@^2.8.5`, `dotenv@^16.6.1`, `uuid@^13.0.0`
- **Dev / Lint / Deploy:** `eslint@^8.57.0`, `eslint-plugin-react@^7.34.1`, `eslint-plugin-react-hooks@^4.6.0`, `eslint-plugin-react-refresh@^0.4.6`, `gh-pages@^6.3.0`, `@types/react@^18.2.66`, `@types/react-dom@^18.2.22` *(not: proje JS/JSX tabanlıdır; `@types/*` IDE tip yardımı dışında derlemede kullanılmaz)*.

### `server/package.json` (`dizimey-server@1.0.0` — Yerel Backend)
- `"type": "module"`
- **Bağımlılıklar:** `express@^4.21.2`, `pg@^8.11.3`, `bcryptjs@^2.4.3`, `jsonwebtoken@^9.0.2`, `cors@^2.8.5`, `dotenv@^16.6.1`, `uuid@^13.0.0`

## 3. Veritabanı Yapılandırması
- **Veritabanı:** PostgreSQL (hedef ortam Neon PostgreSQL, sürücü `pg` / `pg.Pool`).
- **Şema Dosyası:** `server/schema.sql` (`users`, `watchlist`, `watch_progress` tabloları, unique/lookup index'leri ve idempotent backfill adımları). Otomatik migration aracı yoktur; Neon SQL Editor'de manuel çalıştırılır.
- **Bağlantı Havuzu (`server/index.js`):**
  - `max`: `DB_POOL_MAX` (1–10 arası tamsayı) tanımlı değilse Vercel'de `3`, lokalde `5`.
  - `idleTimeoutMillis`: Vercel'de `10000` ms, lokalde `20000` ms.
  - `connectionTimeoutMillis`: `10000` ms.
  - `allowExitOnIdle`: `Boolean(process.env.VERCEL)`.
  - `ssl`: `resolveSslConfig()` — `DB_SSL=false` veya `sslmode=disable` ise kapalı; `DATABASE_URL` / `sslmode=require|verify-ca|verify-full` durumunda `{ rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== 'false' }` (yerel `localhost`/`127.0.0.1`/`::1` varsayılan olarak SSL'siz).

## 4. Derleme, Lint ve Çalıştırma Komutları
### Kök Dizin (Frontend)
- `npm install` / `npm ci` — Bağımlılıkları yükler.
- `npm run dev` — Vite geliştirme sunucusunu başlatır (`http://localhost:5173/Dizimey/`).
- `npm run build` — Üretim paketini `dist/` altına derler.
- `npm run preview` — Derlenen `dist/` çıktısını yerelde önizler.
- `npm run lint` — `eslint . --ext js,jsx --report-unused-disable-directives --max-warnings 0` çalıştırır *(yerel `node_modules` kurulu olmalı; ESLint 8 `.eslintrc.cjs` biçimi kullanılır)*.
- `npm run deploy` — `npm run build && gh-pages -d dist` ile manuel GitHub Pages yayını yapar.

### `server/` Dizini (Yerel Backend)
- `npm start` — `node index.js` (varsayılan port `3001`).
- `npm run dev` — `node --watch index.js` (otomatik yeniden başlatmalı geliştirme modu).

## 5. Konfigürasyon Dosyaları
- `vite.config.js`: `@vitejs/plugin-react`, `base: '/Dizimey/'`, `build.outDir: 'dist'`, `build.assetsDir: 'assets'`.
- `vercel.json`: `version: 2`, `api/index.js` için `@vercel/node` build; `/api/(.*)` ve `/(.*)` rotalarını `/api/index.js`'e yönlendirir.
- `.github/workflows/deploy.yml`: `main` push veya `workflow_dispatch` ile Node 18, `npm ci`, `npm run build` (`VITE_API_BASE_URL` ve `VITE_API_KEY` secrets ile) ve `actions/deploy-pages@v4` çalıştırır.
- `.eslintrc.cjs`: `env: { browser: true, es2020: true }`, `eslint:recommended`, `react/recommended`, `react/jsx-runtime`, `react-hooks/recommended`, `react-refresh`; `server/index.js` başında `/* eslint-env node */` direktifi yer alır.
- `.gitignore`: `node_modules`, `server/node_modules`, `dist`, `dist-ssr`, `.env`, `.env.local`, `.env.production`, `.env.development`, `server/.env`, editör ve log dosyaları hariç tutulur.

## 6. Ortam Değişkenleri (Yalnızca Değişken Adları)

### Frontend (`import.meta.env.*` ve `.github/workflows/deploy.yml`)
| Değişken Adı | Kullanım Yeri | Zorunluluk / Varsayılan |
|---|---|---|
| `VITE_API_KEY` | `src/constants/api.jsx`, `deploy.yml` | Zorunlu (TMDB v3 API anahtarı; yoksa tüm TMDB çağrıları başarısız olur) |
| `VITE_API_BASE_URL` | `src/services/backendApi.jsx`, `deploy.yml` | Opsiyonel; varsayılan `http://localhost:3001/api` |
| `VITE_PLAYER_BASE_URL` | `src/components/player/PlayerModal.jsx` | Opsiyonel; varsayılan `https://player.vidgold.net/embed` |

### Backend (`server/index.js` `process.env.*` ve `server/.env.example`)
| Değişken Adı | Kullanım Yeri | Not |
|---|---|---|
| `DATABASE_URL` | `server/index.js` | Neon PostgreSQL bağlantı URL'si (öncelikli kaynak) |
| `DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_PORT`, `DB_NAME` | `server/index.js` | `DATABASE_URL` yoksa fallback bağlantı parametreleri (`DB_PORT` varsayılan `5432`) |
| `DB_SSL` | `server/index.js` | `'false'` ise TLS/SSL devre dışı bırakılır |
| `DB_SSL_REJECT_UNAUTHORIZED` | `server/index.js` | `'false'` değilse sertifika doğrulaması açık (`true`) |
| `DB_POOL_MAX` | `server/index.js` | Opsiyonel (1–10); varsayılan Vercel'de `3`, lokalde `5` |
| `JWT_SECRET` | `server/index.js` | Üretimde / Vercel'de zorunlu (yoksa başlangıçta hata fırlatır); dev'de uyarı + sabit geliştirme fallback'i |
| `CORS_ORIGIN` | `server/index.js` | İzin verilen frontend origin listesi (virgülle çoklu değer, birebir origin eşleşmesi) |
| `FRONTEND_URL` | `server/index.js` | İzin verilen ek frontend origin (birebir origin eşleşmesi) |
| `PORT` | `server/index.js` | Yerel sunucu portu (varsayılan `3001`) |
| `NODE_ENV` | `server/index.js` | `production` / `development` |
| `VERCEL` | `server/index.js` | Vercel ortam bayrağı (`!process.env.VERCEL` ise `app.listen` çalışır) |

> Canlı GitHub Repository Secrets ve Vercel Environment Variables değerlerinin güncel tanımlanıp tanımlanmadığı koddan görülemez (**Doğrulanmalı**).

## 7. Harici Servisler ve CDN'ler
- **TMDB API v3 (`https://api.themoviedb.org/3/*`):** İstemciden doğrudan `api_key` sorgu parametresiyle çağrılır.
- **TMDB Image CDN (`https://image.tmdb.org/t/p/*`):** `buildTmdbImageUrl` üzerinden `w185`, `w342`, `w500`, `w1280` boyutları (`src/constants/api.jsx`).
- **wsrv.nl Görsel Proxy (`https://wsrv.nl/`):** `MovieCard`, `RecommendCard`, `ProviderContentCard` (`w342`, WebP `q=50`) ve `SearchModal` (`w92`, `48x64` WebP) kart görselleri için üçüncü parti proxy kullanılır (servis sürekliliği/oran sınırları **Doğrulanmalı**).
- **VidGold Embed (`https://player.vidgold.net/embed`):** Film ve dizi oynatma + `PLAYER_EVENT` / `SET_TIME` `postMessage` protokolü (canlı API/parametre uyumluluğu **Doğrulanmalı**).
- **YouTube Embed (`https://www.youtube.com/embed/*`):** Detay sayfası arka plan fragmanı ve kart hover fragman önizlemesi (`enablejsapi=1` + `'https://www.youtube.com'` hedefli `postMessage`).
- **Google Fonts:** `Spline Sans` yazı tipi (`src/index.css`).
