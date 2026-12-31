# Project Brief — Dizimey

## 1. Proje Amacı
**Dizimey**, TMDB API v3 verilerini kullanarak film ve dizi keşfi, içerik detayı inceleme, YouTube fragman önizleme, kişiselleştirilmiş izleme listesi (watchlist) ve üçüncü parti **VidGold** embed oynatıcı üzerinden izleme ile kaldığı yerden devam etme (watch progress) deneyimi sunan tam yığın (React/Vite + Express/Vercel + Neon PostgreSQL) web uygulamasıdır.

Uygulama sunucularında hiçbir film, dizi veya medya dosyası barındırılmaz; yalnızca TMDB üst verileri ve harici embed oynatıcı/fragman bağlantıları kullanılır (`README.md`, `src/components/footer/footer.jsx`).

## 2. Çözdüğü Problem
- **Tek noktadan keşif:** Trend içerikler, Top 10, en yüksek puanlı film/diziler, Türkiye (`TR`) bölgesi yayın platformları (Netflix, Amazon Prime Video, Disney Plus, Google Play Movies, HBO), tür filtreleme ve anlık/sayfalı aramayı tek arayüzde birleştirir; Türkçe içerik eksiklerini seçici İngilizce fallback ile kapatır.
- **Kesintisiz izleme takibi:** Üçüncü parti embed oynatıcıda izlenen film ve dizi bölümlerinin konumunu yakalayarak hem giriş yapmamış misafir kullanıcılar için tarayıcıda (`localStorage`) hem de kayıtlı kullanıcılar için hesap bazlı olarak PostgreSQL veritabanında saklar.
- **Düşük maliyetli statik + serverless dağıtım:** Frontend'i GitHub Pages üzerinde statik SPA olarak, kimlik doğrulama ve kalıcı kullanıcı verisi API'sini ise Vercel Serverless + Neon PostgreSQL üzerinde çalıştırır.

## 3. Hedef Kitle
- Kod ve arayüz metinlerinden doğrudan gözlemlenen kullanım profili: Masaüstü ve mobil tarayıcılardan Türkçe ağırlıklı arayüzle film/dizi keşfetmek, izleme listesi tutmak ve üçüncü parti oynatıcı üzerinden izleme ilerlemesini takip etmek isteyen bireysel kullanıcılar.
- Ticari model, bölgesel genişleme veya özel kullanıcı segmenti hedefleri kodda yer almamaktadır (**Doğrulanmalı**).

## 4. Proje Kapsamı ve Sınırlar
### Kapsam İçi (Kodda Mevcut)
- **Keşif & Arama:** `Home` sayfası vitrinleri, `SearchModal` (4 sekmeli anlık arama) ve `/search` sayfalı arama ekranı.
- **Detay & Medya:** `MovieDetail` (`/movie/:id`) ve `SeriesDetail` (`/tv/:id`) sayfaları; arka plan YouTube fragmanı, TMDB logo, oyuncu kadrosu, benzer içerikler, sezon/bölüm listesi ve `episode-picker` yan çekmecesi.
- **Oynatıcı & İlerleme:** Global `PlayerModal` (VidGold embed, `SET_TIME` ile kaldığı yerden devam etme, dizilerde `autoNext`, mobil scroll kilidi ve tam ekran tetikleme).
- **Kullanıcı Hesabı & Senkronizasyon:** JWT + `bcryptjs` tabanlı kayıt/giriş (`POST /api/auth/signup`, `POST /api/auth/login`, `GET /api/auth/me`) ve girişli kullanıcılar için `/api/watchlist` ile `/api/watch-progress` senkronizasyonu.
- **Veritabanı Şeması & CI/CD:** İdempotent `server/schema.sql` (Neon PostgreSQL), GitHub Actions GitHub Pages dağıtımı (`.github/workflows/deploy.yml`) ve Vercel Serverless backend (`vercel.json` + `api/index.js`).

### Kapsam Dışı / Mevcut Sınırlar
- Video barındırma, transcoding veya DRM akışı yapılmaz.
- Otomatik test (unit, integration veya E2E) altyapısı bulunmamaktadır.
- Google OAuth aktif kodda yer almamaktadır (`e5963c1` commit'inde kaldırılmış, `3e51e95` ile kalıntıları temizlenmiştir; yalnızca eski hesaplar için DB sütunları ve `login` null-password koruması bırakılmıştır).
- "Watch Party" özelliği yalnızca `MobileDrawer` içinde devre dışı ("Yakında") etiketiyle yer alır.
- Profil düzenleme, şifre sıfırlama ve sunucu taraflı oturum/token iptali (blacklist) yoktur.

## 5. Dağıtım Topolojisi ve Ana Giriş Noktaları
- **Frontend (GitHub Pages):** `index.html` -> `src/main.jsx` -> `src/App.jsx` (`vite.config.js` `base: '/Dizimey/'`, `HashRouter`).
- **Backend (Vercel Serverless):** `vercel.json` -> `api/index.js` -> `server/index.js`.
- **Yerel Backend:** `server/index.js` (varsayılan port `3001`, `!process.env.VERCEL` koşuluyla dinler).
- **Veritabanı:** Neon PostgreSQL (`DATABASE_URL`, şema tanımı `server/schema.sql`).
- Canlı GitHub Pages ve Vercel uç noktalarının aktif erişim/dağıtım durumu koddan görülemez (**Doğrulanmalı**).
