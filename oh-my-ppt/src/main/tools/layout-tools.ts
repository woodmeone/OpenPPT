import fs from 'fs'
import path from 'path'
import { tool } from '@langchain/core/tools'
import { z } from 'zod'
import log from 'electron-log/main.js'

function resolveResourcesDir(): string {
  const appPath = process.resourcesPath || process.cwd()
  const candidate = path.join(appPath, 'resources')
  if (fs.existsSync(candidate)) return candidate
  const fallback = path.join(process.cwd(), 'resources')
  if (fs.existsSync(fallback)) return fallback
  throw new Error('Cannot resolve resources directory')
}

const LAYOUTS_INDEX_PATH = path.join(resolveResourcesDir(), 'layouts', 'layouts_index.json')

let layoutsIndexCache: Record<string, unknown> | null = null

function loadLayoutsIndex(): Record<string, unknown> {
  if (layoutsIndexCache) return layoutsIndexCache
  if (!fs.existsSync(LAYOUTS_INDEX_PATH)) {
    log.warn('[layout-tools] layouts_index.json not found, using embedded index')
    layoutsIndexCache = {}
    return layoutsIndexCache
  }
  layoutsIndexCache = JSON.parse(fs.readFileSync(LAYOUTS_INDEX_PATH, 'utf-8')) as Record<string, unknown>
  return layoutsIndexCache
}

