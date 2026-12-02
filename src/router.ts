/** Non-route anchors (including the skip link) must not remount the app. */
export function routeFromHash(hash: string): 'home' | 'test' | 'see' | undefined {
  if (hash === '' || hash === '#') return 'home';
  if (!hash.startsWith('#/')) return;
  const path = hash.split('?')[0];
  return path === '#/test' ? 'test' : path === '#/see' ? 'see' : 'home';
}
