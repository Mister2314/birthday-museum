import { Languages } from './Languages';
import { msg, useLanguage } from '../i18n';

export function GiftError() {
  useLanguage();
  return (
    <main className="setup">
      <form>
        <Languages />
        <h1>{msg('badGift')}</h1>
        <p className="guide">{msg('check')}</p>
        <button type="button" onClick={() => location.reload()}>
          {msg('retry')}
        </button>
        <button
          className="plain"
          type="button"
          onClick={() => {
            location.hash = 'create';
          }}
        >
          {msg('create')}
        </button>
      </form>
    </main>
  );
}
