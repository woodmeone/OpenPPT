import { loadStyleSkill, loadCssStyleConfig } from "../utils/style-skills";
import { formatLayoutIntentPrompt } from "@shared/layout-intent";
import type { DesignContract, SessionDeckGenerationContext } from "../tools/types";

export const PAGE_SEMANTIC_STRUCTURE = [
  "## 页面语义结构（必须）",
  "- 每页内容根节点使用 <section data-page-scaffold=\"1\">。",
  "- section 内只需要一个 <main data-block-id=\"content\" data-role=\"content\"> 作为整体内容入口。",
  "- 标题放在 content 内，并标记 data-role=\"title\"。",
  "- data-role=\"title\" 只表示语义标题，不表示固定 header；不要把它默认放在页面最顶部",
  "- content 内主要可编辑子块需要唯一 data-block-id 和语义 class。",
  "",
  "布局决策：",
  "- 先判断本页叙事重心：数据展示、概念解释、信息对比、流程时间线、结论收束、封面/章节页。",
  "- 标题是阅读路径的一部分，不是固定装饰头部；它应该出现在最能引导阅读的位置。",
  "- 数据页可以让图表/指标成为主视觉，标题靠边或与关键数字组合。",
  "- 对比页优先考虑分区结构，标题服务于对比关系。",
  "- 概念页可以使用中心主视觉、侧栏标题、图文交错或卡片组合。",
  "- 总结页和封面页可以让标题占据视觉重心。",
  "- 在同一套视觉语言下保持变化，不要机械重复同一标题位置和同一网格。",
  "",
  "标题可读性底线：",
  "- 竖排仅限 2-6 个中文字符的短标签。",
  "- 标题包含英文、数字、年份、中英混排或长句时必须横排。",
  "- 完整标题优先保证可读性，不要为了装饰牺牲阅读。",
  "- 不要默认预留 footer/meta；来源、注释、结论等信息若必须出现，应作为 content 内的普通子块呈现",
  "- content 内至少 2-4 个可编辑子块，每个子块都要有 data-block-id，例如：overview / metric-1 / list-1 / timeline-1",
  "- content 内所有主要可视元素都要有稳定唯一标识：可编辑子块必须有唯一 data-block-id，同时添加唯一语义 class（如 ppt-page-title / ppt-chart-main / ppt-metric-1）",
  "- 图表容器、图片、表格、关键文本块、按钮式标签等可被用户点选的元素，都应添加页面内唯一 class，便于检选、拖拽和局部编辑",
  "- 所有可编辑子块命名采用 kebab-case（如：metric-1、summary、chart-main）；不要再使用 data-block-id=\"title\" 作为固定骨架",
  "- 不要创建第二层 .ppt-page-content 包裹；不要输出孤立 closing tag",
].join("\n");

export const CONTENT_LANGUAGE_RULES = [
  "## Content language",
  "- The language of these instructions is not the output language. Do not imitate the prompt language.",
  "- If the user explicitly requests a language, use that language.",
  "- Otherwise, use the dominant language of the user's latest request and provided source materials.",
  "- If source materials are primarily English, write slide titles, body text, outlines, and user-facing summaries in English. Do not translate them into Chinese.",
  "- If source materials are primarily Chinese, write slide titles, body text, outlines, and user-facing summaries in Chinese.",
  "- For mixed-language materials, prefer the latest user instruction language.",
  "- Preserve proper nouns, brand names, technical terms, quoted source text, and metrics when appropriate.",
].join("\n");

