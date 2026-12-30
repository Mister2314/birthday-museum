<p align="center"><a href="./README.md">English</a> &nbsp; · &nbsp; <strong>Azərbaycan dili</strong> &nbsp; · &nbsp; <a href="./README.tr.md">Türkçe</a></p>

<h1 align="center"><img src="./public/museum.svg" width="32" alt=""> Xatirə muzeyi</h1>

<p align="center">Beş şəkil, səsli diləklər, virtual tort və məktubla 3D ad günü hədiyyəsi hazırla. Bir linklə paylaş.</p>

<p align="center">
  <a href="https://birthday-museum-six.vercel.app/?lang=az"><strong>Hədiyyə hazırla ↗</strong></a>
  &nbsp; · &nbsp;
  <a href="https://github.com/Mister2314/birthday-museum/issues/new">Xəta bildir</a>
</p>

<p align="center">
  <img src="./docs/ticket-az.jpg" width="32%" alt="Dənizin ad günü bileti">
  <img src="./docs/museum-az.jpg" width="32%" alt="Muzeydə gəzinti">
  <img src="./docs/cake-az.jpg" width="32%" alt="Ayıcıqlı çiyələk tortu">
</p>

## Hədiyyəni necə hazırlayım?

İlk ekranda dili seç. Dostun da hədiyyəni açanda istədiyi dili seçə bilər.

1. **Muzeyə ad ver.** Dostunun adını yaz. İstəsən, birlikdə dinlədiyiniz bir mahnını seç. Dostun bileti cıranda musiqi başlayacaq.
2. **Beş xatirə seç.** Muzeydə hər çərçivəyə yaxınlaş, bir şəkil əlavə et və həmin gündən yadında qalanları yaz. Dostun tozu sildikcə xatirələriniz bir-bir üzə çıxacaq.
3. **Diləklərini yaz.** Bir, iki və ya üç dilək seçə bilərsən. Hər diləyin öz şamı var. İstəsən, hər biri üçün altı saniyəlik səs yaz. Dostun şamları yandıracaq, öz arzusunu tutub mikrofona üfürəcək. Göydə onun adını daşıyan ulduz parlayacaq, sonra məktubun açılacaq.
4. **Hədiyyəni göndər.** **Hədiyyəni hazırla** düyməsinə bas, muzeyə yeni vərəqdə bax və tam linki kopyalayıb dostuna göndər.

Muzeydə klaviaturanın **W A S D** düymələri ilə, telefonda isə ekrandakı dairəni sürüşdürərək hərəkət et. Şamları söndürmək üçün mikrofon lazımdır. Diləyini səslə yazmaq isə öz seçimindir.

> Tam linki olan hər kəs muzeyi aça bilər. Linki şəxsi mesajla göndər. İstəsən, oflayn istifadə üçün HTML nüsxəsini saxla. Dili dəyişəndə yazdıqların və səs yazıların olduğu kimi qalır.

## Kompüterdə işə salmaq

Node.js 22.12 və ya daha yeni versiya ilə npm lazımdır.

```sh
git clone https://github.com/Mister2314/birthday-museum.git
cd birthday-museum
npm ci
npm run dev
```

Terminalda Vite-ın göstərdiyi ünvanı aç. Lokal linklər server işlədiyi müddətdə həmin kompüterdə açılır. Dostuna göndərəcəyin hədiyyəni saytda hazırla.

## Layihəyə töhfə vermək

GitHub-da repozitoriyanın surətini yarat (fork) və dəyişikliklər üçün ayrıca budaq aç. Aşağıdakı cədvəl haradan başlayacağını göstərir.

| Dəyişiklik | Fayllar |
| --- | --- |
| İnterfeysin tərcümələri | [`messages.ts`](./src/messages.ts) · [`i18n.ts`](./src/i18n.ts) |
| Bilet və muzey | [`TicketGate.tsx`](./src/components/TicketGate.tsx) · [`MuseumScene.ts`](./src/scene/MuseumScene.ts) |
| Tort və ulduz səhnəsi | [`shortcake.ts`](./src/scene/shortcake.ts) · [`Ascent.tsx`](./src/components/Ascent.tsx) |
| Saxlama və paylaşım | [`gift.ts`](./src/gift.ts) · [`link.ts`](./src/link.ts) · [`gift.js`](./api/gift.js) |

Dəyişikliyi hər üç dildə və dar ekranda sına. Aşağıdakı yoxlamaları işə sal, sonra qısa izahla pull request aç. Görünüşü dəyişmisənsə, ekran görüntüsü əlavə et. Sınaq şəkillərindən istifadə et və şəxsi hədiyyə linklərini paylaşma.

```sh
npx tsc -b --noEmit
npx tsc --noEmit
npx oxlint src api
npm run build
```
