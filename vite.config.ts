import { fileURLToPath, URL } from 'node:url'

import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

import { createPortalHandler } from './server/portal.ts'

export default defineConfig(({ mode }) => {
  const env = { ...loadEnv(mode, process.cwd(), ''), ...process.env }
  return {
    plugins: [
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
