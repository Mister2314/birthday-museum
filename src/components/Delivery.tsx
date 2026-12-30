import { useEffect, useState } from 'react';
import { album, createOwn, wishes } from '../config/wishes';
import { publish } from '../link';
import { snapshot, offlineCopy, save } from '../gift';
import { Crest } from './Setup';

export function Invitation({ enter }: { enter: () => void }) {
  return (
    <main className="setup">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          enter();
        }}
      >
        <Crest />
        <small>Xatirə muzeyi</small>
        <h1>{album.name}, bu muzey sənindir</h1>
        <p className="guide">
          Beş çərçivənin tozunu sil. Sonuncu xatirənin arxasında ad günü sürprizin var.
        </p>
        <button>Biletimi aç</button>
        <button className="plain" type="button" onClick={createOwn}>
          Öz muzeyini yarat
        </button>
      </form>
    </main>
  );
}

export function Delivery({
  music,
  edit,
  preview,
}: {
  music?: File;
  edit: () => void;
  preview: () => void;
}) {
  const [file, setFile] = useState<File>();
  const [url, link] = useState('');
  const [status, say] = useState('');
  const [failure, fail] = useState('');
  const [attempt, retry] = useState(0);
  const [saving, saveBusy] = useState(false);
  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  useEffect(() => {
    let live = true;
    async function run() {
      const data = await snapshot(music);
      if (!live) return;
      setFile(data);
      if (location.protocol === 'file:') throw Error('offline');
      const result = await publish(data);
      if (live) link(result);
    }
    void run().catch((error) => {
      if (live)
        fail(
          error.message === '429'
            ? 'Bu cihazdan bir neçə hədiyyə hazırlandı. Bir az sonra yenidən yoxla.'
            : error.message === 'size'
              ? 'Fayl çox böyükdür. Daha kiçik musiqi ilə yenidən yoxla.'
              : error.message === '503'
                ? 'Saxlama xidməti hazır deyil. Sayt sahibindən Vercel Blob bağlantısını yoxlamağı xahiş et.'
                : 'Link yaradılmadı. Yenidən yoxla və ya hədiyyəni fayl kimi saxla.',
        );
    });
    return () => {
      live = false;
    };
  }, [music, attempt]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      say('Link kopyalandı. İndi onu dostuna göndərə bilərsən.');
    } catch {
      document.querySelector<HTMLInputElement>('#gift-link')?.select();
      say('Linki seçib kopyala.');
    }
  }
  async function backup() {
    if (!file) return;
    saveBusy(true);
    try {
      save(await offlineCopy(file));
      say('HTML nüsxəsi hazırdır. Onu brauzerdə aça bilərsən.');
    } catch {
      save(file);
      say('JSON faylını saxla. Saytda “Mənə gələn muzeyi aç” düyməsi ilə açılır.');
    } finally {
      saveBusy(false);
    }
  }
  return (
    <main className="setup night">
      <form
        className="delivery"
        onSubmit={(e) => {
          e.preventDefault();
          if (url) void copy();
        }}
      >
        <Crest />
        <small>{album.name} üçün</small>
        <h1>
          {url ? 'Muzeyin hazırdır' : failure ? 'Link hazır deyil' : 'Hədiyyən saxlanır…'}
        </h1>
        {url ? (
          <>
            <p className="guide">
              Əvvəlcə muzeyə dostunun gözü ilə bax. Hər şey ürəyincədirsə, linki kopyalayıb
              ona göndər.
            </p>
            {local && (
              <p className="hint">
                Bu sınaq linki yalnız bu kompüterdə işləyir. Dostuna göndərmək üçün muzeyi
                yayımlanmış saytda hazırla.
              </p>
            )}
            <input
              id="gift-link"
              aria-label="Muzeyin linki"
              readOnly
              value={url}
              onFocus={(e) => e.target.select()}
            />
            <button>Linki kopyala</button>
            <a className="plain" href={url} target="_blank" rel="noreferrer">
              Hədiyyəni yeni vərəqdə aç
            </a>
            {!local && navigator.share !== undefined && (
              <button
                type="button"
                className="plain"
                onClick={() =>
                  void navigator
                    .share({ title: album.name + ' üçün xatirə muzeyi', url })
                    .catch(() => {})
                }
              >
                Dostuna göndər
              </button>
            )}
          </>
        ) : failure ? (
          <>
            <p className="guide" role="alert">
              {failure}
            </p>
            <button
              type="button"
              onClick={() => {
                fail('');
                retry((v) => v + 1);
              }}
            >
              Yenidən yoxla
            </button>
          </>
        ) : (
          <p className="guide">
            5 şəkil, {wishes.length} dilək, məktub və seçdiyin səslər bir linkdə toplanır.
            Vərəqi açıq saxla.
          </p>
        )}
        <p role="status">{status}</p>
        {(url || failure) && (
          <>
            <button
              type="button"
              className="plain"
              onClick={backup}
              disabled={saving || !file}
            >
              {saving ? 'Hazırlanır…' : 'Ehtiyat nüsxəni saxla'}
            </button>
            <button className="plain" type="button" onClick={edit}>
              Diləklərə qayıt
            </button>
            <button className="plain" type="button" onClick={preview}>
              Torta bax
            </button>
          </>
        )}
      </form>
    </main>
  );
}
