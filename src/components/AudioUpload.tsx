import { msg } from '../i18n';
import { maxMusic } from '../gift';
import { maxVoice } from '../audio/mp3';

export function AudioUpload({
  music = false,
  selected,
  disabled,
  onFile,
}: {
  music?: boolean;
  selected?: string;
  disabled?: boolean;
  onFile: (file: File) => void;
}) {
  const title = msg(music ? 'music' : 'pickAudio');
  return (
    <label className="file-row sound-action">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 15V3m-5 5 5-5 5 5M3 14v4a3 3 0 0 0 3 3h12a3 3 0 0 0 3-3v-4" />
      </svg>
      <span>
        <strong>{title}</strong>
        {selected && (
          <span className="song-name" title={selected}>
            {selected}
          </span>
        )}
        <span>
          {music && !selected && msg('optional') + ' · '}
          {msg('onlyMp3')} · {(music ? maxMusic : maxVoice) / 1024 / 1024} MB
        </span>
      </span>
      <input
        type="file"
        accept=".mp3,audio/mpeg"
        disabled={disabled}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) onFile(file);
        }}
      />
    </label>
  );
}
