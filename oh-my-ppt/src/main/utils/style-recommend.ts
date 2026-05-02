import { listStyleCatalog } from './style-skills'
import type { StyleCatalogItem } from './style-skills'

interface RecommendResult {
  styleId: string
  styleLabel: string
  styleDescription: string
  reason: string
  suggestedPageCount: number
}

const TOPIC_CATEGORY_RULES: Array<{
  keywords: string[]
  styleKeys: string[]
  pageRange: [number, number]
  reason: string
}> = [
  {
    keywords: ['融资', '路演', '投资', '商业计划', 'BP', 'VC', '天使轮', 'A轮', '种子轮', 'pitch'],
    styleKeys: ['v6-combo-16', 'v6-combo-15', 'v6-combo-6'],
    pageRange: [10, 20],
    reason: '融资路演场景，需要专业商务感和数据展示能力',
  },
  {
    keywords: ['科技', 'AI', '人工智能', '编程', '代码', '开发', '技术', '架构', 'devops', '云', '后端', '前端', '机器学习', '深度学习', 'chatgpt', 'llm'],
    styleKeys: ['v6-combo-13', 'v6-combo-1', 'v6-combo-8'],
    pageRange: [8, 18],
    reason: '科技/技术话题，适合深色科技风或蓝图工程风',
  },
  {
    keywords: ['产品', '发布', 'launch', '新功能', '上线', '发布会', 'keynote', '乔布斯'],
    styleKeys: ['v6-combo-9', 'v6-combo-1', 'v6-combo-5'],
    pageRange: [5, 12],
    reason: '产品发布场景，适合大标题、强视觉冲击的风格',
  },
  {
    keywords: ['设计', '创意', '艺术', '品牌', '视觉', 'fashion', '文化', '美学'],
    styleKeys: ['v6-combo-3', 'v6-combo-7', 'v6-combo-12'],
    pageRange: [6, 15],
    reason: '创意设计类，适合极繁主义或复古报纸风',
  },
  {
    keywords: ['教育', '教学', '培训', '课程', '学习', '教程', '入门'],
    styleKeys: ['v6-combo-4', 'v6-combo-7', 'v6-combo-4'],
    pageRange: [8, 20],
    reason: '教育培训场景，适合朴素清新风格',
  },
  {
    keywords: ['企业', '公司', '商务', '汇报', '报告', 'cooperate', 'b2b', '金融', '保险', '财务'],
    styleKeys: ['v6-combo-15', 'v6-combo-6', 'v6-combo-9'],
    pageRange: [10, 25],
    reason: '企业商务场景，适合简洁专业风格',
  },
  {
    keywords: ['数据', '分析', '报表', '图表', 'dashboard', '统计', '指标', 'KPI'],
    styleKeys: ['v6-combo-5', 'v6-combo-9', 'v6-combo-8'],
    pageRange: [8, 15],
    reason: '数据展示场景，适合便当盒布局或蓝图风格',
  },
  {
    keywords: ['美食', '咖啡', '餐饮', '生活', '旅游', 'lifestyle', 'vlog'],
    styleKeys: ['v6-combo-10', 'v6-combo-12', 'v6-combo-4'],
    pageRange: [5, 10],
    reason: '生活方式类，适合咖啡编辑风或清新风格',
  },
  {
    keywords: ['游戏', '娱乐', '3d', '沉浸', '元宇宙', 'vr', 'ar', 'gaming'],
    styleKeys: ['v6-combo-11', 'v6-combo-2', 'v6-combo-18'],
    pageRange: [5, 10],
    reason: '游戏娱乐场景，适合沉浸式3D或极光渐变风格',
  },
]

function getMatchingRules(topic: string): Array<(typeof TOPIC_CATEGORY_RULES)[0]> {
  const lower = topic.toLowerCase()
  return TOPIC_CATEGORY_RULES.filter((rule) =>
    rule.keywords.some((kw) => lower.includes(kw.toLowerCase())),
  )
}

export function recommendStylesForTopic(topic: string): RecommendResult[] {
  const trimmed = topic.trim()
  if (!trimmed) return []

  const allStyles = listStyleCatalog()
  const cssStyles = allStyles.filter((s) => s.styleType === 'css')
  const promptStyles = allStyles.filter((s) => s.styleType !== 'css')

  const rules = getMatchingRules(trimmed)
  const recommended: Map<string, RecommendResult> = new Map()

  if (rules.length > 0) {
    for (const rule of rules) {
      for (const styleKey of rule.styleKeys) {
        if (recommended.has(styleKey)) continue

        const style = cssStyles.find((s) => s.styleKey === styleKey) ?? promptStyles.find((s) => s.styleKey === styleKey)
        if (style) {
          recommended.set(styleKey, {
            styleId: style.id,
            styleLabel: style.label,
            styleDescription: style.description || rule.reason,
            reason: rule.reason,
            suggestedPageCount: Math.round((rule.pageRange[0] + rule.pageRange[1]) / 2),
          })
        }
      }
    }
  }

  // If no keyword match, return some diverse defaults
  if (recommended.size === 0) {
    const fallbacks = ['v6-combo-1', 'v6-combo-9', 'v6-combo-13', 'minimal-white']
    for (let i = 0; i < Math.min(3, fallbacks.length); i++) {
      const styleKey = fallbacks[i]
      const style = cssStyles.find((s) => s.styleKey === styleKey) ?? promptStyles.find((s) => s.styleKey === styleKey)
      if (style) {
        recommended.set(styleKey, {
          styleId: style.id,
          styleLabel: style.label,
          styleDescription: style.description || '通用风格',
          reason: '通用推荐，适合大多场景',
          suggestedPageCount: 8,
        })
      }
    }
  }

  const results = Array.from(recommended.values()).slice(0, 4)

  // Determine recommended page count from topic length
  const avgPages = Math.max(3, Math.min(30, Math.floor(trimmed.length / 4)))

  return results.map((r) => ({
    ...r,
    suggestedPageCount: Math.round((r.suggestedPageCount + avgPages) / 2),
  }))
}

export function recommendPageCount(topic: string): { count: number; reason: string } {
  const trimmed = topic.trim()
  if (!trimmed) return { count: 5, reason: '默认' }

  const rules = getMatchingRules(trimmed)
  if (rules.length > 0) {
    const avg = rules.reduce((sum, r) => sum + (r.pageRange[0] + r.pageRange[1]) / 2, 0) / rules.length
    return { count: Math.round(avg), reason: `根据「${rules[0].reason.split('，')[0]}」推荐` }
  }

  // Heuristic based on topic length
  const len = trimmed.length
  if (len < 5) return { count: 5, reason: '简短话题，建议 5 页' }
  if (len < 15) return { count: 8, reason: '中等话题，建议 8 页' }
  if (len < 30) return { count: 12, reason: '较详细话题，建议 12 页' }
  return { count: 15, reason: '话题信息丰富，建议 15 页' }
}
