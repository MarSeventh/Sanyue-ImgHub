import { describe, expect, it } from 'vitest';
import {
  getAssetCdnConfig,
  getLocalAssetFallback,
  getWebpackPublicPath,
  resolveAssetUrl,
} from '@/utils/assetCdn';

const CDN_BASE = 'https://cdn.jsdelivr.net/npm/cloudflare-imgbed@2.7.9-commit.g1234/frontend-dist';

describe('frontend asset CDN helpers', () => {
  it('defaults to same-origin when no injected CDN config is present or base is invalid', () => {
    for (const globalObj of [{}, { __SANYUE_ASSET_CDN__: null }, { __SANYUE_ASSET_CDN__: { base: '' } },
      { __SANYUE_ASSET_CDN__: { base: 'javascript:alert(1)' } }, { __SANYUE_ASSET_CDN__: { base: '/relative' } }]) {
      expect(getAssetCdnConfig(globalObj)).toEqual({ base: '', images: true });
      expect(getWebpackPublicPath(globalObj)).toBe('/');
      expect(resolveAssetUrl('/img/logo.png', globalObj)).toBe('/img/logo.png');
    }
  });

  it('resolves webpack publicPath and site-root assets against a full-featured CDN base', () => {
    const globalObj = { __SANYUE_ASSET_CDN__: { base: `${CDN_BASE}/`, images: true } };
    expect(getWebpackPublicPath(globalObj)).toBe(`${CDN_BASE}/`);
    expect(resolveAssetUrl('/js/app.js', globalObj)).toBe(`${CDN_BASE}/js/app.js`);
    expect(resolveAssetUrl('/img/background.jpg', globalObj)).toBe(`${CDN_BASE}/img/background.jpg`);
    expect(resolveAssetUrl('/static/media/logo.png', globalObj)).toBe(`${CDN_BASE}/static/media/logo.png`);
    // External, protocol-relative and data URLs must stay untouched.
    expect(resolveAssetUrl('https://example.com/a.png', globalObj)).toBe('https://example.com/a.png');
    expect(resolveAssetUrl('//example.com/a.png', globalObj)).toBe('//example.com/a.png');
    expect(resolveAssetUrl('data:image/png;base64,abc', globalObj)).toBe('data:image/png;base64,abc');
  });

  it('keeps image assets on same-origin when the CDN provider disables image delivery (e.g. ZStatic)', () => {
    const globalObj = { __SANYUE_ASSET_CDN__: { base: CDN_BASE, images: false } };
    expect(getWebpackPublicPath(globalObj)).toBe(`${CDN_BASE}/`);
    expect(resolveAssetUrl('/js/chunk.js', globalObj)).toBe(`${CDN_BASE}/js/chunk.js`);
    expect(resolveAssetUrl('/fonts/Pacifico.woff2', globalObj)).toBe(`${CDN_BASE}/fonts/Pacifico.woff2`);
    expect(resolveAssetUrl('/img/background.jpg', globalObj)).toBe('/img/background.jpg');
    expect(resolveAssetUrl('/img/404.png', globalObj)).toBe('/img/404.png');
    expect(resolveAssetUrl('/static/media/logo-dark.png', globalObj)).toBe('/static/media/logo-dark.png');
  });

  it('derives the local fallback path only for URLs originating from the active CDN base', () => {
    const globalObj = { __SANYUE_ASSET_CDN__: { base: CDN_BASE, images: true } };
    expect(getLocalAssetFallback(`${CDN_BASE}/img/background.jpg`, globalObj)).toBe('/img/background.jpg');
    expect(getLocalAssetFallback('https://other.example/img/background.jpg', globalObj)).toBeNull();
    expect(getLocalAssetFallback('/img/background.jpg', globalObj)).toBeNull();
  });
});
