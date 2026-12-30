import { Languages } from './Languages';
import { msg } from '../i18n';
import { useEffect, useState } from 'react';
import { album, createOwn } from '../config/wishes';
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
        <Languages />
        <Crest />
        <small>{msg('museum')}</small>
        <h1>{msg('invite', album.name)}</h1>
        <p className="guide">{msg('inviteHint')}</p>
        <button>{msg('openTicket')}</button>
        <button className="plain" type="button" onClick={createOwn}>
          {msg('create')}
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
            ? msg('tooMany')
            : error.message === 'size'
              ? msg('large')
              : error.message === '503'
                ? msg('storage')
                : msg('failed'),
        );
    });
    return () => {
      live = false;
    };
  }, [music, attempt]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      say(msg('copied'));
    } catch {
      document.querySelector<HTMLInputElement>('#gift-link')?.select();
      say(msg('selectLink'));
    }
  }
  async function backup() {
    if (!file) return;
    saveBusy(true);
    try {
      save(await offlineCopy(file));
      say(msg('saved'));
    } catch {
      say(msg('saveFailed'));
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
        <small>{msg('forName', album.name)}</small>
        <h1>{url ? msg('ready') : failure ? msg('notReady') : msg('saving')}</h1>
        {url ? (
          <>
            <p className="guide">{msg(local ? 'local' : 'previewHint')}</p>
            <input
              id="gift-link"
              aria-label={msg('url')}
              readOnly
              value={url}
              onFocus={(e) => e.target.select()}
            />
            <button>{msg('copy')}</button>
            <a className="plain" href={url} target="_blank" rel="noreferrer">
              {msg('preview')}
            </a>
            {!local && navigator.share !== undefined && (
              <button
                type="button"
                className="plain"
                onClick={() =>
                  void navigator
                    .share({ title: msg('shareTitle', album.name), url })
                    .catch(() => {})
                }
              >
                {msg('send')}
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
              {msg('retry')}
            </button>
          </>
        ) : (
          <p className="guide">{msg('packing')}</p>
        )}
        <p role="status">{status}</p>
        {(url || failure) && (
          <details className="help" key={url || 'error'} open={!url}>
            <summary>{msg('more')}</summary>
            <button
              type="button"
              className="plain"
              onClick={backup}
              disabled={saving || !file}
            >
              {saving ? msg('preparing') : msg('backup')}
            </button>
            <button className="plain" type="button" onClick={edit}>
              {msg('edit')}
            </button>
            <button className="plain" type="button" onClick={preview}>
              {msg('cake')}
            </button>
          </details>
        )}
      </form>
    </main>
  );
}
