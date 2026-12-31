# System Patterns — Dizimey

## 1. Dizin Yapısı
```text
Dizimey/
├── AGENTS.md                        # AI ajanları ve geliştiriciler için zorunlu kurallar
├── .memory-bank/                    # Kalıcı proje hafızası (6 belge)
├── .github/workflows/deploy.yml     # GitHub Pages CI/CD
├── public/icon.png                  # Üretim derlemesine kopyalanan favicon
├── api/index.js                     # Vercel serverless giriş noktası (server/index.js export)
├── server/
│   ├── index.js                     # Express API (auth, watchlist, watch-progress, watch-together rooms)
│   ├── schema.sql                   # İdempotent Neon PostgreSQL şeması (6 tablo + indexler)
│   ├── package.json                 # Yerel backend bağımlılıkları
│   └── .env.example                 # Ortam değişkeni şablonu
└── src/
    ├── main.jsx                     # ReactDOM root, Redux Provider, HashRouter
    ├── App.jsx / App.css            # Rotalar, DragDropProvider, global modallar, dock & toast
    ├── index.css / css/reset.css    # Sinema obsidian tasarım sistemi, animasyonlar ve reset
    ├── i18n/translations.jsx        # 7 dilli tam çeviri sözlüğü (TR, EN, ES, FR, DE, RU, AR)
    ├── context/                     # DragDropContext.jsx, dragDropStore.jsx
    ├── constants/                   # api.jsx, path.jsx, playerProgress.jsx
    ├── services/                    # backendApi.jsx, originalPoster.jsx, tmdbService.jsx, watchTogetherApi.jsx
    ├── hooks/                       # useTrailerHover.jsx, useTranslation.jsx, useOriginalPoster.jsx
    ├── redux/
    │   ├── store.jsx                # 10 slice'lı Redux Toolkit store
    │   └── slices/                  # auth, language, genre, movieList, movieDetail, tvDetail,
    │                                # favorites, watchProgress, player, ui
    ├── Pages/                       # Home, Genre (GenrePage), WatchTogether, MovieDetail,
    │                                # SeriesDetail, MyList, Search, NotFound
    └── components/                  # navbar, heroSwiper, genreSliderRow, swiperSection, movieCard,
                                     # topRankCard, recommendCard, providerContentCard, watchProviders,
                                     # tabs, dragDock, rouletteModal, toast, searchModal, authModal,
                                     # player (PlayerModal), userMenu, mobileDrawer, mobileFooter,
                                     # footer, common/CardTrailerOverlay, Loading
```

## 2. Mimari Kararlar
1. **HashRouter + Alt Yol Uyumluluğu:** `HashRouter` + `vite.config.js` `base: '/Dizimey/'`. Tüm yönlendirmeler `react-router-dom` üzerinden yapılır.
2. **Top-Fixed Glassmorphic Navbar:** `navbar.css` `position: fixed; top: 0; left: 0; right: 0; z-index: 1000;` ile tüm sayfalarda üstte asılı kalır; alt kenarında canlı scroll ilerleme çizgisi bulunur.
3. **Orijinal Dil Afiş Garantisi (`tmdbService.jsx` + `originalPoster.jsx` + `useOriginalPoster.jsx`):**
   - **Liste katmanı:** Seçili UI dili `en-US` değilse TMDB liste uçlarına seçili dil + `en-US` paralel çağrısı atılır; içeriğin `original_language` değeri UI diliyle eşleşiyorsa yerel afiş, aksi hâlde `en-US` afişi seçilir (böylece yabancı filmlerde asla Türkçe afiş gösterilmez).
   - **Yerel orijinal afiş çözümleyici:** `original_language` değeri hem UI dilinden hem `'en'` dilinden farklı olan (ör. Korece `ko`, Japonca `ja`, Fransızca `fr`) kartlar görünür alana yaklaştığında (`IntersectionObserver`), `originalPoster.jsx` eşzamanlılık sınırlı (maks 4 istek) + `sessionStorage`/bellek önbellekli `/images` çağrısıyla gerçek ana dil afişine yükseltilir.
   - **Detay katmanı:** `movieDetailSlice` ve `tvDetailSlice` `append_to_response=credits,similar,videos,images` içine 13 sinema dili + `null` dahil ederek tek çağrıda `pickOriginalPosterFromImages` ile orijinal afişi seçer.
