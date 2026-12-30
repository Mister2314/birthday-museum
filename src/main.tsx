import { LanguageEntrance } from './components/LanguageEntrance';
import { GiftError } from './components/GiftError';
import { msg } from './i18n';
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
        <p>{msg('open')}</p>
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
    root.render(<GiftError />);
  }
}
window.addEventListener('hashchange', () => location.reload());
root.render(<LanguageEntrance enter={launch} />);
