import { defineConfig } from 'vitest/config';
import { fileURLToPath, URL } from 'node:url';
import { vueScriptPlugin } from './test/helpers/vueScriptPlugin.mjs';

const projectRoot = fileURLToPath(new URL('.', import.meta.url));
export default defineConfig({
  root: projectRoot,
  plugins: [vueScriptPlugin()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: { fs: { strict: false } },
  test: {
    environment: 'happy-dom',
    pool: 'threads',
    dir: projectRoot,
    include: ['test/**/*.test.js'],
    restoreMocks: true,
    unstubGlobals: true,
    unstubEnvs: true,
  },
});

