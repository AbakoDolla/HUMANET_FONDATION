import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, URL } from 'node:url'

import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { weglotPlugin } from '@weglot/translate-react/vite'
import { defineConfig, loadEnv } from 'vite'

import { createPortalHandler } from './server/portal.ts'
import {
  INDEXNOW_KEY,
  listSeoRoutes,
  llmsTxt,
  renderSeoDocument,
  robotsTxt,
  sitemapXml,
} from './src/lib/seo.ts'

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
        name: 'humanet-seo',
        apply: 'build',
        async closeBundle() {
          const distDir = resolve(fileURLToPath(new URL('./dist', import.meta.url)))
          const template = await readFile(join(distDir, 'index.html'), 'utf8')
          const lastmod = new Date().toISOString().slice(0, 10)
          for (const route of listSeoRoutes()) {
            const html = renderSeoDocument(template, route)
            const target = route.path === '/'
              ? join(distDir, 'index.html')
              : join(distDir, route.path, 'index.html')
            await mkdir(dirname(target), { recursive: true })
            await writeFile(target, html, 'utf8')
          }
          await writeFile(join(distDir, 'robots.txt'), robotsTxt(), 'utf8')
          await writeFile(join(distDir, 'sitemap.xml'), sitemapXml(lastmod), 'utf8')
          await writeFile(join(distDir, 'llms.txt'), llmsTxt(), 'utf8')
          await writeFile(join(distDir, `${INDEXNOW_KEY}.txt`), INDEXNOW_KEY, 'utf8')
        },
      },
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
