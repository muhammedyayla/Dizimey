# Active Context — Dizimey

**Son Güncelleme:** 2026-12-31
**Aktif Faz:** Büyük UI/UX Yenileme, 7 Dilli Çoklu Dil Altyapısı, Orijinal Dil Afiş Motoru, Tür Bazlı Uzun Ana Sayfa + Tür Arşiv Sayfası (`/genre/:genreId`), Küresel Sürükle-Bırak, "Ne İzlesem?" Sinema Ruleti ve **Watch Together** (şifreli/açık lobi + senkron oynatma + sağ panel canlı sohbet/anket/kuyruk) geliştirildi; `eslint` (`0` hata/uyarı), `node --check server/index.js` ve `npm run build` ile doğrulandı.

## 1. Bu Oturumda Tamamlananlar
- **Modern Sinema Tasarım Sistemi & Top-Fixed Navbar:** `src/index.css` ve `navbar.css` yenilendi; navbar `position: fixed; top: 0` ile tüm sayfalarda sabitlendi, alt scroll ilerleme çizgisi, `Ctrl+K` arama kısayolu, "Ne İzlesem?" rulet butonu, Watch Together canlı bağlantısı ve 7 dilli açılır dil menüsü eklendi.
- **7 Dilli Tam i18n (`src/i18n/translations.jsx`, `languageSlice.jsx`, `useTranslation.jsx`):** `TR`, `EN`, `ES`, `FR`, `DE`, `RU`, `AR` (Arapça metin bloklarında güvenli RTL hizalamasıyla) tüm sayfa ve modallara uygulandı; dil değişiminde TMDB verileri yeni dilde otomatik yenilenir.
- **Orijinal Dil Afiş Motoru (`tmdbService.jsx`, `originalPoster.jsx`, `useOriginalPoster.jsx`):** Yabancı filmlerin Türkçe afişle görünmesi engellendi; `en-US` birleştirme + görünür alan (`IntersectionObserver`) bazlı önbellekli `/images` çözümlemesi ve 2:3 oran düzeltmeleri (`MovieCard`, `TopRankCard`, `RecommendCard`, `ProviderContentCard`) uygulandı.
- **Uzun Tür-Bazlı Ana Sayfa & `/genre/:genreId` Sayfası:** `Home.jsx` tüm TMDB film türleri için 20'şer filmlik lazy-loaded `GenreSliderRow` ve 21. "Daha Fazla Göster" kartıyla genişletildi; `GenrePage.jsx` sıralama, yıl filtresi, tür değiştirici ve sayfalama ile eklendi.
- **Sürükle-Bırak & Sürpriz Özellikler:** `DragActionDock` (herhangi bir kartı Watchlist'e veya Watch Together'a bırakma), `MyList` + `Home` Watchlist sürükle-bırak sıralama, Watch Together kuyruk sıralama, `RouletteModal` ("Ne İzlesem?") ve `ToastContainer` eklendi.
- **Watch Together (Tam Yığın):** `server/schema.sql` içine 3 yeni idempotent tablo (`watch_rooms`, `watch_room_participants`, `watch_room_messages`), `server/index.js` içine 8 yeni REST ucu (`/api/rooms*`, opsiyonel `bcryptjs` şifre, `X-Room-Token` JWT koruması) ve `WatchTogether.jsx` içine lobi merkezi + engelsiz VidGold oynatıcı + sağda canlı sohbet/tepki/anket/kuyruk/katılımcı paneli + çevrimdışı çoklu-sekme `BroadcastChannel` fallback eklendi.
- **Önceki Teknik Borç Düzeltmeleri:** `MyList.jsx` `console.log` ve sayfalama kenar durumu, `SearchModal.jsx` `person` filtresi & yarış durumu & `/search` bağlantısı, `SeriesDetail.jsx` akıllı devam etme + tıklanabilir tür çipleri, `server/index.js` `user_id` yazımı, `public/icon.png` favicon ve `*` 404 sayfası çözüldü.
- **Bağımsız `PlayerModal` Koruması:** `src/components/player/PlayerModal.jsx` engelsiz ve dokunulmadan bırakıldı.

## 2. Doğrulanan & Canlıda Kontrol Edilecek Maddeler
- **Neon PostgreSQL Şeması (`neondb`):** `server/schema.sql` dosyası 2026-12-31 tarihinde canlı `neondb` veritabanına doğrudan uygulandı; 6 tablo (`users`, `watchlist`, `watch_progress`, `watch_rooms`, `watch_room_participants`, `watch_room_messages`) ve tüm index'ler oluşturuldu. Watch Together uçları (oda oluşturma, şifre doğrulama `401`/`200`, misafir yetki engeli `403`, host pause/queue senkronizasyonu, canlı sohbet + anket + oylama + `/state` polling) canlı `neondb` üzerinde 9/9 doğrulandı ve geçici test kaydı temizlendi. *(Not: Aynı Neon kümesindeki `dambul` veritabanına dokunulmamıştır.)*
- **GitHub Pages Yayını:** Commit `361eb22` için GitHub Actions `Deploy to GitHub Pages` iş akışı `success` ile tamamlandı.
- **Canlı Vercel Ortam Değişkenleri:** Vercel projesindeki `DATABASE_URL` değerinin `/neondb` veritabanına işaret ettiği ve `JWT_SECRET`, `CORS_ORIGIN`, `FRONTEND_URL` değerlerinin güncel olduğu (**Doğrulanmalı**).
- **VidGold `PAUSE`/`PLAY` `postMessage` Desteği:** Watch Together misafirlerinde duraklatma senkronizasyonu `PAUSE` mesajına ek olarak garantili duraklatma kapısı ile sağlanır; VidGold'un `PAUSE`/`PLAY` komutlarına verdiği canlı yanıt **Doğrulanmalı**.
- **Mobil Yatay (`landscape`) `PlayerModal`:** Gerçek mobil cihazda yatay tutuş davranışı **Doğrulanmalı**.

## 3. Kalan Bilinen Teknik Borçlar
- Otomatik test paketi (unit/integration/E2E) henüz yoktur.
- `vite build` tek ana JS chunk (`~580 kB`) üretiyor; `React.lazy` ile sayfa bazlı code-splitting yapılabilir.
- `src/components/genres/` (`genres.jsx`, `genres.css`) artık `Home.jsx` tarafından kullanılmıyor (temizlenebilir).
- Kök dizindeki eski dokümanlar (`CLAUDE.md`, `ui_code.md`, `SeriesDetail_ui.md`, `src/component-structure.txt`, `README.md` görsel yolları) yeni mimariyle senkronize değildir.
- Misafir -> girişli kullanıcı veri birleştirme (merge), profil düzenleme ve dağıtık rate-limiter (Redis/DB) henüz eklenmemiştir.