4. **Engelsiz Bağımsız Oynatıcı (`PlayerModal.jsx`):** Bireysel oynatma modalı VidGold `<iframe>` önüne hiçbir katman/engel koymaz; `sandbox` eklenmez; `PLAYER_EVENT` + `SET_TIME` + 20 sn throttle'lı backend senkronizasyonu korunur.
5. **Serverless Uyumlu Watch Together Senkronizasyonu:** Vercel Serverless WebSocket desteklemediğinden `watch_rooms` + `watch_room_participants` + `watch_room_messages` PostgreSQL tabloları üzerinden `1.8 sn` delta-polling (`afterMessageId` + anket listesi) + `X-Room-Token` JWT koruması kullanılır. Backend/DB erişilemezse istemci otomatik olarak `BroadcastChannel('dizimey_watch_together_v1')` + `localStorage` tabanlı yerel çoklu-sekme moduna geçer.
6. **Watch Together Duraklatma & Drift Garantisi:** Host oynatıcıdan (`PLAYER_EVENT`) veya oynatıcının altındaki Host Kontrol Çubuğundan duraklattığında misafirlere `PAUSE` postMessage gönderilir ve misafir sahnesi duraklatma süresince temiz bir "Oda Sahibi Duraklattı" ekranına geçer (böylece çapraz-domain iframe `PAUSE` komutunu yoksaysa bile ses/görüntü herkes için gerçekten durur; host devam ettirdiğinde `SET_TIME` ile tam saniyeden açılır). Oynatma sırasında 4 sn üzeri kaymalarda otomatik `SET_TIME` düzeltmesi uygulanır.

## 3. Routing Haritası (`src/constants/path.jsx`, `src/App.jsx`)
| Yol | Bileşen | Açıklama |
|---|---|---|
| `/` (`HOME`) | `Home` | Uzun, her tür için ayrı 20 filmlik slider içeren ana sayfa |
| `/genre/:genreId` (`GENRE_DETAIL`) | `GenrePage` | Tür arşivi (sıralama, yıl filtresi, tür seçici, sayfalama) |
| `/watch-together` (`WATCH_TOGETHER`) | `WatchTogether` | Lobi merkezi (oluştur, şifrele, kodla katıl, aktif lobiler) |
| `/watch-together/:roomCode` (`WATCH_TOGETHER_ROOM`) | `WatchTogether` | Canlı sinema odası (solda engelsiz VidGold, sağda sohbet/sıra/kişiler) |
| `/mylist` (`MY_LIST`) | `MyList` | Sürükle-bırak sıralamalı izleme listesi |
| `/movie/:id` (`MOVIE_DETAIL`) | `MovieDetail` | Film detayı |
| `/tv/:id` (`TV_DETAIL`) | `SeriesDetail` | Dizi detayı ve bölüm seçici |
| `/search` (`SEARCH`) | `Search` | Sayfalı çoklu arama |
| `*` | `NotFound` | 404 yedek sayfası |

## 4. Redux Store (`src/redux/store.jsx` — 10 Slice)
| Anahtar | Slice Dosyası | Sorumluluk |
|---|---|---|
| `auth` | `authSlice.jsx` | `user`, `token`, `isAuthenticated`, `status` (`checkAuthSession`, `setAuthSession`, `clearAuthSession`) |
| `language` | `languageSlice.jsx` | `code` (`tr\|en\|es\|fr\|de\|ru\|ar`), `localStorage['dizimey_lang']` ve `<html lang>` senkronu |
| `genre` | `genreSlice.jsx` | `genres[]`, `loadedLang`, `status`, `error` (`getGenres` dile duyarlı) |
| `movieList` | `movieListSlice.jsx` | `movieList[]`, `genreMovieList[]`, `moviesByGenre{ [genreId]: { items, lang, status, error } }`, `topRatedMovies[]`, `topRatedTv[]`, `trending[]`, `loadedLang` |
| `movieDetail` | `movieDetailSlice.jsx` | `movieDetail{}`, `status`, `error` (dile duyarlı + orijinal afiş seçimi) |
| `tvDetail` | `tvDetailSlice.jsx` | `tvDetail{}`, `status`, `error` (dile duyarlı + orijinal afiş seçimi) |
| `favorite` | `favoritesSlice.jsx` | `movies[]`, `status` + `reorderFavorites` (`localStorage['dizimey_watchlist_order']` ile kalıcı sıralama) |
| `watchProgress` | `watchProgressSlice.jsx` | `entries[]`, `status` (misafir `localStorage`, girişli `/api/watch-progress`) |
| `player` | `playerSlice.jsx` | `open`, `mediaType`, `tmdbId`, `title`, `season`, `episode`, `posterPath`, `autoNext`, `episodes[]` |
| `ui` | `uiSlice.jsx` | `isSearchOpen`, `isAuthOpen`, `isMenuOpen`, `isRouletteOpen`, `toasts[]` |

