# Xatirə muzeyi

Dostunun adına bilet hazırla. Beş çərçivəyə foto və xatirə əlavə et, tortun şamları üçün 1–3 dilək yaz və məktubunu tamamla. Fon musiqisi və hər dilək üçün altı saniyəlik səs yazısı istəyə bağlıdır.

## GitHub və Vercel

1. Bu qovluğu GitHub-a göndər. Layihənin kökündə `api/gift.js`, `src`, `package.json`, `package-lock.json` və `vite.config.ts` qalmalıdır. Gizli açarları və `node_modules` qovluğunu göndərmə.
2. Vercel-də repozitoriyanı Vite layihəsi kimi import et. Node.js 22.12+ istifadə et. Build əmri `npm run build`, nəticə qovluğu `dist` olur.
3. Layihənin Storage bölməsində **Create Database → Blob** seç. **Public** yaddaş yarat və layihəyə qoş. Qoşularkən **Add a read-write token env var to this connection** seçimini aktiv et. Production üçün `BLOB_READ_WRITE_TOKEN` yaradıldığını yoxla. Bu dəyişən yalnız server üçündür. Adının əvvəlinə `VITE_` yazma.
4. Production deployment üçün **Redeploy** et. Hədiyyələri sabit, hamıya açıq HTTPS domenində hazırla. Preview ünvanı dəyişə və giriş tələb edə bilər.
5. “Hədiyyəni hazırla” düyməsinə bas. “Hədiyyəni yeni vərəqdə aç” ilə yoxla, sonra “Linki kopyala” seç. Linki bütöv göndər. Gizli brauzer pəncərəsində və başqa telefonda açaraq şəkilləri, səsi və məktubu yoxla.

## Saxlama və məxfilik

Brauzer bütün məlumatları bir paketə yığır, AES-GCM ilə şifrələyir və birbaşa Blob-a göndərir. Server funksiyası yalnız ölçünü qəbul edib təsadüfi fayl yolu üçün beş dəqiqəlik yükləmə icazəsi verir. Hədiyyənin özünün bitmə tarixi yoxdur. Açar linkin #gift= hissəsindədir. Linki əldə edən hər kəs muzeyi oxuya bilər. Linki itirsən, yaddaşdakı fayldan açarı bərpa etmək olmur.

Hər yeni versiyanın ayrı linki var. Yerli sıfırlama köhnə linkləri silmir. Sayt sahibi lazım olsa linkdəki birinci və ikinci nöqtənin arasındakı identifikatora uyğun `gifts/<id>.bin` faylını Blob-dan silə bilər. Domeni, yaddaşı və köhnə formatı dəstəkləyən kodu saxla. “Ehtiyat nüsxəni saxla” şifrələnməmiş şəxsi fayl yaradır. Onu təhlükəsiz yerdə saxla.

Musiqi üçün 12 MiB, kodlaşdırılmış paket üçün 32 MiB həddi var. Məktuba ayrıca simvol limiti qoyulmur. Telefonlarda uyğunluq üçün MP3 seç. Mikrofon HTTPS və ya localhost tələb edir.

Vercel Hobby kvotaları bitəndə linklər müvəqqəti açılmaya bilər. İstifadəni izlə. Funksiya hər instansiyada IP başına 10 dəqiqədə 8 sorğu qəbul edir. Bu, bütün instansiyalar üçün ümumi hədd deyil. Açıq saytda sui-istifadə riskini azaltmaq üçün Vercel Firewall-da POST /api/gift sorğularını məhdudlaşdır.

[Vercel Blob quraşdırılması](https://vercel.com/docs/vercel-blob/client-upload) · [Kvotalar](https://vercel.com/docs/vercel-blob/usage-and-pricing)

## Lokal sınaq

```sh
npm ci
npm run dev
```

localhost və 127.0.0.1 ünvanlarında Vite eyni axını yerli yaddaşla sınaqdan keçirir. Fayllar `node_modules/.cache/museum-gifts` altında qalır. Təmiz quraşdırma onları silə bilər. Bu linklər yalnız həmin kompüterdə server işləyəndə açılır. Dostuna göndərmək üçün hədiyyəni yayımlanmış saytda yarat.

```sh
npx tsc -b --noEmit
npx tsc --noEmit
npx oxlint src api
npm run build
```

