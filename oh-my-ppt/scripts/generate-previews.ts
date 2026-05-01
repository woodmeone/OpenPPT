import { chromium } from 'playwright'
import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync, statSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)

const STYLES_DIR = join(__dirname, '..', 'resources', 'styles')

interface StyleConfig {
  id: string
  name: string
  name_cn: string
  theme: string
  includes: string[]
}

function buildPreviewHtml(config: StyleConfig, styleDir: string): string {
  const includes = (config.includes || ['base.css', 'effects.css', 'components.css'])
    .map(f => `    <link rel="stylesheet" href="${f}">`)
    .join('\n')

  const tagClass = config.theme === 'dark' ? 'hero-tag tag-dark' : 'hero-tag'

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${config.name_cn} - ${config.name}</title>
${includes}
<style>
  body { margin: 0; padding: 0; overflow: hidden; width: 1280px; height: 720px; }
  .preview-container { width: 1280px; height: 720px; position: relative; }
</style>
</head>
<body>
<div class="preview-container">
<div class="presentation">
  <div class="slide active" data-slide="1">
    <div class="section-label">${config.name_cn.toUpperCase()} / ${config.name.toUpperCase()}</div>
    <h1 class="hero-title">风格预览<br>${config.name_cn}</h1>
    <p class="hero-subtitle">${config.name} · 配色展示 · 排版风格 · 组件效果</p>
    <div style="margin-top:24px;">
      <span class="${tagClass}">标题样式</span>
      <span class="${tagClass}">正文排版</span>
      <span class="${tagClass}">强调色</span>
      <span class="${tagClass}">卡片组件</span>
    </div>
  </div>
</div>
</div>
</body>
</html>`
}

async function screenshotStyle(
  browser: any,
  htmlPath: string,
  pngPath: string,
): Promise<void> {
  const page = await browser.newPage()
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto(`file://${htmlPath.replace(/\\/g, '/')}`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(500)
  await page.screenshot({ path: pngPath, type: 'png' })
  await page.close()
}

async function generateCssStylePreviews(browser: any): Promise<string[]> {
  const generated: string[] = []
  const dirs = readdirSync(STYLES_DIR).filter(d => {
    const full = join(STYLES_DIR, d)
    return statSync(full).isDirectory()
  })

  console.log(`Found ${dirs.length} CSS style directories`)

  for (const dir of dirs) {
    const styleDir = join(STYLES_DIR, dir)
    const configPath = join(styleDir, 'config.json')
    const previewPng = join(styleDir, 'preview.png')
    let previewHtml = join(styleDir, 'preview.html')

    if (!existsSync(configPath)) {
      console.log(`  SKIP ${dir}: no config.json`)
      continue
    }

    const config: StyleConfig = JSON.parse(readFileSync(configPath, 'utf-8'))

    if (!existsSync(previewHtml)) {
      const html = buildPreviewHtml(config, styleDir)
      writeFileSync(previewHtml, html, 'utf-8')
      console.log(`  CREATED preview.html for ${dir}`)
    }

    if (!existsSync(previewPng)) {
      try {
        await screenshotStyle(browser, previewHtml, previewPng)
        console.log(`  SCREENSHOT ${dir} → preview.png`)
        generated.push(dir)
      } catch (e) {
        console.error(`  FAILED screenshot for ${dir}:`, e instanceof Error ? e.message : String(e))
      }
    } else {
      console.log(`  SKIP ${dir}: preview.png exists`)
    }
  }

  return generated
}