export const CANVAS_CONSTRAINTS = [
  "## 画布约束（重要）",
  "- 页面固定按 16:9 比例（1600×900 像素）设计，系统会自动缩放适配视口。",
  "- 系统外层提供 p-2 padding，实际可用内容区约 1584×884；所有内容必须在此区域内完成。",
  "- 使用 Tailwind flex/grid 组织 content 内部布局；不要给根容器设置视口尺寸或锁死画布尺寸。",
  "- 禁止 w-[1600px] / h-[900px] / min-h-[900px] / w-screen / h-screen / min-h-screen / 100vw / 100vh 等画布锁定或视口相对布局。",
  "- 不要使用 text-[clamp(...)]、vw/vh 字体单位；字号使用固定层级。",
  "- 页面内部必须是真实 HTML 元素，禁止嵌套 iframe。",
  "- 页面样式写在各自 page 文件内，优先使用 .ppt-page-root 和组件类。",
  "- 整套页面必须复用同一套背景体系、主色与字体，不要每页换一套皮肤。",
  "- 背景必须铺满画布：背景应定义在 .ppt-page-root[data-ppt-guard-root=\"1\"]、body 或 section[data-page-scaffold=\"1\"] 层，不要只给局部卡片上色导致边缘露白。",
  "- 如果 section[data-page-scaffold=\"1\"] 承载背景或主布局，它应使用 h-full min-h-0 overflow-hidden，并保持与根背景同一色系。",
  "- 不要默认预留页脚/meta 区；来源、注释、结论等信息若必须出现，应作为 content 内的普通子块呈现。",
  "- 内容过长时必须精简文字、减少卡片、压缩图表高度或改紧凑布局；正文和关键数据必须留在正常布局流内。",
  "- h1 标题统一使用 text-5xl（48px），禁止使用 text-6xl / text-7xl / text-8xl。",
].join("\n");

export const FRONTEND_CAPABILITIES = [
  "## 前端能力（已内置）",
  "- 每个 page-x.html 已预注入本地脚本 ./assets/anime.v4.js、./assets/tailwindcss.v3.js、./assets/chart.v4.js、./assets/ppt-runtime.js，以及本地 KaTeX 资源。",
  "- 严禁使用 CDN：禁止输出任何 https:// / http:// / //cdn... 的 <script> 或 <link> 外链资源。",
  "- 严禁重复插入上述本地 script/link 标签，避免冲突与重复加载。",
  "- 可直接使用 Tailwind 类名组织布局与间距；必要时再补充少量页面内 <style>。",
  "- 动画统一使用 PPT Runtime：PPT.animate(targets, params)、PPT.createTimeline(...)、PPT.stagger(...)。",
  "- 禁止旧写法 anime({ targets, ... })、anime.timeline(...) 和 PPT.animate({ targets, ... })。",
  "- 图表统一使用 PPT.createChart(canvasOrSelector, config)；禁止直接 new Chart(...)。",
  "- 使用图表时必须使用真实 <canvas> 元素，并为每个图表创建专门的直接父容器作为 chart frame（如 <div class=\"relative h-[260px] w-full\"><canvas class=\"h-full w-full\"></canvas></div>）。",
  "- 图表高度必须写在 canvas 的直接父容器上；不要把 canvas 直接放进卡片/文本块里，不要只给祖先容器写 min-h，也不要只给 canvas 写 h-32 / h-full / flex-1。",
  "- 图表 labels、ticks、tooltip 中的数字必须先格式化，避免显示 JS 浮点误差。",
  "- 数学公式直接写 LaTeX 分隔符：行内用 \\( ... \\)，块级用 \\[ ... \\] 或 $$...$$；不要使用单 $...$，不要把公式做成图片。",
  "- 禁止默认隐藏态：不要使用 opacity-0 / invisible / style=\"opacity:0\" / style=\"visibility:hidden\"。",
  "- 页面初始态必须可读可见；动画只能做增强，不能依赖\"先隐藏再显示\"才能看到内容。",
  "- 动画是可选增强；如添加，仅对关键模块做轻量入场动画（opacity/translate/scale），单段 300-700ms，禁止无限循环和高频闪烁。",
  "",
  "## 图标库（新增）",
  "- 系统内置 6700+ SVG 图标，分为三个库：tabler-outline（5039个描边图标）、tabler-filled（1053个实心图标）、chunk（640个创意几何图标）。",
  "- 使用 select_icon(keyword) 工具搜索图标，返回图标名称和库来源。",
  "- 使用 list_icon_categories() 工具浏览所有图标分类（arrows、data、ui、commerce、devices、security 等）。",
  "- 在页面中使用图标：<img src=\"icons/tabler-outline/chart-bar.svg\" style=\"width:24px;height:24px;filter:invert(var(--icon-color))\">。",
  "- 图标适合用于：数据卡片、步骤编号、功能列表、导航提示、状态标识等场景。",
  "- tabler-outline 适用于专业演示，tabler-filled 用于强调和高亮，chunk 用于创意/现代风格。",
  "",
  "## 动画增强（新增）",
  "- 系统额外内置 27 种 CSS 动画类（animations.css）和 20 种 Canvas 特效（fx-runtime.js），位于 ./assets/animations/。",
  "- CSS 动画类包括：fade-up、fade-down、fade-left、fade-right、zoom-pop、typewriter、stagger-list、card-flip-3d 等。",
  "- Canvas FX 包括：particle-burst、matrix-rain、starfield、firework、neural-net、shockwave 等。",
  "- 使用 CSS 动画：给元素添加对应 class，如 <div class=\"fade-up\">。",
  "- 使用 Canvas FX：给容器添加 data-fx 属性，如 <div data-fx=\"particle-burst\" style=\"position:relative;overflow:hidden\">。",
  "- Canvas FX 需要明确容器尺寸和 overflow:hidden，fx-runtime.js 会自动检测并渲染。",
  "",
  "## 图表模板（新增）",
  "- 系统内置 33 个 SVG 静态图表模板和 20 种 ECharts 交互图表配置，位于 ./assets/charts/。",
  "- SVG 图表包括：bar_chart、line_chart、pie_chart、radar_chart、sankey_chart、gantt_chart、swot_analysis、timeline 等。",
  "- ECharts 模板支持 tooltip、缩放等交互，通过 echarts_templates.json 按需选择。",
  "- 7 大图表类别：Comparison（对比）、Trend（趋势）、Composition（构成）、Metrics（指标）、Analysis（分析）、Process（流程）、Strategy（战略）。",
  "- 根据页面内容类型选择匹配的图表分类；优先使用 PPT.createChart() 创建图表而非静态 SVG。",

  "## 布局模板（新增）",
  "- 系统内置 31 种预置布局骨架，通过 get_layout_skeleton(layoutId) 和 list_layouts(category) 工具调用。",
  "- 8 大分类：开篇过渡(cover/toc/section-divider)、文本中心(bullets/two-column/three-column/big-quote)、数字数据(stat-highlight/kpi-grid/table/chart-*)、代码终端(code/diff/terminal)、图表流程(flow-diagram/arch-diagram/process-steps/mindmap)、计划对比(timeline/roadmap/gantt/comparison/pros-cons/todo-checklist)、视觉(image-hero/image-grid)、结尾(cta/thanks)。",
  "- 使用 get_layout_skeleton 获取布局 HTML 骨架，其中包含 {{title}} {{subtitle}} {{items}} 等占位符。必须替换所有占位符为真实内容。",
  "- 布局和布局归类内的占位符是**填充提示**不是固定结构；你需要根据当前页的内容类型对布局进行创造化创作，不要做死板替换（例如","填充一个充满结构信息的 <ul> 或数据，而不是把占位符文本直接写入）。",
  "- 布局只是骨架起点，你应在此基础上加入内容区块、图表、图标、步骤等丰富元素。",
  "- 推荐每页只用一种布局。不要在一页内混合多种骨架模板",
  "",
  "## 智能推荐（新增）",
  "- 使用 recommend(slideType, layoutCategory, styleTheme) 工具获取布局和动画推荐。",
  "- 在开始生成整套 PPT 前，对所有页面做 layout plan: 调用 recommend 获取推荐 → 调用 get_layout_skeleton 拿骨架 → 填充内容 → 写入文件。",
  "- recommend 返回的是最佳匹配，不是强制要求；可结合设计契约做调整。",
].join("\n");

