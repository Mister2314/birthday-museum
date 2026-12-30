import { Voice } from './Voice';
import { readGift, maxMusic } from '../gift';
import { useState } from 'react';
import { album, persist, resetAlbum, resizePhoto, wishes, setWishes } from '../config/wishes';
import '../styles/setup.css';

export function Crest() {
  return (
    <svg
      className="crest"
      viewBox="0 0 240 108"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.3"
    >
      <path d="M10 96h220M50 90h140M65 85h110M71 80h98M80 75V43h80v32M89 75V43m62 32V43M66 42v-5l54-23 54 23v5ZM78 37l42-17 42 17Z" />
      <path d="M103 75V62a17 17 0 0 1 34 0v13M109 75V62a11 11 0 0 1 22 0v13M120 51v24" />
      <path d="M37 80Q26 68 33 51Q42 60 37 80Q42 62 56 60Q55 72 37 80ZM203 80Q214 68 207 51Q198 60 203 80Q198 62 184 60Q185 72 203 80Z" />
      <path
        fill="currentColor"
        stroke="none"
        d="M120 0l2 5 6 2-6 2-2 6-2-6-6-2 6-2ZM48 14q0 12 10 12-10 0-10 12 0-12-10-12 10 0 10-12M194 4q0 15 12 15-12 0-12 15 0-15-12-15 12 0 12-15"
      />
    </svg>
  );
}

export function Welcome({ start }: { start: (file?: File) => void }) {
  const [error, report] = useState('');
  const [opening, open] = useState(false);
  const [name, setName] = useState(album.name);
  const [song, setSong] = useState<File>();
  return (
    <main className="setup">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!name.trim()) return;
          if (album.name !== name.trim()) resetAlbum();
          album.name = name.trim();
          persist();
          start(song);
        }}
      >
        <Crest />
        <small>Xatirə muzeyi</small>
        <h1>
          <label htmlFor="guest">Kimin ad günüdür?</label>
        </h1>
        <p className="guide">
          Dostunun adını yaz, onun adına bir xatirə muzeyi yaradaq. Birlikdə çəkdirdiyiniz 5 şəkli
          seçib hər birinin hekayəsini yazacaqsan. Dostun çərçivələrin tozunu silib şəkilləri
          tapacaq. Sonra onu ad günü tortu, diləklərin və məktubun gözləyir.
        </p>
        <input
          id="guest"
          autoComplete="off"
          value={name}
          placeholder="Dostunun adı"
          required
          maxLength={18}
          onChange={(e) => setName(e.target.value)}
        />
        <label className="file-row">
          {song?.name || 'Fon musiqisi seç · istəyə görə'}
          <input
            type="file"
            accept="audio/*"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file && (file.size > maxMusic || !file.type.startsWith('audio/'))) {
                report('12 MB-a qədər musiqi seç.');
                setSong(undefined);
                e.target.value = '';
                return;
              }
              report('');
              setSong(file);
            }}
          />
        </label>
        <p className="hint">
          Birlikdə dinlədiyiniz bir mahnını seçə bilərsən. Dostun bileti cıranda musiqi
          avtomatik başlayacaq və muzeydən son məktuba qədər fonda səslənəcək.
        </p>
        <button disabled={!name.trim() || opening}>
          {album.name && name.trim() === album.name ? 'Davam et' : 'Bileti hazırla'}
        </button>
        {album.name && (
          <button
            type="button"
            className="plain"
            onClick={() => {
              if (!window.confirm('Şəkillər və yazılar silinsin?')) return;
              resetAlbum();
              setName('');
              setSong(undefined);
            }}
          >
            Yadda saxlananları sil
          </button>
        )}
        <label className="file-row received">
          {opening ? 'Hədiyyə açılır…' : 'Mənə gələn muzeyi aç'}
          <input
            disabled={opening}
            type="file"
            accept=".json,.html,application/json,text/html"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              e.target.value = '';
              open(true);
              report('');
              try {
                const gift = await readGift(file);
                start(gift.music);
              } catch {
                report('Bu fayl açılmadı. Muzeydən göndərilən HTML və ya JSON faylını seç.');
                open(false);
              }
            }}
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <p className="privacy">Sonda hazır muzeyin linkini dostuna göndərə biləcəksən.</p>
      </form>
    </main>
  );
}

