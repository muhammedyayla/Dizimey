# Active Context — Dizimey

**Son Güncelleme:** 2026-12-24
**Aktif Faz:** P1.2 (Backend Watchlist & Watch-Progress Senkronizasyonu + Neon DB Migration/Index & Serverless Pool) tamamlandı; Neon SQL Editor'de `server/schema.sql` manuel çalıştırılacak ve P2 (Temizlik, Görsel Performans, Ölü Kod) için kullanıcı onayı bekleniyor.

## Son Tamamlananlar (P1.2 Paketi)
- **Neon DB Şema & Serverless Pool:** `server/schema.sql` idempotent migration dosyası oluşturuldu (`users`, `watchlist`, `watch_progress`, `ON CONFLICT` için unique index'ler, `user_id`/`session_id`/`username`/`email` index'leri ve canlı veriyi koruyan deduplikasyon/backfill). `server/index.js` içindeki `pg.Pool` Vercel serverless + Neon için optimize edildi (`max: 3` Vercel / `5` lokal, `idleTimeoutMillis: 10000/20000`, `allowExitOnIdle`, `pool.on('error')` ve güvenli TLS doğrulamalı SSL ayarı).
- **Backend IDOR & Doğrulama:** `verifyToken` JWT'deki `id` + `sessionId` alanlarını zorunlu kılar; `enforceOwnUserScope` middleware'i `/api/watchlist*` ve `/api/watch-progress*` uçlarında body/query ile gelen yabancı `user_id`/`session_id` girişimlerini `403` ile engeller; `tmdb_id`, `media_type`, `season_number`, `episode_number` ve sayısal ilerleme alanları doğrulandı (`POST /api/watchlist` idempotent hale getirildi).
- **Frontend Auth, Watchlist & Watch-Progress Senkronizasyonu:** `src/services/backendApi.jsx`, `authSlice.jsx` ve `watchProgressSlice.jsx` eklendi; `favoritesSlice.jsx` misafir (`localStorage`) + giriş yapmış kullanıcı (optimistik Redux + backend API) çift moduna geçirildi. Girişte/açılışta backend'den çekim yapılır, çıkışta oturum belleği temizlenip misafir verisi izole kalır.
- **Kota Korumalı Oynatıcı İlerleme Senkronizasyonu:** `PlayerModal.jsx` Vidking `PLAYER_EVENT` olaylarını backend `/api/watch-progress` ucuna en az **20 sn throttle** ile ve yalnızca `pause`, `ended`, tam ekrandan çıkış ve oynatıcı kapanışında (aynı saniye tekrarını engelleyerek) gönderir; `resumeTime` snapshot'ı sayesinde ilerleme güncellemesi iframe'i yeniden yüklemez.

## Sıradaki Önerilen Görev (P2 — Onay Bekliyor)
- **Temizlik, Görsel Performans & Sunucu Sertleştirme:**
  - Çift slash (`${API_IMG}/${path}`) ve `original` yerine boyutlu TMDB görselleri (`w500`/`w780`/`w1280`).
  - Ölü `/history` rotası, no-op `UserMenu`/`MovieDetail` butonları, konsol logları ve kullanılmayan paket/dosyaların temizlenmesi.
  - Sunucuda rate-limiting ve `helmet` güvenlik başlıkları.
