export interface PageComplexityResult {
  hasCanvasFx: boolean
  hasComplexCss: boolean
  needsScreenshotFallback: boolean
  reasons: string[]
}

export function detectPageComplexity(html: string): PageComplexityResult {
  const reasons: string[] = []
  const hasCanvasFx = /data-fx=["']/.test(html)
  const hasCanvasAnimations =
    /(?:particle-burst|matrix-rain|starfield|firework|neural-net|shockwave|constellation|galaxy-swirl)/.test(html)

  const hasComplexCss =
    /(?:transform\s*:\s*(?:matrix|rotate[XYZ]|perspective|scale3d))/.test(html) ||
    /(?:backdrop-filter\s*:\s*blur)/.test(html) ||
    /(?:clip-path\s*:)/.test(html)

  if (hasCanvasFx) reasons.push('Contains Canvas FX elements (data-fx)')
  if (hasCanvasAnimations) reasons.push('Contains Canvas animation effects')
  if (hasComplexCss) reasons.push('Contains complex CSS transforms or filters')

  return {
    hasCanvasFx: hasCanvasFx || hasCanvasAnimations,
    hasComplexCss,
    needsScreenshotFallback: (hasCanvasFx || hasCanvasAnimations) && hasComplexCss,
    reasons
  }
}

export function recommendExportStrategy(html: string): 'direct' | 'screenshot' {
  const complexity = detectPageComplexity(html)
  if (complexity.needsScreenshotFallback) return 'screenshot'
  return 'direct'
}
