import { defineConfig } from 'vite';
import { devvit } from '@devvit/start/vite';

export default defineConfig({
  plugins: [
    devvit({
      client: {
        build: {
          sourcemap: false,
          chunkSizeWarningLimit: 3000,
          rollupOptions: {
            output: {
              manualChunks(id) {
                if (id.includes('node_modules/phaser/')) {
                  return 'phaser';
                }
                return undefined;
              },
            },
          },
        },
      },
    }),
  ],
});
