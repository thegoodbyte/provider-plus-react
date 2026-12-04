/** Preserve actual language preferences; placeholders are not translation keys. */
export function retreatEmailLanguage(value?: unknown): string {
  const key = String(value ?? '').trim().toLowerCase().replace(/_/g, '-');
  if (!key || ['other', 'unknown', 'unspecified', 'not specified'].includes(key)) return '';
  if (['english', 'eng'].includes(key)) return 'en';
  if (['polish', 'polski'].includes(key)) return 'pl';
  if (['czech', 'cesky', 'česky', 'čeština', 'cestina'].includes(key)) return 'cz';
  const base = key.split('-')[0];
  return base === 'cs' ? 'cz' : base;
}
