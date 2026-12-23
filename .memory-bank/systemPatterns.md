# System Patterns — Dizimey

## 1. Frontend Mimarisi
- **Router:** `src/main.jsx` içinde `HashRouter` (`react-router-dom` v6) kullanılır; GitHub Pages alt yolu (`base: '/Dizimey/'`) ile uyumludur.
- **Rotalar (`src/constants/path.jsx` & `src/App.jsx`):**
  - `/` -> `Home` (`src/Pages/Home/Home.jsx`)
  - `/mylist` -> `MyList` (`src/Pages/MyList/MyList.jsx`)
  - `/movie/:id` -> `MovieDetail` (`src/Pages/MovieDetail/MovieDetail.jsx`)
  - `/tv/:id` -> `SeriesDetail` (`src/Pages/SeriesDetail/SeriesDetail.jsx`)
  - `/search` -> `Search` (`src/Pages/Search/Search.jsx`)
  - *Eksik/Ölü rota:* `MobileDrawer.jsx:33` -> `/history` (route tanımlı değil).
- **Global Modallar (`src/App.jsx`):** `SearchModal`, `AuthModal`, `PlayerModal` uygulama kökünde Redux state'ine bağlı olarak render edilir.

## 2. Redux Store ve State Şekli (`src/redux/store.jsx`)
| Store Anahtarı | Slice Dosyası | Sorumluluk / State Alanları |
|---|---|---|
| `auth` | `src/redux/slices/authSlice.jsx` | `user`, `token`, `isAuthenticated`, `status` (`checkAuthSession`, `setAuthSession`, `clearAuthSession`) |
| `genre` | `src/redux/slices/genreSlice.jsx` | `genres[]` (`getGenres` thunk, `tr-TR`) |
| `movieList` | `src/redux/slices/movieListSlice.jsx` | `movieList[]`, `genreMovieList[]`, `topRatedMovies[]`, `topRatedTv[]`, `trending[]` |
| `movieDetail` | `src/redux/slices/movieDetailSlice.jsx` | `movieDetail{}` (`getMovieById` — `append_to_response=credits,similar,videos,images`, `pending` temizliği) |
| `tvDetail` | `src/redux/slices/tvDetailSlice.jsx` | `tvDetail{}` (`getTvById` — `append_to_response=credits,similar,videos,images`, `pending` temizliği; `getTvSeasonEpisodes`) |
| `favorite` | `src/redux/slices/favoritesSlice.jsx` | `movies[]`, `status` (misafirde `localStorage['favorite']`, girişli kullanıcıda optimistik Redux + `/api/watchlist` senkronizasyonu; çıkışta bellek sıfırlanır) |
| `watchProgress` | `src/redux/slices/watchProgressSlice.jsx` | `entries[]`, `status` (misafirde `localStorage['continue_*']`, girişli kullanıcıda `/api/watch-progress` senkronizasyonu; çıkışta bellek sıfırlanır) |
| `player` | `src/redux/slices/playerSlice.jsx` | `open`, `mediaType`, `tmdbId`, `title`, `season`, `episode`, `posterPath`, `autoNext`, `episodes[]` (`setAutoNext`, `advanceToNextEpisode`) |
| `ui` | `src/redux/slices/uiSlice.jsx` | `isSearchOpen`, `isAuthOpen`, `isMenuOpen` |

**Kritik Kalıplar & Güncel Durum:**
- **TMDB İstek Optimizasyonu:** `movieListSlice` tekil `tr-TR` istekleri kullanır; `movieDetailSlice` ve `tvDetailSlice` `append_to_response=credits,similar,videos,images` ile tek ana çağrıda detay+video+logo alır ve yalnızca Türkçe özet/başlık eksikse hafif `en-US` fallback atar (`Search.jsx` hâlâ çift dil birleştirme kullanır). `HeroSwiper` logoları aktif + 1 sonraki slide için lazy/cache'li çeker.
- **Tür Listesi Ayrımı:** `Genres.jsx` ilk türü seçtiğinde `getMovieListByGenre` yalnızca `genreMovieList` alanını doldurur; `movieList` (`TOP 10` ve Trendler) etkilenmez.
- **Global AutoNext:** `SeriesDetail` bölüm oynatırken sezon bölüm listesini ve `autoNext` tercihini `playerSlice`'a yazar; `PlayerModal` VidGold `ended` / `>= 99.9%` olayında tek-seferlik kilit ile `onEpisodeEnded` -> `advanceToNextEpisode()` tetikler.

