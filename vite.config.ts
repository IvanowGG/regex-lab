import { defineConfig } from 'vite';
import solid from 'vite-plugin-solid';

// GitHub Pages serves the site from /<repo>/; override with BASE_PATH (e.g. "./" for a portable build).
export default defineConfig(({ command, isPreview }) => ({
  base: command === 'build' || isPreview ? (process.env.BASE_PATH ?? '/regex-lab/') : '/',
  plugins: [solid()],
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
  },
}));
