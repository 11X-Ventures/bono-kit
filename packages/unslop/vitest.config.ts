import {fileURLToPath} from 'node:url';
import {defineConfig} from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@heybono/voice': fileURLToPath(new URL('../voice/src/index.ts', import.meta.url)),
    },
  },
});
