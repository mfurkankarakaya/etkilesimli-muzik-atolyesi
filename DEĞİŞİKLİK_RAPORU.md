# DEĞİŞİKLİK RAPORU · Etkileşimli Müzik Atölyesi (20 Aralık 2026)

## Yaklaşım
`temel.css` ve `motor.js` **hiç değiştirilmedi** (CLAUDE.md kuralı). Tüm tema/UI işi
`palet-*.css` dosyalarına ve yeni **`ortak/cila.css`** katmanına (temel → palet → cila sırasıyla yüklenir) yapıldı.
JS, ses motoru, id/data-*/class adları, HTML içerik yapısı aynen korundu (28 dosyada script blokları ve id/data-* kümeleri otomatik karşılaştırıldı: fark yok).
Dış bağımlılık, CDN, font ya da ikon eklenmedi.

## Adım 1 · Başlıklar
- `index.html`: `<title>` → **Etkileşimli Müzik Atölyesi**, ana başlık "DİJİTAL SAHNE" → **ETKİLEŞİMLİ MÜZİK ATÖLYESİ**, rozet "MEB MÜZİK DERSİ · 5-8. SINIF", açıklama metni "5, 6, 7 ve 8. sınıf" oldu.
- 27 ders sayfası: `<title>` → `Ders Adı | Etkileşimli Müzik Atölyesi`; üst rozet "Müzik Atölyesi" → "Etkileşimli Müzik Atölyesi".
- 6. sınıf Gürlük Terimleri (eski, bağımsız dosya): başlık ve "series" etiketi güncellendi.

## Adım 2 · Temalar
Sınıf kimlikleri korunup kontrast düzeltildi, her palete `--accent` (CLAUDE.md renkleri), sistem font yığını ve `clamp()` yazı jetonları eklendi:
| Sınıf | Tema | --accent |
|---|---|---|
| 5 | Kobalt & Mercan | #4361EE |
| 6 | Okyanus Nanesi & İndigo | #0D9488 |
| 7 | Orkide & Gül | #7C3AED |
| 8 | Kehribar & Safran | #D97706 |
| Genel | Gökyüzü Mavisi | #2563EB |
- Beyaz yazılı düğmelerde yetersiz kontrast (2.1-2.9:1) olan renkler koyulaştırıldı (5: mercan/yeşil/gök mavisi, 6: turuncu, genel: mavi/turuncu); üçüncül yazı (`--ink-3`) tüm paletlerde ≥4.5:1 yapıldı.
- Altın düğmelerde yazı artık koyu (`.btn.gold`).
- Font: `system-ui, -apple-system, Segoe UI, Roboto, Noto Sans, Ubuntu, DejaVu Sans…` (Nunito vb. çevrimdışı yüklenmiyordu).

## Adım 3-4 · UI ve ekran uyumu (`ortak/cila.css`)
- Odak halkası (klavye/kalem), hover yalnızca fare olan cihazlarda, yumuşak geçişler (yalnızca transform/filter), `prefers-reduced-motion`.
- Akış numaraları: sekmelerde 1-5 rozeti (Isınma → Keşfet → Uygulayalım → Oyun → Pekiştir). Yatay telefonda gizlenir.
- Dokunma hedefleri ≥44px: sekmeler, chip düğmeleri, rozet, seg/tseg/toggle/opt/vote/çatal vb., takım skoru +/- düğmeleri (artık yan yana 44×44).
- `#yatay-uyari`: `backdrop-filter: blur` kaldırıldı; kısa ekranda kart taşıyordu (26 sayfada üst/alt kesiliyordu), kompakt hale getirildi.
- Yatay telefonda (≤460px yükseklik) yazılar 6-9px idi; okunur tabana çekildi (gövde 12px, başlık 13px, düğme 12.5px).
- `index.html`: 3 adet `backdrop-filter: blur` kaldırıldı (performans), başlık `clamp()` ile küçük ekranda 2 satıra sığar.

## Doğrulama (Chrome ile otomatik, 28 sayfa × 1920×1080 / 1366×768 / 844×390, tüm 5 sahne)
- JS hatası: 0. Yatay/dikey taşma: 0 (öncesine göre artış yok). Kırık dosya bağlantısı: 0 (index'teki 27 dosya yolu mevcut).
- 44px altı hedef sayısı: 1366'da 136 → 43, 844×390'da 372 → 67.
- Tam ekran uyarı kartı kısa ekranda sığmayan sayfa: 26 → 0.

## Bilinen sınırlar (karar sizin)
1. **Yatay telefonda (390px yükseklik) 12.5px yazı tabanı ve zero-scroll birlikte mümkün değil**; temel.css kartlara iç kaydırma veriyor, bu korundu. Yoğun oyun sahnelerinde kart içi kısa kaydırma olabilir.
2. 44px hedefler yatay telefonda üst alanı biraz daralttı (sekmeler/üst bar).
3. 1366×768'de bazı sayfa içi küçük kontroller (hız/tempo `tseg`, çatal `fk` genişliği, birkaç `mini-btn`) hâlâ 33-42px; sayfaya özel satır içi CSS'ten geliyor, dokunmadım.
4. Eski bağımsız 6. sınıf Gürlük Terimleri sayfası `cila.css` kullanmıyor; yalnızca küçük satır içi cila yaması aldı.

## Sabah ilk test
1. Herhangi bir 8. sınıf sayfasını 1366×768'de açın (renkler, sekme numaraları, rozet).
2. Telefonda yatay: bir **Oyun** sahnesi (örn. 7. sınıf Makam Dedektifleri) ve tam ekran uyarısı.
3. Akıllı tahtada (Pardus) yazı tipinin göründüğü hali ve sekmelere dokunma.
4. `genel` kokpitte BPM/tempo düğmeleri.
Geri almak için: `git checkout .` (veya `ortak/cila.css` bağlantı satırlarını silmek yeterli).
