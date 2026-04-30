# 产品需求文档 (PRD)

## 项目名称

**PPT Fusion** — oh-my-ppt 与 powerful-ppt-html-v6 融合增强版

## 项目概述

将 oh-my-ppt（Electron 桌面 AI PPT 生成器，具备完整 Agent 工作流 + 可视化编辑能力）与 powerful-ppt-html-v6（AI Agent Skill 资源包，具备 18 风格 / 31 布局 / 33 图表 / 6700+ 图标 / 47 动画 + 智能推荐）进行融合。目标是用 oh-my-ppt 做"壳"（桌面 App + 工作流 + 可视化编辑），powerful-ppt-html-v6 做"芯"（模板引擎 + 资源库 + 工具链），打造一个完整的本地 AI PPT 工作站。

## 目标用户

- 经常需要做汇报/路演/答辩的职场人士
- 重视数据隐私、不想上传内容到云端的用户
- 需要快速生成高质量演示稿的内容创作者
- 使用本地 Ollama 模型的全离线用户

## 核心功能列表

### Phase 1: 资源注入（图标 + 动画 + 图表）

1. **图标库迁移**: 将 v6 的 6700+ SVG 图标库引入 oh-my-ppt 的 `resources/icons/` 目录，扩展 Agent 可用的图标资源
2. **动画库增强**: 将 v6 的 27 种 CSS 动画 + 20 种 Canvas FX + 动画运行时（`animations.css` + `fx-runtime.js`）引入 oh-my-ppt 的 `resources/` 目录
3. **图表模板引入**: 将 v6 的 33 个 SVG 图表 + 20 种 ECharts 模板引入 oh-my-ppt 的 `resources/charts/` 目录

### Phase 2: 风格系统融合

4. **CSS变量标准化**: 为 oh-my-ppt 的风格系统增加 CSS 变量标准化接口
5. **18 套 v6 风格移植**: 将 v6 的 18 套风格包装为 oh-my-ppt 兼容的 Style Skill 格式
6. **风格索引统一**: 合并风格索引，提供 light/dark/quickLookup 分类

### Phase 3: 布局模板系统（核心）

7. **布局模板引入**: 将 v6 的 31 种布局模板标准化为 oh-my-ppt 兼容的 EJS/模板格式
8. **布局匹配 Agent 工具**: 新增 `select_layout(layoutId)` 工具到 DeepAgent 工具链
9. **智能布局匹配**: 利用 v6 的 `layouts_index.json` 推荐映射，自动为大纲匹配最佳布局

### Phase 4: 智能推荐系统

10. **动画推荐引擎**: 将 v6 的 3 维推荐映射（slide_type / style_theme / content_type）集成到生成流程
11. **图表推荐引擎**: 根据内容类型自动推荐最佳图表类型

### Phase 5: 导出层增强

12. **混合导出策略**: 简单页面走直接转换，复杂页面（Canvas/复杂CSS）走 Playwright 截图后转 PPTX

## 非功能需求

- 所有新增资源文件保持本地化，不依赖外部 CDN
- 兼容现有 oh-my-ppt 的 DeepAgent 架构（LangChain + FilesystemBackend）
- 向后兼容现有的生成流程和会话管理
- 新增模板索引文件符合 oh-my-ppt 现有的 Style Skill 格式

## 验收标准

1. oh-my-ppt 启动后，Agent 能使用新增的图标、动画、图表资源生成 PPT
2. 18 套 v6 风格在 oh-my-ppt 风格管理界面中可选
3. Agent 能在生成时为页面自动匹配布局模板（布局不重叠、内容不溢出）
4. 智能推荐系统在日志中输出推荐结果，Agent 按推荐生成
5. 导出的 PPTX 文件在 PowerPoint 中可正常打开和编辑
