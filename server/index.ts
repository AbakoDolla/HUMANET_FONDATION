import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { extname, join, normalize, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

import { createPortalHandler } from './portal.ts'

const root = resolve(fileURLToPath(new URL('..', import.meta.url)))
const distDir = join(root, 'dist')
const port = Number(process.env.PORT ?? 3000)
const portal = createPortalHandler()
const confirm = createPortalHandler(process.env, true)

const contentTypes: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
}

function safePath(pathname: string) {
  try {
    const target = normalize(join(distDir, decodeURIComponent(pathname)))
    return target === distDir || target.startsWith(distDir + sep) ? target : null
  } catch {
    return null
  }
}

function cacheControl(filePath: string) {
  if (filePath.endsWith('.html')) return 'no-cache'
  if (filePath.startsWith(join(distDir, 'assets') + sep)) {
    return /-[A-Za-z0-9_-]{8,}\.(?:js|css|woff2?)$/.test(filePath)
      ? 'public, max-age=31536000, immutable'
      : 'public, max-age=604800'
  }
  return 'public, max-age=3600'
}

async function serveFile(req: IncomingMessage, res: ServerResponse, filePath: string, size: number, status = 200) {
  res.statusCode = status
  res.setHeader('Content-Type', contentTypes[extname(filePath).toLowerCase()] ?? 'application/octet-stream')
  res.setHeader('Content-Length', size)
  res.setHeader('Cache-Control', cacheControl(filePath))
  if (req.method === 'HEAD') {
    res.end()
    return
  }
  await new Promise<void>((resolvePromise, reject) => {
    createReadStream(filePath)
      .on('error', reject)
      .on('end', resolvePromise)
      .pipe(res)
  })
}

async function handle(req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url ?? '/', 'http://localhost')

  if (url.pathname === '/api/portal' || url.pathname === '/api/confirm') {
    if (url.pathname === '/api/portal') return portal(req, res)
    return confirm(req, res)
  }
  if (url.pathname.startsWith('/api/')) {
    res.statusCode = 404
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.end(JSON.stringify({ error: 'Service introuvable.' }))
    return
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.statusCode = 405
    res.setHeader('Allow', 'GET, HEAD')
    res.end('Méthode non autorisée.')
    return
  }

  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')

  const requested = safePath(url.pathname === '/' ? '/index.html' : url.pathname)
  if (requested) {
    const info = await stat(requested).catch(() => null)
    if (info?.isFile()) return serveFile(req, res, requested, info.size)
  }

  const routePath = url.pathname.replace(/\/+$/, '') || '/'
  if (routePath !== '/') {
    const routeIndex = safePath(`${routePath}/index.html`)
    if (routeIndex) {
      const routeInfo = await stat(routeIndex).catch(() => null)
      if (routeInfo?.isFile()) return serveFile(req, res, routeIndex, routeInfo.size)
    }
  }

  if (/\.[a-z0-9]+$/i.test(url.pathname)) {
    res.statusCode = 404
    res.setHeader('Content-Type', 'text/plain; charset=utf-8')
    res.end('Fichier introuvable.')
    return
  }

  const index = join(distDir, 'index.html')
  const indexInfo = await stat(index).catch(() => null)
  if (!indexInfo?.isFile()) {
    res.statusCode = 503
    res.setHeader('Content-Type', 'text/plain; charset=utf-8')
    res.end('Interface non construite. Exécutez pnpm build avant de démarrer le serveur.')
    return
  }
  return serveFile(req, res, index, indexInfo.size, routePath === '/' ? 200 : 404)
}

const server = createServer((req, res) => {
  void handle(req, res).catch((error: unknown) => {
    console.error('[server]', error)
    if (!res.headersSent) {
      res.statusCode = 500
      res.setHeader('Content-Type', 'text/plain; charset=utf-8')
      res.end('Une erreur est survenue.')
    } else {
      res.destroy()
    }
  })
})

server.listen(port, '0.0.0.0', () => {
  console.log(`[humanet] Serveur prêt sur le port ${port}`)
})

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    server.close(() => process.exit(0))
  })
}
