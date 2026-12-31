# System Patterns — Dizimey

## 1. Dizin Yapısı
```text
Dizimey/
├── AGENTS.md                        # AI ajanları ve geliştiriciler için zorunlu kurallar
├── .memory-bank/                    # Kalıcı proje hafızası (6 çekirdek belge)
├── .github/workflows/deploy.yml     # GitHub Pages otomatik derleme/yayın akışı
├── api/index.js                     # Vercel serverless giriş noktası (server/index.js export)
├── server/
│   ├── index.js                     # Express API (auth, watchlist, watch-progress, güvenlik)
│   ├── schema.sql                   # İdempotent Neon PostgreSQL tablo ve index şeması
│   ├── package.json                 # Yerel backend bağımlılıkları ve scriptleri
│   ├── .env.example                 # Backend ortam değişkeni şablonu
│   └── README.md                    # (Şu an boş)
├── index.html                       # Vite SPA kabuğu
├── package.json                     # Kök bağımlılıklar (Frontend + Vercel serverless runtime)
├── vite.config.js                   # Vite ayarları (base: '/Dizimey/')
├── vercel.json                      # Vercel build ve yönlendirme ayarları
├── .eslintrc.cjs                    # ESLint 8 yapılandırması
└── src/
    ├── main.jsx                     # ReactDOM root, Redux Provider, HashRouter
    ├── App.jsx / App.css            # Rotalar, oturum başlangıcı ve global modallar
    ├── index.css / css/reset.css    # Tasarım değişkenleri, tipografi ve CSS reset
    ├── constants/                   # api.jsx, path.jsx, playerProgress.jsx
    ├── services/                    # backendApi.jsx (API_BASE_URL, token/user storage, auth header)
    ├── hooks/                       # useTrailerHover.jsx
    ├── redux/
    │   ├── store.jsx                # 9 slice'lı Redux Toolkit store
    │   └── slices/                  # auth, favorites, genre, movieDetail, movieList, player, tvDetail, ui, watchProgress
    ├── Pages/                       # Home, MovieDetail, SeriesDetail, MyList, Search
    └── components/                  # authModal, common/CardTrailerOverlay, footer, genres, heroSwiper,
                                     # Loading, mobileDrawer, mobileFooter, movieCard, navbar, player,
                                     # providerContentCard, recommendCard, searchModal, swiperSection,
                                     # tabs, topRankCard, userMenu, watchProviders
```
> Kök dizinde ayrıca referans/eski dokümanlar (`CLAUDE.md`, `README.md`, `player_modal_fix.md`, `SeriesDetail_ui.md`, `ui_code.md`, `src/component-structure.txt`) ve görseller (`icon.png`, `project_img/`) bulunur.

## 2. Mimari Kararlar
1. **HashRouter + Alt Yol Uyumluluğu:** `src/main.jsx` içinde `HashRouter` ve `vite.config.js` içinde `base: '/Dizimey/'` kullanılır. GitHub Pages'te kök-göreli sert yönlendirmeler (`window.location.href = '/'`) 404 üreteceğinden gezinme ve çıkış işlemleri `react-router-dom` (`navigate(HOME, { replace: true })`) ile yapılır.
2. **Ayrık Statik Frontend + Serverless Backend:** Frontend GitHub Pages'ten sunulur; backend Express uygulaması `api/index.js` üzerinden Vercel Serverless fonksiyonu olarak çalışır (`!process.env.VERCEL` korumasıyla port yalnızca lokalde açılır).
3. **Doğrudan İstemci -> TMDB İletişimi:** TMDB çağrıları backend'den değil doğrudan tarayıcıdan `VITE_API_KEY` ile yapılır (API anahtarı istemci paketinde yer alır).
4. **Global Modal Mimarisi:** `SearchModal`, `AuthModal` ve `PlayerModal` uygulama kökünde (`src/App.jsx`) Redux `ui` ve `player` slice'larına bağlı olarak tek örnek halinde render edilir.
5. **Çift Modlu Kalıcılık (Guest vs Authenticated):**
   - **Misafir:** Watchlist `localStorage['favorite']` üzerinde, izleme ilerlemesi `localStorage['continue_movie_*' | 'continue_episode_*' | 'player-progress-*']` üzerinde tutulur.
   - **Girişli Kullanıcı:** `localStorage` kirletilmeden Redux + `/api/watchlist` ve `/api/watch-progress` (PostgreSQL) üzerinden senkronize edilir. Çıkış yapıldığında (`clearAuthSession`) misafir `localStorage` verileri tekrar Redux'a yüklenir; giriş yapıldığında misafir verileri sunucuya otomatik aktarılmaz.