## 3. Oynatıcı & İlerleme Kalıbı (`PlayerModal.jsx`, `src/constants/playerProgress.jsx`)
- **Embed URL Oluşturucu (`buildPlayerSrc`):**
  - Taban: `import.meta.env.VITE_PLAYER_BASE_URL || 'https://player.vidgold.net/embed'` (sondaki `/` temizlenir)
  - Film: `${baseUrl}/movie/${tmdbId}?autoplay=true&primarycolor=ea2a33&secondarycolor=17171c&iconcolor=f7f7f8`
  - Dizi: `${baseUrl}/tv/${tmdbId}/${season}/${episode}?autoplay=true&primarycolor=ea2a33&secondarycolor=17171c&iconcolor=f7f7f8&autonext=${autoNext}&showNextEpisode=true` (`showNextEpisode` büyük/küçük harf duyarlıdır)
- **Iframe Özellikleri:** `allow="autoplay; fullscreen; picture-in-picture; encrypted-media"`, `allowFullScreen` ve `referrerPolicy="strict-origin-when-cross-origin"` kullanılır (VidGold oynatmayı bozmamak için `sandbox` eklenmez).
- **Olay Dinleyici & `SET_TIME` Kaldığı Yerden Devam:**
  - `window.addEventListener('message', handleMessage)` ile `msg?.type === 'PLAYER_EVENT'` dinlenir; `event.origin` değeri `getAllowedPlayerOrigins()` (`https://player.vidgold.net` ve varsa `VITE_PLAYER_BASE_URL` origin'i) ile doğrulanır.
  - `msg.data` içinden `{ event, currentTime, duration, tmdbId, mediaType, season, episode }` okunur (`event`: `'play' | 'pause' | 'seeked' | 'timeupdate' | 'ended'`).
  - Açılışta snapshot alınan `resumeTime > 5` ise ilk `'play'` veya `'timeupdate'` olayında tek seferlik ref kilidiyle `iframe.contentWindow.postMessage({ type: 'SET_TIME', time: Math.floor(resumeTime) }, targetOrigin)` gönderilir; URL query parametresi kullanılmaz ve sarma tamamlanmadan gelen ilk düşük saniyeli `timeupdate` olaylarının mevcut ilerlemeyi ezmesi önlenir.
- **İlerleme Senkronizasyonu & Kota Koruması (`PlayerModal.jsx`, `watchProgressSlice.jsx`):**
  - Misafir kullanıcılar `localStorage` (`continue_movie_${id}`, `continue_episode_${seriesId}_${season}_${episode}`, `player-progress-${tmdbId}`) üzerinden çalışır; yerel/Redux güncellemesi playback sırasında 5 sn throttle ile yapılır.
  - Giriş yapmış kullanıcılar `localStorage`'ı kirletmeden Redux belleğini günceller ve `/api/watch-progress` ucuna **en az 20 sn throttle** ile + `pause`, `ended`, tam ekrandan çıkış ve oynatıcı kapanışı anlarında (aynı saniye tekrarını engelleyerek) yazar.
  - `resumeTime` açılış anında `watchProgressEntriesRef` üzerinden bir kez snapshot alınır; böylece ilerleme güncellemeleri `iframe` yeniden yüklemesine yol açmaz.
- **LocalStorage Anahtarları:**
  - `continue_movie_${id}` / `continue_episode_${seriesId}_${season}_${episode}` (yalnızca misafir oturumu için)
  - `player-progress-${tmdbId}` (yalnızca misafir oturumu için)
  - `favorite` (yalnızca misafir watchlist JSON dizisi)
  - `token` ve `user` (auth JWT ve kullanıcı nesnesi; `src/services/backendApi.jsx`)

## 4. Backend Express & Vercel Serverless (`api/index.js`, `server/index.js`)
- `vercel.json` tüm `/api/(.*)` ve `/(.*)` isteklerini `api/index.js`'e yönlendirir; `api/index.js` doğrudan `../server/index.js` Express `app`'ini export eder.
- **CORS (`server/index.js`):** `CORS_ORIGIN` (virgülle ayrılmış çoklu origin destekli), `FRONTEND_URL` ve dev modda `http://localhost:5173` / `http://127.0.0.1:5173` değerleri `normalizeOrigin` ile `Set` içine alınır ve birebir origin eşleşmesi yapılır (`credentials: true`); reddedilen istekler JSON `403` döner.
- **Serverless DB Pool (`server/index.js`):** Lazy singleton `pg.Pool` (`max: 3` Vercel / `5` lokal, `idleTimeoutMillis: 10000/20000`, `connectionTimeoutMillis: 10000`, `allowExitOnIdle: true` Vercel'de, `pool.on('error')` dinleyicisi ve `resolveSslConfig` ile Neon uyumlu TLS sertifika doğrulaması).
- **Auth & IDOR Middleware (`verifyToken`, `enforceOwnUserScope`, `server/index.js`):** Yalnızca `Authorization: Bearer <token>` başlığından `JWT_SECRET` doğrulaması yapar (`id` + `sessionId` zorunlu); `enforceOwnUserScope` tüm `/api/watchlist*` ve `/api/watch-progress*` uçlarında body/query ile gelen yabancı `user_id`/`session_id` girişimlerini `403` ile reddeder. `POST /api/auth/login` eski OAuth hesaplarındaki `NULL` şifreler için 401 koruması içerir.

### REST API Endpoint Envanteri (`server/index.js`)
| Metot & Yol | Auth | İşlev | Frontend Kullanımı |
|---|---|---|---|
| `GET /api/health` | Açık | DB `SELECT 1` sağlık kontrolü | Yok |
| `POST /api/auth/signup` | Açık | Yeni kullanıcı (`bcryptjs` cost 10, `uuidv4` `session_id`) + JWT | `AuthModal.jsx` |
| `POST /api/auth/login` | Açık | Kullanıcı adı/şifre doğrulama + eksikse `session_id` üretme + JWT | `AuthModal.jsx` |
| `POST /api/auth/logout` | Açık | Statik JSON başarı yanıtı | Yok |
| `GET /api/auth/me` | JWT | `users` tablosundan profil getirir (`id` + `session_id` ile) | `authSlice.jsx` (`App.jsx`) |
| `GET /api/watchlist` | JWT + IDOR | `watchlist` kayıtlarını `added_at DESC` döner | `favoritesSlice.jsx` (`App.jsx`) |
| `POST /api/watchlist` | JWT + IDOR | İdempotent `watchlist` ekleme (`tmdb_id`, `media_type`, `title`, `poster_path`, `vote_average`) | `favoritesSlice.jsx` |
| `DELETE /api/watchlist/:tmdbId/:mediaType` | JWT + IDOR | `watchlist` kaydı siler | `favoritesSlice.jsx` |
| `GET /api/watch-progress` | JWT + IDOR | `watch_progress` kayıtlarını `last_watched DESC` döner | `watchProgressSlice.jsx` (`App.jsx`) |
| `POST /api/watch-progress` | JWT + IDOR | `ON CONFLICT (session_id, tmdb_id, media_type, season_number, episode_number)` upsert | `PlayerModal.jsx` -> `watchProgressSlice.jsx` |
| `DELETE /api/watch-progress/:tmdbId/:mediaType` | JWT + IDOR | Opsiyonel `?season=&episode=` (yoksa `-1`) ile siler | `Home.jsx` -> `watchProgressSlice.jsx` |

## 5. Neon PostgreSQL Şeması (`server/schema.sql`)
İdempotent şema ve index migration dosyası `server/schema.sql` içinde tutulur (canlı veritabanında Neon SQL Editor üzerinden manuel uygulanır):
- **`users`:** `id`, `username`, `email`, `password`, `session_id`, `display_name`, `photo`, `created_at` (`idx_users_username`, `idx_users_email`, `idx_users_session_id` unique index'leri).
- **`watchlist`:** `id`, `user_id` (FK `users.id`), `session_id`, `tmdb_id`, `media_type`, `title`, `poster_path`, `vote_average`, `added_at` (`idx_watchlist_session_item` unique, `idx_watchlist_session_added`, `idx_watchlist_user_id`).
- **`watch_progress`:** `id`, `user_id` (FK `users.id`), `session_id`, `tmdb_id`, `media_type`, `title`, `poster_path`, `backdrop_path`, `progress_percent`, `current_time`, `total_duration`, `season_number` (varsayılan `-1`), `episode_number` (varsayılan `-1`), `last_watched`, `updated_at` (`idx_watch_progress_session_item` unique — `ON CONFLICT` için zorunlu, `idx_watch_progress_session_last_watched`, `idx_watch_progress_user_id`).
