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
let currentRoute = 'home';

function renderLanguage(): void {
  const dictionary = dictionaries[language];
  document.documentElement.lang = language;
  document.title = currentRoute === 'see' ? dictionary.seePageTitle :
    currentRoute === 'test' ? dictionary.testPageTitle : dictionary.pageTitle;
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
  currentRoute = route;
  card?.dispose();
  card = undefined;
  document.body.classList.toggle('see-open', route === 'see');
  main.innerHTML = route !== 'home' ? '<p data-i18n="screenLoading"></p>' : home;
  window.scrollTo(0, 0);
  renderLanguage();
  if (route !== 'home') {
    try {
      const mount = route === 'test' ? (await import('./screens/testcard.ts')).mountTestCard :
        (await import('./screens/see.ts')).mountSee;
      if (active !== routeGeneration) return;
      card = mount(main, language);
      renderLanguage();
      main.focus({ preventScroll: true });
    } catch {
      if (active !== routeGeneration) return;
      main.innerHTML = '<p data-i18n="testLoadError"></p><a href="#/" data-i18n="testBack"></a>';
      renderLanguage();
    }
  }
  if (route === 'home') main.focus({ preventScroll: true });
}

selector?.addEventListener('change', () => {
  if (!isLanguage(selector.value)) return;
  language = selector.value;
  renderLanguage();
  rememberLanguage(language);
});
window.addEventListener('hashchange', () => { void renderRoute(); });
void renderRoute();
