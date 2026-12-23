# AGENTS.md — Dizimey

Bu dosya, Dizimey reposunda çalışan tüm AI ajanları ve geliştiriciler için zorunlu bağlam, token disiplini ve mimari kuralları tanımlar.

## 1. Zorunlu Token ve Bağlam Disiplini
1. **Görev başlangıcı okuma kuralı:** Her göreve başlamadan önce yalnızca `.memory-bank/activeContext.md` ve görevle doğrudan ilgili **tek bir** `.memory-bank/*.md` dosyasını oku. Diğer memory-bank dosyalarını gerekmedikçe açma.
2. **Hedefli arama ve kısmi okuma:** Tüm repoyu veya `src/` klasörünü baştan sona taramak yerine `rg` (veya hedefli arama) ile ilgili dosya ve sembolü bul; dosyaları tam okumak yerine yalnızca ilgili satır aralığını oku.
3. **Taranmayacak yollar:** `node_modules/`, `server/node_modules/`, `dist/`, `build/`, `coverage/`, `.git/`, `package-lock.json`, `server/package-lock.json`, `project_img/` (binary/media) ve `.env` / `server/.env` içeriklerini asla tarama veya çıktıya basma.
4. **Gizlilik:** Hiçbir belgede, commit mesajında veya yanıtta gizli anahtar, token, parola ya da bağlantı dizesi değeri yazma; yalnızca ortam değişkeni adlarını (`DATABASE_URL`, `JWT_SECRET`, `VITE_API_KEY` vb.) belirt.

## 2. Hangi Görevde Hangi Memory Bank Dosyasını Açmalı?
Her görevde önce `.memory-bank/activeContext.md`, ardından yalnızca aşağıdaki tek eşleşen dosyayı oku:
- **API, Auth, DB, Redux, Player veya Routing mantığı:** `.memory-bank/systemPatterns.md`
- **Kurulum, env anahtarları, Vite/Vercel/GitHub Pages deploy, bağımlılıklar:** `.memory-bank/techContext.md`
- **Kullanıcı akışları, ekran davranışları, UI beklentileri:** `.memory-bank/productContext.md`
- **Proje kapsamı, hedefler ve ana giriş noktaları:** `.memory-bank/projectbrief.md`
- **Tamamlananlar, bilinen eksikler, P0/P1/P2 backlog:** `.memory-bank/progress.md`

## 3. Mimari Sınırlar (Kırılmaması Gereken Varsayımlar)
- **Frontend:** React 18 + Vite 5 + Redux Toolkit + `HashRouter`. `vite.config.js` içindeki `base: '/Dizimey/'` GitHub Pages dağıtımıyla doğrudan bağlantılıdır; kök-göreli sert yönlendirmeler (`window.location.href = '/'`) GitHub Pages'te 404 üretir.
- **Backend:** Express 4 (`server/index.js`), Vercel serverless giriş noktası `api/index.js` + `vercel.json` üzerinden sunulur. `api/index.js` export'unu kaldırma.
- **Veritabanı:** Neon PostgreSQL (`pg.Pool`, parametreli SQL). Repo içinde migration scripti yoktur; tablo şema varsayımları `systemPatterns.md` içinde belgelenmiştir.
- **Medya & Oynatıcı:** TMDB API (`src/constants/api.jsx`), Vidking embed oynatıcı (`src/components/player/PlayerModal.jsx`), YouTube fragman embed'leri.
- **Kimlik Doğrulama:** JWT + `bcryptjs` (`server/index.js`). Google OAuth geçmişte eklenip `e5963c1` commit'inde kaldırılmıştır; yeniden eklenecekse backend, frontend callback (`HashRouter` uyumlu) ve DB şeması birlikte tasarlanmalıdır.

## 4. Görev Sonu Güncelleme Kuralı
- Kod, davranış, route, API sözleşmesi veya DB şeması değiştiren **her görev sonunda** `.memory-bank/activeContext.md` ve `.memory-bank/progress.md` dosyalarını kısa maddelerle (5–10 satır) güncelle.
- Mimari desen veya ortam değişkeni eklendiyse ilgili olarak `.memory-bank/systemPatterns.md` veya `.memory-bank/techContext.md` dosyasını da senkronize et.
- Otomatik test paketi bulunmadığından değişiklikleri küçük, izole tut ve `npm run build` / `npm run lint` ile doğrula.
