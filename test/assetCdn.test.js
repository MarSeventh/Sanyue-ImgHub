import { describe, expect, it, vi } from 'vitest';
import {
  getAssetCdnConfig,
  getLocalAssetFallback,
  getPreviewFallback,
  getWebpackPublicPath,
  loadChunkWithFallback,
  resolveAssetUrl,
  retryAssetImage,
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
    expect(getLocalAssetFallback(`${CDN_BASE}//other.example/image.png`, globalObj)).toBeNull();
    expect(getLocalAssetFallback(`${CDN_BASE}/\\other.example/image.png`, globalObj)).toBeNull();
  });

  it('retries a failed CDN image once and ignores same-origin and unrelated URLs', () => {
    vi.stubGlobal('__SANYUE_ASSET_CDN__', { base: CDN_BASE });
    const target = document.createElement('img');
    target.src = `${CDN_BASE}/img/404.png`;
    retryAssetImage({ target });
    expect(target.getAttribute('src')).toBe('/img/404.png');
    const setter = vi.spyOn(target, 'src', 'set');
    retryAssetImage({ target });
    target.setAttribute('src', 'https://custom.example/logo.png');
    retryAssetImage({ target });
    expect(setter).not.toHaveBeenCalled();
  });

  it('stops when the local preview placeholder also fails', () => {
    const local = '/img/404.png';
    const config = { __SANYUE_ASSET_CDN__: { base: CDN_BASE } };
    const cdn = getPreviewFallback('blob:broken', local, config);
    expect(cdn).toBe(`${CDN_BASE}${local}`);
    expect(getPreviewFallback(cdn, local, config)).toBe(local);
    expect(getPreviewFallback(local, local, config)).toBeNull();
    expect(getPreviewFallback('blob:broken', local, {})).toBe(local);
    expect(getPreviewFallback(local, local, {})).toBeNull();
  });
});

describe('Webpack CDN chunk fallback', () => {
  const path = `${CDN_BASE}/`;
  const failure = request => Object.assign(new Error('chunk failed'), { name: 'ChunkLoadError', request });
  const js = failure(`${path}js/123.hash.js`);
  const css = failure(`${path}css/123.hash.css`);

  it.each([[js, css], [css, js]])('recovers when both parallel requests fail in either order', async (first, second) => {
    const load = vi.fn().mockRejectedValueOnce(first).mockRejectedValueOnce(second).mockResolvedValue('ready');
    await expect(loadChunkWithFallback(path, load)).resolves.toBe('ready');
    expect(load.mock.calls).toEqual([[path], ['/'], ['/']]);
  });

  it('does not disable healthy chunks when a sibling fails', async () => {
    const broken = vi.fn().mockRejectedValueOnce(js).mockResolvedValue('local');
    const healthy = vi.fn().mockResolvedValue('cdn');
    await expect(Promise.all([
      loadChunkWithFallback(path, broken), loadChunkWithFallback(path, healthy),
    ])).resolves.toEqual(['local', 'cdn']);
    expect(broken.mock.calls).toEqual([[path], ['/']]);
    expect(healthy.mock.calls).toEqual([[path]]);
  });

  it.each([failure('https://site.example/js/123.hash.js'), js])('does not loop on failed retries', async (error) => {
    const load = vi.fn().mockRejectedValueOnce(js).mockRejectedValue(error);
    await expect(loadChunkWithFallback(path, load)).rejects.toBe(error);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it.each([failure(`${CDN_BASE}-other/js/123.js`), new TypeError('module failure')])('preserves unrelated errors', async (error) => {
    const load = vi.fn().mockRejectedValue(error);
    await expect(loadChunkWithFallback(path, load)).rejects.toBe(error);
    expect(load).toHaveBeenCalledTimes(1);
  });
});
