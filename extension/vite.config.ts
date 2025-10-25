import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

// Simple plugin to inject bundled JS into HTML
const injectScriptPlugin = () => ({
  name: 'inject-script',
  generateBundle(options, bundle) {
    Object.keys(bundle).forEach(fileName => {
      if (fileName.endsWith('.html')) {
        const html = bundle[fileName] as any;
        // Find <script type="module" src="./main.tsx"> and replace with bundled JS
        if (html.source.includes('main.tsx')) {
          const jsEntry = Object.keys(bundle).find(key => key.endsWith('.js') && !key.includes('vendor'));
          if (jsEntry) {
            html.source = html.source.replace(
              /<script type="module" src="\.\.\/src\/[^"]*main\.tsx"><\/script>/g,
              `<script type="module" src="/${jsEntry}"></script>`
            );
          }
        }
      }
    });
  },
});

export default defineConfig({
  plugins: [react(), injectScriptPlugin()],  // Fix: Tambah inject plugin
  root: 'src',
  publicDir: '../public',
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    assetsInlineLimit: 0,  // Fix: Jangan inline, bundle separate JS
    rollupOptions: {
      input: {
        background: path.resolve(__dirname, 'src/background/index.ts'),
        popup: path.resolve(__dirname, 'src/popup/index.html'),
        options: path.resolve(__dirname, 'src/options/index.html'),
        blocked: path.resolve(__dirname, 'src/blocked/index.html'),
      },
      output: {
        entryFileNames: (chunkInfo) => {
          if (chunkInfo.name === 'background') return 'background/index.js';
          return 'assets/[name]-[hash].js';  // Fix: Hashed JS untuk module
        },
        assetFileNames: (assetInfo) => {
          if (assetInfo.name?.endsWith('.html')) return '[name]/index.html';
          return 'assets/[name]-[hash].[ext]';
        },
      },
      external: [],  // Bundle React
    },
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
  optimizeDeps: {
    include: ['react', 'react-dom'],
  },
});