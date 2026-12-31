# Active Context — Dizimey

**Son Güncelleme:** 2026-12-31
**Aktif Dal & Son Kod Commit'i:** `main` (`bc888a9` — `feat(player): migrate video player from Vidking to VidGold`)
**Genel Durum:** P0, P1.1, P1.2, P2 denetim/geliştirme paketleri, DB `"current_time"` / `UUID` düzeltmesi (`c89908d`) ve VidGold oynatıcı geçişi (`bc888a9`) tamamlanıp `origin/main` üzerine alınmıştır. Bu oturumda tüm repo baştan sona incelenerek `.memory-bank/` belgeleri ve `AGENTS.md` güncel kod durumuna tam olarak senkronize edilmiştir.

## 1. Canlı Ortamda Doğrulanması Gereken Maddeler (Doğrulanmalı)
- **Neon PostgreSQL Şeması:** `server/schema.sql` dosyasının canlı Neon veritabanında (özellikle `"current_time"` sütun adı, `session_id UUID` tipi ve `idx_watch_progress_session_item` unique index'i dahil) uygulanıp uygulanmadığı (**Doğrulanmalı**).
- **Ortam Değişkenleri & Secrets:** GitHub Actions Secrets (`VITE_API_KEY`, `VITE_API_BASE_URL`) ve Vercel Environment Variables (`DATABASE_URL`, `JWT_SECRET`, `CORS_ORIGIN`, `FRONTEND_URL`, `NODE_ENV`) değerlerinin güncel ve eksiksiz olduğu (**Doğrulanmalı**).
- **Canlı Uçtan Uca Doğrulama:** GitHub Pages + Vercel API üzerinde kayıt/giriş, watchlist ekleme/çıkarma, VidGold oynatma, `SET_TIME` kaldığı yerden devam ve `/api/watch-progress` kaydının canlı ortamda sorunsuz çalıştığı (**Doğrulanmalı**).
- **Mobil Yatay (Landscape) Oynatıcı:** Commit `641a4af`'te belirtilen yatay ekran sorunu (`playerModal.css` yalnızca `@media (max-width: 768px) and (orientation: landscape)` kapsıyor; modern telefonlarda yatay genişlik >768px olduğundan masaüstü kurallarına düşebilir) gerçek cihazda (**Doğrulanmalı**).

## 2. Eksik / Yarım Kalmış Özellikler
- **Otomatik Test Altyapısı:** Projede unit, integration veya E2E test bulunmuyor.
- **Watch Party:** `MobileDrawer.jsx` içinde "Yakında" etiketiyle devre dışı (`is-disabled`).
- **Misafir -> Hesap Veri Birleştirme:** Giriş öncesi `localStorage`'daki watchlist ve continue-watching verileri giriş/kayıt sonrası PostgreSQL hesabına aktarılmıyor.
- **Tam Sayfa Arama & 404 Rotası:** `/search` (`Search.jsx`) rotası mevcut ancak UI içinden linklenmiyor; tanımsız hash yolları için `*` / 404 sayfası yok.
- **Hesap Yönetimi:** Profil düzenleme, şifre değiştirme/sıfırlama ve sunucu taraflı token iptali (logout blacklist) yok.

## 3. Bilinen Teknik Borçlar (Koddan Doğrulanmış)
> Kaynak kodda (`src/`, `server/`, `api/`) açık `TODO`, `FIXME`, `HACK` veya `XXX` yorumu bulunmamaktadır. Aşağıdaki teknik borçlar doğrudan kod incelemesiyle tespit edilmiştir:

### Frontend
1. **`MyList.jsx` debug logları & sayfalama kenar durumu:** Satır 13, 19 ve 25'te 3 adet `console.log` kalmış; `movies.length === 0` durumunda `(event.selected * itemsPerPage) % movies.length` ifadesi `NaN` üretebilir; son sayfadaki öğeler silindiğinde `itemOffset` sıfırlanmıyor; liste anahtarı `key={movie.id + index}` medya tipini içermiyor.
2. **`SearchModal.jsx` hata/yarış kenar durumları:** `multi` sekmesinde TMDB `media_type === 'person'` sonuçları filtrelenmiyor (hatalı `/movie/:id` linki üretebilir); ardışık aramalarda/sekme geçişinde eski isteği iptal eden `AbortController` veya istek sayacı yok; satır 88'de kullanılmayan `const dispatch = useDispatch()` var; `key={itemId}` medya tipini içermiyor.
3. **`SeriesDetail.jsx` tutarsızlıkları:** Hero "Oynat" butonu her zaman `(1, 1)` açıyor; tür butonları (`genre-chip`) işlevsiz; sezon bölümlerini `tvDetailSlice.jsx` içindeki `getTvSeasonEpisodes` thunk'ı yerine doğrudan `axios` ile çekiyor.
4. **Paylaşılan Redux hata durumu:** `movieListSlice.jsx` içindeki 5 farklı thunk tek bir `status`/`error` alanını paylaşıyor; eşzamanlı isteklerden biri başarısız olup diğeri başarıya ulaşırsa hata durumu ezilebilir.
5. **Sekme kapanışında ilerleme kaybı riski:** `PlayerModal.jsx` modal kapanışında (`closePlayer`), `pause`, `ended` ve `fullscreenchange` olaylarında senkronizasyon zorluyor; ancak tarayıcı sekmesi doğrudan kapatıldığında (`beforeunload`/`pagehide`/`sendBeacon`) son 20 sn içindeki ilerleme sunucuya ulaşmayabilir.
6. **Kullanılmayan export'lar ve kopya kod:**
   - Referansı olmayan export'lar: `getTvSeasonEpisodes` (`tvDetailSlice.jsx`), `clearContinueEntry` (`playerProgress.jsx`), `resetPlayer` (`playerSlice.jsx`), `toggleMenu` (`uiSlice.jsx`), `API_IMG` ve `API_PROVIDER_IMG` (`src/constants/api.jsx`).
   - `wsrv.nl` görsel proxy yardımcısı `movieCard.jsx`, `RecommendCard.jsx`, `ProviderContentCard.jsx` içinde 3 kez tekrarlanmış; bu 3 kart `useTrailerHover(id, media_type, poster_path)` çağrısında kullanılmayan 3. argüman geçiyor.
   - `Search.jsx` her aramada paralel TR + EN olmak üzere 2 TMDB isteği atıyor.
7. **Favicon & Erişilebilirlik:** `index.html` içindeki `<link rel="icon" type="image/svg+xml" href="./icon.png" />` hem yanlış MIME tipi belirtiyor hem de `icon.png` `public/` yerine kökte bulunduğu için üretim derlemesinde `dist/` içine kopyalanmayabilir (**Doğrulanmalı**). `MovieDetail.jsx` ve `SeriesDetail.jsx` YouTube iframe'lerinde `title` niteliği eksik.

### Backend & Veritabanı
8. **Eksik `user_id` yazımı (`server/index.js`):** `POST /api/watchlist` ve `POST /api/watch-progress` INSERT sorguları `session_id` yazıyor fakat `user_id` sütununu boş (`NULL`) bırakıyor; yeni eklenen kayıtlar `users.id` FK ilişkisinden yararlanmıyor (yalnızca `schema.sql` backfill sorgusu mevcut satırları doldurur).
9. **Serverless in-memory rate-limit sınırı:** `authRateLimiter` (`server/index.js`) süreç içi `Map` kullandığından Vercel soğuk başlatmalarında ve paralel container'lar arasında paylaşılmaz.
10. **Kayıt doğrulama ve sağlık ucu detayı:** `POST /api/auth/signup` e-posta biçimi ve kullanıcı adı uzunluk/karakter doğrulaması yapmıyor; `GET /api/health` hata durumunda ham `error.message` döndürüyor.

### Dokümantasyon ve Repo Hijyeni
11. **Eski / Çelişkili Dokümanlar:** Kök dizindeki `CLAUDE.md` (2026-04-02 tarihli, kaldırılan `@mui/material` bağımlılığı ve eski 7 slice listesiyle güncel değil), `src/component-structure.txt` (eski 3 sayfa/4 bileşen şeması), boş `server/README.md` ve `README.md` içindeki kırık `screenshots/1.png..6.png` yolları (gerçek klasör `project_img/`). Ayrıca `ui_code.md`, `SeriesDetail_ui.md`, `player_modal_fix.md` kök dizinde duran eski tasarım/not dosyalarıdır.
12. **Gereksiz devDependencies:** Proje saf JS/JSX olmasına rağmen kök `package.json` içinde `@types/react` ve `@types/react-dom` bulunuyor.
