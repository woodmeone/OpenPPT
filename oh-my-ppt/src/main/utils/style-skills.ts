import type { PPTDatabase, StyleRow } from "../db/database";
import fs from "fs";
import path from "path";
import { is } from "@electron-toolkit/utils";

// ── Types ──

export type StyleSource = "builtin" | "custom" | "override";

export interface StylePreset {
  id: string;
  label: string;
  aliases: string[];
  description: string;
  fallbackPrompt: string;
}

export interface LoadStyleSkillOptions {}

export interface CssStyleConfig {
  cssVariables: Record<string, string>
  componentClasses: string[]
  stylePath: string
  theme: string
  pptxBgs: string
  includes: string[]
}

export interface StyleCatalogItem {
  id: string;
  styleKey: string;
  label: string;
  description: string;
  category: string;
  source: StyleSource;
  editable: boolean;
  styleType?: string;
  cssStylePath?: string | null;
}

// ── Module-level DB injection ──

let _db: PPTDatabase | null = null;
let _builtinSeedMap: Map<string, BuiltinStyleSeedItem> | null = null;

export function setStyleDb(db: PPTDatabase): void {
  _db = db;
}

function getDb(): PPTDatabase {
  if (!_db) throw new Error("Style DB not initialized. Call setStyleDb() first.");
  return _db;
}

interface BuiltinStyleSeedItem {
  style: string;
  styleName: string;
  description?: string;
  category?: string;
  aliases?: string[];
  source?: string;
  styleSkill?: string;
}

function getBuiltinSeedPath(): string {
  return is.dev
    ? path.join(process.cwd(), "resources", "styles.json")
    : path.join(process.resourcesPath, "app.asar.unpacked", "resources", "styles.json");
}

function getBuiltinSeedMap(): Map<string, BuiltinStyleSeedItem> {
  if (_builtinSeedMap) return _builtinSeedMap;
  const seedPath = getBuiltinSeedPath();
  if (!fs.existsSync(seedPath)) {
    throw new Error(`内置风格资源不存在：${seedPath}`);
  }
  const raw = fs.readFileSync(seedPath, "utf-8");
  const items = JSON.parse(raw) as BuiltinStyleSeedItem[];
  _builtinSeedMap = new Map(
    items
      .filter((item) => typeof item.style === "string" && item.style.trim().length > 0)
      .map((item) => [item.style.trim(), item])
  );
  return _builtinSeedMap;
}

// ── Helpers ──

function normalize(input: string): string {
  return input.trim().toLowerCase();
}

function normalizeAlias(alias: string): string {
  return normalize(alias).replace(/\s+/g, "-");
}

function normalizeStyleId(styleId: string): string {
  const normalized = normalize(styleId);
  if (!/^[a-z0-9-]{3,40}$/.test(normalized)) {
    throw new Error("styleId 仅允许小写字母/数字/连字符，长度 3-40。");
  }
  return normalized;
}

function rowToPreset(row: StyleRow): StylePreset {
  return {
    id: row.id,
    label: row.styleName,
    aliases: JSON.parse(row.aliases || "[]"),
    description: row.description,
    fallbackPrompt: row.description
      ? `Use ${row.style} style: ${row.description}`
      : `Use ${row.style} style.`,
  };
}

// ── Core functions (sync via cache) ──

export function resolveStylePreset(styleId?: string | null): StylePreset {
  const db = _db;
  const rows = db ? db.listStyleRowsSync() : [];
  if (rows.length === 0) {
    return {
      id: "minimal-white",
      label: "极简白",
      aliases: ["minimal", "light"],
      description: "极简白",
      fallbackPrompt: "Use minimal-white style.",
    };
  }

  if (!styleId) {
    const found = rows.find((r) => r.style === "minimal-white");
    return found ? rowToPreset(found) : rowToPreset(rows[0]);
  }

  const normalized = normalize(styleId);
  const exact = rows.find((r) => r.id === normalized);
  if (exact) return rowToPreset(exact);

  const fallback = rows.find((r) => r.style === "minimal-white");
  return fallback ? rowToPreset(fallback) : rowToPreset(rows[0]);
}

export function loadStyleSkill(
  styleId?: string | null,
): { preset: StylePreset; prompt: string; styleType: string; cssStylePath: string | null } {
  const db = getDb();
  const preset = resolveStylePreset(styleId);
  const row = db.getStyleRowSync(preset.id);
  const prompt = row?.styleSkill?.trim() || preset.fallbackPrompt;
  return {
    preset,
    prompt,
    styleType: row?.styleType || "prompt",
    cssStylePath: row?.cssStylePath || null,
  };
}

