// Builds the whole app into one self-contained HTML file for static hosting of the demo.
import { defineConfig, mergeConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import base from './vite.config';

export default mergeConfig(base, defineConfig({
  plugins: [viteSingleFile()],
  define: { 'import.meta.env.VITE_STATIC_DEMO': JSON.stringify('1') },
  build: { outDir: 'dist-single', assetsInlineLimit: 100_000_000 },
}));
