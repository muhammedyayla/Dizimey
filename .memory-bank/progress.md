# Progress — Dizimey

## 1. Tamamlanan Özellikler
- **Keşif ve Listeleme (`Home`):** `HeroSwiper` (lazy/cache'li TMDB logo çekimi), `TopRankCard` (TOP 10), `MovieCard`, `WatchProviders` (TR bölgesi 5 platform, film+dizi karma), `Genres` filtreleme (ayrı `genreMovieList` ile TOP 10'u bozmadan), `Tabs` (En yüksek puanlı Film/Dizi) ve TMDB hata/tekrar dene fallback'i.
- **Arama:** `SearchModal` (300 ms debounce, 4 sekme, akordeon oynat/detay) ve `/search` sayfalı arama sayfası.
- **Detay Sayfaları:** `MovieDetail` (`/movie/:id`) ve `SeriesDetail` (`/tv/:id`) — `append_to_response` optimizasyonu, seçici EN fallback, YouTube arka plan fragmanı, TMDB logo, oyuncu kadrosu, benzer içerikler, sezon/bölüm seçici ve `episode-picker` yan çekmecesi.
- **Oynatıcı (`PlayerModal`):** VidGold embed entegrasyonu (`https://player.vidgold.net/embed`), Dizimey tema renk parametreleri, origin doğrulamalı `PLAYER_EVENT` dinleyicisi, tek seferlik `SET_TIME` kaldığı yerden devam etme (3 sn grace window), dizilerde global `autoNext` bölüm geçişi, mobil scroll kilidi ve tam ekran tetikleme.
- **Kimlik Doğrulama ve Kullanıcı Verisi Senkronizasyonu:** `authSlice`, `AuthModal`, `Navbar`, `UserMenu` (`HashRouter` uyumlu çıkış), çift modlu `favoritesSlice` (misafir `localStorage` / girişli `/api/watchlist`, optimistik + rollback) ve çift modlu `watchProgressSlice` (misafir `localStorage` / girişli `/api/watch-progress`, 20 sn throttle + kritik olay anında zorunlu kayıt).
- **Backend Güvenliği & DB Şeması (`server/index.js`, `server/schema.sql`):** Exact-origin CORS, üretimde zorunlu `JWT_SECRET`, yalnızca `Authorization: Bearer` token doğrulama, `enforceOwnUserScope` IDOR koruması, serverless uyumlu auth rate-limiter, güvenlik başlıkları, global JSON 404/hata yakalayıcı, lazy singleton `pg.Pool` ve idempotent `server/schema.sql` (`"current_time"` tırnaklı sütun + `UUID` `session_id`).
- **CI/CD & Dağıtım:** `.github/workflows/deploy.yml` (GitHub Pages) ve `vercel.json` + `api/index.js` (Vercel Serverless).

## 2. Tamamlanan Kilometre Taşları (Git Geçmişi)
- `49952c8` — Vidcore ikincil oynatıcı kaynağı kaldırıldı.
- `7377fcd` / `641a4af` / `0603b5f` — Player modal mobil responsive iyileştirmeleri ve üst başlık kaldırma.
- `3e51e95` (**P0**) — Auth/CORS/player origin sertleştirme, GitHub Pages uyumlu logout yönlendirmesi, OAuth kalıntı temizliği, `AGENTS.md` ve `.memory-bank/` kurulumu.
- `09ef212` (**P1.1**) — Watchlist eşleşme/hata düzeltmeleri, `genreMovieList` ayrımı, TMDB `append_to_response` + lazy Hero logoları, stale detail state & `useTrailerHover` yarış koruması, global `autoNext`.
- `7f4e80c` (**P1.2**) — Backend watchlist & watch-progress senkronizasyonu, IDOR koruması, serverless `pg.Pool` optimizasyonu ve `server/schema.sql`.
- `38a7717` (**P2**) — `buildTmdbImageUrl` görsel optimizasyonu, `CardTrailerOverlay` YouTube origin sınırlaması, ölü UI/rota ve 6 kullanılmayan npm paketinin temizliği, auth rate-limiter, global JSON hata middleware ve Redux error state + UI fallback.
- `c89908d` — PostgreSQL ayrılmış anahtar kelimesi `"current_time"` tırnaklama ve `session_id` `UUID` şema hizalaması.
- `bc888a9` — Video oynatıcı altyapısının Vidking'den **VidGold** (`https://player.vidgold.net/embed`) ve `SET_TIME` protokolüne tam geçişi.
- `2026-12-31` — Tüm kod tabanı, bağımlılıklar ve konfigürasyonlar baştan sona yeniden analiz edilerek `.memory-bank/` belgeleri ve `AGENTS.md` eksiksiz güncellendi.

