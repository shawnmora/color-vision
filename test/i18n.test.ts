import { describe, expect, it } from 'vitest';
import {
  dictionaries, initialLanguage, isLanguage, LANGUAGES, rememberLanguage, resolveLanguage,
} from '../src/i18n/i18n';

describe('T4: translation parity', () => {
  const expectedKeys = Object.keys(dictionaries.es).sort();
  for (const language of LANGUAGES) {
    it(`${language} has exactly the same nonempty keys as Spanish`, () => {
      const dictionary = dictionaries[language];
      expect(Object.keys(dictionary).sort()).toEqual(expectedKeys);
      for (const value of Object.values(dictionary)) {
        expect(typeof value).toBe('string');
        expect(value.trim().length).toBeGreaterThan(0);
      }
    });
  }
});

describe('language selection', () => {
  it('prefers a supported saved language to browser preferences', () => {
    expect(resolveLanguage('ca', ['en-US'])).toBe('ca');
  });
  it('handles regional locales and browser preference order', () => {
    expect(resolveLanguage(null, ['fr-FR', 'CA-es', 'en'])).toBe('ca');
    expect(resolveLanguage(null, ['en-GB', 'es-ES'])).toBe('en');
  });
  it('ignores a malformed or unsupported saved language', () => {
    expect(resolveLanguage('fr', ['en-US'])).toBe('en');
    expect(resolveLanguage({ language: 'ca' }, ['es'])).toBe('es');
  });
  it('falls back to Spanish when there is no supported language', () => {
    expect(resolveLanguage(null, ['fr-FR'])).toBe('es');
    expect(resolveLanguage(undefined, [])).toBe('es');
  });
  it('still detects language when reading storage fails', () => {
    expect(initialLanguage(['ca-ES'], () => { throw new Error('blocked'); })).toBe('ca');
  });
  it('reads and remembers a supported language', () => {
    expect(initialLanguage(['en'], () => 'es')).toBe('es');
    let saved = '';
    expect(rememberLanguage('ca', (value) => { saved = value; })).toBe(true);
    expect(saved).toBe('ca');
  });
  it('does not throw when saving is blocked', () => {
    expect(rememberLanguage('en', () => { throw new Error('blocked'); })).toBe(false);
  });
  it('rejects unsupported language selector values', () => {
    expect(isLanguage('en')).toBe(true);
    expect(isLanguage('fr')).toBe(false);
    expect(isLanguage(null)).toBe(false);
  });
});
