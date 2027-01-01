// @ts-check
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, envField } from 'astro/config';

// https://astro.build/config
export default defineConfig({
  site: 'https://beltonhistoricalsociety.org',
  output: 'static',
  trailingSlash: 'never',
  prerenderConflictBehavior: 'error',
  prefetch: {
    prefetchAll: true,
  },
  integrations: [
    sitemap(),
  ],
  env: {
    schema: {
      APP_VERSION: envField.string({ context: 'client', access: 'public', default: 'dev' }),
      APPLICATIONINSIGHTS_CONNECTION_STRING: envField.string({ context: 'client', access: 'public', optional: true }),
      APPLICATIONINSIGHTS_PROXY_URL: envField.string({ context: 'client', access: 'public', optional: true }),
    },
  },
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
