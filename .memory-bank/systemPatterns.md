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
| `genre` | `src/redux/slices/genreSlice.jsx` | `genres[]` (`getGenres` thunk, `tr-TR`) |
| `movieList` | `src/redux/slices/movieListSlice.jsx` | `movieList[]`, `genreMovieList[]`, `topRatedMovies[]`, `topRatedTv[]`, `trending[]` |
| `movieDetail` | `src/redux/slices/movieDetailSlice.jsx` | `movieDetail{}` (`getMovieById` — `append_to_response=credits,similar,videos,images`, `pending` temizliği) |
| `tvDetail` | `src/redux/slices/tvDetailSlice.jsx` | `tvDetail{}` (`getTvById` — `append_to_response=credits,similar,videos,images`, `pending` temizliği; `getTvSeasonEpisodes`) |
| `favorite` | `src/redux/slices/favoritesSlice.jsx` | `movies[]` (`localStorage['favorite']` `try/catch`, `String(id)` + `media_type` eşleşmesi) |
| `player` | `src/redux/slices/playerSlice.jsx` | `open`, `mediaType`, `tmdbId`, `title`, `season`, `episode`, `posterPath`, `autoNext`, `episodes[]` (`setAutoNext`, `advanceToNextEpisode`) |
| `ui` | `src/redux/slices/uiSlice.jsx` | `isSearchOpen`, `isAuthOpen`, `isMenuOpen` |

**Kritik Kalıplar & Güncel Durum:**
- **TMDB İstek Optimizasyonu:** `movieListSlice` tekil `tr-TR` istekleri kullanır; `movieDetailSlice` ve `tvDetailSlice` `append_to_response=credits,similar,videos,images` ile tek ana çağrıda detay+video+logo alır ve yalnızca Türkçe özet/başlık eksikse hafif `en-US` fallback atar (`Search.jsx` hâlâ çift dil birleştirme kullanır). `HeroSwiper` logoları aktif + 1 sonraki slide için lazy/cache'li çeker.
- **Tür Listesi Ayrımı:** `Genres.jsx` ilk türü seçtiğinde `getMovieListByGenre` yalnızca `genreMovieList` alanını doldurur; `movieList` (`TOP 10` ve Trendler) etkilenmez.
- **Global AutoNext:** `SeriesDetail` bölüm oynatırken sezon bölüm listesini ve `autoNext` tercihini `playerSlice`'a yazar; `PlayerModal` Vidking `ended` / `>= 99.9%` olayında tek-seferlik kilit ile `onEpisodeEnded` -> `advanceToNextEpisode()` tetikler.

## 3. Oynatıcı & İlerleme Kalıbı (`PlayerModal.jsx`, `src/constants/playerProgress.jsx`)
- **Embed URL Oluşturucu (`buildPlayerSrc`):**
  - Taban: `import.meta.env.VITE_PLAYER_BASE_URL || 'https://www.vidking.net/embed'`
  - Film: `${playerBase}/movie/${tmdbId}?color=ea2a33&autoPlay=true[&startTime=...]`
  - Dizi: `${playerBase}/tv/${tmdbId}/${season}/${episode}?color=ea2a33&autoPlay=true&nextEpisode=true&episodeSelector=true[&startTime=...]`
