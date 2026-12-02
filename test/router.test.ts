import { describe, expect, it } from 'vitest';
import { routeFromHash } from '../src/router.ts';

describe('hash routes', () => {
  it('recognizes the test card, including a future query string', () => {
    expect(routeFromHash('#/test')).toBe('test');
    expect(routeFromHash('#/test?anything=1')).toBe('test');
  });
  it('preserves non-route anchors such as the skip link', () => {
    expect(routeFromHash('#main')).toBeUndefined();
    expect(routeFromHash('#other-anchor')).toBeUndefined();
  });
  it('uses the home screen for the root or an unknown app route', () => {
    for (const hash of ['', '#', '#/', '#/unknown']) expect(routeFromHash(hash)).toBe('home');
  });
});
