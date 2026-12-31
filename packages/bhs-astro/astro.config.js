// @ts-check
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';

// https://astro.build/config
export default defineConfig({
  site: 'https://beltonhistoricalsociety.org',
  output: 'static',
  trailingSlash: 'never',
  prerenderConflictBehavior: 'error',
  integrations: [
    sitemap(),
  ],
  image: {
    remotePatterns: [
      { protocol: 'https', hostname: '*.blob.core.windows.net', pathname: '/photos/**' },
    ],
  },
  vite: {
    plugins: [tailwindcss()],
  },
  server: {
    port: 4322,
  },
});
