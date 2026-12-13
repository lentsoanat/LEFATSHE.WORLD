import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'favicon.ico',
          'apple-touch-icon.png',
          'icon.svg',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
        ],
        manifest: {
          id: '/',
          name: 'LEFATSHE.WORLD — Interactive World Data Atlas',
          short_name: 'LEFATSHE',
          description:
            'Explore every country worldwide with offline-ready 2D & 3D World Atlas maps, live public data, and top 10 live radio broadcasts per country.',
          theme_color: '#070B14',
          background_color: '#070B14',
          display: 'standalone',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          // Precache only the tiny shell; route chunks & assets cache on demand via runtimeCaching
          // so first-time landing page visitors never download megabytes of unused app code.
          globPatterns: ['index.html', 'manifest.webmanifest', 'favicon.ico', 'icon.svg'],
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [/^\/api\//],
          cleanupOutdatedCaches: true,
          runtimeCaching: [
            {
              // Base 50m & 110m World Atlas TopoJSON geometry (local proxy + CDN mirrors)
              urlPattern: ({ url }) =>
                url.pathname === '/api/world-atlas' ||
                url.pathname === '/api/world-atlas-lite' ||
                /^https:\/\/(cdn\.jsdelivr\.net|unpkg\.com)\/npm\/world-atlas@2\/countries-(50m|110m)\.json/i.test(
                  url.href
                ),
              handler: 'CacheFirst',
              options: {
                cacheName: 'lefatshe-atlas-geometry-v1',
                expiration: {
                  maxEntries: 8,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              // Critical country metadata
              urlPattern: ({ url }) => url.pathname.startsWith('/api/countries/'),
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'lefatshe-atlas-metadata-v1',
                expiration: {
                  maxEntries: 16,
                  maxAgeSeconds: 60 * 60 * 24 * 7,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              // Country flag assets for crisp offline drawer and search rendering
              urlPattern: /^https:\/\/flagcdn\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'lefatshe-atlas-flags-v1',
                expiration: {
                  maxEntries: 320,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              // Global overview metrics, country indicators, dossiers, official stats & radio directories
              urlPattern: ({ url }) =>
                url.pathname === '/api/overview-metrics' ||
                url.pathname.startsWith('/api/country-indicators/') ||
                url.pathname.startsWith('/api/country-dossier/') ||
                url.pathname.startsWith('/api/official-stats/') ||
                url.pathname === '/api/radio/stations',
              handler: 'NetworkFirst',
              options: {
                cacheName: 'lefatshe-atlas-country-data-v1',
                networkTimeoutSeconds: 8,
                expiration: {
                  maxEntries: 160,
                  maxAgeSeconds: 60 * 60 * 24 * 3,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              // App shell navigation pages (enables offline reload on / and /atlas with any query params)
              urlPattern: ({ request, url }) =>
                request.mode === 'navigate' && !url.pathname.startsWith('/api/'),
              handler: 'NetworkFirst',
              options: {
                cacheName: 'lefatshe-app-shell-v1',
                networkTimeoutSeconds: 3,
                matchOptions: {
                  ignoreSearch: true,
                },
                expiration: {
                  maxEntries: 16,
                  maxAgeSeconds: 60 * 60 * 24 * 7,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              // Same-origin production static assets (never cache Vite dev pre-bundled deps to prevent mismatched ?v= React instances)
              urlPattern: ({ request, url }) =>
                url.origin === self.location.origin &&
                !url.pathname.startsWith('/api/') &&
                !url.pathname.startsWith('/node_modules/') &&
                !url.pathname.startsWith('/@') &&
                ['script', 'style', 'worker', 'font', 'image'].includes(request.destination),
              handler: 'NetworkFirst',
              options: {
                cacheName: 'lefatshe-static-assets-v2',
                networkTimeoutSeconds: 12,
                expiration: {
                  maxEntries: 250,
                  maxAgeSeconds: 60 * 60 * 24 * 7,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 16,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: true,
          type: 'module',
          navigateFallback: 'index.html',
        },
      }),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      dedupe: [
        'react',
        'react-dom',
        'react/jsx-runtime',
        'react/jsx-dev-runtime',
        // One d3-selection copy so d3-transition's prototype patch lands on
        // the selection the Industries chart actually uses.
        'd3-selection',
        'd3-transition',
      ],
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    optimizeDeps: {
      include: [
        'react',
        'react/jsx-runtime',
        'react/jsx-dev-runtime',
        'react-dom',
        'react-dom/client',
        'motion/react',
        'lucide-react',
        'd3',
        'd3-geo',
        'd3-selection',
        'd3-transition',
        'hls.js',
        'recharts',
        'three',
        'three/addons/controls/OrbitControls.js',
        'topojson-client',
      ],
    },
    build: {
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              { name: 'three', test: /node_modules[\\/]three[\\/]/ },
              {
                // Keep the selection prototype and its transition patch in one
                // chunk so the Industries tab cannot run before the patch.
                name: 'd3-motion',
                test: /node_modules[\\/](d3-selection|d3-transition)[\\/]/,
              },
              {
                name: 'charts',
                test: /node_modules[\\/](recharts|d3-shape|d3-scale|d3-array)[\\/]/,
              },
            ],
          },
        },
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
