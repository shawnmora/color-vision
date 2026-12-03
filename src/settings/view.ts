import { CVD_TYPES, type CvdType } from '../color/cvd.ts';

export type CompareMode = 'split' | 'full' | 'original';
/** Strength uses percent here; the renderer accepts a fraction. */
export interface ViewSettings { type: CvdType; strength: number; mode: CompareMode }
export const DEFAULT_VIEW: Readonly<ViewSettings> = { type: 'deutan', strength: 100, mode: 'split' };
export const SETTINGS_KEY = 'color-vision.settings.v1';
const validType = (value: unknown): value is CvdType => CVD_TYPES.some(type => type === value);
const validMode = (value: unknown): value is CompareMode => value === 'split' || value === 'full' || value === 'original';

export function readSettings(read: () => string | null = () => localStorage.getItem(SETTINGS_KEY)): ViewSettings {
  try {
    const saved: unknown = JSON.parse(read() ?? 'null');
    if (saved && typeof saved === 'object' && 'type' in saved && 'strength' in saved && 'mode' in saved &&
      validType(saved.type) && typeof saved.strength === 'number' && Number.isFinite(saved.strength) &&
      saved.strength >= 0 && saved.strength <= 100 && saved.strength % 10 === 0 && validMode(saved.mode)) {
      return { type: saved.type, strength: saved.strength, mode: saved.mode };
    }
  } catch { /* Storage access and malformed JSON must not prevent use. */ }
  return { ...DEFAULT_VIEW };
}

export function saveSettings(settings: ViewSettings,
  write: (value: string) => void = value => localStorage.setItem(SETTINGS_KEY, value),
): boolean {
  try {
    // Whitelist fields: no image, language, divider position or other state.
    write(JSON.stringify({ type: settings.type, strength: settings.strength, mode: settings.mode }));
    return true;
  } catch { return false; }
}

export function resolveView(hash: string, saved: ViewSettings) {
  const query = hash.startsWith('#/see?') ? hash.slice(6) : undefined;
  if (query === undefined) return { settings: { ...saved }, linked: false, newer: false };
  const fields = new URLSearchParams(query);
  const rawVersion = fields.get('v');
  const version = rawVersion === null ? 1 : Number(rawVersion.trim());
  if (version !== 1) return { settings: { ...DEFAULT_VIEW }, linked: true, newer: true };
  const rawStrength = fields.get('s');
  const numeric = rawStrength?.trim() ? Number(rawStrength) : NaN;
  const strength = Number.isFinite(numeric) ? Math.round(Math.max(0, Math.min(100, numeric)) / 10) * 10 : 100;
  const type = fields.get('t');
  // A recipient who last chose Original must still see the linked simulation.
  // This is visit state only; applying a link never writes the saved preference.
  const mode = saved.mode === 'original' ? 'split' : saved.mode;
  const settings: ViewSettings = { ...saved, type: validType(type) ? type : 'deutan', strength, mode };
  return { settings, linked: true, newer: false };
}

export function applyInitialView(hash: string, saved: ViewSettings,
  replace: (url: string) => void = url => history.replaceState(history.state, '', url),
) {
  const result = resolveView(hash, saved);
  if (result.linked) replace('#/see');
  return result;
}

export function shareUrl(href: string, settings: ViewSettings): string {
  const url = new URL(href);
  url.search = '';
  url.hash = '/see?v=1&t=' + settings.type + '&s=' + settings.strength;
  return url.href;
}
