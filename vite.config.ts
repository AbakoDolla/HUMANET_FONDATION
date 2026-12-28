import { fileURLToPath, URL } from 'node:url'

import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { weglotPlugin } from '@weglot/translate-react/vite'
import { defineConfig, loadEnv } from 'vite'

import { createPortalHandler } from './server/portal.ts'

export default defineConfig(({ mode }) => {
  const env = { ...loadEnv(mode, process.cwd(), ''), ...process.env }
  const WEGLOT_API_KEY = loadEnv(mode, '.', '').WEGLOT_API_KEY
  return {
    plugins: [
      ...(WEGLOT_API_KEY && mode !== 'test'
        ? [weglotPlugin({ apiKey: WEGLOT_API_KEY, sourceRoot: 'src' })]
        : []),
      react(),
      tailwindcss(),
      {
        name: 'member-portal-api',
        configureServer(server) {
          server.middlewares.use('/api/portal', createPortalHandler(env))
          server.middlewares.use('/api/confirm', createPortalHandler(env, true))
        },
      },
    ],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
  }
})
