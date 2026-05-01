import path from 'path'
import fs from 'fs'
import type { PPTDatabase } from '../main/db/database'
import type { AgentManager } from '../main/agent'

export interface WebContext {
  db: PPTDatabase
  agentManager: AgentManager
  storagePath: string
  resolveAssetSourcePath: (fileName: string) => string
}

let _ctx: WebContext | null = null

export function createWebContext(
  db: PPTDatabase,
  agentManager: AgentManager,
  storagePath: string,
): WebContext {
  const resourcesDir = path.join(process.cwd(), 'resources')

  _ctx = {
    db,
    agentManager,
    storagePath,
    resolveAssetSourcePath: (fileName: string): string => {
      const sourcePath = path.join(resourcesDir, fileName)
      if (fs.existsSync(sourcePath)) return sourcePath
      throw new Error(`缺少资源文件 ${fileName}。期望路径: ${sourcePath}`)
    },
  }

  return _ctx
}

export function getWebContext(): WebContext {
  if (!_ctx) throw new Error('WebContext not initialized')
  return _ctx
}

export function ensureSessionProjectDir(sessionId: string): string {
  const ctx = getWebContext()
  const dir = path.join(ctx.storagePath, sessionId)
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true })
  }
  return dir
}
