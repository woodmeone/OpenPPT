import fs from 'fs'
import path from 'path'
import { tool } from '@langchain/core/tools'
import { z } from 'zod'

function resolveResourcesDir(): string {
  const electronProcess = process as { resourcesPath?: string }
  const candidate = path.join(electronProcess.resourcesPath || process.cwd(), 'resources')
  if (fs.existsSync(candidate)) return candidate
  const fallback = path.join(process.cwd(), 'resources')
  if (fs.existsSync(fallback)) return fallback
  throw new Error('Cannot resolve resources directory')
}

const RESOURCES = resolveResourcesDir()

let animationsIndexCache: Record<string, unknown> | null = null
let layoutsIndexCache: Record<string, unknown> | null = null

function loadAnimationsIndex(): Record<string, unknown> {
  if (animationsIndexCache) return animationsIndexCache
  const p = path.join(RESOURCES, 'animations', 'animations_index.json')
  if (!fs.existsSync(p)) return {}
  animationsIndexCache = JSON.parse(fs.readFileSync(p, 'utf-8')) as Record<string, unknown>
  return animationsIndexCache
}

function loadLayoutsIndex(): Record<string, unknown> {
  if (layoutsIndexCache) return layoutsIndexCache
  const p = path.join(RESOURCES, 'layouts', 'layouts_index.json')
  if (!fs.existsSync(p)) return {}
  layoutsIndexCache = JSON.parse(fs.readFileSync(p, 'utf-8')) as Record<string, unknown>
  return layoutsIndexCache
}

type LayoutEntry = {
  name: string
  name_cn: string
  category: string
  use_for: string
  compatible_slide_types: string[]
  recommended_animations: string[]
  recommended_fx: string[]
}

export function recommendTool() {
  return tool(
    async ({ slideType, layoutCategory, styleTheme }) => {
      const animIndex = loadAnimationsIndex()
      const layoutIndex = loadLayoutsIndex()
      const layouts = (layoutIndex as { layouts?: Record<string, LayoutEntry> }).layouts || {}

      const animMappings = (animIndex as {
        slide_type_mapping?: Record<string, string[]>
        style_theme_mapping?: Record<string, string[]>
        content_type_mapping?: Record<string, string[]>
      }) || {}

      const matchingLayouts = slideType
        ? Object.entries(layouts)
            .filter(([, l]) => l.compatible_slide_types?.includes(slideType))
            .map(([id, l]) => ({
              id,
              name_cn: l.name_cn,
              animations: l.recommended_animations || [],
              fx: l.recommended_fx || []
            }))
        : layoutCategory
          ? Object.entries(layouts)
              .filter(([, l]) => l.category === layoutCategory)
              .map(([id, l]) => ({
                id,
                name_cn: l.name_cn,
                animations: l.recommended_animations || [],
                fx: l.recommended_fx || []
              }))
          : []

      const animsBySlide = slideType ? animMappings.slide_type_mapping?.[slideType] || [] : []
      const animsByTheme = styleTheme ? animMappings.style_theme_mapping?.[styleTheme] || [] : []

      return JSON.stringify({
        recommended_layouts: matchingLayouts,
        recommended_animations: [...new Set([...animsBySlide, ...animsByTheme])],
        picking_guide: {
          cover: '→ use get_layout_skeleton("cover")',
          toc: '→ use get_layout_skeleton("toc")',
          content: '→ bullets / two-column / three-column',
          data: '→ stat-highlight / kpi-grid / chart-*',
          comparison: '→ comparison / pros-cons / diff',
          steps: '→ process-steps / timeline / roadmap',
          ending: '→ cta / thanks'
        },
        hint: 'Call get_layout_skeleton(layoutId) for each selected layout to get its HTML skeleton with placeholder markers.'
      })
    },
    {
      name: 'recommend',
      description:
        'Get smart recommendations for slide layouts and animations based on slide type, layout category, or style theme. Use this at the start of deck generation to plan which layouts and animations to use for each page.',
      schema: z.object({
        slideType: z
          .enum(['cover', 'content', 'cards', 'list', 'chart', 'steps', 'ending'])
          .optional()
          .describe('Slide type (cover, content, cards, list, chart, steps, ending)'),
        layoutCategory: z
          .enum([
            'openers_transitions',
            'text_centric',
            'numbers_data',
            'code_terminal',
            'diagrams_flows',
            'plans_comparisons',
            'visuals',
            'closers'
          ])
          .optional()
          .describe('Layout category for filtering matching layouts'),
        styleTheme: z
          .enum(['light', 'dark'])
          .optional()
          .describe('Visual theme for animation recommendations')
      })
    }
  )
}