const LAYOUT_SKELETONS: Record<string, string> = {
  cover: `<!-- Cover layout -->
<section data-page-scaffold="1">
  <main data-block-id="content" data-role="content" class="flex flex-col items-center justify-center h-full text-center gap-6">
    <div data-block-id="kicker" class="text-xs font-semibold uppercase tracking-widest opacity-60">{{kicker}}</div>
    <h1 data-block-id="title" data-role="title" class="text-5xl font-bold max-w-[1100px] leading-tight">{{title}}</h1>
    <p data-block-id="subtitle" class="text-xl opacity-80 max-w-[800px]">{{subtitle}}</p>
    <div data-block-id="tags" class="flex gap-3 flex-wrap justify-center mt-4">{{tags}}</div>
  </main>
</section>`,

  toc: `<!-- TOC layout -->
<section data-page-scaffold="1">
  <main data-block-id="content" data-role="content" class="flex flex-col h-full px-8 py-6 gap-6">
    <h2 data-block-id="title" data-role="title" class="text-5xl font-bold">{{title}}</h2>
    <div data-block-id="grid" class="grid grid-cols-3 gap-4 flex-1">{{items}}</div>
  </main>
</section>`,

  'section-divider': `<!-- Section divider layout -->
<section data-page-scaffold="1">
  <main data-block-id="content" data-role="content" class="flex flex-col items-center justify-center h-full text-center gap-4">
    <div data-block-id="number" class="text-9xl font-black opacity-15">{{number}}</div>
    <h1 data-block-id="title" data-role="title" class="text-5xl font-bold">{{title}}</h1>
    <p data-block-id="subtitle" class="text-xl opacity-70 max-w-[600px]">{{subtitle}}</p>
  </main>
</section>`,

  bullets: `<!-- Bullets layout -->
<section data-page-scaffold="1">
  <main data-block-id="content" data-role="content" class="flex flex-col h-full px-8 py-6 gap-6">
    <div data-block-id="header" class="flex items-center gap-3">
      <div class="w-1 h-8 rounded-full" style="background:var(--accent-primary)"></div>
      <h2 data-block-id="title" data-role="title" class="text-4xl font-bold">{{title}}</h2>
    </div>
    <div data-block-id="items" class="flex flex-col gap-4 flex-1 overflow-hidden">{{items}}</div>
  </main>
</section>`,

  'two-column': `<!-- Two-column layout -->
<section data-page-scaffold="1">
  <main data-block-id="content" data-role="content" class="flex flex-col h-full px-8 py-6 gap-6">
    <h2 data-block-id="title" data-role="title" class="text-4xl font-bold">{{title}}</h2>
    <div data-block-id="columns" class="grid grid-cols-2 gap-8 flex-1 overflow-hidden">
      <div data-block-id="left" class="flex flex-col gap-4">{{leftContent}}</div>
      <div data-block-id="right" class="flex flex-col gap-4">{{rightContent}}</div>
    </div>
  </main>
</section>`,

  'three-column': `<!-- Three-column layout -->
<section data-page-scaffold="1">
  <main data-block-id="content" data-role="content" class="flex flex-col h-full px-8 py-6 gap-6">
    <h2 data-block-id="title" data-role="title" class="text-4xl font-bold">{{title}}</h2>
    <div data-block-id="columns" class="grid grid-cols-3 gap-6 flex-1 overflow-hidden">{{columns}}</div>
  </main>
</section>`,

  'big-quote': `<!-- Big quote layout -->
<section data-page-scaffold="1">
  <main data-block-id="content" data-role="content" class="flex flex-col items-center justify-center h-full text-center gap-6 px-12">
    <div data-block-id="quote-icon" class="text-8xl opacity-20">"</div>
    <blockquote data-block-id="quote" class="text-4xl font-light leading-relaxed max-w-[1000px]">{{quote}}</blockquote>
    <cite data-block-id="author" class="text-lg opacity-60">— {{author}}</cite>
  </main>
</section>`,

  'stat-highlight': `<!-- Stat highlight layout -->
<section data-page-scaffold="1">
  <main data-block-id="content" data-role="content" class="flex flex-col h-full px-8 py-6 gap-6">
    <h2 data-block-id="title" data-role="title" class="text-4xl font-bold">{{title}}</h2>
    <div data-block-id="stat" class="flex items-center gap-6 flex-1">
      <div data-block-id="number" class="text-8xl font-black tracking-tight">{{number}}</div>
      <div data-block-id="context" class="flex flex-col gap-2 text-xl opacity-70 max-w-[500px]">{{context}}</div>
    </div>
  </main>
</section>`,

  'kpi-grid': `<!-- KPI grid layout -->
<section data-page-scaffold="1">
  <main data-block-id="content" data-role="content" class="flex flex-col h-full px-8 py-6 gap-6">
    <h2 data-block-id="title" data-role="title" class="text-4xl font-bold">{{title}}</h2>
    <div data-block-id="kpi-grid" class="grid grid-cols-4 gap-4 flex-1">{{kpis}}</div>
  </main>
</section>`,

  table: `<!-- Table layout -->
<section data-page-scaffold="1">
  <main data-block-id="content" data-role="content" class="flex flex-col h-full px-8 py-6 gap-6 overflow-hidden">
    <h2 data-block-id="title" data-role="title" class="text-4xl font-bold">{{title}}</h2>
    <div data-block-id="table-wrap" class="overflow-auto flex-1">
      <table class="w-full text-left border-collapse">{{rows}}</table>
    </div>
  </main>
</section>`,

  'chart-bar': `<!-- Chart bar layout -->
<section data-page-scaffold="1">
  <main data-block-id="content" data-role="content" class="flex flex-col h-full px-8 py-6 gap-6 overflow-hidden">
    <h2 data-block-id="title" data-role="title" class="text-4xl font-bold">{{title}}</h2>
    <div data-block-id="chart-wrap" class="relative flex-1 min-h-0 w-full overflow-hidden">
      <canvas data-block-id="chart" class="ppt-chart h-full w-full"></canvas>
    </div>
  </main>
</section>`,

  'chart-line': `<!-- Chart line layout (same structure as chart-bar) -->
<section data-page-scaffold="1">
  <main data-block-id="content" data-role="content" class="flex flex-col h-full px-8 py-6 gap-6 overflow-hidden">
    <h2 data-block-id="title" data-role="title" class="text-4xl font-bold">{{title}}</h2>
    <div data-block-id="chart-wrap" class="relative flex-1 min-h-0 w-full overflow-hidden">
      <canvas data-block-id="chart" class="ppt-chart h-full w-full"></canvas>
    </div>
  </main>
</section>`,

  'chart-pie': `<!-- Chart pie layout -->
<section data-page-scaffold="1">
  <main data-block-id="content" data-role="content" class="flex flex-col h-full px-8 py-6 gap-6 overflow-hidden">
    <h2 data-block-id="title" data-role="title" class="text-4xl font-bold">{{title}}</h2>
    <div class="grid grid-cols-2 gap-8 flex-1 overflow-hidden">
      <div data-block-id="chart-wrap" class="relative min-h-0">
        <canvas data-block-id="chart" class="ppt-chart h-full w-full"></canvas>
      </div>
      <div data-block-id="legend" class="flex flex-col gap-3 justify-center">{{legend}}</div>
    </div>
  </main>
</section>`,

  'chart-radar': `<!-- Chart radar layout (same as chart-bar) -->
<section data-page-scaffold="1">
  <main data-block-id="content" data-role="content" class="flex flex-col h-full px-8 py-6 gap-6 overflow-hidden">
    <h2 data-block-id="title" data-role="title" class="text-4xl font-bold">{{title}}</h2>
    <div data-block-id="chart-wrap" class="relative flex-1 min-h-0 w-full overflow-hidden">
      <canvas data-block-id="chart" class="ppt-chart h-full w-full"></canvas>
    </div>
  </main>
</section>`,

  code: `<!-- Code block layout -->
<section data-page-scaffold="1">
  <main data-block-id="content" data-role="content" class="flex flex-col h-full px-8 py-6 gap-6 overflow-hidden">
    <h2 data-block-id="title" data-role="title" class="text-4xl font-bold">{{title}}</h2>
    <div data-block-id="code-wrap" class="overflow-auto flex-1 rounded-lg p-6 font-mono text-sm leading-relaxed" style="background:var(--bg-secondary)">
      <pre data-block-id="code"><code>{{code}}</code></pre>
    </div>
  </main>
</section>`,

  diff: `<!-- Diff layout (same as code) -->
<section data-page-scaffold="1">
  <main data-block-id="content" data-role="content" class="flex flex-col h-full px-8 py-6 gap-6 overflow-hidden">
    <h2 data-block-id="title" data-role="title" class="text-4xl font-bold">{{title}}</h2>
    <div data-block-id="diff-wrap" class="overflow-auto flex-1 rounded-lg p-6 font-mono text-sm leading-relaxed" style="background:var(--bg-secondary)">{{diffLines}}</div>
  </main>
</section>`,

  terminal: `<!-- Terminal layout -->
<section data-page-scaffold="1">
  <main data-block-id="content" data-role="content" class="flex flex-col h-full px-8 py-6 gap-6 overflow-hidden">
    <h2 data-block-id="title" data-role="title" class="text-4xl font-bold">{{title}}</h2>
    <div data-block-id="terminal" class="overflow-auto flex-1 rounded-lg p-6 font-mono text-sm leading-relaxed" style="background:#1a1b26;color:#a9b1d6">
      <div class="flex items-center gap-2 mb-4">
        <span class="w-3 h-3 rounded-full" style="background:#ff5555"></span>
        <span class="w-3 h-3 rounded-full" style="background:#f1fa8c"></span>
        <span class="w-3 h-3 rounded-full" style="background:#50fa7b"></span>
      </div>
      <div data-block-id="content">{{lines}}</div>
    </div>
  </main>
</section>`,

  'flow-diagram': `<!-- Flow diagram layout -->
<section data-page-scaffold="1">
  <main data-block-id="content" data-role="content" class="flex flex-col h-full px-8 py-6 gap-6 overflow-hidden">
    <h2 data-block-id="title" data-role="title" class="text-4xl font-bold">{{title}}</h2>
    <div data-block-id="flow" class="flex items-center justify-center gap-4 flex-1 overflow-auto">{{nodes}}</div>
  </main>
</section>`,

  'arch-diagram': `<!-- Architecture diagram layout -->
<section data-page-scaffold="1">
  <main data-block-id="content" data-role="content" class="flex flex-col h-full px-8 py-6 gap-6 overflow-hidden">
    <h2 data-block-id="title" data-role="title" class="text-4xl font-bold">{{title}}</h2>
    <div data-block-id="arch" class="relative flex-1 overflow-auto">{{layers}}</div>
  </main>
</section>`,

  'process-steps': `<!-- Process steps layout -->
<section data-page-scaffold="1">
  <main data-block-id="content" data-role="content" class="flex flex-col h-full px-8 py-6 gap-6 overflow-hidden">
    <h2 data-block-id="title" data-role="title" class="text-4xl font-bold">{{title}}</h2>
    <div data-block-id="steps" class="flex items-start gap-4 flex-1 overflow-auto">{{stepItems}}</div>
  </main>
</section>`,

  mindmap: `<!-- Mindmap layout -->
<section data-page-scaffold="1">
  <main data-block-id="content" data-role="content" class="flex flex-col h-full px-8 py-6 gap-6 overflow-hidden">
    <h2 data-block-id="title" data-role="title" class="text-4xl font-bold">{{title}}</h2>
    <div data-block-id="mindmap" class="relative flex-1 overflow-auto flex items-center justify-center">{{nodes}}</div>
  </main>
</section>`,

  timeline: `<!-- Timeline layout -->
<section data-page-scaffold="1">
  <main data-block-id="content" data-role="content" class="flex flex-col h-full px-8 py-6 gap-6 overflow-hidden">
    <h2 data-block-id="title" data-role="title" class="text-4xl font-bold">{{title}}</h2>
    <div data-block-id="timeline" class="flex flex-col gap-4 flex-1 overflow-auto pl-8 border-l-2" style="border-color:var(--accent-primary)">{{items}}</div>
  </main>
</section>`,

  roadmap: `<!-- Roadmap layout -->
<section data-page-scaffold="1">
  <main data-block-id="content" data-role="content" class="flex flex-col h-full px-8 py-6 gap-6 overflow-hidden">
    <h2 data-block-id="title" data-role="title" class="text-4xl font-bold">{{title}}</h2>
    <div data-block-id="roadmap" class="grid grid-cols-3 gap-6 flex-1 overflow-auto">{{phases}}</div>
  </main>
</section>`,

  gantt: `<!-- Gantt chart layout -->
<section data-page-scaffold="1">
  <main data-block-id="content" data-role="content" class="flex flex-col h-full px-8 py-6 gap-6 overflow-hidden">
    <h2 data-block-id="title" data-role="title" class="text-4xl font-bold">{{title}}</h2>
    <div data-block-id="gantt" class="flex-1 overflow-auto">{{bars}}</div>
  </main>
</section>`,

  comparison: `<!-- Comparison layout -->
<section data-page-scaffold="1">
  <main data-block-id="content" data-role="content" class="flex flex-col h-full px-8 py-6 gap-6 overflow-hidden">
    <h2 data-block-id="title" data-role="title" class="text-4xl font-bold">{{title}}</h2>
    <div data-block-id="comparison" class="grid grid-cols-2 gap-8 flex-1 overflow-auto">
      <div data-block-id="left" class="flex flex-col gap-4">{{leftItems}}</div>
      <div data-block-id="right" class="flex flex-col gap-4">{{rightItems}}</div>
    </div>
  </main>
</section>`,

  'pros-cons': `<!-- Pros/Cons layout -->
<section data-page-scaffold="1">
  <main data-block-id="content" data-role="content" class="flex flex-col h-full px-8 py-6 gap-6 overflow-hidden">
    <h2 data-block-id="title" data-role="title" class="text-4xl font-bold">{{title}}</h2>
    <div data-block-id="pros-cons" class="grid grid-cols-2 gap-8 flex-1 overflow-auto">
      <div data-block-id="pros" class="flex flex-col gap-3 p-6 rounded-lg" style="border:2px solid #22c55e">{{pros}}</div>
      <div data-block-id="cons" class="flex flex-col gap-3 p-6 rounded-lg" style="border:2px solid #ef4444">{{cons}}</div>
    </div>
  </main>
</section>`,

  'todo-checklist': `<!-- Todo checklist layout -->
<section data-page-scaffold="1">
  <main data-block-id="content" data-role="content" class="flex flex-col h-full px-8 py-6 gap-6 overflow-hidden">
    <h2 data-block-id="title" data-role="title" class="text-4xl font-bold">{{title}}</h2>
    <div data-block-id="checklist" class="flex flex-col gap-3 flex-1 overflow-auto">{{items}}</div>
  </main>
</section>`,

  'image-hero': `<!-- Image hero layout -->
<section data-page-scaffold="1">
  <main data-block-id="content" data-role="content" class="flex h-full overflow-hidden">
    <div data-block-id="hero" class="flex-1 relative overflow-hidden">{{imageContent}}</div>
  </main>
</section>`,

  'image-grid': `<!-- Image grid layout -->
<section data-page-scaffold="1">
  <main data-block-id="content" data-role="content" class="flex flex-col h-full px-8 py-6 gap-6 overflow-hidden">
    <h2 data-block-id="title" data-role="title" class="text-4xl font-bold">{{title}}</h2>
    <div data-block-id="grid" class="grid grid-cols-3 gap-4 flex-1 overflow-auto">{{images}}</div>
  </main>
</section>`,

  cta: `<!-- CTA layout -->
<section data-page-scaffold="1">
  <main data-block-id="content" data-role="content" class="flex flex-col items-center justify-center h-full text-center gap-6">
    <h1 data-block-id="title" data-role="title" class="text-5xl font-bold">{{title}}</h1>
    <p data-block-id="subtitle" class="text-xl opacity-70 max-w-[800px]">{{subtitle}}</p>
    <div data-block-id="cta-action" class="mt-4">{{action}}</div>
  </main>
</section>`,

  thanks: `<!-- Thanks layout -->
<section data-page-scaffold="1">
  <main data-block-id="content" data-role="content" class="flex flex-col items-center justify-center h-full text-center gap-4">
    <h1 data-block-id="title" data-role="title" class="text-6xl font-bold">{{title}}</h1>
    <p data-block-id="subtitle" class="text-xl opacity-60">{{subtitle}}</p>
  </main>
</section>`
}

