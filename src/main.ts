import './styles.css';
import {
  dictionaries,
  initialLanguage,
  isLanguage,
  isTranslationKey,
  rememberLanguage,
  type Language,
} from './i18n/i18n';

const selector = document.querySelector<HTMLSelectElement>('#language');

function renderLanguage(language: Language): void {
  const dictionary = dictionaries[language];
  document.documentElement.lang = language;
  document.title = dictionary.pageTitle;
  document.querySelector<HTMLMetaElement>('meta[name="description"]')
    ?.setAttribute('content', dictionary.pageDescription);

  for (const element of document.querySelectorAll<HTMLElement>('[data-i18n]')) {
    const key = element.dataset.i18n;
    if (key && isTranslationKey(key)) element.textContent = dictionary[key];
  }
  if (selector) selector.value = language;
}

renderLanguage(initialLanguage(navigator.languages));

selector?.addEventListener('change', () => {
  if (!isLanguage(selector.value)) return;
  const language = selector.value;
  renderLanguage(language);
  rememberLanguage(language);
});
