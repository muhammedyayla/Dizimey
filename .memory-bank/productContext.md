# Product Context — Dizimey

## 1. Uygulama Ekranları ve Sayfalar

### A. Ana Sayfa (`/` — `src/Pages/Home/Home.jsx`)
- **Hero Slider (`HeroSwiper`):** Haftalık trendlerin ilk 10 içeriği, orijinal dil posterleri, TMDB logoları, slayt ilerleme çubukları, "Oynat", "Daha Fazla Bilgi" ve doğrudan o içerikle lobi kuran **"Birlikte İzle"** butonu.
- **Hızlı Tür Atlama Çubuğu:** Tüm TMDB türleri için yatay kaydırılabilir çipler (tıklanınca sayfadaki ilgili tür slider'ına yumuşak kayar).
- **İzlemeye Devam Et (`Continue Watching`):** İlerleme çubuklu kartlar; tıklayınca engelsiz `PlayerModal` açılır.
- **İzleme Listem (`Watchlist`):** Kartları sürükle-bırak ile doğrudan ana sayfadan yeniden sıralama + `/mylist` bağlantısı.
- **Watch Together Vitrini:** Canlı aktif lobi sayısını gösteren ve `/watch-together` sayfasına yönlendiren sinematik kart.
- **TOP 10, Haftanın Trendleri, En Yüksek Puanlılar (Film/Dizi) & Yayın Platformları (`WatchProviders`):** Orijinal afişlerle ve 2:3 oranında tutarlı kartlarla.
- **Her Türün Kendi 20 Filmlik Slider'ı (`GenreSliderRow`):** Tüm TMDB film türleri için lazy-loaded yatay slider'lar; her slider'da 20 film kartının hemen ardından **"Daha Fazla Göster"** 21. kartı ve başlıkta **"Tümünü Gör →"** bağlantısı bulunur — her ikisi de `/genre/:genreId` sayfasına gider.

### B. Tür Arşivi Sayfası (`/genre/:genreId` — `src/Pages/Genre/GenrePage.jsx`)
- Türün lider filminden sinematik backdrop başlık, diğer türlere tek tıkla geçiş çubuğu, sıralama (`En Popüler`, `En Yüksek Puan`, `En Yeni`, `En Çok Oylanan`), yıl filtresi, 2:3 orijinal afişli grid ve URL'e bağlı çoklu sayfalama (1–50).

### C. Watch Together (`/watch-together` ve `/watch-together/:roomCode` — `src/Pages/WatchTogether/WatchTogether.jsx`)
- **Lobi Merkezi (`/watch-together`):**
  - *Lobi Oluştur:* Lobi adı, görünen ad, **isteğe bağlı şifre koruma**, özel lobi seçeneği ve TMDB canlı arama ile başlangıç film/dizisi (dizilerde sezon/bölüm) seçimi.
  - *Kodla Katıl:* 6 karakterli lobi kodu (`DZM-XXXX`) + opsiyonel şifre girişi.
  - *Aktif Lobiler:* Açık/şifreli rozeti, izleyici sayısı ve tek tıkla katılım (şifreli lobilerde şifre istemi modalı).
- **Canlı Sinema Odası (`/watch-together/:roomCode`):**
  - Üst çubukta davet linki kopyalama, **Sinema Modu** (ışıkları karartma), içerik değiştirme (host) ve lobi kapatma/ayrılma.
  - **Sol Sütun:** Engelsiz 16:9 VidGold oynatıcı + oynatıcının altında Host Kontrol Çubuğu (`Herkeste Oynat`, `Herkeste Duraklat`, `-15s`, `+15s`, `Herkesi Senkronize Et`, dizilerde S/E geçişi). Host duraklattığında tüm izleyiciler aynı saniyede duraklar; devam ettiğinde tam konumdan sürer.
  - **Sağ Sütun (3 Sekmeli Canlı Bar):**
    1. *Sohbet:* Canlı mesajlaşma, sistem olayları, hızlı emoji tepki yağmuru (`🔥 😂 😱 😭 ❤️ 👏 🍿`) ve sohbet içi **Canlı Anket** oluşturma/oy verme.
    2. *Sıra:* TMDB aramasıyla sıraya film/dizi ekleme ve host için **sürükle-bırak** sıra düzenleme + tek tıkla tüm odada başlatma.
    3. *Kişiler:* Aktif izleyici listesi (host taç rozeti, çevrimiçi durum, davet linki).

### D. Film & Dizi Detay (`/movie/:id`, `/tv/:id`)
- YouTube arka plan fragmanı, TMDB logo, orijinal dil afişi, "Oynat" (`SeriesDetail`'de varsa son izlenen bölümden devam etme akıllı etiketi), "Listeme Ekle", **"Birlikte İzle"** butonu, tıklanabilir tür etiketleri (`/genre/:id`), oyuncu kadrosu, sezon/bölüm seçici + `episode-picker` ve 2:3 oranlı `RecommendCard` önerileri.

### E. Listem (`/mylist`) ve Arama (`/search`, `SearchModal`)
- **`MyList`:** Sürükle-bırak sıralama (`#1`, `#2` sıra rozetleriyle), sayfa başı 15 öğe sayfalama ve boş liste yönlendirmesi.
- **`SearchModal` (`Ctrl+K`):** 4 sekme (`Tümü`, `Filmler`, `Diziler`, `Animeler`), TMDB `person` filtresi, orijinal afişler ve "Tüm Sonuçları Gör" ile `/search` sayfasına geçiş.

## 2. Global Navigasyon, Çoklu Dil ve Etkileşimler
- **Top-Fixed Navbar:** Ekranın en üstünde sabit kalır; `Ana Sayfa`, `Listem` (sayı rozetli), `Birlikte İzle` (`CANLI`), **"Ne İzlesem?" Sinema Ruleti**, `Ara (⌘K)`, **7 Dilli Dil Seçici (`TR`, `EN`, `ES`, `FR`, `DE`, `RU`, `AR`)** ve `UserMenu` / `Giriş Yap` içerir.
- **Küresel Sürükle-Bırak Yüzen Dock (`DragActionDock`):** Herhangi bir film/dizi kartı sürüklenmeye başlandığında ekranın altından açılır; kartı bırakarak anında Watchlist'e ekleyebilir veya o içerikle Watch Together lobisi başlatabilirsiniz.
- **Bağımsız Oynatıcı (`PlayerModal`):** Film/dizi oynat butonuna basıldığında doğrudan ve engelsiz şekilde VidGold çerçevesinde açılır (önüne hiçbir katman eklenmez).
- **Mobil Navigasyon & Responsive Deneyim (`<= 860px`):** `MobileFooter` (`Home`, `Search`, `Watch Together`, `Menu`) ve `MobileDrawer` (tüm bağlantılar aktif) `860px` kırılımında masaüstü linklerinden kesintisiz devralır; tüm form/arama alanları mobilde `16px` + `maximum-scale=1.0` ile odaklanma yakınlaştırmasını önler ve sayfa boyunca yatay kaydırma kilitlidir.
