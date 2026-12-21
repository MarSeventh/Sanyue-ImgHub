const { defineConfig } = require('@vue/cli-service');
const AutoImport = require('unplugin-auto-import/webpack').default
const Components = require('unplugin-vue-components/webpack').default
const { ElementPlusResolver } = require('unplugin-vue-components/resolvers');
const CompressionPlugin = require("compression-webpack-plugin")
const path = require('path');

module.exports = defineConfig({
  chainWebpack: config => {
    // 首屏资源独立输出内容哈希，不依赖主应用的运行时和样式加载器。
    const entryDirectory = path.resolve(__dirname, 'src/entry');
    config.module.rule('js').exclude.add(entryDirectory);
    config.module.rule('css').exclude.add(entryDirectory);
    config.module.rule('entry-loader-assets')
      .test(/entry-loader\.(css|js)$/)
      .include.add(entryDirectory).end()
      .type('asset/resource')
      .set('generator', { filename: 'entry/[name].[contenthash:8][ext]' });
    // 图片输出固定以站内根路径开头，交由前端 resolveAssetUrl 按 CDN 能力（如是否支持图片）决定是否拼接 CDN。
    config.module.rule('images').set('generator', {
      filename: 'img/[name].[hash:8][ext]',
      publicPath: '/',
    });
    // 生产提取的 CSS 位于 /css/ 目录，使用相对 publicPath 让 url(../fonts/...) 在同源与 CDN 子路径下均有效。
    if (process.env.NODE_ENV === 'production') {
      ['css', 'postcss', 'scss', 'sass', 'less', 'stylus'].forEach(ruleName => {
        ['vue-modules', 'vue', 'normal-modules', 'normal'].forEach(oneOfName => {
          const rule = config.module.rule(ruleName).oneOf(oneOfName);
          if (rule.uses.has('extract-css-loader')) {
            rule.use('extract-css-loader').tap(options => ({
              ...options,
              publicPath: '../',
            }));
          }
        });
      });
    }
    config.plugin('html').tap(options => {
      // 显式输出入口脚本，避免 CDN 延迟执行打乱主题、加载动画与应用的启动顺序。
      options[0].inject = false;
      options[0].entryConfigUrl = process.env.NODE_ENV === 'production' ? '/api/userConfig' : '/api/api/userConfig';
      // 保留服务端注入前端资源 CDN 配置的占位注释，同时保持生产环境 HTML 压缩。
      if (process.env.NODE_ENV === 'production' && options[0].minify !== false) {
        options[0].minify = {
          collapseWhitespace: true,
          keepClosingSlash: true,
          removeComments: true,
          removeRedundantAttributes: true,
          removeScriptTypeAttributes: true,
          removeStyleLinkTypeAttributes: true,
          useShortDoctype: true,
          ...(typeof options[0].minify === 'object' ? options[0].minify : {}),
          ignoreCustomComments: [/^__SANYUE_ASSET_CDN_(?:START|END)__$/],
        };
      }
      return options;
    });
  },
  configureWebpack: {
    plugins: [
      new CompressionPlugin(),
      AutoImport({
        resolvers: [ElementPlusResolver()],
      }),
      Components({
        resolvers: [ElementPlusResolver()],
      }),
    ],
  },
  devServer: {
    port: 3000,
    proxy: {
      '/api': {
        target: process.env.VUE_APP_BACKEND_URL,
        changeOrigin: true,
        pathRewrite: {
          '^/api': '',
        },
      },
    },
  },
  transpileDependencies: true,
});