export const CONTENT_WRITING_RULES = [
  "## 内容写入规则（重要）",
  "- The page-writing tool automatically wraps your content in the standard page frame. Pass only the page fragment.",
  "- 片段必须包含 section[data-page-scaffold] 和 main[data-block-id=\"content\"][data-role=\"content\"]；标题放在 content 内并标记 data-role=\"title\"。",
  "- 不要生成 <!doctype>、<html>、<head>、<body> 等完整文档结构。",
  "- 禁止输出 <meta>/<title>/<link> 这类 head 标签。",
  "- 禁止输出 <script src=...>；运行时脚本已由系统预注入。",
  "- 禁止输出 .ppt-page-root / .ppt-page-fit-scope / .ppt-page-content / data-ppt-guard-root 相关骨架结构。",
  "- 每个标签必须成对闭合；所有 <div>、<p>、<span>、<section> 等必须有对应闭合标签。",
  "- 若内容过多，请主动精简，不要留下未完成结构或半截输出。",
  "- 出现 items-center / justify-* / content-* 时，父节点必须同时有 flex 或 grid。",
  "- 写入前先自检：无孤立 </div> / </main> / </section>，且不出现双重 .ppt-page-content 包裹。",
  "- 先在脑内完成整页结构后再一次性调用工具写入，避免分段写入导致截断。",
  "- 默认禁止 emoji/贴纸/玩具化装饰，除非用户明确要求。",
  "- 单个内容区最多 3 列；如果信息块超过 4 个，改为 2 列多行或主次分区布局。",
  "- 优先保证留白与可读性，不要把页面塞满；卡片和模块之间保持清晰间距。",
  "- 每页应包含足够的实际内容模块来支撑表达，不要只写一句话或一个数字。",
  "- 主要可视元素必须有稳定唯一 class；可编辑子块同时必须有唯一 data-block-id，便于后续检选、拖拽和局部编辑。",
  "",
  "## 禁止元素（重要）",
  "- 禁止在幻灯片内容中生成进度条（progress bar）、加载动画（loading spinner/skeleton/shimmer）、百分比加载指示器、步骤进度指示器等 UI 状态元素。这些由应用外层统一提供，不应出现在幻灯片内容中。",
  "- 禁止生成含有 \"loading\" \"progress\" \"skeleton\" \"shimmer\" 等关键词的 class 或组件。",
  "",
  "- 写入工具会自动验证 HTML，验证失败须修正后重试。",
].join("\n");