type LayoutInfo = {
  name: string
  name_cn: string
  category: string
  use_for: string
  compatible_slide_types: string[]
  recommended_animations: string[]
  recommended_fx: string[]
}

function getLayoutInfo(layoutId: string): LayoutInfo | null {
  const index = loadLayoutsIndex()
  const layouts = (index as { layouts?: Record<string, LayoutInfo> }).layouts
  if (!layouts || !layouts[layoutId]) return null
  return layouts[layoutId]
}

function listAllLayouts(): Array<LayoutInfo & { id: string }> {
  const index = loadLayoutsIndex()
  const layouts = (index as { layouts?: Record<string, LayoutInfo> }).layouts
  if (!layouts) return []
  return Object.entries(layouts).map(([id, info]) => ({ id, ...info }))
}

export function getLayoutSkeletonTool() {
  return tool(
    async ({ layoutId }) => {
      const skeleton = LAYOUT_SKELETONS[layoutId]
      const info = getLayoutInfo(layoutId)

      if (!skeleton) {
        const available = Object.keys(LAYOUT_SKELETONS).join(', ')
        return JSON.stringify({ error: `Unknown layout: "${layoutId}". Available: ${available}` })
      }

      return JSON.stringify({
        layoutId,
        name: info?.name || layoutId,
        name_cn: info?.name_cn || layoutId,
        use_for: info?.use_for || '',
        skeleton,
        recommended_animations: info?.recommended_animations || [],
        recommended_fx: info?.recommended_fx || [],
        instructions: [
          'Replace {{placeholder}} values with real content.',
          'Use CSS class attributes from the design contract / style prompt for visual styling.',
          'Add data-block-id and semantic class to each content element.',
          'Do NOT copy the skeleton verbatim — adapt it to your content needs.',
          'Remove unused placeholder slots if content is shorter.',
          'Wrap the filled skeleton in the standard page fragment format.'
        ]
      })
    },
    {
      name: 'get_layout_skeleton',
      description:
        'Get the HTML skeleton template for a specific slide layout (e.g. "cover", "bullets", "two-column", "chart-bar", "timeline", "kpi-grid"). The skeleton contains placeholder markers ({{title}}, {{subtitle}}, {{items}}, etc.) that you MUST replace with real content. Use this as a structural starting point for each page.',
      schema: z.object({
        layoutId: z
          .string()
          .describe(
            'Layout identifier. Available: cover, toc, section-divider, bullets, two-column, three-column, big-quote, stat-highlight, kpi-grid, table, chart-bar, chart-line, chart-pie, chart-radar, code, diff, terminal, flow-diagram, arch-diagram, process-steps, mindmap, timeline, roadmap, gantt, comparison, pros-cons, todo-checklist, image-hero, image-grid, cta, thanks'
          )
      })
    }
  )
}

