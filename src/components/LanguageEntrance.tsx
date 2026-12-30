import pages from '../pages.json';
import { useRef } from 'react';
import { language, languages, msg, select, type Language } from '../i18n';
import { Crest } from './Setup';

export function LanguageEntrance({ enter }: { enter: () => Promise<void> }) {
  const started = useRef(false);

  function choose(code: Language) {
    if (started.current) return;
    started.current = true;
    select(code);
    void enter();
  }

  return (
    <main className="setup entrance">
      <section aria-labelledby="entrance-title">
        <Crest />
        <h1 id="entrance-title">{msg('museum')}</h1>
        <p className="intro">{pages[language].intro}</p>
        <p id="choose-language">{msg('chooseLanguage')}</p>
        <div role="group" aria-labelledby="choose-language">
          {(Object.keys(languages) as Language[]).map((code) => (
            <button type="button" key={code} lang={code} onClick={() => choose(code)}>
              <span aria-hidden="true">{code.toUpperCase()}</span>
              {languages[code]}
              <svg viewBox="0 0 24 16" width="24" height="16" aria-hidden="true">
                <path
                  d="M1 8h20m-7-6 7 6-7 6"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.4"
                />
              </svg>
            </button>
          ))}
        </div>
      </section>
    </main>
  );
}
