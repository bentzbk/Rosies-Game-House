import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';
import {viteSingleFile} from 'vite-plugin-singlefile';

const d = new Date();
const stamp = `${(process.env.GITHUB_SHA || 'local').slice(0, 7)} ${d.toISOString().slice(5, 16).replace('T', ' ')}Z`;

export default defineConfig(() => ({
  base: './',
  define: {__BUILD_ID__: JSON.stringify(stamp)},
  plugins: [
    react(),
    tailwindcss(),
    viteSingleFile(),
    {
      name: 'version-json',
      generateBundle() {
        this.emitFile({type: 'asset', fileName: 'version.json', source: JSON.stringify({build: stamp})});
      },
    },
  ],
  resolve: {alias: {'@': path.resolve(__dirname, '.')}},
}));