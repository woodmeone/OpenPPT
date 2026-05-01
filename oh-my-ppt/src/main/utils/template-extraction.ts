import fs from 'fs'
import path from 'path'
import crypto from 'crypto'
import type { PPTDatabase } from '../main/db/database'

const TEMPLATE_BASE_CSS = `* { margin: 0; padding: 0; box-sizing: border-box; }
body { font-family: VAR_FONT_FAMILY; background: var(--bg-primary); color: var(--text-primary); overflow: hidden; }
.presentation { width: 100vw; height: 100vh; position: relative; }
.slide { width: 100%; height: 100%; position: absolute; top: 0; left: 0; display: flex; flex-direction: column; justify-content: center; padding: 60px 80px; opacity: 0; transform: translateY(20px); transition: opacity 0.5s ease, transform 0.5s ease; pointer-events: none; visibility: hidden; }
.slide.active { opacity: 1; transform: none; pointer-events: auto; visibility: visible; }
.hero-title { font-size: clamp(2.5rem, 6vw, 5rem); font-weight: VAR_HEADING_WEIGHT; line-height: 1.1; letter-spacing: VAR_LETTER_SPACING; color: var(--accent-1); }
.hero-subtitle { font-size: clamp(1.2rem, 2.5vw, 2rem); font-weight: 300; color: var(--text-secondary); margin-top: 16px; }
.section-label { font-size: 0.85rem; font-weight: 500; text-transform: uppercase; letter-spacing: 0.15em; color: var(--accent-2); }
.section-title { font-size: clamp(1.8rem, 4vw, 3.5rem); font-weight: VAR_HEADING_WEIGHT; margin-top: 8px; line-height: 1.1; letter-spacing: VAR_LETTER_SPACING; }
.section-desc { font-size: clamp(1rem, 1.5vw, 1.3rem); color: var(--text-secondary); margin-top: 16px; line-height: 1.6; max-width: 70%; font-weight: 300; }
.hero-tag { display: inline-block; padding: 6px 16px; border-radius: VAR_RADIUS; font-size: 0.82rem; font-weight: 500; border: 1.5px solid var(--accent-2); color: var(--accent-2); margin-right: 8px; margin-bottom: 8px; }
.ending-title { font-size: clamp(3rem, 8vw, 6rem); font-weight: VAR_HEADING_WEIGHT; text-align: center; letter-spacing: VAR_LETTER_SPACING; }
.ending-subtitle { font-size: clamp(1.2rem, 2vw, 1.8rem); color: var(--text-secondary); text-align: center; margin-top: 16px; font-weight: 300; }
.ending-author { font-size: 1.2rem; color: var(--accent-1); text-align: center; margin-top: 32px; }
.brutal-card { background: var(--bg-card); border: VAR_BORDER_STYLE; border-radius: VAR_RADIUS_LG; padding: 28px; box-shadow: VAR_SHADOW; }
.stat-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 16px; }
.big-number { font-size: clamp(2.5rem, 5vw, 4rem); font-weight: VAR_HEADING_WEIGHT; color: var(--accent-1); line-height: 1; }
.accent-line { width: 80px; height: 4px; border-radius: 2px; background: var(--accent-1); }`

const TEMPLATE_COMPONENTS_CSS = `.hero-tag.tag-secondary { border-color: var(--accent-3); color: var(--accent-3); }
.hero-tag.tag-dark { border-color: var(--text-primary); color: var(--text-primary); background: var(--text-primary)15; }
.big-number-label { font-size: 0.85rem; color: var(--text-secondary); margin-top: 4px; text-transform: uppercase; letter-spacing: 0.05em; }`