export function listLayoutsTool() {
  return tool(
    async ({ category }) => {
      const index = loadLayoutsIndex()
      const categories = (index as { categories?: Record<string, string[]> }).categories || {}
      const layouts = listAllLayouts()

      let filtered = layouts
      if (category && categories[category]) {
        const keys = categories[category]
        filtered = layouts.filter((l) => keys.includes(l.id))
      }

      return JSON.stringify({
        total: filtered.length,
        layouts: filtered.map((l) => ({
          id: l.id,
          name: l.name,
          name_cn: l.name_cn,
          category: l.category,
          use_for: l.use_for,
          recommended_animations: l.recommended_animations,
          recommended_fx: l.recommended_fx
        })),
        categories: Object.keys(categories).map((k) => ({
          key: k,
          layouts: categories[k]
        }))
      })
    },
    {
      name: 'list_layouts',
      description:
        'List all available slide layouts with their descriptions and recommended animations. Use optional category filter: openers_transitions, text_centric, numbers_data, code_terminal, diagrams_flows, plans_comparisons, visuals, closers.',
      schema: z.object({
        category: z
          .string()
          .optional()
          .describe(
            'Filter by category: openers_transitions, text_centric, numbers_data, code_terminal, diagrams_flows, plans_comparisons, visuals, closers'
          )
      })
    }
  )
}