export function isCssStyle(styleId?: string | null): boolean {
  const db = getDb();
  const preset = resolveStylePreset(styleId);
  const row = db.getStyleRowSync(preset.id);
  return row?.styleType === "css";
}

export function loadCssStyleConfig(styleId?: string | null): CssStyleConfig | null {
  const db = getDb()
  const preset = resolveStylePreset(styleId)
  const row = db.getStyleRowSync(preset.id)
  if (!row || row.styleType !== "css" || !row.cssStylePath) return null

  const resources = resolveResourcesDir()
  const configPath = path.join(resources, 'styles', row.cssStylePath, 'config.json')
  if (!fs.existsSync(configPath)) return null

  const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'))
  const cssVariables = config.css_variables || {}

  let componentClasses: string[] = []
  if (Array.isArray(config.component_classes) && config.component_classes.length > 0) {
    componentClasses = config.component_classes
  } else {
    const baseCssPath = path.join(resources, 'styles', row.cssStylePath, 'base.css')
    if (fs.existsSync(baseCssPath)) {
      const cssContent = fs.readFileSync(baseCssPath, 'utf-8')
      const classMatches = cssContent.match(/^\s*\.([a-zA-Z_-][a-zA-Z0-9_-]*)\s*\{/gm)
      if (classMatches) {
        const skipClasses = new Set([
          'slide', 'active', 'presentation', 'preview-container',
          'progress-bar', 'progress-fill', 'scene-3d', 'depth-grid',
          'depth-grid-2', 'horizon-glow', 'particle-field', 'particle',
          'scan-line', 'vignette', 'noise-layer'
        ])
        componentClasses = classMatches
          .map(m => m.replace(/^[\s.]*/, '').replace(/\s*\{$/, ''))
          .filter(c => !skipClasses.has(c) && !c.startsWith('accent-') && !c.startsWith('tag-'))
      }
    }
  }

  return {
    cssVariables,
    componentClasses,
    stylePath: row.cssStylePath,
    theme: config.theme || 'light',
    pptxBgs: config.pptx_bg || '',
    includes: config.includes || ['base.css', 'effects.css', 'components.css'],
  }
}

// ── Catalog & Detail ──

export function listStyleCatalog(): StyleCatalogItem[] {
  const db = getDb();
  const rows = db.listStyleRowsSync();
  return rows.map((row) => ({
    id: row.id,
    styleKey: row.style,
    label: row.styleName,
    description: row.description,
    category: row.category || (row.source === "builtin" ? "内置" : "自定义"),
    source: row.source as StyleSource,
    editable: row.source !== "builtin",
    styleType: row.styleType,
    cssStylePath: row.cssStylePath,
  }));
}

export function getStyleDetail(styleId: string): {
  id: string;
  styleKey: string;
  label: string;
  description: string;
  aliases: string[];
  styleSkill: string;
  source: StyleSource;
  editable: boolean;
  category: string;
  styleType?: string;
  cssStylePath?: string | null;
} {
  const db = getDb();
  const normalizedId = normalizeStyleId(styleId);
  const row = db.getStyleRowSync(normalizedId);
  if (row) {
    return {
      id: row.id,
      styleKey: row.style,
      label: row.styleName,
      description: row.description,
      aliases: JSON.parse(row.aliases || "[]"),
      styleSkill: row.styleSkill,
      source: row.source as StyleSource,
      editable: row.source !== "builtin",
      category: row.category || (row.source === "builtin" ? "内置" : "自定义"),
      styleType: row.styleType,
      cssStylePath: row.cssStylePath,
    };
  }
  throw new Error(`风格不存在：${styleId}`);
}

// ── CRUD ──

export function hasStyleSkill(styleId: string): boolean {
  const db = getDb();
  const id = normalizeStyleId(styleId);
  return Boolean(db.getStyleRowSync(id));
}

export async function upsertStyleSkill(input: {
  id: string;
  label: string;
  description: string;
  category?: string;
  aliases?: string[];
  prompt: string;
}): Promise<{ id: string; source: StyleSource }> {
  const db = getDb();
  const id = normalizeStyleId(input.id);
  const existing = db.getStyleRowSync(id);

  const nextSource: StyleSource = existing
    ? existing.source === "builtin"
      ? "override"
      : (existing.source as StyleSource)
    : "custom";

  if (existing) {
    await db.updateStyleRow(id, {
      styleName: input.label.trim() || id,
      description: input.description.trim(),
      category: (input.category || "").trim() || (nextSource === "builtin" ? "内置" : "自定义"),
      aliases: (input.aliases || [])
        .map((alias) => normalizeAlias(alias))
        .filter((alias) => alias.length > 0 && alias !== id),
      source: nextSource,
      styleSkill: input.prompt.trim(),
    });
  } else {
    await db.createStyleRow({
      id,
      style: id,
      styleName: input.label.trim() || id,
      description: input.description.trim(),
      category: (input.category || "").trim() || "自定义",
      aliases: (input.aliases || [])
        .map((alias) => normalizeAlias(alias))
        .filter((alias) => alias.length > 0 && alias !== id),
      source: nextSource,
      styleSkill: input.prompt.trim(),
    });
  }
  return { id, source: nextSource };
}

export async function createStyleSkill(input: {
  id: string;
  label: string;
  description: string;
  category?: string;
  aliases?: string[];
  prompt: string;
}): Promise<{ id: string; source: StyleSource }> {
  const id = normalizeStyleId(input.id);
  if (hasStyleSkill(id)) {
    throw new Error(`style 已存在：${id}`);
  }
  return upsertStyleSkill(input);
}

export async function updateStyleSkill(input: {
  id: string;
  label: string;
  description: string;
  category?: string;
  aliases?: string[];
  prompt: string;
}): Promise<{ id: string; source: StyleSource }> {
  const id = normalizeStyleId(input.id);
  if (!hasStyleSkill(id)) {
    throw new Error(`style 不存在：${id}`);
  }
  return upsertStyleSkill(input);
}

export async function deleteStyleSkill(styleId: string): Promise<{ deleted: boolean }> {
  const db = getDb();
  const id = normalizeStyleId(styleId);
  const existing = db.getStyleRowSync(id);
  if (!existing) return { deleted: false };
  if (existing.source === "builtin") return { deleted: false };
  if (existing.source === "override") {
    const builtin = getBuiltinSeedMap().get(id);
    if (builtin) {
      await db.updateStyleRow(id, {
        styleName: builtin.styleName || id,
        description: builtin.description || "",
        category: builtin.category || "",
        aliases: builtin.aliases || [],
        source: "builtin",
        styleSkill: builtin.styleSkill || "",
      });
      return { deleted: true };
    }
  }
  await db.deleteStyleRow(id);
  return { deleted: true };
}

// ── Preview ──

let _resourcesDir: string | null = null

function resolveResourcesDir(): string {
  if (_resourcesDir) return _resourcesDir
  const candidates = [
    path.join(process.resourcesPath || '', '..', 'resources'),
    path.join(__dirname, '..', '..', '..', 'resources'),
  ]
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      _resourcesDir = candidate
      return candidate
    }
  }
  _resourcesDir = path.join(__dirname, '..', '..', '..', 'resources')
  return _resourcesDir
}

