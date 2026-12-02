import './styles.css';
import {
  dictionaries, initialLanguage, isLanguage, isTranslationKey, rememberLanguage, type Language,
} from './i18n/i18n';
import { routeFromHash } from './router.ts';
import type { TestCard } from './screens/testcard.ts';

const selector = document.querySelector<HTMLSelectElement>('#language');
const main = document.querySelector<HTMLElement>('#main');
const home = main?.innerHTML ?? '';
let language: Language = initialLanguage(navigator.languages);
let card: TestCard | undefined;
let routeGeneration = 0;

function renderLanguage(): void {
  const dictionary = dictionaries[language];
  document.documentElement.lang = language;
  document.title = card ? dictionary.testPageTitle : dictionary.pageTitle;
  document.querySelector<HTMLMetaElement>('meta[name="description"]')
    ?.setAttribute('content', dictionary.pageDescription);
  for (const element of document.querySelectorAll<HTMLElement>('[data-i18n]')) {
    const key = element.dataset.i18n;
    if (key && isTranslationKey(key)) element.textContent = dictionary[key];
  }
  if (selector) selector.value = language;
  card?.setLanguage(language);
}

async function renderRoute(): Promise<void> {
  const route = routeFromHash(location.hash);
  if (!main || route === undefined) return;
  const active = ++routeGeneration;
  card?.dispose();
  card = undefined;
  main.innerHTML = route === 'test' ? '<p data-i18n="testLoading"></p>' : home;
  renderLanguage();
  if (route === 'test') {
    try {
      const { mountTestCard } = await import('./screens/testcard.ts');
      if (active !== routeGeneration) return;
      card = mountTestCard(main, language);
      renderLanguage();
    } catch {
      if (active !== routeGeneration) return;
      main.innerHTML = '<p data-i18n="testLoadError"></p><a href="#/" data-i18n="testBack"></a>';
      renderLanguage();
    }
  }
}

selector?.addEventListener('change', () => {
  if (!isLanguage(selector.value)) return;
  language = selector.value;
  renderLanguage();
  rememberLanguage(language);
});
window.addEventListener('hashchange', () => { void renderRoute(); });
void renderRoute();
