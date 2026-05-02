import express from 'express'
import { createServer } from 'http'
import { WebSocketServer, type WebSocket } from 'ws'
import path from 'path'
import fs from 'fs'
import { PPTDatabase } from '../main/db/database'
import { createWebContext } from './web-context'
import apiRoutes from './routes'

const PORT = parseInt(process.env.PORT || '3000', 10)
const HOST = process.env.HOST || '0.0.0.0'
const DB_PATH = process.env.DB_PATH || path.join(process.cwd(), 'data', 'ohmyppt.db')
const STORAGE_PATH = process.env.STORAGE_PATH || path.join(process.cwd(), 'data', 'sessions')

const app = express()
const server = createServer(app)
const wss = new WebSocketServer({ server })

app.use(express.json({ limit: '50mb' }))
app.use(express.urlencoded({ extended: true }))

// CORS for dev
app.use((_req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*')
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS')
  res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization')
  next()
})

app.use('/api', apiRoutes)

// Serve static frontend
const frontendDists = [
  path.join(process.cwd(), 'out', 'web-renderer'),
  path.join(process.cwd(), 'out', 'renderer'),
]
const frontendDist = frontendDists.find(d => fs.existsSync(path.join(d, 'index.html'))) || frontendDists[0]
if (fs.existsSync(path.join(frontendDist, 'index.html'))) {
  console.log('[server] Serving frontend from', frontendDist)
  app.use(express.static(frontendDist))
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(frontendDist, 'index.html'))
  })
} else {
  console.log('[server] No frontend build found. Run: pnpm web:build')
  app.get('/', (_req, res) => {
    res.json({ message: 'API server running. Frontend not built. Run: pnpm web:build', api: '/api' })
  })
}

// WebSocket for generation progress
const clients = new Set<WebSocket>()

wss.on('connection', (ws: WebSocket) => {
  clients.add(ws)
  console.log('[ws] client connected, total:', clients.size)

  ws.send(JSON.stringify({ type: 'connected', message: 'WebSocket connected' }))

  ws.on('close', () => {
    clients.delete(ws)
    console.log('[ws] client disconnected, total:', clients.size)
  })

  ws.on('error', (err) => {
    console.error('[ws] error:', err.message)
    clients.delete(ws)
  })
})

function broadcastProgress(event: unknown): void {
  const message = JSON.stringify(event)
  for (const client of clients) {
    if (client.readyState === 1) {
      client.send(message)
    }
  }
}

async function start(): Promise<void> {
  console.log('[server] initializing PPT Fusion Web Server...')

  const dbDir = path.dirname(DB_PATH)
  if (!fs.existsSync(dbDir)) fs.mkdirSync(dbDir, { recursive: true })
  if (!fs.existsSync(STORAGE_PATH)) fs.mkdirSync(STORAGE_PATH, { recursive: true })

  const db = new PPTDatabase(DB_PATH)
  await db.init()
  await db.seedStylesFromResources()

  const agentManager = null as any // Agent manager needs provider configuration from settings

  createWebContext(db, agentManager, STORAGE_PATH)

  server.listen(PORT, HOST, () => {
    console.log(`[server] PPT Fusion Web Server running at http://${HOST}:${PORT}`)
    console.log(`[server] API: http://${HOST}:${PORT}/api`)
    console.log(`[server] WebSocket: ws://${HOST}:${PORT}`)
    console.log(`[server] Storage: ${STORAGE_PATH}`)
    console.log(`[server] Database: ${DB_PATH}`)
  })
}

start().catch((err) => {
  console.error('[server] failed to start:', err)
  process.exit(1)
})

export { broadcastProgress }
