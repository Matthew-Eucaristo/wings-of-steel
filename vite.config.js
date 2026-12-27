import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

export default defineConfig(({ mode }) => {
  const portable = mode === 'portable';
  const worker = (path) =>
    fileURLToPath(new URL('./src/' + path, import.meta.url)) + '?worker' + (portable ? '&inline' : '');
  return {
    base: './',
    resolve: {
      alias: {
        '@halvard/forge': worker('entities/forge.worker.js'),
        '@halvard/loom': worker('materials/loom.worker.js'),
      },
    },
    build: {
      outDir: portable ? 'portable/.build' : 'dist',
      assetsDir: 'assets',
      target: 'es2020',
      rollupOptions: {
        output: portable
          ? { inlineDynamicImports: true }
          : {
              manualChunks(id) {
                if (id.includes('/node_modules/three/')) return 'three';
                if (id.includes('/node_modules/lucide/')) return 'icons';
              },
            },
      },
    },
  };
});
