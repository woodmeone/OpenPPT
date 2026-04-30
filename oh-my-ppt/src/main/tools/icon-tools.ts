import fs from 'fs'
import path from 'path'
import { app } from 'electron'
import { tool } from '@langchain/core/tools'
import { z } from 'zod'
import log from 'electron-log/main.js'

function resolveResourcesDir(): string {
  try {
    const appPath = app.getAppPath()
    const candidate = path.join(appPath, 'resources')
    if (fs.existsSync(candidate)) return candidate
  } catch {
    log.warn('[icon-tools] app.getAppPath() failed, using cwd fallback')
  }
  const fallback = path.join(process.cwd(), 'resources')
  if (fs.existsSync(fallback)) return fallback
  throw new Error('Cannot resolve resources directory')
}

const ICONS_DIR = path.join(resolveResourcesDir(), 'icons')
const ICONS_INDEX_PATH = path.join(ICONS_DIR, 'icons_index.json')

interface IconLibrary {
  name: string
  style: string
  count: number
  path: string
  usage: string
  categories?: Record<string, string[]>
}

interface IconIndex {
  description: string
  libraries: IconLibrary[]
  search_tips: string[]
}

interface IconResult {
  name: string
  library: string
  relativePath: string
  svg: string
}

let iconIndexCache: IconIndex | null = null

function loadIconIndex(): IconIndex {
  if (iconIndexCache) return iconIndexCache
  if (!fs.existsSync(ICONS_INDEX_PATH)) {
    throw new Error(`icons_index.json not found at ${ICONS_INDEX_PATH}`)
  }
  const raw = fs.readFileSync(ICONS_INDEX_PATH, 'utf-8')
  iconIndexCache = JSON.parse(raw) as IconIndex
  return iconIndexCache
}

function searchIcons(keyword: string, limit = 10): IconResult[] {
  const index = loadIconIndex()
  const results: IconResult[] = []
  const lowerKeyword = keyword.toLowerCase()

  for (const lib of index.libraries) {
    const libPath = path.join(ICONS_DIR, lib.path)
    if (!fs.existsSync(libPath)) continue

    const files = fs.readdirSync(libPath).filter((f) => f.endsWith('.svg'))
    for (const file of files) {
      const name = file.replace('.svg', '')
      if (name.toLowerCase().includes(lowerKeyword)) {
        try {
          const svg = fs.readFileSync(path.join(libPath, file), 'utf-8')
          results.push({
            name,
            library: lib.name,
            relativePath: `${lib.path}${file}`,
            svg
          })
        } catch {
          continue
        }
      }
    }

    if (results.length >= limit) break
  }

  return results.slice(0, limit)
}

function listCategories(): Record<string, string[]> {
  const index = loadIconIndex()
  const allCategories: Record<string, string[]> = {}
  for (const lib of index.libraries) {
    if (lib.categories) {
      for (const [cat, icons] of Object.entries(lib.categories)) {
        if (!allCategories[cat]) allCategories[cat] = []
        allCategories[cat].push(...icons)
      }
    }
  }
  return allCategories
}

export function selectIconTool() {
  return tool(
    async ({ keyword, library, limit }) => {
      const results = searchIcons(keyword, limit ?? 10)

      if (library) {
        const filtered = results.filter((r) => r.library === library)
        return JSON.stringify({
          total: filtered.length,
          keyword,
          library,
          icons: filtered.map((r) => ({ name: r.name, library: r.library, relativePath: r.relativePath })),
          inlineSvgAvailable: true
        })
      }

      return JSON.stringify({
        total: results.length,
        keyword,
        icons: results.map((r) => ({ name: r.name, library: r.library, relativePath: r.relativePath })),
        inlineSvgAvailable: results.length > 0
      })
    },
    {
      name: 'select_icon',
      description:
        'Search available SVG icons by keyword (e.g. "chart", "user", "arrow", "star"). Returns icon names, source library, and relative paths. Use these icons in generated slides by referencing the relative path: e.g., <img src="icons/tabler-outline/chart-bar.svg" style="width:24px;height:24px">.',
      schema: z.object({
        keyword: z.string().describe('Search keyword for icon name, e.g. "chart", "user", "arrow", "star"'),
        library: z
          .enum(['tabler-outline', 'tabler-filled', 'chunk'])
          .optional()
          .describe('Optional: filter to a specific icon library'),
        limit: z.number().min(1).max(20).optional().describe('Max results, default 10')
      })
    }
  )
}

export function listIconCategoriesTool() {
  return tool(
    async () => {
      const categories = listCategories()
      return JSON.stringify({
        categories: Object.keys(categories),
        details: Object.fromEntries(
          Object.entries(categories).map(([cat, icons]) => [cat, `${icons.length} icons available`])
        )
      })
    },
    {
      name: 'list_icon_categories',
      description:
        'List all available icon categories (e.g. "arrows", "data", "ui", "commerce"). Use this to discover what types of icons are available before searching with select_icon.',
      schema: z.object({})
    }
  )
}
