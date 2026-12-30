<p align="center"><a href="./README.md">English</a> &nbsp; · &nbsp; <a href="./README.az.md">Azərbaycan dili</a> &nbsp; · &nbsp; <strong>Türkçe</strong></p>

<h1 align="center"><img src="./public/museum.svg" width="32" alt=""> Anı Müzesi</h1>

<p align="center">Beş fotoğraf, sesli dilekler, sanal pasta ve bir mektupla kişiye özel 3D doğum günü sitesi hazırla. Tek bağlantıyla paylaş.</p>

<p align="center">
  <a href="https://birthday-museum-six.vercel.app/?lang=tr"><strong>Hediye hazırla ↗</strong></a>
  &nbsp; · &nbsp;
  <a href="https://github.com/Mister2314/birthday-museum/issues/new">Hata bildir</a>
</p>

<p align="center">
  <img src="./docs/ticket-tr.jpg" width="32%" alt="Deniz’in doğum günü bileti">
  <img src="./docs/museum-tr.jpg" width="32%" alt="Müzede gezinti">
  <img src="./docs/cake-tr.jpg" width="32%" alt="Ayıcıklı çilekli pasta">
</p>

## Nasıl çalışır?

İlk ekranda dilini seç. Arkadaşın da hediyeyi açarken istediği dili seçebilir.

1. **Müzeye ad ver.** Arkadaşının adını yaz. İstersen birlikte dinlediğiniz bir şarkıyı seç. Arkadaşın bileti yırttığında müzik başlayacak.
2. **Beş anı seç.** Her çerçeveye yaklaş, bir fotoğraf ekle ve o günden aklında kalanları yaz. Arkadaşın çerçevelerin tozunu sildikçe anılarınız birer birer ortaya çıkacak.
3. **Dileklerini yaz.** Bir, iki veya üç dilek yazabilirsin. Her dileğin kendi mumu var. İstersen her biri için altı saniyelik bir ses kaydı ekle. Arkadaşın mumları yakacak, kendi dileğini tutup mikrofona üfleyecek. Gökyüzünde adını taşıyan bir yıldız parlayacak, ardından mektubun açılacak.
4. **Hediyeni gönder.** **Hediyeyi hazırla** düğmesine bas, müzeyi yeni sekmede kontrol et ve bağlantının tamamını kopyalayıp arkadaşına gönder.

Müzede klavyedeki **W A S D** tuşlarıyla veya telefonda ekrandaki daireyi sürükleyerek hareket et. Mumları söndürmek için mikrofon gerekir. Dileğini sesli kaydetmek isteğe bağlıdır.

> Bağlantının tamamını alan herkes müzeyi açabilir. Bağlantıyı özel mesajla gönder. Çevrimdışı kullanım için bir HTML kopyası da kaydedebilirsin. Dil değiştiğinde yazdıkların ve ses kayıtların aynı kalır.

## Bilgisayarında çalıştır

Node.js 22.12 veya daha yeni bir sürüm ve npm gerekir.

```sh
git clone https://github.com/Mister2314/birthday-museum.git
cd birthday-museum
npm ci
npm run dev
```

Vite’ın terminalde gösterdiği adresi aç. Yerel bağlantılar sunucu çalıştığı sürece aynı bilgisayarda açılır. Arkadaşına göndereceğin hediyeyi canlı sitede hazırla.

## Katkıda bulun

GitHub’da depoyu kendi hesabına kopyala (fork) ve değişiklikler için yeni bir dal aç. Başlangıç noktanı aşağıdaki tablodan seçebilirsin.

| Değişiklik | Dosyalar |
| --- | --- |
| Arayüz çevirileri | [`messages.ts`](./src/messages.ts) · [`i18n.ts`](./src/i18n.ts) |
| Bilet ve müze | [`TicketGate.tsx`](./src/components/TicketGate.tsx) · [`MuseumScene.ts`](./src/scene/MuseumScene.ts) |
| Pasta ve yıldız sahnesi | [`shortcake.ts`](./src/scene/shortcake.ts) · [`Ascent.tsx`](./src/components/Ascent.tsx) |
| Kaydetme ve paylaşım | [`gift.ts`](./src/gift.ts) · [`link.ts`](./src/link.ts) · [`gift.js`](./api/gift.js) |

Değişikliklerini üç dilde ve dar ekranda dene. Aşağıdaki kontrolleri çalıştır, ardından kısa bir açıklamayla pull request aç. Görsel değişiklikler için ekran görüntüsü ekle. Örnek fotoğraflar kullan ve kişisel hediye bağlantılarını paylaşma.

```sh
npx tsc -b --noEmit
npx tsc --noEmit
npx oxlint src api
npm run build
```
