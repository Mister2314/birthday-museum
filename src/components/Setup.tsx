import { AudioUpload } from './AudioUpload';
import { isMp3 } from '../audio/mp3';
import { Languages } from './Languages';
import { msg } from '../i18n';
import { Voice } from './Voice';
import { maxMusic } from '../gift';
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
  const [error, report] = useState<'' | 'musicLimit' | 'invalidMp3'>('');
  const [checking, setChecking] = useState(false);
  const [name, setName] = useState(album.name);
  const [song, setSong] = useState<File>();
  return (
    <main className="setup">
      <form
        className="welcome"
        onSubmit={(event) => {
          event.preventDefault();
          if (checking || !name.trim()) return;
          if (album.name !== name.trim()) resetAlbum();
          album.name = name.trim();
          persist();
          start(song);
        }}
      >
        <Languages />
        <Crest />

        <h1>
          <label htmlFor="guest">{msg('whose')}</label>
        </h1>
        <p className="guide" id="intro">
          {msg('intro')}
        </p>
        <input
          id="guest"
          aria-describedby="intro"
          autoComplete="off"
          value={name}
          placeholder={msg('name')}
          required
          maxLength={18}
          onChange={(e) => setName(e.target.value)}
        />
        <AudioUpload
          music
          selected={song?.name}
          disabled={checking}
          onFile={async (file) => {
            report('');
            if (file.size > maxMusic) {
              report('musicLimit');
              return;
            }
            setChecking(true);
            if (await isMp3(file)) setSong(file);
            else report('invalidMp3');
            setChecking(false);
          }}
        />
        {song && (
          <button
            className="plain remove-song"
            type="button"
            disabled={checking}
            onClick={() => {
              setSong(undefined);
              report('');
            }}
          >
            {msg('removeSong')}
          </button>
        )}
        {error && <p role="alert">{msg(error)}</p>}
        {song && <p className="hint">{msg('musicHint')}</p>}
        <button disabled={checking || !name.trim()}>
          {album.name && name.trim() === album.name ? msg('next') : msg('makeTicket')}
        </button>
        {album.name && (
          <button
            type="button"
            className="plain"
            disabled={checking}
            onClick={() => {
              if (!window.confirm(msg('erasePrompt'))) return;
              resetAlbum();
              report('');
              setName('');
              setSong(undefined);
            }}
          >
            {msg('clear')}
          </button>
        )}
        <details className="help">
          <summary>{msg('how')}</summary>
          <ol>
            <li>{msg('howPhotos')}</li>
            <li>{msg('howWishes')}</li>
            <li>{msg('linkHint')}</li>
          </ol>
        </details>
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
          {msg('forName', album.name)}
          {step >= 0 && ' · ' + (step + 1) + ' / ' + (count + 1)}
        </small>
        {step < 0 ? (
          <>
            <h1>{msg('count')}</h1>
            <p className="guide">{msg('countHint')}</p>
            <div className="count" role="group" aria-label={msg('countLabel')}>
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
                {last ? msg('letter') : [msg('first'), msg('second'), msg('third')][step]}
              </label>
            </h1>
            <p className="guide">{last ? msg('letterHint') : msg('wishHint')}</p>
            <textarea
              key={step}
              id="line"
              required
              rows={last ? 6 : 3}
              maxLength={last ? undefined : 76}
              placeholder={last ? msg('writeLetter') : msg('writeWish')}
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
            {last && <p className="hint">{msg('privacy')}</p>}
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
          {last ? msg('makeGift') : msg('next')}
        </button>
        {step >= 0 && (
          <button
            type="button"
            disabled={busy}
            className="plain"
            onClick={() => go(step - 1)}
          >
            {msg('back')}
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
        {busy ? msg('photoBusy') : url ? msg('photoReady') : msg('upload')}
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
              setError(msg('photoLimit'));
            } finally {
              setBusy(false);
            }
          }}
        />
      </label>
      {error && <p role="alert">{error}</p>}
      <label>
        {msg('caption')}
        <textarea
          rows={3}
          required
          placeholder={msg('captionHint')}
          value={caption}
          maxLength={140}
          onChange={(e) => setCaption(e.target.value)}
        />
      </label>
      <button className="museum-hud-btn" disabled={!url || busy || !caption.trim()}>
        {msg('hang')}
      </button>
    </form>
  );
}
