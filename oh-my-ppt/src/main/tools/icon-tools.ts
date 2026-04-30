import fs from 'fs'
import path from 'path'
import { app } from 'electron'
import { tool } from '@langchain/core/tools'
import { z } from 'zod'
import log from 'electron-log/main.js'

let _resourcesDir: string | null = null

function resolveResourcesDir(): string {
  if (_resourcesDir) return _resourcesDir
  try {
    const appPath = app.getAppPath()
    const candidate = path.join(appPath, 'resources')
    if (fs.existsSync(candidate)) {
      _resourcesDir = candidate
      return candidate
    }
  } catch {
    log.warn('[icon-tools] app.getAppPath() failed, trying cwd fallback')
  }
  const fallback = path.join(process.cwd(), 'resources')
  if (fs.existsSync(fallback)) {
    _resourcesDir = fallback
    return fallback
  }
  throw new Error('Cannot resolve resources directory')
}

function getIconsDir(): string {
  return path.join(resolveResourcesDir(), 'icons')
}

function getIconsIndexPath(): string {
  return path.join(getIconsDir(), 'icons_index.json')
}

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

const iconIndexSchema = z.object({
  libraries: z.array(
    z.object({
      name: z.string(),
      path: z.string(),
      categories: z.record(z.array(z.string())).optional()
    })
  )
})

let iconIndexCache: IconIndex | null = null

function loadIconIndex(): IconIndex {
  if (iconIndexCache) return iconIndexCache

  const indexPath = getIconsIndexPath()
  if (!fs.existsSync(indexPath)) {
    throw new Error(`icons_index.json not found at ${indexPath}`)
  }

  const raw = fs.readFileSync(indexPath, 'utf-8')
  const parsed = JSON.parse(raw)

  const validation = iconIndexSchema.safeParse(parsed)
  if (!validation.success) {
    throw new Error(`icons_index.json structure invalid: ${validation.error.message}`)
  }

  iconIndexCache = parsed as IconIndex
  return iconIndexCache
}

function searchIcons(keyword: string, limit = 10): IconResult[] {
  const index = loadIconIndex()
  const results: IconResult[] = []
  const lowerKeyword = keyword.toLowerCase()

  for (const lib of index.libraries) {
    const libPath = path.join(getIconsDir(), lib.path)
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

function formatIconResults(results: IconResult[], opts: { includeSvg: boolean }) {
  return results.map((r) => {
    const entry: Record<string, unknown> = {
      name: r.name,
      library: r.library,
      relativePath: r.relativePath
    }
    if (opts.includeSvg) {
      entry.svg = r.svg
    }
    return entry
  })
}

export function selectIconTool() {
  return tool(
    async ({ keyword, library, limit, includeSvg }) => {
      const results = searchIcons(keyword, limit ?? 10)
      const shouldIncludeSvg = includeSvg ?? (library !== undefined)

      let filtered = results
      if (library) {
        filtered = results.filter((r) => r.library === library)
      }

      return JSON.stringify({
        total: filtered.length,
        keyword,
        library: library ?? 'all',
        icons: formatIconResults(filtered, { includeSvg: shouldIncludeSvg }),
        inlineSvgAvailable: shouldIncludeSvg && filtered.length > 0
      })
    },
    {
      name: 'select_icon',
      description:
        'Search available SVG icons by keyword (e.g. "chart", "user", "arrow", "star"). Returns icon names, source library, relative paths, and optionally inline SVG code. When a specific library is chosen, SVG inline code is included for direct use in slides. Reference icons via <img src="icons/..."> or use the inline SVG directly.',
      schema: z.object({
        keyword: z.string().describe('Search keyword for icon name, e.g. "chart", "user", "arrow", "star"'),
        library: z
          .enum(['tabler-outline', 'tabler-filled', 'chunk'])
          .optional()
          .describe('Optional: filter to a specific icon library'),
        limit: z.number().min(1).max(20).optional().describe('Max results, default 10'),
        includeSvg: z
          .boolean()
          .optional()
          .describe('Include inline SVG code in results. Default true when library is specified.')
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

export function runIconToolsSelfTest(): string[] {
  const errors: string[] = []

  const selectTool = selectIconTool()
  if (selectTool.name !== 'select_icon') {
    errors.push(`selectIconTool.name expected "select_icon", got "${selectTool.name}"`)
  }

  const keywordSchema = (selectTool.schema.shape as Record<string, unknown>).keyword
  if (!keywordSchema) {
    errors.push('selectIconTool schema missing required field: keyword')
  }

  const librarySchema = (selectTool.schema.shape as Record<string, { _def?: { values?: string[] } }>).library
  if (!librarySchema?._def?.values) {
    errors.push('selectIconTool schema missing library enum values')
  } else {
    const values = librarySchema._def.values
    if (!values.includes('tabler-outline')) errors.push('library enum missing tabler-outline')
    if (!values.includes('tabler-filled')) errors.push('library enum missing tabler-filled')
    if (!values.includes('chunk')) errors.push('library enum missing chunk')
  }

  const limitSchema = (selectTool.schema.shape as Record<string, { minValue?: number; maxValue?: number }>).limit
  if (!limitSchema) {
    errors.push('selectIconTool schema missing optional field: limit')
  }
  if (limitSchema?.minValue !== 1 || limitSchema?.maxValue !== 20) {
    errors.push(`selectIconTool limit range expected [1,20], got [${limitSchema?.minValue},${limitSchema?.maxValue}]`)
  }

  const includeSvgSchema = (selectTool.schema.shape as Record<string, unknown>).includeSvg
  if (!includeSvgSchema) {
    errors.push('selectIconTool schema missing optional field: includeSvg')
  }

  const categoriesTool = listIconCategoriesTool()
  if (categoriesTool.name !== 'list_icon_categories') {
    errors.push(`listIconCategoriesTool.name expected "list_icon_categories", got "${categoriesTool.name}"`)
  }

  const catKeys = Object.keys(categoriesTool.schema.shape as Record<string, unknown>)
  if (catKeys.length !== 0) {
    errors.push(`listIconCategoriesTool schema expected 0 fields, got ${catKeys.length}`)
  }

  try {
    loadIconIndex()
  } catch {
    errors.push('loadIconIndex failed — ensure resources/icons/icons_index.json exists')
  }

  return errors
}