export function Letters({ done }: { done: () => void }) {
  const [count, choose] = useState(album.messages.length);
  const [step, go] = useState(-1);
  const [lines, setLines] = useState(() => [...album.messages, '', ''].slice(0, 3));
  const [note, setNote] = useState(album.note);
  const [files, setFiles] = useState(() => [0, 1, 2].map((i) => wishes[i]?.file));
  const [busy, lock] = useState(false);
  const last = step === count;
  const text = last ? note : lines[step];
  function submit() {
    if (busy || (step >= 0 && !text.trim())) return;
    album.messages = lines.slice(0, count).map((line) => line.trim());
    album.note = note.trim();
    persist();
    if (last) {
      setWishes(album.messages, files);
      done();
    } else go(step + 1);
  }
  return (
    <main className="setup night">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <small>
          {album.name} üçün{step >= 0 && ' · ' + (step + 1) + ' / ' + (count + 1)}
        </small>
        {step < 0 ? (
          <>
            <Crest />
            <h1>Neçə dilək yazmaq istəyirsən?</h1>
            <p className="guide">
              Hər diləyin üçün tortda bir çəhrayı şam olacaq. Dostun şamı yandıranda
              diləyini oxuyacaq, səsini də yazsan, səni eşidəcək. Əlavə qızılı şam isə onun öz arzusu üçündür.
            </p>
            <div className="count" role="group" aria-label="Diləklərin sayı">
              {[1, 2, 3].map((n) => (
                <button
                  className="plain"
                  type="button"
                  key={n}
                  aria-pressed={count === n}
                  onClick={() => choose(n)}
                >
                  {n}
                </button>
              ))}
            </div>
          </>
        ) : (
          <>
            <h1>
              <label htmlFor="line">
                {last
                  ? 'Dostuna bir məktub yaz'
                  : ['İlk', 'İkinci', 'Üçüncü'][step] + ' diləyini yaz'}
              </label>
            </h1>
            <p className="guide">
              {last
                ? 'Dostun şamları üfürəndə göydə onun adını daşıyan bir ulduz görünəcək. Sonra bu məktub açılacaq və dostun yazdıqlarını oxuyacaq.'
                : 'Dostuna nə arzulayırsan? O, şamı yandıranda yazdığın sözlər alovun üstündə görünəcək.'}
            </p>
            <textarea
              key={step}
              id="line"
              required
              rows={last ? 6 : 3}
              maxLength={last ? undefined : 76}
              placeholder={last ? 'Sözlərini bura yaz…' : 'Ona nə arzulayırsan?'}
              value={text}
              onChange={(e) =>
                last
                  ? setNote(e.target.value)
                  : setLines(
                      lines.map((line, i) =>
                        i === step ? e.target.value.replace(/\s+/g, ' ') : line,
                      ),
                    )
              }
            />
            {last && (
              <p className="hint">
                “Hədiyyəni hazırla” düyməsinə basanda muzeyin şifrələnib saxlanacaq. Linki
                olan hər kəs hədiyyəni aça biləcək.
              </p>
            )}
            {!last && (
              <Voice
                key={'voice' + step}
                lock={lock}
                file={files[step]}
                change={(file) =>
                  setFiles((current) => current.map((item, i) => (step === i ? file : item)))
                }
              />
            )}
          </>
        )}
        <button disabled={busy || (step >= 0 && !text.trim())}>
          {last ? 'Hədiyyəni hazırla' : 'Davam et'}
        </button>
        {step >= 0 && (
          <button
            type="button"
            disabled={busy}
            className="plain"
            onClick={() => go(step - 1)}
          >
            Geri
          </button>
        )}
      </form>
    </main>
  );
}

export function PhotoForm({ id, done }: { id: string; done: () => void }) {
  const [caption, setCaption] = useState(album.photos[id]?.caption || '');
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <form
      className="photo-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (!url || !caption.trim() || busy) return;
        album.photos[id] = { url, caption: caption.trim(), clean: false };
        persist();
        done();
      }}
    >
      <label className="file-row">
        {busy ? 'Şəkil hazırlanır…' : url ? 'Şəkil seçildi · Dəyiş' : 'Şəkil yüklə'}
        <input
          disabled={busy}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            e.target.value = '';
            setBusy(true);
            setError('');
            setUrl('');
            try {
              setUrl(await resizePhoto(file));
            } catch {
              setError('20 MB-a qədər JPG, PNG və ya WebP şəkli seç.');
            } finally {
              setBusy(false);
            }
          }}
        />
      </label>
      {error && <p role="alert">{error}</p>}
      <label>
        Dostun tozu siləndə bu yazını görəcək
        <textarea
          rows={3}
          required
          placeholder="Bu anı bir neçə sözlə təsvir et…"
          value={caption}
          maxLength={140}
          onChange={(e) => setCaption(e.target.value)}
        />
      </label>
      <button className="museum-hud-btn" disabled={!url || busy || !caption.trim()}>
        Yerləşdir və tozunu sil
      </button>
    </form>
  );
}
