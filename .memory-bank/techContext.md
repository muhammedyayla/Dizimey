# Tech Context — Dizimey

## 1. Teknoloji Yığını ve Sürümler

### Kök `package.json` (Frontend + Vercel Serverless Runtime)
- **Runtime / Module:** Node.js 18 (CI), ESM (`"type": "module"`)
- **Frontend:** `react@^18.2.0`, `react-dom@^18.2.0`, `vite@^5.2.0`, `@vitejs/plugin-react@^4.2.1`
- **Routing & State:** `react-router-dom@^6.23.0` (`HashRouter`), `@reduxjs/toolkit@^2.2.3`, `react-redux@^9.1.2`
- **HTTP & UI:** `axios@^1.6.8`, `swiper@^12.0.3`, `react-icons@^5.5.0`, `react-paginate@^8.2.0`
- **Backend (Vercel build için kökte tekrarlı):** `express@^4.21.2`, `pg@^8.11.3`, `bcryptjs@^2.4.3`, `jsonwebtoken@^9.0.2`, `cors@^2.8.5`, `dotenv@^16.6.1`, `uuid@^13.0.0`
- **Dev / Deploy:** `eslint@^8.57.0`, `gh-pages@^6.3.0`
- **Kullanılmayan / Eski Bağımlılıklar (`src/` veya `server/index.js` içinde referansı yok):** `@mui/material`, `@emotion/react`, `@emotion/styled`, `react-loading`, `mssql` (yalnızca eski `server/test-connection.js`), `ngrok`.

### `server/package.json` (Yerel Backend)
- `"type": "module"`, bağımlılıklar: `express@^4.21.2`, `pg@^8.11.3`, `bcryptjs@^2.4.3`, `jsonwebtoken@^9.0.2`, `cors@^2.8.5`, `dotenv@^16.6.1`, `uuid@^13.0.0`.

## 2. Komutlar
- **Kök (Frontend):**
  - `npm run dev` — Vite geliştirme sunucusu (`http://localhost:5173/Dizimey/`)
  - `npm run build` — `dist/` üretim derlemesi
  - `npm run preview` — Derleme önizlemesi
  - `npm run lint` — `eslint . --ext js,jsx --report-unused-disable-directives --max-warnings 0`
  - `npm run deploy` — `gh-pages -d dist`
- **Backend (`server/`):**
  - `npm start` — `node index.js`
  - `npm run dev` — `node --watch index.js`

## 3. Derleme ve Dağıtım Konfigürasyonu
- **Vite (`vite.config.js`):** `base: '/Dizimey/'`, `build.outDir: 'dist'`, `build.assetsDir: 'assets'`.
- **GitHub Actions (`.github/workflows/deploy.yml`):** `main` push veya `workflow_dispatch` ile Node 18, `npm ci`, `npm run build` ve `actions/deploy-pages@v4` çalıştırır.
- **Vercel (`vercel.json`):** `@vercel/node` ile `api/index.js` derlenir; `/api/(.*)` ve `/(.*)` rotaları `api/index.js`'e gider.
- **ESLint (`.eslintrc.cjs`):** `env: browser, es2020`; React 18.2 + hooks + react-refresh kuralları (`server/` ve `api/` için ayrı Node lint ortamı tanımlı değil).

## 4. Ortam Değişkeni Anahtarları (Yalnızca Değişken Adları)

### Frontend (`import.meta.env.*` & GitHub Actions Secrets)
| Değişken Adı | Kullanım Yeri | Zorunluluk / Varsayılan |
|---|---|---|
| `VITE_API_KEY` | `src/constants/api.jsx:16` (TMDB v3 API anahtarı), `deploy.yml:40` | Zorunlu (yoksa tüm TMDB istekleri başarısız olur) |
| `VITE_API_BASE_URL` | `AuthModal.jsx:6`, `navbar.jsx:16`, `deploy.yml:39` | Varsayılan: `http://localhost:3001/api` |
| `VITE_PLAYER_BASE_URL` | `PlayerModal.jsx:11` | Opsiyonel; varsayılan: `https://player.vidgold.net/embed` |

### Backend (`server/index.js` `process.env.*`)
| Değişken Adı | Kullanım Yeri | Not |
|---|---|---|
| `DATABASE_URL` | `server/index.js:47,52` | Neon PostgreSQL bağlantı URL'si (SSL tetikler) |
| `DB_USER`, `DB_PASSWORD`, `DB_HOST`, `DB_PORT`, `DB_NAME` | `server/index.js:48` | `DATABASE_URL` yoksa fallback |
| `JWT_SECRET` | `server/index.js` | Üretim/Vercel'de zorunlu (yoksa başlangıçta hata fırlatır); dev'de uyarı + sabit geliştirme fallback'i |
| `CORS_ORIGIN` | `server/index.js` | İzin verilen frontend origin (virgülle çoklu değer destekler, birebir eşleşir) |
| `FRONTEND_URL` | `server/index.js` | İzin verilen ikinci frontend origin (birebir eşleşir) |
| `PORT` | `server/index.js` | Yerel port (varsayılan `3001`) |
| `NODE_ENV` | `server/index.js` | `production` / `development` |
| `VERCEL` | `server/index.js` | Vercel çalışma ortamı bayrağı (`!process.env.VERCEL` ise `app.listen`) |

### Yerel Env Notu
- `server/.env.example` içindeki eski Google OAuth ve `SESSION_SECRET` anahtarları P0 temizliğinde kaldırıldı.
- *Yerel not:* Kök `.env` dosyasında şu an yalnızca `DATABASE_URL` ve `JWT_SECRET` tanımlı; yerel frontend geliştirme için `VITE_API_KEY` ve `VITE_API_BASE_URL` gereklidir. `.env` ve `server/.env` `.gitignore` ile korunuyor (git'te izlenmiyor).

## 5. Dış Servisler
- **TMDB API v3 (`https://api.themoviedb.org/3/*`):** İstemciden doğrudan `api_key` sorgu parametresiyle çağrılır (`src/constants/api.jsx`, `Search.jsx`, `SearchModal.jsx`).
- **TMDB Görselleri & Proxy:** `https://image.tmdb.org/t/p/original` (`API_IMG`) ve kart küçük resimleri için üçüncü parti `https://wsrv.nl/` WebP proxy (`MovieCard`, `RecommendCard`, `ProviderContentCard`, `SearchModal`).
- **VidGold Embed:** `https://player.vidgold.net/embed/{movie|tv}/...` (`PlayerModal.jsx`, `SET_TIME` / `PLAYER_EVENT` `postMessage` protokolü).
- **YouTube Embed:** `https://www.youtube.com/embed/{key}` (`MovieDetail`, `SeriesDetail`, `useTrailerHover` / `CardTrailerOverlay`).
- **Neon PostgreSQL:** `pg.Pool` (`max: 10`, `idleTimeoutMillis: 30000`, `connectionTimeoutMillis: 30000`, `ssl: { rejectUnauthorized: false }`).
