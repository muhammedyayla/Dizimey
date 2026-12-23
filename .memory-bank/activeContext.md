# Active Context — Dizimey

**Son Güncelleme:** 2026-12-24
**Aktif Faz:** Tüm denetim paketleri (**P0 + P1.1 + P1.2 + P2**) ve **VidGold video oynatıcı geçişi** tamamlandı. Canlıya alım (Neon SQL uygulaması + Vercel/GitHub Pages push & doğrulama) için hazır.

## Son Tamamlananlar (VidGold Oynatıcı Geçişi)
- **VidGold Embed & Tema (`src/components/player/PlayerModal.jsx`):** Varsayılan taban URL `https://player.vidgold.net/embed` (`VITE_PLAYER_BASE_URL` ile ezilebilir) olarak güncellendi; film (`/movie/${tmdbId}`) ve dizi (`/tv/${tmdbId}/${season}/${episode}`) yollarına `autoplay=true`, Dizimey tema renkleri (`primarycolor=ea2a33`, `secondarycolor=17171c`, `iconcolor=f7f7f8`) ve yalnızca dizilerde `autonext` + `showNextEpisode=true` eklendi.
- **Iframe & `postMessage` Sertleştirmesi:** `iframe` üzerine `allow="autoplay; fullscreen; picture-in-picture; encrypted-media"`, `allowFullScreen` ve `referrerPolicy="strict-origin-when-cross-origin"` (`sandbox` olmadan) tanımlandı. `getAllowedPlayerOrigins()` yalnızca `https://player.vidgold.net` (ve varsa `VITE_PLAYER_BASE_URL` origin'i) kabul eder; `PLAYER_EVENT` (`play | pause | seeked | timeupdate | ended`) doğrulaması, 20 sn throttle'lı P1.2 senkronizasyonu ve `advanceToNextEpisode()` akışı korundu.
- **`SET_TIME` ile Kaldığı Yerden Devam:** Açılışta snapshot alınan `resumeTime > 5` ise ilk `'play'` veya `'timeupdate'` olayında tek seferlik ref kilidiyle `iframe.contentWindow.postMessage({ type: 'SET_TIME', time: Math.floor(resumeTime) }, targetOrigin)` gönderilir; sarma tamamlanmadan gelen ilk düşük saniyeli `timeupdate` olaylarının kayıtlı konumu ezmesi engellendi.
- **Temizlik & Doğrulama:** Proje genelindeki (`src/`, `README.md`, `AGENTS.md`, `.memory-bank/`) eski Vidking referansları temizlendi; `npm run build` ve `npx eslint` ile doğrulandı.

## Son Tamamlananlar (P2 Paketi)
- **TMDB Görsel Optimizasyonu & URL Temizliği:** `src/constants/api.jsx` içine çift slash (`//`) engelleyen `buildTmdbImageUrl(path, size)` ve `TMDB_IMG_SIZES` (`card: w342`, `poster/still/logo: w500`, `avatar: w185`, `backdrop: w1280`) eklendi; `TopRankCard`, `HeroSwiper`, `Home`, `MovieDetail`, `SeriesDetail` üzerindeki `${API_IMG}/` çift slash ve `/original` kullanımları temizlendi (`movieCard`, `ProviderContentCard`, `RecommendCard`, `WatchProviders` içindeki kullanılmayan `API_IMG` import'ları kaldırıldı).
- **Ölü UI, Kırık Rota & `postMessage` Güvenliği:** `CardTrailerOverlay.jsx` içindeki `postMessage(..., '*')` hedefi `'https://www.youtube.com'` ile sınırlandı; `MobileDrawer.jsx` içindeki kırık `/history` linki çalışan `HOME` ("Ana Sayfa") rotasıyla değiştirildi; `MovieDetail.jsx` içindeki işlevsiz 3 sekme butonu ve `UserMenu.jsx` içindeki no-op Profil/Ayarlar öğeleri temizlendi (`UserMenu` içine çalışan `Listem` geçişi eklendi).
- **Kullanılmayan Dosya & Paket Temizliği:** Sıfır referansı doğrulanan `src/components/movieList/` (`movieList.jsx`, `movieList.css`), `server/test-connection.js` ve kök `package.json` içindeki 6 kullanılmayan paket (`@mui/material`, `@emotion/react`, `@emotion/styled`, `react-loading`, `mssql`, `ngrok` — toplam 135 paket) kaldırıldı.
- **Sunucu Rate-Limit, Hata Middleware & Redux Error State:** `server/index.js` içine `/api/auth/login` ve `/api/auth/signup` için hafif, serverless uyumlu (bellek sınırlı, timersız) rate-limiter (`15 dk / 20 istek`, `429`), temel güvenlik başlıkları, `/api/*` JSON `404` ve malformed JSON/payload hata yakalayıcı eklendi. `genreSlice`, `movieListSlice`, `movieDetailSlice` ve `tvDetailSlice` için `pending`/`rejected` hata durumları tamamlandı; `Home`, `MovieDetail` ve `SeriesDetail` sayfalarına "Tekrar Dene" destekli hata gösterimleri eklendi.

## Sıradaki Adım (Canlıya Alım)
- Neon SQL Editor'de `server/schema.sql` dosyasının çalıştırılması.
- Lokal commit'lerin (`P0` + `P1.1` + `P1.2` + `P2`) kullanıcı onayıyla push edilip Vercel + GitHub Pages ortam değişkenlerinin doğrulanması.
