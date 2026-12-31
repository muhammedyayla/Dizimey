# Active Context — Dizimey

**Son Güncelleme:** 2026-12-31
**Aktif Faz:** Kapsamlı mobil uyumluluk, yatay kayma (`overflow-x`) kilidi ve mobil input odaklanma yakınlaştırmasını (auto-zoom) önleme düzeltmeleri tüm sayfa ve bileşenlere uygulandı; 33 CSS dosyasının tamamı ve 5 güncellenen JSX dosyası doğrulandı.

## 1. Bu Oturumda Tamamlananlar
- **Mobil Input Auto-Zoom Engelleme:** `index.html` viewport etiketi `maximum-scale=1.0, viewport-fit=cover` ile güncellendi; `src/index.css` içine dokunmatik/mobil cihazlarda tüm metin kutuları, `select` ve `textarea` alanları için `font-size: 16px !important;` + `touch-action: manipulation` + `-webkit-text-size-adjust: 100%` kuralı eklendi. `SearchModal.css`, `AuthModal.css`, `RouletteModal.css`, `GenrePage.css` ve `WatchTogether.css` içindeki `< 16px` input/select boyutları düzeltildi.
- **Yatay Kaydırma (`overflow-x`) Tam Kilidi:** `html`, `body`, `#root`, `.app`, `.app__main` ve `.swiper-section` üzerine `overflow-x: hidden; overflow-x: clip; max-width: 100%; overscroll-behavior-x: none;` eklendi. `SearchModal.jsx` içinde modal kapalıyken/kapanırken `document.body.style.overflow = 'auto'` yazarak yatay kayma kilidini ezen hata giderildi (`prevOverflow` geri yüklemesi + `focus({ preventScroll: true })`). `.swiper-section__swiper` içine `min-width: 0; max-width: 100%` eklendi, `100vw` kullanan mobil modallar/paneller `%100` genişliğe çekildi ve `HeroSwiper` pagination noktaları 320px ekranlara sığacak biçimde daraltıldı.
- **Tüm Sayfa ve Modallarda Mobil/Tablet Responsive Düzeltmeleri:**
  - `:root` seviyesinde `--nav-height: 64px` mobil değişkeni senkronize edildi; `Navbar` (`<= 400px` dar ekran desteği), `MobileFooter`, `MobileDrawer`, `ToastContainer` ve `DragActionDock` `860px` kırılımında hizalanarak `769px–860px` arasındaki navigasyon boşluğu kapatıldı ve `env(safe-area-inset-*)` güvenli alanları eklendi.
  - `MovieDetail.css` ve `SeriesDetail.css` sabit navbar üst üste binme sorunu `calc(var(--nav-height) + ...)` ile giderildi, çakışan eski `.recommend-card` stilleri temizlendi, `EpisodePicker` `z-index: 1550` üzerine çıkarıldı ve mobil bölüm kartları/oynatma butonları dokunmatik erişime uygun hale getirildi.
  - `WatchProviders.css` içindeki çakışan eski `120px` kart kuralları temizlendi; `Search.css` 2 sütunlu mobil ızgara ve esnek sayfalama aldı; `GenrePage.css`, `MyList.css`, `WatchTogether.css`, `Home.css`, `NotFound.css`, `UserMenu.css` ve tüm kart bileşenleri (`320px` dahil) her çözünürlüğe uyarlandı.
  - `SwiperSection.jsx` / `WatchProviders.jsx` dokunmatik dikey kaydırmayla çakışmayan `threshold={8}` + `touchAngle={35}` + mobil `spaceBetween={12}` aldı; `useTrailerHover.jsx` dokunmatik cihazlarda gereksiz hover fragmanı açılmasını engelleyecek biçimde `(hover: hover) and (pointer: fine)` kontrolüyle sınırlandırıldı.
- **Bağımsız `PlayerModal` Koruması:** `src/components/player/PlayerModal.jsx` engelsiz ve dokunulmadan bırakıldı.

## 2. Doğrulanan & Canlıda Kontrol Edilecek Maddeler
- **Yerel Doğrulama Notu:** Bu uzak VM ortamında `node_modules` kurulu olmadığı ve dış `registry.npmjs.org` erişimi kısıtlı olduğu için yerel `npm run build` çalıştırılamadı; tüm 33 CSS dosyası dengeli sözdizimi/taşma taramasından (`0` hata), değişen 5 JSX dosyası global `eslint` kontrolünden (`0` hata/uyarı) geçirildi. Tam `npm ci` + `npm run build` doğrulaması GitHub Actions (`Deploy to GitHub Pages`) üzerinden izlenir.
- **Neon PostgreSQL Şeması (`neondb`):** `server/schema.sql` 2026-12-31 tarihinde canlı `neondb` veritabanına uygulanıp 9/9 Watch Together uçtan uca testi doğrulandı.
- **Gerçek Mobil Cihaz Kontrolü (iOS Safari / Android Chrome):** `SearchModal` odaklanma, `WatchTogether` sohbet/form girişi, yatay kayma kilidi ve mobil yatay (`landscape`) `PlayerModal` davranışı gerçek cihazda **Doğrulanmalı**.
- **Canlı Vercel Ortam Değişkenleri & VidGold `PAUSE`/`PLAY`:** Canlı ortamda **Doğrulanmalı**.

## 3. Kalan Bilinen Teknik Borçlar
- Otomatik test paketi (unit/integration/E2E) henüz yoktur.
- `vite build` tek ana JS chunk (`~580 kB`) üretiyor; `React.lazy` ile sayfa bazlı code-splitting yapılabilir.
- `src/components/genres/` (`genres.jsx`, `genres.css`) artık `Home.jsx` tarafından kullanılmıyor (temizlenebilir).
- Kök dizindeki eski dokümanlar (`CLAUDE.md`, `ui_code.md`, `SeriesDetail_ui.md`, `src/component-structure.txt`, `README.md` görsel yolları) yeni mimariyle senkronize değildir.
- Misafir -> girişli kullanıcı veri birleştirme (merge), profil düzenleme ve dağıtık rate-limiter (Redis/DB) henüz eklenmemiştir.
