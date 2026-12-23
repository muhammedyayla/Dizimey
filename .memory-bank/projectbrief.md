# Project Brief — Dizimey

## Proje Özeti
**Dizimey**, TMDB API verileriyle film ve dizi keşfi, detay inceleme, fragman önizleme, izleme listesi (watchlist) ve üçüncü parti **VidGold** embed oynatıcı üzerinden izleme/kaldığı yerden devam etme özellikleri sunan tam yığın (React/Vite + Express/Vercel + Neon PostgreSQL) web uygulamasıdır. Sunucuda hiçbir video dosyası barındırılmaz.

## Ana Hedefler
- **Keşif & Arama:** Trendler, Top 10, en yüksek puanlı film/diziler, TR bölgesi yayın platformları (Netflix, Prime Video, Disney+, Google Play Movies, HBO), tür filtreleme ve anlık çoklu arama (modal + sayfa).
- **Detay & Medya:** Film (`MovieDetail`) ve dizi (`SeriesDetail`) sayfalarında YouTube arka plan fragmanı, TMDB logo, oyuncu kadrosu, benzer içerikler, sezon/bölüm seçici.
- **Oynatıcı & İlerleme:** Global `PlayerModal` üzerinden VidGold embed oynatma, mobil tam ekran/scroll kilidi ve `SET_TIME` tabanlı kaldığı yerden devam etme.
- **Kullanıcı & Kalıcılık:** JWT tabanlı kayıt/giriş (`server/index.js` + Neon PostgreSQL); uzun vadede watchlist ve watch-progress verilerinin kullanıcı hesabıyla senkronize edilmesi.

## Dağıtım Topolojisi
- **Frontend:** GitHub Pages (`.github/workflows/deploy.yml` -> `vite build` -> `dist/`, `base: '/Dizimey/'`).
- **Backend API:** Vercel Serverless (`vercel.json` -> `api/index.js` -> `server/index.js`).
- **Veritabanı:** Neon PostgreSQL (`DATABASE_URL`).

## Ana Giriş Noktaları
- `index.html` -> `src/main.jsx` -> `src/App.jsx` (Frontend)
- `api/index.js` -> `server/index.js` (Vercel Serverless API)
- `server/index.js` (Yerel Express sunucusu, varsayılan port `3001`)

## Kapsam Dışı / Mevcut Sınırlar
- Video barındırma veya DRM akışı yapılmaz (yalnızca embed).
- Otomatik test (unit/integration/E2E) altyapısı yoktur.
- Google OAuth aktif kodda yer almamaktadır (`e5963c1` ile kaldırıldı, P0 paketiyle kalan dosya/config artıkları temizlendi).
