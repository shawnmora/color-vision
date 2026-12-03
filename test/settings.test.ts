import { afterEach, describe, expect, it, vi } from 'vitest';
import { applyInitialView, DEFAULT_VIEW, readSettings, resolveView, saveSettings, SETTINGS_KEY, shareUrl, type ViewSettings } from '../src/settings/view.ts';
import { sharePayload, shareView } from '../src/settings/share.ts';
import { dictionaries, LANGUAGES } from '../src/i18n/i18n.ts';

const saved: ViewSettings = { type: 'tritan', strength: 30, mode: 'original' };
afterEach(() => vi.unstubAllGlobals());

describe('T3: fragment format, parsing and precedence', () => {
  it('uses saved settings when no link is present, otherwise shows the linked simulation', () => {
    expect(resolveView('#/see', saved)).toEqual({ settings: saved, linked: false, newer: false });
    expect(resolveView('#/see', readSettings(() => null)).settings).toEqual(DEFAULT_VIEW);
    expect(resolveView('#/see?v=1&t=protan&s=50', saved)).toEqual({
      settings: { type: 'protan', strength: 50, mode: 'split' }, linked: true, newer: false,
    });
    expect(saved).toEqual({ type: 'tritan', strength: 30, mode: 'original' });
  });
  it.each(['split', 'full', 'original'] as const)('opens a valid link from saved %s without changing that preference', mode => {
    const preference: ViewSettings = { ...saved, mode };
    const write = vi.fn();
    vi.stubGlobal('localStorage', { getItem: () => JSON.stringify(preference), setItem: write });
    const result = applyInitialView('#/see?v=1&t=deutan&s=80', readSettings(), vi.fn());
    expect(result.settings).toEqual({ type: 'deutan', strength: 80, mode: mode === 'original' ? 'split' : mode });
    expect(write).not.toHaveBeenCalled();
    expect(readSettings()).toEqual(preference);
    expect(applyInitialView('#/see', readSettings(), vi.fn()).settings).toEqual(preference);
  });
  it('treats a missing version as 1', () => {
    expect(resolveView('#/see?t=protan&s=40', saved).settings).toEqual({ type: 'protan', strength: 40, mode: 'split' });
  });
  it.each(['2', '999', '0', '-1', '1.5', 'oops', '', 'NaN', 'Infinity'])('rejects unknown version %s with all defaults and a notice', version => {
    expect(resolveView('#/see?v=' + version + '&t=protan&s=20', saved)).toEqual({ settings: DEFAULT_VIEW, linked: true, newer: true });
  });
  it.each([
    ['', 100], ['&s=', 100], ['&s=word', 100], ['&s=NaN', 100], ['&s=Infinity', 100],
    ['&s=-150', 0], ['&s=150', 100], ['&s=0', 0], ['&s=100', 100],
    ['&s=4.9', 0], ['&s=5', 10], ['&s=14.9', 10], ['&s=15', 20], ['&s=53', 50], ['&s=95', 100],
  ])('normalizes strength %s to %d', (suffix, expected) => {
    expect(resolveView('#/see?v=1' + suffix, saved).settings.strength).toBe(expected);
  });
  it.each(['', 'DEUTAN', 'Deutan', 'unknown', '%20protan'])('defaults invalid/missing type %s', type => {
    expect(resolveView('#/see?t=' + type, saved).settings.type).toBe('deutan');
  });
  it('takes the first duplicate, including invalid first values', () => {
    expect(resolveView('#/see?v=1&v=2&t=protan&t=tritan&s=53&s=90', saved).settings).toEqual({ type: 'protan', strength: 50, mode: 'split' });
    expect(resolveView('#/see?t=bad&t=protan&s=bad&s=20', saved).settings).toEqual({ ...saved, type: 'deutan', strength: 100, mode: 'split' });
    expect(resolveView('#/see?v=2&v=1', saved).newer).toBe(true);
  });
  it('ignores unknown fields and never imports photo, language, names or compare mode', () => {
    expect(resolveView('#/see?t=protan&s=20&photo=private&name=Shawn&lang=ca&mode=full&x=3', saved).settings)
      .toEqual({ type: 'protan', strength: 20, mode: 'split' });
  });
  it('defaults missing fields in empty and unknown-only queries', () => {
    for (const hash of ['#/see?', '#/see?unknown=value']) {
      expect(resolveView(hash, saved)).toEqual({ settings: { ...saved, type: 'deutan', strength: 100, mode: 'split' }, linked: true, newer: false });
    }
  });
  it('removes a consumed query with replaceState without saving; reload restores saved settings', () => {
    const write = vi.fn(), replaceState = vi.fn();
    vi.stubGlobal('localStorage', { getItem: vi.fn(() => JSON.stringify(saved)), setItem: write });
    vi.stubGlobal('history', { state: { existing: true }, replaceState });
    const result = applyInitialView('#/see?t=protan&s=50', readSettings());
    expect(result.settings).toEqual({ type: 'protan', strength: 50, mode: 'split' });
    expect(replaceState).toHaveBeenCalledExactlyOnceWith({ existing: true }, '', '#/see');
    expect(write).not.toHaveBeenCalled();
    expect(applyInitialView('#/see', readSettings()).settings).toEqual(saved);
    expect(replaceState).toHaveBeenCalledTimes(1);
    saveSettings({ ...result.settings, mode: 'full' });
    expect(write).toHaveBeenCalledExactlyOnceWith(SETTINGS_KEY, JSON.stringify({ type: 'protan', strength: 50, mode: 'full' }));
  });
  it('also clears unsupported version queries', () => {
    const replace = vi.fn();
    expect(applyInitialView('#/see?v=9', saved, replace).newer).toBe(true);
    expect(replace).toHaveBeenCalledExactlyOnceWith('#/see');
  });
  for (const type of ['protan', 'deutan', 'tritan'] as const) {
    for (let strength = 0; strength <= 100; strength += 10) {
      it(`round trips ${type} ${strength} with no other data`, () => {
        const settings = { type, strength, mode: 'full' as const };
        const url = shareUrl('https://example.test/color-vision/?name=private&lang=ca#/photo?image=private', settings);
        expect(url).toBe(`https://example.test/color-vision/#/see?v=1&t=${type}&s=${strength}`);
        expect(new URL(url).search).toBe('');
        expect(resolveView(new URL(url).hash, saved).settings).toEqual({ ...settings, mode: 'split' });
      });
    }
  }
});