export function getStylePreviewPath(styleKey: string): string | null {
  const resources = resolveResourcesDir()
  const cssPath = path.join(resources, 'styles', styleKey, 'preview.png')
  if (fs.existsSync(cssPath)) return cssPath

  const ompPath = path.join(resources, 'previews', 'omp', `${styleKey}.png`)
  if (fs.existsSync(ompPath)) return ompPath

  return null
}

export function getPreviewDataUrl(styleKey: string): string | null {
  const previewPath = getStylePreviewPath(styleKey)
  if (!previewPath) return null
  const buffer = fs.readFileSync(previewPath)
  const base64 = buffer.toString('base64')
  return `data:image/png;base64,${base64}`
}

// ── CSS DesignContract direct mapping (F-013c) ──

export function buildDesignContractFromCss(config: CssStyleConfig): {
  theme: string;
  background: string;
  palette: string[];
  titleStyle: string;
  layoutMotif: string;
  chartStyle: string;
  shapeLanguage: string;
} {
  const palette = Object.values(config.cssVariables)
    .filter(v => v.startsWith('#') || v.startsWith('rgb'))
    .slice(0, 5)

  const isDark = config.theme === 'dark'

  return {
    theme: isDark ? '深色科技风' : '浅色现代风',
    background: config.pptxBgs || (isDark ? '#1a1b26' : '#ffffff'),
    palette,
    titleStyle: isDark ? '大字重粗体，高对比度' : '清晰易读，层次分明',
    layoutMotif: '网格卡片 + 区间距留白',
    chartStyle: '使用CSS变量中的图表色板',
    shapeLanguage: '圆角柔和或硬朗直角，取决于风格',
  }
}
