# AGENTS.md — Dizimey

Bu dosya, Dizimey reposunda çalışan tüm AI ajanları ve geliştiriciler için zorunlu hafıza yönetimi, bağlam disiplini, doğruluk ve mimari kurallarını tanımlar.

## 1. Zorunlu Memory Bank Okuma ve Güncelleme Kuralı
1. **Görev başlangıcında okuma zorunluluğu:** Her yeni göreve başlamadan önce mutlaka `.memory-bank/activeContext.md` dosyasını ve görevle doğrudan ilgili `.memory-bank/*.md` dosyasını oku. Bağlamı tazelemeden kod değişikliği veya mimari karar alma.
2. **Her kod değişikliğinden sonra güncelleme zorunluluğu:** Kod, davranış, rota, API sözleşmesi, bağımlılık, konfigürasyon veya DB şeması değiştiren **her görev sonunda** `.memory-bank/activeContext.md` ve `.memory-bank/progress.md` dosyalarını mutlaka güncelle.
3. **İlgili kalıcı belgeleri senkronize etme:**
   - Mimari, klasör yapısı, Redux store, API uçları veya DB şeması değiştiyse -> `.memory-bank/systemPatterns.md`
   - Dil, paket, komut, deploy ayarı veya ortam değişkeni eklendi/değiştiyse -> `.memory-bank/techContext.md`
   - Sayfa, modal veya kullanıcı akışı değiştiyse -> `.memory-bank/productContext.md`
   - Proje kapsamı, hedefler veya giriş noktaları değiştiyse -> `.memory-bank/projectbrief.md`
4. **Doğruluk ve uydurmama kuralı:** Kaynak kodlarda veya konfigürasyon dosyalarında kesin olarak görülmeyen hiçbir davranışı, canlı ortam durumunu veya dış servis özelliğini uydurma; doğrulanamayan noktaları açıkça **"Doğrulanmalı"** olarak işaretle.

## 2. Token ve Bağlam Disiplini
1. **Görev odaklı okuma:** Görev başlangıcında önce `.memory-bank/activeContext.md`, ardından yalnızca aşağıdaki eşleşen dosyayı aç; gerekmedikçe tüm `.memory-bank/` klasörünü birden okuma:
   - **API, Auth, DB, Redux, Player, Watch Together veya Routing mantığı:** `.memory-bank/systemPatterns.md`
   - **Kurulum, env anahtarları, Vite/Vercel/GitHub Pages deploy, bağımlılıklar:** `.memory-bank/techContext.md`
   - **Ekranlar, kullanıcı akışları, UI/UX beklentileri:** `.memory-bank/productContext.md`
   - **Proje amacı, kapsamı, hedefler ve ana giriş noktaları:** `.memory-bank/projectbrief.md`
   - **Tamamlananlar, devam eden işler ve sonraki adımlar:** `.memory-bank/progress.md`
2. **Hedefli arama ve kısmi okuma:** Tüm repoyu baştan sona taramak yerine `rg` ile ilgili dosya ve sembolü bul; yalnızca ilgili satır aralığını oku.
3. **Taranmayacak yollar:** `node_modules/`, `server/node_modules/`, `dist/`, `build/`, `coverage/`, `.git/`, `package-lock.json`, `server/package-lock.json`, `project_img/` (binary/media) ve `.env` / `server/.env` içeriklerini asla tarama veya çıktıya basma.
4. **Gizlilik:** Hiçbir belgede, commit mesajında veya yanıtta gizli anahtar, token, parola ya da bağlantı dizesi değeri yazma; yalnızca ortam değişkeni adlarını (`DATABASE_URL`, `JWT_SECRET`, `VITE_API_KEY` vb.) belirt.

## 3. Mimari Sınırlar (Kırılmaması Gereken Varsayımlar)
- **Frontend:** React 18 + Vite 5 + Redux Toolkit (10 slice, `language` dahil) + `HashRouter`. `vite.config.js` içindeki `base: '/Dizimey/'` GitHub Pages dağıtımıyla doğrudan bağlantılıdır; kök-göreli sert yönlendirmeler (`window.location.href = '/'`) GitHub Pages'te 404 üretir — daima `react-router-dom` navigasyonu kullan.
- **Navbar & Afiş Standartları:** Navbar daima top-fixed (`position: fixed; top: 0`) kalmalıdır. Tüm film/dizi kartları 2:3 oranında olmalı ve `tmdbService.jsx` / `originalPoster.jsx` aracılığıyla orijinal dil afişlerini kullanmalıdır (yabancı filmlerde Türkçe afiş gösterilmez).
- **Backend:** Express 4 (`server/index.js`), Vercel serverless giriş noktası `api/index.js` + `vercel.json` üzerinden sunulur. `api/index.js` export'unu kaldırma; `!process.env.VERCEL` port bağlama korumasını bozma; Vercel serverless ortamında kalıcı WebSocket sunucusu açma (Watch Together REST delta-polling + `X-Room-Token` ile çalışır); backend bağımlılıklarını kök `package.json` ile `server/package.json` arasında senkron tut.
- **Veritabanı:** Neon PostgreSQL (`pg.Pool`, parametreli SQL). Otomatik migration runner yoktur; idempotent şema tanımı `server/schema.sql` içindedir (`users`, `watchlist`, `watch_progress`, `watch_rooms`, `watch_room_participants`, `watch_room_messages`) ve Neon SQL Editor üzerinden manuel uygulanır. `watch_progress."current_time"` çift tırnaklı, `session_id` `UUID` uyumlu tutulmalıdır.
- **Medya & Oynatıcı:** TMDB API v3 (`src/constants/api.jsx`), VidGold embed oynatıcı (`PlayerModal.jsx` ve `WatchTogether.jsx`; `PLAYER_EVENT` / `SET_TIME`, origin doğrulaması, `sandbox` eklenmez). **Bağımsız `PlayerModal` çerçevesinin önüne hiçbir görsel/katman yerleştirilmez.**
- **Kimlik Doğrulama & Güvenlik:** JWT (`Authorization: Bearer`, Watch Together için `X-Room-Token`) + `bcryptjs` + `enforceOwnUserScope` IDOR koruması + exact-origin CORS + üretimde zorunlu `JWT_SECRET`. Google OAuth `e5963c1` ile kaldırılmıştır.

## 4. Doğrulama Kuralı
- Projede otomatik test paketi bulunmadığından değişiklikleri küçük ve izole tut.
- Kaynak kod değiştiren her görev sonunda bağımlılıklar kuruluysa `npm run build` ve `npm run lint` çalıştırarak doğrula; çalıştırılamıyorsa durumu açıkça belirt.
