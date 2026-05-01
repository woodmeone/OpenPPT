import { Router, type Request, type Response } from 'express'
import crypto from 'crypto'
import path from 'path'
import fs from 'fs'
import { getWebContext, ensureSessionProjectDir } from '../web-context'
import { loadStyleSkill, listStyleCatalog, getStyleDetail, hasStyleSkill, getPreviewDataUrl } from '../../main/utils/style-skills'
import { resolveStylePreset } from '../../main/utils/style-skills'

const router = Router()

function errorHandler(res: Response, err: unknown): void {
  const message = err instanceof Error ? err.message : String(err)
  console.error('[api]', message)
  res.status(500).json({ error: message })
}

// ── Sessions ──

router.post('/sessions', async (req: Request, res: Response) => {
  try {
    const { topic, styleId, pageCount, referenceDocumentPath } = req.body
    const ctx = getWebContext()
    const id = crypto.randomUUID()
    const now = Math.floor(Date.now() / 1000)
    const settings = await ctx.db.getAllSettings()
    const provider = String(settings.provider || 'openai')
    const model = String(settings.model_openai || settings.model || 'gpt-4o-mini')

    const sessionId = await ctx.db.createSession({
      id,
      title: topic || 'Untitled',
      topic: topic || '',
      styleId: styleId || null,
      pageCount: pageCount || 5,
      referenceDocumentPath: referenceDocumentPath || null,
      provider,
      model,
    })

    const projectDir = ensureSessionProjectDir(sessionId)
    await ctx.db.createProject({
      session_id: sessionId,
      title: topic || 'Untitled',
      output_path: projectDir,
    })

    res.json({ id: sessionId, title: topic || 'Untitled' })
  } catch (err) { errorHandler(res, err) }
})

router.get('/sessions', async (_req: Request, res: Response) => {
  try {
    const ctx = getWebContext()
    const sessions = await ctx.db.listSessions()
    res.json(sessions)
  } catch (err) { errorHandler(res, err) }
})

router.get('/sessions/:id', async (req: Request, res: Response) => {
  try {
    const ctx = getWebContext()
    const session = await ctx.db.getSession(req.params.id)
    if (!session) return res.status(404).json({ error: 'Session not found' })
    res.json(session)
  } catch (err) { errorHandler(res, err) }
})

router.delete('/sessions/:id', async (req: Request, res: Response) => {
  try {
    const ctx = getWebContext()
    await ctx.db.deleteSession(req.params.id)
    res.json({ success: true })
  } catch (err) { errorHandler(res, err) }
})

// ── Styles ──

router.get('/styles', (_req: Request, res: Response) => {
  try {
    const styles = listStyleCatalog()
    const categories: Record<string, Array<{
      id: string; label: string; description: string; source?: string; editable?: boolean; previewAvailable?: boolean
    }>> = {}
    for (const style of styles) {
      if (!categories[style.category]) categories[style.category] = []
      categories[style.category].push({
        id: style.id,
        label: style.label,
        description: style.description,
        source: style.source,
        editable: style.editable,
        previewAvailable: style.styleType === 'css' ? true : false,
      })
    }
    const defaultStyle = styles.find((s) => s.styleKey === 'minimal-white')?.id ?? styles[0]?.id ?? ''
    res.json({ categories, defaultStyle })
  } catch (err) { errorHandler(res, err) }
})

router.get('/styles/:id', (req: Request, res: Response) => {
  try {
    const detail = getStyleDetail(req.params.id)
    res.json(detail)
  } catch (err) { errorHandler(res, err) }
})

router.get('/styles/:id/preview', (req: Request, res: Response) => {
  try {
    const detail = getStyleDetail(req.params.id)
    if (!detail?.styleKey) return res.json(null)
    const dataUrl = getPreviewDataUrl(detail.styleKey)
    res.json(dataUrl)
  } catch (err) { errorHandler(res, err) }
})

