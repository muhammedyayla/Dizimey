# Active Context — Dizimey

**Son Güncelleme:** 2026-12-23
**Aktif Faz:** P0 Güvenlik & Auth Sertleştirme Paketi tamamlandı; P1 için kullanıcı onayı bekleniyor.

## Son Tamamlananlar (P0 Paketi)
- `server/index.js`: CORS birebir (`Set` + `normalizeOrigin`) origin eşleşmesine geçirildi; üretimde `JWT_SECRET` zorunlu (fail-fast) yapıldı; `req.query.token` kaldırılarak yalnızca `Authorization: Bearer` kabul edildi; eski OAuth hesapları için `user.password` null koruması (401) eklendi; CORS/sunucu hata yakalayıcı eklendi; `app.listen` yalnızca `!process.env.VERCEL` altında çalışacak şekilde düzeltildi.
- Google OAuth kalıntıları temizlendi: `OAUTH_FIX_GUIDE.md` ve boş `src/Pages/AuthCallback/` silindi, `server/.env.example` içindeki eski OAuth/`SESSION_SECRET` satırları kaldırıldı.
- `UserMenu.jsx` & `navbar.jsx`: Çıkışta `window.location.href = '/'` ve çift `reload` kaldırıldı; `HashRouter` uyumlu `navigate(HOME, { replace: true })` ile GitHub Pages `/Dizimey/` 404 hatası giderildi.
- `PlayerModal.jsx`: `postMessage` olayları için Vidking origin doğrulaması (`getAllowedPlayerOrigins`) eklendi; oynatmayı bozmayan `referrerPolicy='strict-origin-when-cross-origin'` uygulandı (`sandbox` eklenmedi).

## Kalan Açık Öncelikli Bulgular (P1 / P2)
- **[P1-1] Watchlist Silme Bug'ı & Backend Senkron Kopukluğu (`favoritesSlice.jsx`, `MovieDetail.jsx`, `SeriesDetail.jsx`):** `movie.id !== action.payload.id` tip uyuşmazlığı, `SeriesDetail` favorisinde eksik `media_type: 'tv'`, `JSON.parse` `try/catch` eksikliği ve `/api/watchlist` + `/api/watch-progress` endpoint'lerinin frontend'de kullanılmaması.
- **[P1-2] Aşırı TMDB İstekleri & `movieList` Ezilmesi (`Home.jsx`, `genres.jsx`, `movieListSlice.jsx`, `HeroSwiper.jsx`):** İlk yüklemede ~24 TMDB çağrısı ve otomatik tür seçiminin `TOP 10` / Trendler listesini ezmesi.
- **[P1-3] Neon DB Migration/Index & Detay Stale State:** Repo içinde SQL şema/index dosyası yok; `MovieDetail`/`SeriesDetail` `:id` değişiminde `trailerKey`/`logoPath` sıfırlanmıyor; `useTrailerHover` unmount/race düzeltmesi.

## Sıradaki Önerilen Görev (Onay Bekliyor)
- **P1 Fonksiyonel & Performans Paketi** (kullanıcı onayı olmadan başlatılmayacak).