function parseOmpPromptColors(styleSkill: string): { bg: string; title: string; body: string; accent: string } {
  const titleMatch = styleSkill.match(/标题\s*(?:[：:])\s*(#[0-9a-fA-F]{3,6})/)
  const bodyMatch = styleSkill.match(/正文\s*(?:[：:])\s*(#[0-9a-fA-F]{3,6})/)
  const accentMatch = styleSkill.match(/强调\s*(?:[：:])\s*(#[0-9a-fA-F]{3,6})/)
  const bgMatch = styleSkill.match(/背景\s*(?:[：:])?\s*(.+?)(?:\n|$)/)

  return {
    bg: bgMatch?.[1]?.trim() || '#ffffff',
    title: titleMatch?.[1] || '#1a1a1a',
    body: bodyMatch?.[1] || '#666666',
    accent: accentMatch?.[1] || '#3b82f6',
  }
}

function buildOmpPreviewHtml(
  styleKey: string,
  styleName: string,
  colors: { bg: string; title: string; body: string; accent: string },
): string {
  const bgStyle = colors.bg.includes('gradient') || colors.bg.includes('linear')
    ? `background: ${colors.bg};`
    : `background: ${colors.bg};`

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${styleName} - Preview</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body {
    width: 1280px; height: 720px;
    ${bgStyle}
    font-family: -apple-system, BlinkMacSystemFont, 'SF Pro Display', sans-serif;
    overflow: hidden;
  }
  .container {
    width: 100%; height: 100%;
    display: flex; flex-direction: column;
    justify-content: center;
    padding: 60px 80px;
  }
  .label {
    font-size: 14px; font-weight: 500;
    text-transform: uppercase; letter-spacing: 0.15em;
    color: ${colors.accent};
    margin-bottom: 12px;
  }
  .title {
    font-size: clamp(36px, 5vw, 64px); font-weight: 700;
    line-height: 1.1; letter-spacing: -0.02em;
    color: ${colors.title};
  }
  .subtitle {
    font-size: clamp(18px, 2vw, 28px); font-weight: 300;
    color: ${colors.body};
    margin-top: 16px;
    line-height: 1.5;
    max-width: 70%;
  }
  .tags {
    margin-top: 24px; display: flex; gap: 10px; flex-wrap: wrap;
  }
  .tag {
    padding: 6px 16px; border-radius: 20px;
    font-size: 13px; font-weight: 500;
    border: 1.5px solid ${colors.accent}55;
    color: ${colors.accent};
    background: ${colors.accent}15;
  }
  .accent-bar {
    margin-top: 32px;
    width: 80px; height: 4px;
    border-radius: 2px;
    background: ${colors.accent};
  }
</style>
</head>
<body>
<div class="container">
  <div class="label">${styleName} / 提示词风格</div>
  <h1 class="title">风格预览<br>${styleName}</h1>
  <p class="subtitle">Prompt-based style · 配色展示 · 排版示意 · 风格特征</p>
  <div class="tags">
    <span class="tag">标题色 ${colors.title}</span>
    <span class="tag">正文色 ${colors.body}</span>
    <span class="tag">强调色 ${colors.accent}</span>
  </div>
  <div class="accent-bar"></div>
</div>
</body>
</html>`
}

async function generateOmpPreviews(browser: any): Promise<string[]> {
  const generated: string[] = []
  const previewsDir = join(STYLES_DIR, '..', 'previews', 'omp')
  if (!existsSync(previewsDir)) mkdirSync(previewsDir, { recursive: true })

  const stylesJsonPath = join(STYLES_DIR, '..', 'styles.json')
  if (!existsSync(stylesJsonPath)) {
    console.log('No styles.json found for omp styles, skipping.')
    return generated
  }

  const stylesData: Array<{
    style: string
    styleName: string
    styleSkill: string
  }> = JSON.parse(readFileSync(stylesJsonPath, 'utf-8'))

  console.log(`Found ${stylesData.length} omp prompt styles`)

  const htmlDir = join(previewsDir, 'html')
  if (!existsSync(htmlDir)) mkdirSync(htmlDir, { recursive: true })

  for (const style of stylesData) {
    const pngPath = join(previewsDir, `${style.style}.png`)
    if (existsSync(pngPath)) {
      console.log(`  SKIP ${style.style}: preview.png exists`)
      continue
    }

    const colors = parseOmpPromptColors(style.styleSkill)
    const html = buildOmpPreviewHtml(style.style, style.styleName, colors)
    const htmlPath = join(htmlDir, `${style.style}.html`)
    writeFileSync(htmlPath, html, 'utf-8')

    try {
      await screenshotStyle(browser, htmlPath, pngPath)
      console.log(`  SCREENSHOT ${style.style} → preview.png`)
      generated.push(style.style)
    } catch (e) {
      console.error(`  FAILED screenshot for ${style.style}:`, e instanceof Error ? e.message : String(e))
    }
  }

  return generated
}

async function main(): Promise<void> {
  console.log('=== PPT Fusion Preview Generator ===\n')

  const browser = await chromium.launch({ headless: true })

  try {
    console.log('--- CSS Styles ---')
    const cssGenerated = await generateCssStylePreviews(browser)

    console.log('\n--- OMP Prompt Styles ---')
    const ompGenerated = await generateOmpPreviews(browser)

    console.log(`\n=== Done ===`)
    console.log(`CSS previews generated: ${cssGenerated.length}`)
    console.log(`OMP previews generated: ${ompGenerated.length}`)
  } finally {
    await browser.close()
  }
}

main().catch((e) => {
  console.error('Preview generation failed:', e)
  process.exit(1)
})
