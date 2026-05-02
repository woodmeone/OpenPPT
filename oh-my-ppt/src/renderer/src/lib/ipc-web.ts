export type {
  StyleCategory,
  StyleDetail,
  StyleListItem,
  GenerateRunStateSnapshot,
  ExportDeckResult,
  UploadAssetsPayload,
  UpdateElementLayoutPayload,
  CreateSessionPayload,
} from './ipc'

const API_BASE = '/api'

type WsCallback = (...args: any[]) => void

const wsCallbacks = new Map<string, Set<WsCallback>>()
let ws: WebSocket | null = null
let wsReconnectTimer: ReturnType<typeof setTimeout> | null = null

function getWs(): WebSocket {
  if (ws && ws.readyState === WebSocket.OPEN) return ws

  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
  const wsUrl = `${protocol}//${window.location.host}`
  ws = new WebSocket(wsUrl)

  ws.onopen = () => {
    console.log('[ipc-web] WebSocket connected')
    if (wsReconnectTimer) { clearTimeout(wsReconnectTimer); wsReconnectTimer = null }
  }

  ws.onmessage = (event) => {
    try {
      const data = JSON.parse(event.data)
      if (data.type) {
        const cbs = wsCallbacks.get(data.type)
        if (cbs) cbs.forEach((cb) => cb(data.payload || data))
      }
    } catch {}
  }

  ws.onclose = () => {
    ws = null
    wsReconnectTimer = setTimeout(() => getWs(), 3000)
  }

  ws.onerror = () => {
    ws?.close()
  }

  return ws
}

async function invoke<T = any>(channel: string, ...args: any[]): Promise<T> {
  const [method, path] = channelToHttp(channel)
  const url = `${API_BASE}${path}`

  try {
    let response: Response
    if (method === 'GET') {
      response = await fetch(url)
    } else if (method === 'DELETE') {
      response = await fetch(url, { method: 'DELETE' })
    } else {
      response = await fetch(url, {
        method: method || 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: args.length > 0 ? JSON.stringify(args[0]) : undefined,
      })
    }

    if (!response.ok) {
      const err = await response.json().catch(() => ({ error: response.statusText }))
      throw new Error(err.error || `HTTP ${response.status}`)
    }

    return await response.json()
  } catch (err) {
    if (err instanceof TypeError && err.message.includes('fetch')) {
      throw new Error('Server not reachable. Please ensure the web server is running.')
    }
    throw err
  }
}

function channelToHttp(channel: string): [string, string] {
  const mapping: Record<string, [string, string]> = {
    'session:create':       ['POST',    '/sessions'],
    'session:list':         ['GET',     '/sessions'],
    'session:get':          ['GET',     (id: string) => `/sessions/${id}`],
    'session:delete':       ['DELETE',  (id: string) => `/sessions/${id}`],
    'styles:get':           ['GET',     '/styles'],
    'styles:getDetail':     ['GET',     (id: string) => `/styles/${id}`],
    'styles:getPreview':    ['GET',     (id: string) => `/styles/${id}/preview`],
    'styles:create':        ['POST',    '/styles'],
    'styles:list':          ['GET',     '/styles'],
    'settings:get':         ['GET',     '/settings'],
    'settings:save':        ['POST',    '/settings'],
  }

  const entry = mapping[channel]
  if (!entry) return ['POST', `/${channel.replace(/:/g, '/')}`]

  if (typeof entry[1] === 'function') return [entry[0], '']
  return [entry[0], entry[1]]
}

function onChannel(channel: string, callback: WsCallback): () => void {
  getWs()
  if (!wsCallbacks.has(channel)) {
    wsCallbacks.set(channel, new Set())
  }
  wsCallbacks.get(channel)!.add(callback)
  return () => {
    wsCallbacks.get(channel)?.delete(callback)
  }
}

const ipcWeb = {
  invoke,

  createSession: (data: any) => invoke('session:create', data),
  listSessions: () => invoke('session:list'),
  getSession: (id: string) => invoke('session:get', id),
  deleteSession: (id: string) => invoke('session:delete', id),

  getStyles: () => invoke('styles:get'),
  getStyleDetail: (id: string) => invoke('styles:getDetail', id),
  getStylePreview: (id: string) => invoke('styles:getPreview', id),
  createStyle: (data: any) => invoke('styles:create', data),
  listStyles: () => invoke('styles:list'),
  recommendStyles: (topic: string) => invoke('styles:recommend', topic),

  getSettings: () => invoke('settings:get'),
  saveSettings: (data: any) => invoke('settings:save', data),

  onGenerateChunk: (cb: WsCallback) => onChannel('generate:chunk', cb),
  onPptxImportProgress: (cb: WsCallback) => onChannel('pptx:import:progress', cb),

  // Stubs for features not yet available in web mode
  startGenerate: () => Promise.resolve({ runId: '', alreadyRunning: false }),
  retryFailedPages: () => Promise.resolve({ runId: '' }),
  getGenerateState: () => Promise.resolve({ status: 'idle' }),
  cancelGenerate: () => Promise.resolve({}),
  uploadAssets: () => Promise.resolve({ paths: [] }),
  chooseAndUploadAssets: () => Promise.resolve({ paths: [] }),
  parseDocumentPlan: () => Promise.resolve({ topic: '', pageCount: 5, briefText: '', files: [] }),
  importPptx: () => Promise.resolve({ sessionId: '', pageCount: 0, warnings: [] }),
  exportPdf: () => Promise.resolve({ success: false, message: 'Export requires Electron desktop' }),
  exportPng: () => Promise.resolve({ success: false, message: 'Export requires Electron desktop' }),
  exportPptx: () => Promise.resolve({ success: false, message: 'Export requires Electron desktop' }),
  verifyApiKey: () => Promise.resolve({ valid: true, message: 'OK' }),
  chooseStoragePath: () => Promise.resolve({ path: null }),
  updateStyle: () => Promise.resolve({ success: true }),
  deleteStyle: () => Promise.resolve({ success: true }),
  loadPreview: () => Promise.resolve({ html: '' }),
  loadPagePreview: () => Promise.resolve({ html: '' }),
  updateElementLayout: () => Promise.resolve({}),
  updateSessionTitle: () => Promise.resolve({}),
  openFile: () => Promise.resolve({}),
  revealFile: () => Promise.resolve({}),
  openInBrowser: () => Promise.resolve({}),
  saveFile: () => Promise.resolve({}),
  onUpdateAvailable: () => () => {},
}

export { ipcWeb as ipc }
