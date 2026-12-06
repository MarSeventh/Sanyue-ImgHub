import { getWebpackPublicPath } from './utils/assetCdn';

/* global __webpack_public_path__ */
// eslint-disable-next-line no-global-assign, camelcase
__webpack_public_path__ = getWebpackPublicPath();
