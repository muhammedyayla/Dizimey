# Active Context — Dizimey

**Son Güncelleme:** 2026-12-23
**Aktif Faz:** P1.1 (Frontend Bug'ları + TMDB Optimizasyonu) tamamlandı; P1.2 (Backend Watchlist/Progress Senkronizasyonu + Neon DB Migration) için kullanıcı onayı bekleniyor.

## Son Tamamlananlar (P1.1 Paketi)
- **Watchlist & Detay Bug'ları:** `favoritesSlice.jsx` içine `try/catch` + `Array.isArray` koruması ve `String(id)` + `media_type` eşleşmesi eklendi (`console.log` temizlendi); `MovieDetail.jsx` ve `SeriesDetail.jsx` detay sayfalarında silme çalışır hale getirildi; `SeriesDetail.jsx` favori eklerken `media_type: 'tv'` ve `name` gönderiyor.
- **TMDB Optimizasyonu & `movieList` Ayrımı:** `movieListSlice.jsx` içine ayrı `genreMovieList[]` eklendi (`Genres` artık `TOP 10` / Trendler listesini ezmiyor), gereksiz paralel `en-US` çift istekleri kaldırıldı; `Home.jsx` / `genres.jsx` mevcut Redux verisi doluyken gereksiz yeniden fetch yapmıyor; `HeroSwiper.jsx` 10 toplu `/images` isteği yerine aktif + 1 sonraki slide için lazy/cache'li logo çekiyor (`include_image_language=en,null`); `movieDetailSlice.jsx` ve `tvDetailSlice.jsx` `append_to_response=credits,similar,videos,images` ile tek ana istekte birleştirildi (Türkçe özet/başlık eksikse hafif `en-US` fallback korunuyor).
- **Stale State, Hover & AutoNext:** `MovieDetail`/`SeriesDetail` `:id` değişiminde `trailerKey`/`logoPath`/`seasonEpisodes` sıfırlıyor ve slice `pending` fazında eski detayı temizliyor; `useTrailerHover.jsx` unmount timer temizliği ve `isHoveredRef`/`requestIdRef` ile race-condition koruması eklendi; `playerSlice.jsx` (`autoNext`, `episodes`, `setAutoNext`, `advanceToNextEpisode`) + `App.jsx` + `PlayerModal.jsx` + `SeriesDetail.jsx` üzerinden `Auto Next` uçtan uca bağlandı.

## Sıradaki Önerilen Görev (P1.2 — Onay Bekliyor)
- **Backend Watchlist & Watch-Progress Senkronizasyonu + Neon DB Migration:**
  - Neon PostgreSQL `users`, `watchlist`, `watch_progress` şema/unique-constraint/index SQL dosyası + serverless pool ayarı.
  - Giriş yapmış kullanıcılar için frontend watchlist ve izleme ilerlemesinin `/api/watchlist` ve `/api/watch-progress` ile senkronize edilmesi.