## 3. Routing Haritası (`src/constants/path.jsx`, `src/App.jsx`)
| Yol | Bileşen | Açıklama |
|---|---|---|
| `/` (`HOME`) | `src/Pages/Home/Home.jsx` | Ana keşif ekranı |
| `/mylist` (`MY_LIST`) | `src/Pages/MyList/MyList.jsx` | Sayfalı izleme listesi |
| `/movie/:id` (`MOVIE_DETAIL`) | `src/Pages/MovieDetail/MovieDetail.jsx` | Film detay sayfası |
| `/tv/:id` (`TV_DETAIL`) | `src/Pages/SeriesDetail/SeriesDetail.jsx` | Dizi detay ve bölüm seçici |
| `/search` (`SEARCH`) | `src/Pages/Search/Search.jsx` | Sayfalı arama (`?q=...&page=...`; UI'dan doğrudan bağlantısı yok) |

- Rota değişiminde `App.jsx` `window.scrollTo(0, 0)` çalıştırır.
- Wildcard `*` / 404 fallback rotası tanımlı değildir.

## 4. Redux Store ve State Yönetimi (`src/redux/store.jsx`)
| Store Anahtarı | Slice Dosyası | State Alanları ve Sorumluluk |
|---|---|---|
| `auth` | `authSlice.jsx` | `user`, `token`, `isAuthenticated`, `status` (`loading` \| `authenticated` \| `guest`). `checkAuthSession` (`GET /api/auth/me`), `setAuthSession`, `clearAuthSession`. 401/403/404'te oturumu siler; geçici ağ/5xx hatalarında mevcut saklı oturumu korur. |
| `genre` | `genreSlice.jsx` | `genres[]`, `status`, `error`. `getGenres` (`tr-TR` TMDB film türleri). |
| `movieList` | `movieListSlice.jsx` | `movieList[]`, `genreMovieList[]`, `topRatedMovies[]`, `topRatedTv[]`, `trending[]`, `status`, `error`. 5 ayrı thunk tekil `tr-TR` istekleri atar; `genreMovieList` `movieList`'ten (TOP 10) ayrı tutulur. *(Not: 5 thunk aynı `status`/`error` alanını paylaşır.)* |
| `movieDetail` | `movieDetailSlice.jsx` | `movieDetail{}`, `status`, `error`. `getMovieById` — `append_to_response=credits,similar,videos,images`; yalnızca eksik Türkçe özet/başlıkta hafif `en-US` fallback atar; `:id` değişiminde `pending` içinde eski state'i temizler. |
| `tvDetail` | `tvDetailSlice.jsx` | `tvDetail{}`, `status`, `error`. `getTvById` (aynı `append_to_response` + seçici EN fallback kalıbı; benzer içeriklere `media_type: 'tv'` ekler). `getTvSeasonEpisodes` thunk'ı tanımlıdır ancak ekstra reducer'ı yoktur ve `SeriesDetail.jsx` tarafından kullanılmaz. |
| `favorite` | `favoritesSlice.jsx` | `movies[]`, `status` (`idle` \| `guest` \| `loading` \| `synced` \| `error`). `fetchWatchlist`, `addToFavorite`, `removeFromFavorite`, `addFavoriteLocal`, `removeFavoriteLocal`. `String(id)` + `media_type` eşleşmesi; girişli kullanıcıda optimistik güncelleme + API hatasında rollback. |
| `watchProgress` | `watchProgressSlice.jsx` | `entries[]`, `status`. `fetchWatchProgress`, `syncWatchProgressToBackend`, `removeWatchProgress`, `upsertWatchProgressLocal`, `removeWatchProgressLocal`. Son izlenme zamanına (`updatedAt`) göre azalan sıralı; silmede optimistik + rollback. |
| `player` | `playerSlice.jsx` | `open`, `mediaType`, `tmdbId`, `title`, `season`, `episode`, `posterPath`, `autoNext`, `episodes[]`. `setPlayerConfig`, `setAutoNext`, `advanceToNextEpisode`, `closePlayer`, `resetPlayer` *(kullanılmıyor)*. |
| `ui` | `uiSlice.jsx` | `isSearchOpen`, `isAuthOpen`, `isMenuOpen`. Aç/kapat reducer'ları (`toggleMenu` kullanılmıyor). |

## 5. Temel Veri Akışları

### A. Uygulama Başlangıcı ve Oturum Senkronizasyonu (`App.jsx`)
1. Uygulama açılışında `checkAuthSession()` tetiklenir.
2. `isAuthenticated && token && authStatus === 'authenticated'` sağlandığında `fetchWatchlist()` ve `fetchWatchProgress()` paralel dispatch edilir.
3. Yeni giriş/kayıtta (`setAuthSession`) `favorite.movies` ve `watchProgress.entries` geçici olarak sıfırlanır (`loading`) ve ardından `App.jsx` efekti sunucu verilerini çeker.

### B. Oynatıcı ve İlerleme Senkronizasyonu (`PlayerModal.jsx`, `playerProgress.jsx`)
- **URL Oluşturucu (`buildPlayerSrc`):**
  - Taban: `VITE_PLAYER_BASE_URL || 'https://player.vidgold.net/embed'` (sondaki `/` temizlenir).
  - Ortak parametreler: `autoplay=true`, `primarycolor=ea2a33`, `secondarycolor=17171c`, `iconcolor=f7f7f8`.
  - Film: `${baseUrl}/movie/${tmdbId}?...`
  - Dizi: `${baseUrl}/tv/${tmdbId}/${season}/${episode}?...&autonext=${autoNext}&showNextEpisode=true` (`showNextEpisode` büyük/küçük harf duyarlıdır).
- **Iframe Güvenliği:** `allow="autoplay; fullscreen; picture-in-picture; encrypted-media"`, `allowFullScreen`, `referrerPolicy="strict-origin-when-cross-origin"` (`sandbox` kullanılmaz).
- **`postMessage` Protokolü:**
  - Yalnızca `getAllowedPlayerOrigins()` (`https://player.vidgold.net` + varsa `VITE_PLAYER_BASE_URL` origin'i) içinden gelen `msg.type === 'PLAYER_EVENT'` mesajları işlenir; geçerli olaylar `play | pause | seeked | timeupdate | ended`.
  - **Kaldığı Yerden Devam (`SET_TIME`):** Modal açılışında `watchProgressEntriesRef` üzerinden tek seferlik `resumeTime` snapshot'ı alınır (böylece ilerleme kayıtları `iframe`'i yeniden yüklemez). `effectiveResumeTime > 5` ise ilk `play` veya `timeupdate` olayında tek seferlik ref kilidiyle `postMessage({ type: 'SET_TIME', time: Math.floor(effectiveResumeTime) }, targetOrigin)` gönderilir; 3000 ms (`RESUME_SEEK_GRACE_MS`) içinde gelen 5 sn altı `timeupdate` olaylarının eski konumu ezmesi engellenir.
- **Kota Korumalı Yazım:**
  - Yerel/Redux güncellemesi en fazla 5 sn'de bir (`LOCAL_PROGRESS_THROTTLE_MS`).
  - Girişli kullanıcıda backend `POST /api/watch-progress` çağrısı normal oynatmada en az 20 sn aralıkla (`BACKEND_PROGRESS_THROTTLE_MS`) ve en az 2 sn zaman farkıyla yapılır; `pause`, `ended`, tam ekrandan çıkış (`fullscreenchange`) ve modal kapanışında (`closePlayer`) anında zorunlu senkronizasyon (delta >= 1 sn) tetiklenir.
- **Otomatik Sonraki Bölüm:** Dizi oynatılırken `autoNext` aktifse ve `ended` veya `progress >= 99.9%` gelirse `autoAdvanceLockRef` ile tek seferlik `onEpisodeEnded()` -> `advanceToNextEpisode()` çağrılır.

### C. Kart Hover Fragmanı (`useTrailerHover.jsx`, `CardTrailerOverlay.jsx`)
- `MovieCard`, `RecommendCard`, `ProviderContentCard` üzerinde 500 ms hover sonrası TMDB `/videos` çağrılır; YouTube `Trailer` (yoksa ilk YouTube videosu) sessiz/döngülü iframe olarak açılır.
- `requestIdRef` ve `isMountedRef` ile hızlı geçiş/unmount yarış durumları engellenir.
- Ses aç/kapat butonu `enablejsapi=1` parametreli iframe'e yalnızca `'https://www.youtube.com'` hedef origin'i ile `postMessage` gönderir.

### D. TMDB Görsel ve Veri Optimizasyonu
- `src/constants/api.jsx` içindeki `buildTmdbImageUrl(path, size)` çift slash'ı önler ve uygun boyutlar (`w185`, `w342`, `w500`, `w1280`) üretir.
- `HeroSwiper` 10 trend içeriğin tüm logolarını toplu çekmek yerine yalnızca aktif + 1 sonraki slide için `fetchedLogoIdsRef` önbelleğiyle lazy yükleme yapar.
- Kart bileşenleri (`MovieCard`, `RecommendCard`, `ProviderContentCard`, `SearchModal`) TMDB posterlerini `wsrv.nl` WebP proxy'si üzerinden geçirir.

## 6. Backend Mimarisi ve REST API Sözleşmesi (`server/index.js`)

### Middleware Zinciri
1. `app.disable('x-powered-by')` ve `app.set('trust proxy', 1)`
2. Güvenlik başlıkları: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`
3. CORS: `CORS_ORIGIN` (virgülle çoklu), `FRONTEND_URL` ve dev modda `http://localhost:5173` / `http://127.0.0.1:5173` için `normalizeOrigin` + `Set` ile birebir origin kontrolü (`credentials: true`; originsiz istekler izinli).
4. `express.json({ limit: '100kb' })`
5. Auth Rate Limiter (`createAuthRateLimiter`): `/api/auth/signup` ve `/api/auth/login` üzerinde `15 dk / 20 istek`, bellek içi `Map` (maks 1000 kayıt, arka plan timer'ı yok, `429` + `Retry-After` / `X-RateLimit-*`).
6. `verifyToken`: Yalnızca `Authorization: Bearer <token>` başlığını okur; `jwt.verify` sonrası `id` ve `sessionId` zorunludur.
7. `enforceOwnUserScope`: `/api/watchlist*` ve `/api/watch-progress*` uçlarında `req.query` veya `req.body` içindeki `user_id`/`userId`/`session_id`/`sessionId` JWT ile uyuşmazsa `403` döner (IDOR koruması).
8. `/api` catch-all JSON `404` ve global hata yakalayıcı (`403` CORS, `400` bozuk JSON, `413` boyut aşımı, `500` genel sunucu hatası).

### REST API Endpoint Envanteri
| Metot & Yol | Koruma | İşlev | Frontend Tüketicisi |
|---|---|---|---|
| `GET /api/health` | Açık | `SELECT 1` DB sağlık kontrolü | Yok |
| `POST /api/auth/signup` | Rate-limit | Kullanıcı oluşturma (`bcryptjs` cost 10, `uuidv4` `session_id`) + 7 günlük JWT | `AuthModal.jsx` |
| `POST /api/auth/login` | Rate-limit | Şifre doğrulama (`NULL` şifre koruması), eksikse `session_id` üretimi + 7 günlük JWT | `AuthModal.jsx` |
| `POST /api/auth/logout` | Açık | Statik JSON başarı yanıtı (stateless) | Yok |
| `GET /api/auth/me` | JWT | `users` profilini (`id` + `session_id`) döner | `authSlice.jsx` |
| `GET /api/watchlist` | JWT + IDOR | `session_id` bazlı `watchlist` (`added_at DESC`) | `favoritesSlice.jsx` |
| `POST /api/watchlist` | JWT + IDOR | İdempotent ekleme (`23505` unique race koruması dahil) | `favoritesSlice.jsx` |
| `DELETE /api/watchlist/:tmdbId/:mediaType` | JWT + IDOR | `session_id`, `tmdb_id`, `media_type` eşleşmesiyle siler | `favoritesSlice.jsx` |
| `GET /api/watch-progress` | JWT + IDOR | `session_id` bazlı `watch_progress` (`last_watched DESC`) | `watchProgressSlice.jsx` |
| `POST /api/watch-progress` | JWT + IDOR | `ON CONFLICT (session_id, tmdb_id, media_type, season_number, episode_number)` upsert | `watchProgressSlice.jsx` |
| `DELETE /api/watch-progress/:tmdbId/:mediaType` | JWT + IDOR | Opsiyonel `?season=&episode=` (filmlerde `-1`) ile siler | `watchProgressSlice.jsx` |

## 7. Veritabanı Şeması (`server/schema.sql`)
- **`users`:** `id` (PK), `username` (unique), `email` (unique), `password` (`TEXT`, eski OAuth kayıtları için nullable), `session_id` (`UUID`, partial unique index), `display_name`, `photo`, `created_at`.
- **`watchlist`:** `id` (PK), `user_id` (FK -> `users.id ON DELETE CASCADE`), `session_id` (`UUID NOT NULL`), `tmdb_id`, `media_type`, `title`, `poster_path`, `vote_average`, `added_at`. Unique index: `(session_id, tmdb_id, media_type)`.
- **`watch_progress`:** `id` (PK), `user_id` (FK -> `users.id ON DELETE CASCADE`), `session_id` (`UUID NOT NULL`), `tmdb_id`, `media_type`, `title`, `poster_path`, `backdrop_path`, `progress_percent`, `"current_time"` *(PostgreSQL ayrılmış anahtar kelimesi olduğu için çift tırnaklı)*, `total_duration`, `season_number` (`DEFAULT -1`), `episode_number` (`DEFAULT -1`), `last_watched`, `updated_at`. Unique index: `(session_id, tmdb_id, media_type, season_number, episode_number)`.
- *Kod gözlemi:* `server/index.js` içindeki `POST /api/watchlist` ve `POST /api/watch-progress` INSERT sorguları `session_id` yazar ancak `user_id` sütununu set etmez (`user_id` nullable'dır; `schema.sql` sadece çalıştırıldığında mevcut satırları backfill eder).

## 8. Kullanılan Tasarım Desenleri (Design Patterns)
- **Centralized State (Redux Toolkit Slices & Async Thunks):** Tüm global veri, kimlik doğrulama ve modal durumları `store.jsx` altında yönetilir.
- **Optimistic UI with Rollback:** `favoritesSlice` (ekle/çıkar) ve `watchProgressSlice` (sil) API cevabını beklemeden arayüzü günceller; hata durumunda eski durumu geri yükler.
- **Dual-Mode Storage Strategy:** `isAuthenticated` durumuna göre `localStorage` veya REST API katmanı şeffaf biçimde seçilir.
- **Lazy Singleton:** `server/index.js` içindeki `connectDB()` tek bir `pg.Pool` örneğini ilk ihtiyaçta oluşturup sıcak serverless container'larda yeniden kullanır.
- **Snapshot & Guard Refs:** `PlayerModal` içinde `watchProgressEntriesRef`, `resumeSeekDoneKeyRef`, `autoAdvanceLockRef` ile `iframe` yeniden yüklenmeleri ve çift tetiklemeler önlenir.
- **Custom Hook Composition:** `useTrailerHover` hover zamanlayıcısını, istek iptalini ve YouTube URL önbelleğini 3 farklı kart bileşeninde yeniden kullanılabilir kılar.
- **Throttle & Debounce:** `SearchModal` (300 ms debounce), `PlayerModal` (5 sn yerel / 20 sn backend sync throttle).

## 9. Tarayıcı Depolama (LocalStorage) Anahtarları
- `token`, `user` — Auth JWT ve kullanıcı profili (`src/services/backendApi.jsx`; çıkışta `sessionStorage.clear()` da çağrılır).
- `favorite` — Yalnızca misafir watchlist JSON dizisi (`favoritesSlice.jsx`).
- `continue_movie_${id}` / `continue_episode_${seriesId}_${season}_${episode}` — Yalnızca misafir izleme ilerlemesi (`playerProgress.jsx`, `watchProgressSlice.jsx`).
- `player-progress-${tmdbId}` — Yalnızca misafir son oynatıcı olayı (`PlayerModal.jsx`).
