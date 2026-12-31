# Product Context — Dizimey

## 1. Uygulama Ekranları ve Sayfalar

### A. Ana Sayfa (`/` — `src/Pages/Home/Home.jsx`)
- **Hata Durumu Banner'ı:** `movieList` ve `trending` boşken TMDB hatası oluşursa "Tekrar Dene" butonlu uyarı kutusu gösterilir.
- **Hero Slider (`HeroSwiper`):** Haftalık trendlerin ilk 10 içeriğini 4 sn otomatik geçişli fade slider'da gösterir; her slide'da TMDB logo (yoksa başlık), açıklama, en fazla 3 tür/yıl/puan bilgisi, sağ poster, "Oynat" (doğrudan `PlayerModal`) ve "Daha Fazla Bilgi" (`/movie/:id` veya `/tv/:id`) butonları bulunur.
- **Continue Watching:** `watchProgress.entries` doluysa görünür; ilerleme çubuklu kartlara tıklandığında ilgili film/bölüm kaldığı saniyeden `PlayerModal` içinde açılır; `×` butonu kaydı siler (girişliyse `/api/watch-progress` üzerinden de silinir).
- **Watchlist:** `favorite.movies` doluysa yatay şerit olarak görünür; karta tıklandığında doğrudan `PlayerModal` açılır, `×` butonu listeden çıkarır.
- **TOP 10 CONTENT TODAY (`TopRankCard`):** `movieList.slice(0, 10)` numaralandırılmış (1–10) büyük kartlar, puan rozeti ve hover'da başlık/tür/yıl bilgisi.
- **Bu Haftanın Trend Olanları (`MovieCard`):** `movieList.slice(10, 16)` kartları (hover'da fragman önizlemeli).
- **En Yüksek Puanlılar (`Tabs` + `MovieCard`):** "Filmler" ve "Diziler" sekmeleri arasında geçiş (ilk 20 içerik).
- **Yayın Platformları (`WatchProviders`):** TMDB `TR` bölgesinden filtrelenen platformlar (`Netflix` [varsayılan], `Amazon Prime Video`, `Disney Plus`, `Google Play Movies`, `HBO`). Seçilen platformun en popüler film ve dizilerini karıştırıp ilk 20 içeriği `ProviderContentCard` ile listeler.
- **Türler (`Genres` + `MovieCard`):** TMDB film türleri (`Romantik` `10749` ve `Dram` `18` hariç); açılışta ilk tür otomatik seçilir ve altında o türe ait ilk 20 film listelenir.

### B. Film Detay Sayfası (`/movie/:id` — `src/Pages/MovieDetail/MovieDetail.jsx`)
- **Hero:** YouTube fragmanı (otomatik sessiz döngü; yoksa TMDB backdrop), TMDB logo (veya başlık), özet, meta bilgileri (türler, yıl, yaş derecesi `13+`/`18+`, süre), "Oynat" ve "Listeme Ekle" / "Listemde" aksiyonları.
- **İçerik Bölümü:** Konu Özeti, Oyuncu Kadrosu (ilk 6 oyuncu + karakter adı), yan panelde Yönetmen, Senarist, Diller ve 10 üzerinden Puan.
- **Benzer İçerikler:** İlk 14 benzer film (`RecommendCard`, hover fragmanlı).
- **Hata Fallback:** Film bilgisi yüklenemezse "Tekrar Dene" butonlu ekran gösterilir.

### C. Dizi Detay Sayfası (`/tv/:id` — `src/Pages/SeriesDetail/SeriesDetail.jsx`)
- **Hero:** Arka plan YouTube fragmanı (yoksa backdrop), TMDB logo, özet, tür etiketleri, "Oynat" (şu an sabit 1. Sezon 1. Bölüm açar) ve "Listeme Ekle" / "Listemde" butonları.
- **Bölümler:** Sezon seçici (`<select>`), bölüm adı/özet arama kutusu, "Episodes" yan çekmece açma butonu ve bölüm kartları (thumbnail + oynat overlay + açıklama).
- **Episode Picker Yan Çekmecesi:** Bölüm adı/numarası arama, sezon listesi görünümüne geçiş, global `Auto Next` anahtarı (`playerSlice.autoNext`), her bölümde `watchProgress` kaydına göre `WATCHING` rozeti ve kalan dakika gösterimi.
- **Oyuncular & Benzer İçerikler:** İlk 6 oyuncu (yatay kart) ve "Bunları da Beğenebilirsiniz" bölümünde ilk 14 benzer dizi (`RecommendCard`).
- **Hata Fallback:** Dizi bilgisi yüklenemezse "Tekrar Dene" butonlu ekran gösterilir.

### D. Listem Sayfası (`/mylist` — `src/Pages/MyList/MyList.jsx`)
- Kullanıcının (misafir veya girişli) favori film/dizilerini `MovieCard` + sağ üst `×` çıkarma butonu ile listeler.
- `react-paginate` ile sayfa başına 10 öğelik sayfalama sunar.

### E. Arama Sayfası (`/search?q=...&page=...` — `src/Pages/Search/Search.jsx`)
- URL sorgu parametreleriyle çalışan, sayfa başı 20 öğeli ve en fazla 50 sayfalık arama sonuç ekranı (TMDB TR + EN birleştirerek Türkçe açıklama ve İngilizce başlık gösterir).
- Uygulama içindeki menülerden veya `SearchModal`'dan bu sayfaya doğrudan geçiş bağlantısı bulunmamaktadır.

## 2. Global Navigasyon ve Modallar
- **Navbar (`navbar.jsx`):** Sabit üst çubuk (50px üzeri scroll'da yarı saydam arka plan), Dizimey logosu/ana sayfa linki, arama modalı tetikleyici ve giriş durumuna göre avatar (`AuthModal`) veya `UserMenu`.
- **UserMenu (`userMenu/UserMenu.jsx`):** Avatar/baş harf, kullanıcı adı ve e-posta gösterimi, çalışan `Listem` (`/mylist`) bağlantısı ve `HashRouter` uyumlu `Çıkış Yap` (ana sayfaya `replace: true` ile yönlendirir).
- **AuthModal (`authModal/AuthModal.jsx`):** Giriş Yap (kullanıcı adı + şifre) ve Kayıt Ol (kullanıcı adı + e-posta + min 6 karakter şifre) formları; başarıda JWT oturumu başlatılır ve kullanıcı verileri backend'den senkronize edilir.
- **SearchModal (`searchModal/SearchModal.jsx`):** ESC veya backdrop tıklamasıyla kapanır; 300 ms debounce ile `Movies & Series`, `Movies`, `Series`, `Animes` (tür `16`) sekmelerinde anlık arama yapar. Sonuç satırına tıklanınca akordeon açılır ve doğrudan `Play` (oynatıcı) veya `See More` (detay sayfası) aksiyonu sunulur.
- **PlayerModal (`player/PlayerModal.jsx`):** Global video oynatıcı modalı; VidGold embed, 400 ms sonra tam ekran denemesi, mobil Safari uyumlu arka plan scroll kilidi, modal çevresinde sağ tık engelleme, `SET_TIME` ile kaldığı yerden devam etme ve dizilerde `autoNext`.
- **Mobil Alt Çubuk & Çekmece (`MobileFooter`, `MobileDrawer`):** Mobil görünümde alt gezinme (`Home`, `Search`, `Menu`); çekmece içinde `Ana Sayfa`, `Watchlist` ve pasif `Watch Party (Yakında)` öğesi bulunur.
- **Footer (`footer.jsx`):** İçerik barındırmama bilgilendirmesi ve `contact@dizimey.com` e-posta linki *(e-posta adresinin aktifliği **Doğrulanmalı**)*.

## 3. Temel Kullanıcı Akışları
1. **Keşif ve Fragman Önizleme:** Ana sayfada kaydırma -> kart üzerinde 500 ms bekleme -> YouTube sessiz fragman oynatma (ses aç/kapat ile) -> detaya geçiş.
2. **İzleme ve Kaldığı Yerden Devam:** Detay sayfası, Hero, SearchModal veya Continue Watching üzerinden oynatıcıyı açma -> VidGold `PLAYER_EVENT` akışının kaydedilmesi -> tekrar açıldığında `SET_TIME` ile kaldığı saniyeye sarma.
3. **Dizi Bölüm Geçişi:** `SeriesDetail` bölüm kartı veya `episode-picker` ile bölüm başlatma -> bölüm sonunda `autoNext` açıksa sezonun sonraki bölümüne otomatik geçiş.
4. **Hesap ve Cihazlar Arası Senkronizasyon:** Giriş/kayıt sonrası watchlist ve izleme geçmişi sunucudan çekilir; değişiklikler PostgreSQL'e yazılır. Giriş yapmamış kullanıcılar tüm özellikleri tarayıcı `localStorage` üzerinden kullanmaya devam eder.

## 4. Bilinen Ürün / UX Sınırları ve Tutarsızlıkları
- **Karışık Arayüz Dili (TR/EN):** Aynı ekranlarda İngilizce ve Türkçe başlıklar bir arada kullanılıyor (`Continue Watching`, `Watchlist`, `TOP 10 CONTENT TODAY`, `Your Favorite Movies`, `Episodes`, `Auto Next`, `Search`, `Movies & Series` vs `Bu Haftanın Trend Olanları`, `En Yüksek Puanlılar`, `Listeme Ekle`, `Oynat`).
- **Dizi Hero "Oynat" Davranışı:** `SeriesDetail.jsx` hero "Oynat" butonu kullanıcının izleme geçmişine bakmaksızın her zaman 1. Sezon 1. Bölümü başlatır.
- **Pasif Tür Etiketleri:** `SeriesDetail` hero bölümündeki tür butonlarının (`genre-chip`) tıklama işlevi yoktur.
- **Misafir -> Üye Veri Aktarımı Yok:** Giriş yapmadan önce `localStorage`'a eklenen watchlist ve izleme kayıtları giriş/kayıt anında hesaba otomatik birleştirilmez (çıkışta tekrar görünür).
- **Kişi Sonuçları & Arama Sayfası:** `SearchModal` `multi` sekmesi TMDB `person` sonuçlarını filtrelemediği için kişi öğesine tıklanınca hatalı `/movie/:id` linki üretebilir; `/search` tam sayfa arama ekranına arayüzden doğrudan geçiş yoktur.
- **Eksik Hesap/Sosyal Ekranlar:** Profil/ayar düzenleme, şifre sıfırlama ve `Watch Party` henüz geliştirilmemiştir.