## 3. Devam Eden / Canlıya Alım Öncesi Doğrulama İşleri
- [ ] **Neon PostgreSQL şema uygulaması:** `server/schema.sql` dosyasının canlı Neon veritabanında çalıştırıldığının kontrolü (**Doğrulanmalı**).
- [ ] **Ortam değişkenleri & Secrets kontrolü:** Vercel (`DATABASE_URL`, `JWT_SECRET`, `CORS_ORIGIN`, `FRONTEND_URL`, `NODE_ENV`) ve GitHub Actions (`VITE_API_KEY`, `VITE_API_BASE_URL`) doğrulaması (**Doğrulanmalı**).
- [ ] **Canlı duman testi:** GitHub Pages + Vercel API üzerinde auth, watchlist, watch-progress ve VidGold oynatma/resume doğrulaması (**Doğrulanmalı**).

## 4. Bir Sonraki Mantıklı Adımlar (Öncelik Sırasıyla)

### Kısa Vadeli (Hızlı Hata Düzeltmeleri & Veri Bütünlüğü)
1. **`server/index.js` `user_id` kaydı:** `POST /api/watchlist` ve `POST /api/watch-progress` INSERT sorgularına `req.user.id` ekleyerek `users(id)` foreign key bütünlüğünü canlı kayıtlarda sağlamak.
2. **`SearchModal.jsx` düzeltmeleri:** `multi` sekmesinde `media_type === 'person'` sonuçlarını filtrelemek, ardışık aramalarda stale yanıt koruması (`AbortController` / istek ID'si) eklemek, kullanılmayan `useDispatch`'i kaldırmak ve `key`'i `${mediaType}-${itemId}` yapmak.
3. **`MyList.jsx` temizliği:** Satır 13/19/25 `console.log` çıktılarını kaldırmak, boş liste / öğe silme sonrası `itemOffset` sıfırlama ve `NaN` sayfalama korumasını eklemek.
4. **Favicon düzeltmesi:** `icon.png` dosyasını `public/icon.png` konumuna taşıyıp `index.html` MIME tipini `image/png` yapmak.

### Orta Vadeli (UX & Oynatıcı İyileştirmeleri)
5. **`PlayerModal` mobil yatay (landscape) düzeni:** `playerModal.css` medya sorgularını modern yatay telefon genişliklerini (`orientation: landscape` + `max-height`) kapsayacak şekilde düzeltmek ve gerçek cihazda doğrulamak.
6. **`SeriesDetail` oynatma UX'i:** Hero "Oynat" butonunun varsa kullanıcının en son izlediği sezon/bölümden devam etmesini sağlamak; işlevsiz `genre-chip` butonlarını ya kaldırmak ya da filtrelemeye bağlamak.
7. **Dil birliği & navigasyon:** Arayüzdeki karışık TR/EN başlıkları tek dil standardına çekmek; 404 (`*`) fallback rotası eklemek ve `/search` sayfası ile `SearchModal` ("Tüm sonuçları gör") arasında bağlantı kurmak.
8. **Misafir -> Üye veri birleştirme:** Giriş/kayıt sonrası varsa yerel `localStorage` watchlist/ilerleme kayıtlarını hesaba aktarma akışı sunmak.

### Uzun Vadeli (Kalite, Temizlik & Test)
9. **Ölü kod & doküman temizliği:** Kullanılmayan export'ları (`getTvSeasonEpisodes`, `clearContinueEntry`, `resetPlayer`, `toggleMenu`, `API_IMG`, `API_PROVIDER_IMG`) temizlemek, `wsrv.nl` yardımcısını tek modülde toplamak, eski `CLAUDE.md` / `src/component-structure.txt` / `README.md` görsel yollarını senkronize etmek veya arşivlemek.
10. **Otomatik test & CI lint kapısı:** Backend uçları için Supertest/Vitest ve kritik frontend slice/yardımcıları için birim testleri eklemek; `.github/workflows/deploy.yml` akışına `npm run lint` adımı eklemek.
11. **Backend sertleştirme:** `POST /api/auth/signup` için e-posta/kullanıcı adı format doğrulaması eklemek, `GET /api/health` hata mesajını ham detay yerine genel mesajla sınırlandırmak ve trafik arttığında dağıtık (Redis/DB tabanlı) rate-limiter değerlendirmek.
