import { openLink } from './link';
import { unpack } from './gift';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/base.css';
import App from './App.tsx';

const rootEl = document.getElementById('root');
if (!rootEl) {
  throw new Error('Root element #root not found');
}

const payload = document.getElementById('museum-data')?.textContent;
const root = createRoot(rootEl);
async function launch() {
  const hash = location.hash;
  if (hash.startsWith('#gift='))
    root.render(
      <main className="setup preparing">
        <p>Hədiyyən açılır…</p>
      </main>,
    );
  try {
    const gift = hash.startsWith('#gift=')
      ? await openLink(hash)
      : payload && hash !== '#create'
        ? unpack(payload)
        : undefined;
    root.render(
      <StrictMode>
        <App gift={gift} />
      </StrictMode>,
    );
  } catch {
    root.render(
      <main className="setup">
        <form>
          <h1>Hədiyyə açılmadı</h1>
          <p className="guide">
            İnternet bağlantını yoxla və linkin tam göndərildiyinə əmin ol.
          </p>
          <button type="button" onClick={() => location.reload()}>
            Yenidən yoxla
          </button>
          <button
            className="plain"
            type="button"
            onClick={() => {
              location.hash = 'create';
            }}
          >
            Öz muzeyini yarat
          </button>
        </form>
      </main>,
    );
  }
}
window.addEventListener('hashchange', () => location.reload());
void launch();
