# echo-right-sidebar v2.8.0-beta.2 测试说明

日期：2027-01-01  
基线：v2.8.0-beta.1  
性质：GitHub Pre-release（beta），不升为正式版 v2.8.0。

## 修复

- **三行小歌词在 800px 内容区高度下消失**：主窗口在 `squeezed` 且没有翻译 / 罗马音数据时，顶部间距 16px；上半区 400px 下信息区实测 323px + 三行小歌词及间距 82px = 405px，自动隐藏判定误将其收起。现在 `is-now-squeezed:not(.ers-subs-compact)` 的 `.ers-now` 顶部间距收为 10px，信息区约 317px，317 + 82 = 399px ≤ 400px，三行小歌词保持显示，上半区仍为 50%。
- 自动隐藏判定统一走共享纯函数 `shouldAutoHideSmallLyrics`，避免 Vue 内联表达式与测试口径分叉；带翻译 / 罗马音时仍沿用 `ers-subs-compact` 的紧凑规则。

## 验证

- `node src/build.mjs --check`：2 个产物一致，78 个共享导出通过。
- `node --test tests/sidebar-ui.test.mjs tests/build.test.mjs tests/window-geometry.test.mjs`：82 项全部通过。
- 实机（主窗口，内容区 800px）：`rootClass=ers-root ers-expanded ers-layout-ready is-now-squeezed`，`nowHeight=400`，`stripClass=ers-strip-wrap`，`stripHeight=78`，`actionsBottom=399`。
- 实机（独立窗口，260×816）：`stripClass=ers-strip-wrap`，`stripHeight=78`，三行小歌词显示。
- 本版本以 GitHub Pre-release 发布；正式版仍为 v2.7.0，beta.1 目录保持原样保留。
