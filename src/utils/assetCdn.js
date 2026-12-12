const IMAGE_ASSET_PATTERN = /\.(?:png|jpe?g|gif|webp|avif|svg|ico)(?:$|[?#])/i;

/**
 * 读取服务端注入到 index.html 中的前端资源 CDN 配置。
 * 未开启、校验未通过或回退清空时返回空 base（使用同源站点资源）。
 */
export function getAssetCdnConfig(globalObj = globalThis) {
  const raw = globalObj?.__SANYUE_ASSET_CDN__;
  if (!raw || typeof raw !== 'object') {
    return { base: '', images: true };
  }
  const base = typeof raw.base === 'string' ? raw.base.trim().replace(/\/+$/, '') : '';
  if (!base || !/^https?:\/\//i.test(base)) {
    return { base: '', images: true };
  }
  return {
    base,
    images: raw.images !== false,
  };
}

/**
 * 生成 Webpack 运行时 __webpack_public_path__（末尾带斜杠）。
 */
export function getWebpackPublicPath(globalObj = globalThis) {
  const { base } = getAssetCdnConfig(globalObj);
  return base ? `${base}/` : '/';
}

/**
 * Webpack 并行加载同一分包的 JS 和 CSS。某一项先失败后，重试仍可能复用另一项
 * 尚未结束的 CDN 请求。因此按失败 URL 去重，允许两项分别回退一次。
 * 本站失败、其他地址或模块执行错误均原样抛出，不刷新页面。
 */
export async function loadChunkWithFallback(cdnPath, load) {
  const failed = new Set();
  for (;;) {
    try {
      return await load(failed.size ? '/' : cdnPath);
    } catch (error) {
      const url = error?.request;
      if (cdnPath === '/' || error?.name !== 'ChunkLoadError'
          || typeof url !== 'string' || !url.startsWith(cdnPath)
          || failed.has(url) || failed.size >= 2) {
        throw error;
      }
      failed.add(url);
    }
  }
}

/**
 * 将站内静态资源根路径解析为 CDN URL 或保持同源路径。
 * 外部 URL、data URI 或不支持图片类型的 CDN 会自动保持原路径。
 */
export function resolveAssetUrl(path, globalObj = globalThis) {
  if (typeof path !== 'string' || !path.startsWith('/') || path.startsWith('//')) {
    return path;
  }
  const { base, images } = getAssetCdnConfig(globalObj);
  if (!base) {
    return path;
  }
  if (!images && IMAGE_ASSET_PATTERN.test(path)) {
    return path;
  }
  return `${base}${path}`;
}

/**
 * 若当前 URL 是由 CDN 前缀拼接的站内资源，还原出对应的同源回退路径；否则返回 null。
 */
export function getLocalAssetFallback(url, globalObj = globalThis) {
  if (typeof url !== 'string') {
    return null;
  }
  const { base } = getAssetCdnConfig(globalObj);
  if (!base || !url.startsWith(`${base}/`)) {
    return null;
  }
  const path = url.slice(base.length);
  return /^\/[\/\\]/.test(path) ? null : path;
}

/** 仅重试来自本站资源 CDN 的图片；同源地址再次失败时停止。 */
export function retryAssetImage(event) {
  const image = event.target;
  const fallback = getLocalAssetFallback(image.getAttribute('src'));
  if (fallback) image.src = fallback;
}

/** 上传预览失败：原图 → 内置占位图（可走 CDN）→ 本站占位图 → 停止。 */
export function getPreviewFallback(current, placeholder, globalObj = globalThis) {
  if (current === placeholder) return null;
  const url = resolveAssetUrl(placeholder, globalObj);
  return current === url ? placeholder : url;
}
