import { useLanguage, languages, select, msg, type Language } from '../i18n';
export function Languages() {
  const current = useLanguage();
  return (
    <nav className="languages" aria-label={msg('language')}>
      {(Object.keys(languages) as Language[]).map((code) => (
        <button
          key={code}
          className="plain"
          type="button"
          lang={code}
          title={languages[code]}
          aria-label={languages[code]}
          aria-pressed={current === code}
          onClick={() => select(code)}
        >
          {code.toUpperCase()}
        </button>
      ))}
    </nav>
  );
}
