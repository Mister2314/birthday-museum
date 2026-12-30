import { useLanguage, languages, select, msg, type Language } from '../i18n';
export function Languages() {
  const current = useLanguage();
  return (
    <label className="languages">
      <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="10" />
        <ellipse cx="12" cy="12" rx="4.5" ry="10" />
        <path d="M2 12h20" />
      </svg>
      <span aria-hidden="true">{current.toUpperCase()}</span>
      <select
        value={current}
        aria-label={msg('language')}
        onChange={(e) => select(e.target.value as Language)}
      >
        {Object.entries(languages).map(([code, label]) => (
          <option key={code} value={code} lang={code}>
            {label}
          </option>
        ))}
      </select>
    </label>
  );
}