const TEMPLATE_EFFECTS_CSS = `.fade-up { animation: kf-fade-up 0.5s var(--anim-ease, ease-out) both; }
@keyframes kf-fade-up { from { opacity: 0; transform: translateY(20px); } to { opacity: 1; transform: translateY(0); } }
.stagger-list > * { animation: kf-fade-up 0.4s var(--anim-ease, ease-out) both; }
.stagger-list > *:nth-child(1) { animation-delay: 0.05s; }
.stagger-list > *:nth-child(2) { animation-delay: 0.12s; }
.stagger-list > *:nth-child(3) { animation-delay: 0.19s; }
.stagger-list > *:nth-child(4) { animation-delay: 0.26s; }
.stagger-list > *:nth-child(5) { animation-delay: 0.33s; }
`

export interface TemplateGenerationResult {
  styleId: string
  styleName: string
  cssVariables: Record<string, string>
  configPath: string
}

export function buildImageAnalysisPrompt(): string {
  return [
    "You are a design system analyst. Analyze this image and extract a complete CSS design token system.\n",
    "Return ONLY a valid JSON object with these keys:",
    "{",
    '  "name_cn": "Chinese name for this style (2-5 chars)",',
    '  "name": "English name (2-4 words)",',
    '  "mood": "dark" or "light",',
    '  "description": "1 sentence describing the style",',
    '  "best_for": ["use case 1", "use case 2", "use case 3"],',
    '  "css_variables": {',
    '    "--bg-primary": "#hex - main background",',
    '    "--bg-secondary": "#hex",',
    '    "--bg-card": "#hex or rgba",',
    '    "--text-primary": "#hex",',
    '    "--text-secondary": "#hex",',
    '    "--accent-1": "#hex - primary accent / title color",',
    '    "--accent-2": "#hex - secondary accent",',
    '    "--accent-3": "#hex - tertiary accent",',
    '    "--radius": "Xpx",',
    '    "--radius-lg": "Xpx",',
    '    "--shadow": "description of shadow CSS value",',
    '    "--chart-color-1" through "--chart-color-6": "#hex"',
    '  },',
    '  "typography": {',
    '    "heading_weight": "700 or 300",',
    '    "letter_spacing": "-0.02em or -0.03em"',
    '  }',
    "}\n",
    "IMPORTANT: Use only colors you can see in the image. Do not invent colors.",
    "For --shadow, describe: e.g. '0 4px 20px rgba(0,0,0,0.15)' or 'none'.",
    "For --radius: typical values 0px-30px.",
    "Output ONLY the JSON object, no markdown, no explanation."
  ].join('\n')
}

export function resolveTemplateModel() {
  return {
    provider: process.env.AI_PROVIDER || 'openai',
    apiKey: process.env.AI_API_KEY || '',
    model: process.env.AI_MODEL || 'gpt-4o',
    baseUrl: process.env.AI_BASE_URL || '',
  }
}

export function generateStyleDirName(nameEn: string): string {
  const slug = nameEn
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  const shortId = crypto.randomUUID().slice(0, 6)
  return `extracted-${shortId}-${slug}`
}

export function applyTemplateBaseCss(
  variables: Record<string, string>,
  typography: { heading_weight?: string; letter_spacing?: string },
): string {
  const weight = typography.heading_weight || '700'
  const spacing = typography.letter_spacing || '-0.02em'
  const fontFamily = '-apple-system, BlinkMacSystemFont, \'SF Pro Display\', \'Helvetica Neue\', sans-serif'
  return TEMPLATE_BASE_CSS
    .replace('VAR_FONT_FAMILY', fontFamily)
    .replace(/VAR_HEADING_WEIGHT/g, weight)
    .replace('VAR_LETTER_SPACING', spacing)
    .replace('VAR_RADIUS', variables['--radius'] || '12px')
    .replace('VAR_RADIUS_LG', variables['--radius-lg'] || '20px')
    .replace('VAR_BORDER_STYLE', '1px solid var(--bg-secondary)')
    .replace('VAR_SHADOW', variables['--shadow'] || '0 4px 20px rgba(0,0,0,0.08)')
}