## 5. Backend REST API Envanteri (`server/index.js`)
CORS izinli başlıkları: `Content-Type`, `Authorization`, `X-Room-Token`.
| Metot & Yol | Koruma | İşlev |
|---|---|---|
| `GET /api/health` | Açık | DB `SELECT 1` sağlık kontrolü |
| `POST /api/auth/signup` / `login` | `authRateLimiter` | Kayıt (`bcryptjs` cost 10) / giriş + 7 günlük JWT |
| `POST /api/auth/logout` | Açık | Stateless JSON başarı |
| `GET /api/auth/me` | JWT | Kullanıcı profili |
| `GET/POST/DELETE /api/watchlist` | JWT + IDOR | `user_id` + `session_id` ile watchlist CRUD |
| `GET/POST/DELETE /api/watch-progress` | JWT + IDOR | `user_id` + `session_id` ile izleme ilerlemesi upsert/CRUD |
| `GET /api/rooms` | Açık | Son 6 saatte güncel, herkese açık aktif Watch Together lobileri |
| `POST /api/rooms` | `roomWriteRateLimiter` + `optionalAuth` | Opsiyonel `bcryptjs` şifreli lobi oluşturma + 24 saatlik `roomToken` |
| `POST /api/rooms/:code/join` | `roomWriteRateLimiter` + `optionalAuth` | Şifre doğrulamalı katılım + `roomToken` |
| `GET /api/rooms/:code/state` | `X-Room-Token` (şifreli/özelde zorunlu) | Oda durumu, aktif katılımcılar (45 sn), delta mesajlar (`afterMessageId`), son 8 anket, `serverNow` |
| `PATCH /api/rooms/:code/playback` | Host `X-Room-Token` | Oynat/duraklat/süre, içerik/bölüm değişimi ve sürükle-bırak `queue_json` güncellemesi |
| `POST /api/rooms/:code/messages` | Üye `X-Room-Token` | `chat`, `reaction`, `poll` veya `poll_vote` gönderimi |
| `POST /api/rooms/:code/leave` | Üye `X-Room-Token` | Odadan çıkış |
| `DELETE /api/rooms/:code` | Host `X-Room-Token` | Lobiyi pasifleştirme |

## 6. Veritabanı Şeması (`server/schema.sql`)
- **`users`**, **`watchlist`**, **`watch_progress`** (quoted `"current_time"`, `session_id UUID`, `user_id` FK).
- **`watch_rooms`:** `code` (unique), `name`, `host_user_id`, `host_session_id`, `host_username`, `password_hash`, `is_private`, `tmdb_id`, `media_type`, `title`, `poster_path`, `backdrop_path`, `original_language`, `season_number`, `episode_number`, `playback_state`, `playback_time`, `playback_updated_at`, `queue_json` (`JSONB`), `is_active`.
- **`watch_room_participants`:** `room_id` (FK CASCADE), `participant_key`, `username`, `avatar_color`, `is_host`, `last_seen`, `joined_at` (unique `(room_id, participant_key)`).
- **`watch_room_messages`:** `room_id` (FK CASCADE), `sender_key`, `sender_name`, `avatar_color`, `message_type` (`chat|system|reaction|poll`), `content`, `meta_json` (`JSONB`), `created_at`.

## 7. Kullanılan Tasarım Desenleri
- **Centralized Redux Toolkit + Language-Aware Caching:** `moviesByGenre` ve `loadedLang` dil değişiminde veriyi temiz biçimde yeniler.
- **IntersectionObserver Lazy Loading + Concurrency Queue:** Uzun ana sayfadaki tüm tür slider'ları ve yabancı orijinal afiş çözümlemeleri görünür alana yaklaştıkça yüklenir.
- **Global Drag-and-Drop Context + Floating Action Dock:** `dragDropStore.jsx` + `DragDropProvider` + `DragActionDock` ile site genelinde herhangi bir kart sürüklenip Watchlist'e veya Watch Together'a bırakılabilir; ayrıca `MyList`, `Home` Watchlist ve Watch Together Queue içinde sürükle-bırak sıralama çalışır.
- **Cloud-First with Local BroadcastChannel Fallback:** `watchTogetherApi.jsx` sunucu/DB erişilemezse otomatik çoklu-sekme yerel senkronizasyona düşer.
- **Optimistic UI with Rollback:** `favoritesSlice` ve `watchProgressSlice` API hatasında durumu geri alır.