- **Olay Dinleyici:** `window.addEventListener('message', handleMessage)` ile `payload?.type === 'PLAYER_EVENT'` dinlenir; `event.origin` değeri `getAllowedPlayerOrigins()` (Vidking / `VITE_PLAYER_BASE_URL` origin'i) ile doğrulanır. Iframe `referrerPolicy='strict-origin-when-cross-origin'` kullanır (Vidking oynatmayı bozmamak için `sandbox` eklenmez).
- **LocalStorage Anahtarları:**
  - `continue_movie_${id}` / `continue_episode_${seriesId}_${season}_${episode}` (`{ time, duration, title, poster_path, type, id, updatedAt, season?, episode? }`)
  - `player-progress-${tmdbId}` (ham `PLAYER_EVENT.data`)
  - `favorite` (watchlist JSON dizisi)
  - `token` ve `user` (auth JWT ve kullanıcı nesnesi)

## 4. Backend Express & Vercel Serverless (`api/index.js`, `server/index.js`)
- `vercel.json` tüm `/api/(.*)` ve `/(.*)` isteklerini `api/index.js`'e yönlendirir; `api/index.js` doğrudan `../server/index.js` Express `app`'ini export eder.
- **CORS (`server/index.js`):** `CORS_ORIGIN` (virgülle ayrılmış çoklu origin destekli), `FRONTEND_URL` ve dev modda `http://localhost:5173` / `http://127.0.0.1:5173` değerleri `normalizeOrigin` ile `Set` içine alınır ve birebir origin eşleşmesi yapılır (`credentials: true`); reddedilen istekler JSON `403` döner.
- **Auth Middleware (`verifyToken`, `server/index.js`):** Yalnızca `Authorization: Bearer <token>` başlığından `JWT_SECRET` doğrulaması yapar (üretimde `JWT_SECRET` zorunludur); `req.user = { id, username, sessionId }` enjekte eder (7 gün geçerli). `POST /api/auth/login` eski OAuth hesaplarındaki `NULL` şifreler için 401 koruması içerir.

### REST API Endpoint Envanteri (`server/index.js`)
| Metot & Yol | Auth | İşlev | Frontend Kullanımı |
|---|---|---|---|
| `GET /api/health` | Açık | DB `SELECT 1` sağlık kontrolü | Yok |
| `POST /api/auth/signup` | Açık | Yeni kullanıcı (`bcryptjs` cost 10, `uuidv4` `session_id`) + JWT | `AuthModal.jsx:51` |
| `POST /api/auth/login` | Açık | Kullanıcı adı/şifre doğrulama + eksikse `session_id` üretme + JWT | `AuthModal.jsx:39` |
| `POST /api/auth/logout` | Açık | Statik JSON başarı yanıtı | Yok |
| `GET /api/auth/me` | JWT | `users` tablosundan profil getirir (`session_id` ile) | `navbar.jsx:34` |
| `GET /api/watchlist` | JWT | `watchlist` kayıtlarını `added_at DESC` döner | **Kullanılmıyor** |
| `POST /api/watchlist` | JWT | `watchlist` ekler (`tmdb_id`, `media_type`, `title`, `poster_path`, `vote_average`) | **Kullanılmıyor** |
| `DELETE /api/watchlist/:tmdbId/:mediaType` | JWT | `watchlist` kaydı siler | **Kullanılmıyor** |
| `GET /api/watch-progress` | JWT | `watch_progress` kayıtlarını `last_watched DESC` döner | **Kullanılmıyor** |
| `POST /api/watch-progress` | JWT | `ON CONFLICT (session_id, tmdb_id, media_type, season_number, episode_number)` upsert | **Kullanılmıyor** |
| `DELETE /api/watch-progress/:tmdbId/:mediaType` | JWT | Opsiyonel `?season=&episode=` (yoksa `-1`) ile siler | **Kullanılmıyor** |

## 5. Neon PostgreSQL Şema Varsayımları (Koddan Çıkarılan)
Repo içinde SQL migration dosyası yoktur; `server/index.js` sorgularının gerektirdiği tablolar ve kolonlar:
- **`users`:** `id`, `username`, `email`, `password`, `session_id`, `display_name`, `photo`, `created_at`
- **`watchlist`:** `session_id`, `tmdb_id`, `media_type`, `title`, `poster_path`, `vote_average`, `added_at`
- **`watch_progress`:** `session_id`, `tmdb_id`, `media_type`, `title`, `poster_path`, `backdrop_path`, `progress_percent`, `current_time`, `total_duration`, `season_number` (varsayılan `-1`), `episode_number` (varsayılan `-1`), `last_watched`, `updated_at`
  - **Zorunlu Unique Constraint:** `UNIQUE (session_id, tmdb_id, media_type, season_number, episode_number)` (`POST /api/watch-progress` `ON CONFLICT` için şart).
