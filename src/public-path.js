import { getWebpackPublicPath, loadChunkWithFallback } from './utils/assetCdn';

/* global __webpack_public_path__:writable, __webpack_chunk_load__:writable */
const publicPath = getWebpackPublicPath();
__webpack_public_path__ = publicPath;

// 只让 Webpack 为这次分包创建的请求超时。触发 error 后，Webpack 会清除挂起的
// JS / CSS 请求，回退时才能重新请求本站文件。
function watchChunkAsset(element, timeout) {
  const timer = setTimeout(() => element.dispatchEvent(new Event('error')), timeout);
  const clear = () => clearTimeout(timer);
  element.addEventListener('load', clear, { once: true });
  element.addEventListener('error', clear, { once: true });
}

if (publicPath !== '/') {
  const loadChunk = __webpack_chunk_load__;
  __webpack_chunk_load__ = (...args) => loadChunkWithFallback(publicPath, (path) => {
    // Webpack 同步生成 JS / CSS 地址。只在创建请求时切换路径，不影响并发分包。
    const head = document.head;
    const start = head.children.length;
    __webpack_public_path__ = path;
    try {
      const pending = loadChunk(...args);
      for (let index = start; index < head.children.length; index++) {
        const element = head.children[index];
        if (element.matches('script[src], link[rel="stylesheet"]')) {
          watchChunkAsset(element, path === '/' ? 20000 : 8000);
        }
      }
      return pending;
    } finally {
      __webpack_public_path__ = publicPath;
    }
  });
}