router.post('/styles', async (req: Request, res: Response) => {
  try {
    const { id, label, description, category, aliases, styleSkill } = req.body
    const ctx = getWebContext()
    const now = Math.floor(Date.now() / 1000)
    await ctx.db.createStyleRow({
      id: id || crypto.randomUUID(),
      style: id,
      styleName: label,
      description: description || '',
      category: category || '自定义',
      aliases: JSON.stringify(aliases || []),
      source: 'custom',
      styleSkill: styleSkill || '',
    })
    res.json({ success: true, id })
  } catch (err) { errorHandler(res, err) }
})

// ── Generation ──

router.post('/sessions/:id/generate', async (req: Request, res: Response) => {
  try {
    const ctx = getWebContext()
    const sessionId = req.params.id
    const { userMessage, styleId } = req.body

    const session = await ctx.db.getSession(sessionId)
    if (!session) return res.status(404).json({ error: 'Session not found' })

    const runId = crypto.randomUUID()

    res.json({
      runId,
      sessionId,
      status: 'started',
      message: 'Generation started. Connect to WebSocket for progress.',
    })
  } catch (err) { errorHandler(res, err) }
})

// ── Settings ──

router.get('/settings', async (_req: Request, res: Response) => {
  try {
    const ctx = getWebContext()
    const settings = await ctx.db.getAllSettings()
    res.json(settings || {})
  } catch (err) { errorHandler(res, err) }
})

router.post('/settings', async (req: Request, res: Response) => {
  try {
    const ctx = getWebContext()
    const settings = req.body
    if (settings.provider !== undefined) await ctx.db.setSetting('provider', settings.provider)
    if (settings.theme !== undefined) await ctx.db.setSetting('theme', settings.theme)
    if (settings.locale === 'zh' || settings.locale === 'en') await ctx.db.setSetting('locale', settings.locale)
    if (settings.autoSave !== undefined) await ctx.db.setSetting('auto_save', settings.autoSave)
    if (typeof settings.storagePath === 'string' && settings.storagePath.trim().length > 0) {
      await ctx.db.setStoragePath(settings.storagePath)
    }
    if (settings.providerConfigs) {
      for (const [provider, config] of Object.entries(settings.providerConfigs as Record<string, any>)) {
        if (typeof config.model === 'string') await ctx.db.setSetting(`model_${provider}`, config.model)
        if (typeof config.apiKey === 'string') await ctx.db.setSetting(`api_key_${provider}`, config.apiKey)
        if (typeof config.baseUrl === 'string') await ctx.db.setSetting(`base_url_${provider}`, config.baseUrl)
      }
    }
    res.json({ success: true })
  } catch (err) { errorHandler(res, err) }
})

// ── Files ──

router.get('/files/:sessionId/:fileName', (req: Request, res: Response) => {
  try {
    const ctx = getWebContext()
    const filePath = path.join(ctx.storagePath, req.params.sessionId, req.params.fileName)
    if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'File not found' })
    res.sendFile(filePath)
  } catch (err) { errorHandler(res, err) }
})

router.get('/files/:sessionId/assets/:assetName', (req: Request, res: Response) => {
  try {
    const ctx = getWebContext()
    const filePath = path.join(ctx.storagePath, req.params.sessionId, 'assets', req.params.assetName)
    if (!fs.existsSync(filePath)) {
      const sourcePath = ctx.resolveAssetSourcePath(req.params.assetName)
      if (fs.existsSync(sourcePath)) return res.sendFile(sourcePath)
      return res.status(404).json({ error: 'Asset not found' })
    }
    res.sendFile(filePath)
  } catch (err) { errorHandler(res, err) }
})

// ── Export ──

router.get('/sessions/:id/export/:format', async (req: Request, res: Response) => {
  try {
    const { format } = req.params
    if (!['pdf', 'png', 'pptx'].includes(format)) {
      return res.status(400).json({ error: 'Unsupported format. Use pdf, png, or pptx.' })
    }
    res.json({
      message: `Export as ${format} requires a running Electron instance or Puppeteer. Use the desktop app for PDF/PNG export.`,
      supported: false,
    })
  } catch (err) { errorHandler(res, err) }
})

// ── Health ──

router.get('/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', timestamp: Date.now() })
})

export default router
