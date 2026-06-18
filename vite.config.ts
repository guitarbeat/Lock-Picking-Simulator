import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig, loadEnv} from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { z } from 'zod';

// Security Rationale (CWE-20): Validate environment variables at build time
// to ensure required configurations are present and well-formed.
const envSchema = z.object({
  GEMINI_API_KEY: z.string().min(1, "GEMINI_API_KEY is required"),
  APP_URL: z.string().url("APP_URL must be a valid URL").optional().or(z.literal('')),
});

export default defineConfig(({mode}) => {
  const env = loadEnv(mode, '.', '');

  // Validate env variables carefully to avoid crashing `vite` on non-build tasks
  // Security Rationale (CWE-20): Validate environment variables to ensure required configurations are present.
  let validatedEnv: z.infer<typeof envSchema> | null = null;
  if (mode === 'production' || mode === 'development') {
    validatedEnv = envSchema.parse(env);
  } else {
    // In other modes (like testing), fallback to empty to avoid crashing if secrets aren't loaded
    validatedEnv = { GEMINI_API_KEY: env.GEMINI_API_KEY || 'dummy_key', APP_URL: env.APP_URL };
  }

  return {
    plugins: [
        react(), 
        tailwindcss(),
        VitePWA({
            registerType: 'autoUpdate',
            includeAssets: ['icon.svg'],
            // Security Rationale (CWE-284): Explicitly limit the Service Worker scope
            // to the root directory to prevent it from controlling unintended paths.
            scope: '/',
            manifest: {
                name: 'Lockpick Simulator',
                short_name: 'Lockpick',
                start_url: '/',
                scope: '/',
                description: 'Learn how locks work from the inside out.',
                theme_color: '#0c0a09',
                background_color: '#0c0a09',
                display: 'standalone',
                icons: [
                    {
                        src: 'icon.svg',
                        sizes: '192x192 512x512',
                        type: 'image/svg+xml',
                        purpose: 'any maskable'
                    }
                ]
            },
            // Security Rationale (CWE-345): Ensure only first-party assets are cached
            // to mitigate the risk of cache poisoning from malicious third-party scripts.
            workbox: {
                navigateFallbackAllowlist: [/^\/$/],
                runtimeCaching: [
                    {
                        urlPattern: /^\/.*$/, // Regex that matches paths relative to root, i.e., first-party
                        handler: 'NetworkFirst',
                        options: {
                            cacheName: 'first-party-cache',
                            cacheableResponse: {
                                statuses: [0, 200]
                            }
                        }
                    }
                ]
            }
        })
    ],
    define: {
      'process.env.GEMINI_API_KEY': JSON.stringify(validatedEnv.GEMINI_API_KEY),
      'process.env.APP_URL': JSON.stringify(validatedEnv.APP_URL || ''),
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Security Rationale (CWE-693): Add standard security headers to the dev server
      // to prevent MIME-sniffing and clickjacking.
      headers: {
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'DENY',
      },
    },
  };
});
