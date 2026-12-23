# Product Context — Dizimey

## Kullanıcı Yolculukları

### 1. Ana Sayfa Keşif (`src/Pages/Home/Home.jsx`)
- **Hero Slider (`HeroSwiper`):** Haftalık trendlerin ilk 10 içeriğini TMDB logoları, tür/yıl/puan bilgisi ve "Oynat" / "Daha Fazla Bilgi" butonlarıyla gösterir.
- **Continue Watching:** `localStorage` içindeki `continue_movie_*` ve `continue_episode_*` kayıtlarından ilerleme çubuklu kartlar listeler; tıklandığında `PlayerModal` açılır.
- **Watchlist:** Redux `favorite.movies` (`localStorage['favorite']`) listesini yatay kaydırmalı şerit olarak gösterir.
- **TOP 10 & Trendler:** `movieList.slice(0, 10)` (`TopRankCard`) ve `movieList.slice(10, 16)` (`MovieCard`).
- **En Yüksek Puanlılar:** `Tabs` ile Filmler / Diziler arasında geçiş.
- **Yayın Platformları (`WatchProviders`):** TR bölgesinde filtrelenen platformlara (Netflix varsayılan) göre film+dizi karışık popüler içerikler.
- **Türler (`Genres`):** TMDB film türleri (Romantik `10749` ve Dram `18` hariç tutulur); açılışta ilk tür otomatik seçilir.

### 2. Arama (`SearchModal` ve `src/Pages/Search/Search.jsx`)
- **Navbar / Mobil Alt Menü Arama:** `SearchModal` açılır; 300ms debounce ile `Movies & Series`, `Movies`, `Series`, `Animes` (tür `16`) sekmelerinde akordeon sonuçlar, doğrudan oynat veya detaya git aksiyonları sunar.
- **Arama Sayfası (`/search?q=...&page=...`):** Türkçe açıklama + İngilizce başlık birleştirmesiyle sayfalı ızgara sonuçları gösterir.

### 3. Kart Hover Fragmanı (`useTrailerHover`, `CardTrailerOverlay`)
- `MovieCard`, `RecommendCard` ve `ProviderContentCard` üzerine 500ms gelindiğinde TMDB `/videos` çağrılır ve YouTube embed fragmanı sessiz oynatılır; ses aç/kapat butonu `postMessage` ile çalışır.

### 4. İçerik Detayı (`MovieDetail`, `SeriesDetail`)
- **Film Detayı (`/movie/:id`):** Arka plan YouTube fragmanı (veya backdrop), TMDB logo, özet, süre/puan, oyuncu kadrosu (ilk 6), yönetmen/senarist, benzer filmler (ilk 14), Oynat ve Listeme Ekle.
- **Dizi Detayı (`/tv/:id`):** Aynı hero düzeni + sezon seçici, bölüm arama, bölüm kartları ve yan panel `episode-picker` (sezon listesi, `Auto Next` anahtarı, izlenme durumu rozeti `WATCHING`).

### 5. Oynatma (`PlayerModal`)
- Redux `player` dilimi üzerinden global modal olarak açılır (`App.jsx`).
- Vidking embed URL'si açılır; 400ms sonra tam ekran denenir, body scroll kilitlenir ve sağ tık engellenir.
- `PLAYER_EVENT` `postMessage` olayları yakalanır; modal kapatıldığında veya tam ekrandan çıkıldığında `localStorage` devam kaydı güncellenir.

### 6. Kimlik Doğrulama & Hesap (`Navbar`, `AuthModal`, `UserMenu`)
- Kullanıcı adı/şifre ile giriş (`/api/auth/login`) ve kayıt (`/api/auth/signup`); token/user `localStorage` içinde saklanır, sayfa açılışında `Navbar` `/api/auth/me` ile doğrular.
- `UserMenu` içinde "Profil", "Profili Düzenle", "Ayarlar" butonları şu an yalnızca menüyü kapatır (henüz ekranı yoktur).

## Bilinen Ürün/UX Tutarsızlıkları
- Watchlist ve izleme ilerlemesi kullanıcı giriş yapsa bile **sunucuya (`/api/watchlist`, `/api/watch-progress`) senkronize edilmez**; yalnızca tarayıcı `localStorage`'ında kalır.
- `MobileDrawer` içindeki `History` (`/history`) bağlantısının karşılık gelen sayfası yoktur.
- `MovieDetail` ve `SeriesDetail` üzerinde "Listemde" durumundan çıkarma işlemi tip uyuşmazlığı (`string` vs `number`) nedeniyle çalışmaz.
- `SeriesDetail` içindeki `Auto Next` anahtarı UI'da vardır ancak `handlePlayerEvent` global `PlayerModal`'a bağlanmadığından işlevsizdir.
