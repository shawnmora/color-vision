/** Non-route anchors (including the skip link) must not remount the app. */
export function routeFromHash(hash: string): 'home' | 'test' | undefined {
  if (hash === '' || hash === '#') return 'home';
  if (!hash.startsWith('#/')) return;
  return hash.split('?')[0] === '#/test' ? 'test' : 'home';
}