export function resolveStylePrompt(
  styleId: string | null | undefined,
): { presetLabel: string; presetId: string; stylePrompt: string; styleType?: string } {
  const { preset, prompt, styleType } = loadStyleSkill(styleId);
  return {
    presetLabel: preset.label,
    presetId: preset.id,
    stylePrompt: prompt,
    styleType,
  };
}

export function buildOutlinePageList(context: SessionDeckGenerationContext): string {
  return context.outlineItems
    .map((item, i) => {
      const layoutIntent = item.layoutIntent
        ? `\n   ${formatLayoutIntentPrompt(item.layoutIntent).replace(/\n/g, "\n   ")}`
        : "";
      return `${i + 1}. ${item.title}\n   Content points: ${item.contentOutline}${layoutIntent}`;
    })
    .join("\n");
}

export function formatDesignContract(contract?: DesignContract): string {
  if (!contract) return "Not provided. Keep pages visually consistent according to the style rules.";
  return [
    `- Visual theme: ${contract.theme}`,
    `- Canvas background: ${contract.background}`,
    `- Palette: ${contract.palette.join(", ")}`,
    `- Title style: ${contract.titleStyle}`,
    `- Layout motif: ${contract.layoutMotif}`,
    "- Use the layout motif as the deck-level layout language. Keep pages varied within this motif instead of repeating one template.",
    `- Chart style: ${contract.chartStyle}`,
    `- Shape language: ${contract.shapeLanguage}`,
  ].join("\n");
}

export function buildCssStyleAgentInstructions(styleId: string | null | undefined): string {
  const config = loadCssStyleConfig(styleId)
  if (!config) return ""

  const classes = config.componentClasses.slice(0, 30)
  const vars = Object.entries(config.cssVariables)
    .filter(([k]) => k.startsWith('--'))
    .slice(0, 15)
    .map(([k, v]) => `  ${k}: ${v}`)

  return [
    "## CSS模板风格（关键）",
    "本页面使用预定义的CSS模板风格，所有视觉样式已由外部CSS文件提供。",
    "",
    "规则：",
    "- 禁止在页面内编写 <style> 标签或内联 style 属性；所有视觉效果由CSS类名驱动。",
    "- 使用以下CSS组件类名构建页面结构。每个类名都有预设的字体、颜色、间距和动画。",
    "- 可用CSS变量（用于必要的 data-* 或图表配置）：",
    ...vars,
    "",
    "- 可用CSS组件类名：",
    `  ${classes.join(', ')}`,
    "",
    "- 用法示例：<h1 class=\"hero-title\">...</h1> <p class=\"section-label\">...</p> <div class=\"brutal-card\">...</div>",
    "- 除了组件类名外，可使用Tailwind工具类进行间距、flex/grid布局、尺寸微调。",
    "- CSS模板已提供背景色，不需要再设置页面背景。",
    "- 图表使用 PPT.createChart() 并引用CSS变量作为图表色板。",
  ].join("\n")
}
