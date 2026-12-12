import { getWebpackPublicPath, loadChunkWithFallback } from './utils/assetCdn';

/* global __webpack_public_path__:writable, __webpack_chunk_load__:writable */
const publicPath = getWebpackPublicPath();
__webpack_public_path__ = publicPath;

if (publicPath !== '/') {
  const loadChunk = __webpack_chunk_load__;
  __webpack_chunk_load__ = (...args) => loadChunkWithFallback(publicPath, (path) => {
    // Webpack 同步生成 JS / CSS 地址。只在创建请求时切换路径，不影响并发分包。
    __webpack_public_path__ = path;
    try {
      return loadChunk(...args);
    } finally {
      __webpack_public_path__ = publicPath;
    }
  });
}