describe('T3: saved settings and blocked storage', () => {
  it('loads all controls and writes only the whitelisted fields', () => {
    expect(readSettings(() => JSON.stringify(saved))).toEqual(saved);
    const write = vi.fn();
    saveSettings({ ...saved, photo: 'private', language: 'ca', split: 0.3 } as ViewSettings, write);
    expect(write).toHaveBeenCalledExactlyOnceWith(JSON.stringify(saved));
  });
  it.each(['null', '[]', '{}', 'oops', '42', '"tritan"',
    '{"type":"bad","strength":30,"mode":"full"}',
    '{"type":"tritan","strength":31,"mode":"full"}',
    '{"type":"tritan","strength":110,"mode":"full"}',
    '{"type":"tritan","strength":-10,"mode":"full"}',
    '{"type":"tritan","strength":"30","mode":"full"}',
    '{"type":"tritan","strength":30,"mode":["split"]}',
  ])('ignores corrupt saved settings %s', json => expect(readSettings(() => json)).toEqual(DEFAULT_VIEW));
  it('catches blocked reads and writes, including access before getItem', () => {
    vi.stubGlobal('localStorage', undefined);
    expect(readSettings()).toEqual(DEFAULT_VIEW);
    expect(saveSettings(saved)).toBe(false);
    expect(readSettings(() => { throw new Error('blocked'); })).toEqual(DEFAULT_VIEW);
    expect(saveSettings(saved, () => { throw new Error('quota'); })).toBe(false);
  });
});

describe('T3: sharing', () => {
  for (const language of LANGUAGES) for (const type of ['protan', 'deutan', 'tritan'] as const) {
    it(`shares translated ${language} ${type} wording and a settings-only URL`, () => {
      const data = sharePayload('https://example.test/app/?name=private#photo', { ...saved, type }, language);
      const d = dictionaries[language];
      expect(data).toEqual({ text: d.shareText.replace('{type}', d[type === 'protan' ? 'shareProtan' : type === 'deutan' ? 'shareDeutan' : 'shareTritan']),
        url: `https://example.test/app/#/see?v=1&t=${type}&s=30` });
      expect(data.text).not.toMatch(/diagnos|severity|my son|test|Shawn/i);
      expect(data.text).not.toContain('{type}');
    });
  }
  const data = sharePayload('https://example.test/app/', saved, 'en');
  it('invokes native sharing synchronously without copying', async () => {
    const share = vi.fn().mockResolvedValue(undefined), copy = vi.fn();
    const pending = shareView(data, { share, copy });
    expect(share).toHaveBeenCalledExactlyOnceWith(data);
    expect(await pending).toBe('shared');
    expect(copy).not.toHaveBeenCalled();
    expect(data.text).toBe('See how colors can look with tritan color vision. This is an approximation.');
  });
  it('copies when native sharing is unavailable', async () => {
    const copy = vi.fn().mockResolvedValue(undefined);
    expect(await shareView(data, { copy })).toBe('copied');
    expect(copy).toHaveBeenCalledExactlyOnceWith(data.url);
  });
  it('falls back to copy after native failure', async () => {
    const copy = vi.fn().mockResolvedValue(undefined);
    expect(await shareView(data, { share: () => Promise.reject(new Error('unsupported')), copy })).toBe('copied');
    expect(copy).toHaveBeenCalledExactlyOnceWith(data.url);
  });
  it('respects native cancellation without copying', async () => {
    const copy = vi.fn();
    expect(await shareView(data, { share: () => Promise.reject({ name: 'AbortError' }), copy })).toBe('cancelled');
    expect(copy).not.toHaveBeenCalled();
  });
  it('offers manual copying when clipboard access fails', async () => {
    expect(await shareView(data, { copy: () => Promise.reject(new Error('blocked')) })).toBe('manual');
  });
});
