/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      '/api/v1': process.env.CAIMEX_BACKEND_URL ?? 'http://localhost:8000',
      '/api': `http://localhost:${process.env.CAIMEX_NODE_PORT ?? '8787'}`,
    },
  },
  preview: {
    proxy: {
      '/api/v1': process.env.CAIMEX_BACKEND_URL ?? 'http://localhost:8000',
      '/api': `http://localhost:${process.env.CAIMEX_NODE_PORT ?? '8787'}`,
    },
  },
  build: {
    chunkSizeWarningLimit: 1200,
  },
  test: {
    include: ['src/**/*.test.ts', 'server/**/*.test.ts'],
    environment: 'node',
  },
});