export function buildTemplateConfig(
  styleDirName: string,
  data: {
    name_cn: string
    name: string
    mood: string
    description: string
    best_for: string[]
    css_variables: Record<string, string>
    typography: { heading_weight?: string; letter_spacing?: string }
  },
): Record<string, unknown> {
  return {
    id: styleDirName,
    name: data.name,
    name_cn: data.name_cn,
    version: '1.0.0',
    best_for: data.best_for || [],
    theme: data.mood,
    pptx_bg: (data.css_variables['--bg-primary'] || '#ffffff').replace('#', ''),
    chart_support: 'svg+echarts',
    micro_interactions: ['fade-up', 'stagger-list'],
    component_classes: ['hero-title', 'hero-subtitle', 'hero-tag', 'section-label', 'section-title', 'section-desc', 'brutal-card', 'stat-grid', 'big-number', 'big-number-label', 'ending-title', 'ending-subtitle', 'ending-author', 'accent-line'],
    css_variables: {
      ...data.css_variables,
      '--chart-text': data.css_variables['--text-primary'] || '#1a1a1a',
      '--chart-text-secondary': data.css_variables['--text-secondary'] || '#666666',
      '--chart-grid': 'rgba(128,128,128,0.12)',
      '--chart-bg': 'transparent',
    },
    includes: ['base.css', 'effects.css', 'components.css'],
    typography: data.typography,
  }
}

export function getStyleOutputDir(resourcesDir: string, styleDirName: string): string {
  return path.join(resourcesDir, 'styles', styleDirName)
}

export function writeTemplateFiles(
  resourcesDir: string,
  styleDirName: string,
  variables: Record<string, string>,
  typography: { heading_weight?: string; letter_spacing?: string },
  configData: {
    name_cn: string
    name: string
    mood: string
    description: string
    best_for: string[]
    css_variables: Record<string, string>
    typography: { heading_weight?: string; letter_spacing?: string }
  },
): string {
  const dir = getStyleOutputDir(resourcesDir, styleDirName)
  fs.mkdirSync(dir, { recursive: true })

  const config = buildTemplateConfig(styleDirName, configData)
  fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify(config, null, 2), 'utf-8')

  const baseCss = applyTemplateBaseCss(variables, typography)
  fs.writeFileSync(path.join(dir, 'base.css'), baseCss, 'utf-8')

  const varBlock = `:root {\n${Object.entries(variables).map(([k, v]) => `  ${k}: ${v};`).join(' ')}\n}\n`
  fs.writeFileSync(path.join(dir, 'components.css'), varBlock + TEMPLATE_COMPONENTS_CSS, 'utf-8')

  fs.writeFileSync(path.join(dir, 'effects.css'), TEMPLATE_EFFECTS_CSS, 'utf-8')

  return dir
}

export async function registerExtractedStyle(
  db: PPTDatabase,
  styleDirName: string,
  data: { name_cn: string; name: string; description: string; mood: string },
): Promise<string> {
  const styleKey = `v6-extracted-${styleDirName}`
  const existing = db.getStyleRowByStyleSync(styleKey)
  if (existing) {
    await db.updateStyleRow(existing.id, {
      styleName: data.name_cn,
      description: data.description,
      category: data.mood === 'dark' ? 'CSS·深色' : 'CSS·浅色',
      styleSkill: '',
      source: 'custom',
      styleType: 'css',
      cssStylePath: styleDirName,
    })
    return existing.id
  }

  const now = Math.floor(Date.now() / 1000)
  const id = crypto.randomUUID()
  await db.createStyleRow({
    id,
    style: styleKey,
    styleName: data.name_cn,
    description: data.description,
    category: data.mood === 'dark' ? 'CSS·深色' : 'CSS·浅色',
    aliases: '[]',
    source: 'custom',
    styleSkill: '',
  })

  await db.updateStyleRow(id, {
    styleType: 'css',
    cssStylePath: styleDirName,
  })

  return id
}
