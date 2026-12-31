# 更新日志（CHANGELOG）

右侧播放栏插件 `echo-right-sidebar` 的版本记录。完整发布页见 [GitHub Releases](https://github.com/verssf/echo-right-sidebar/releases)；v2.2.0 及以前的记录见历史 Release。

## v2.8.0-beta.3 — 2027-01-01

> 按 2027-01-01 全面排查结果修复 11 项；v2.8.0-beta.3 已作为 GitHub Pre-release 发布。

- **官方源隔离（发布流程）**：`v250-test/publish.mjs` 的 beta 版本默认改发 `beta` 分支并明确拒绝 `--branch main`；正式版仍发 `main`。`verify-remote.mjs` 按对应分支校验，`release-common.test.mjs` 覆盖该策略。官方源读取 `main` HEAD；远端 `main` 已用非 force 新提交恢复正式版 2.7.0，后续 beta 只进入 `beta` 分支与 Pre-release，不再直接暴露给普通用户。
- **离屏自由窗口**：`floatNeedsWorkAreaFit` 把 x/y 越界、宽高越界纳入 450ms `pollBounds` 的适配条件，保留多显示器与收窄条兜底。
- **长翻译 / 罗马音自动隐藏**：`subsCompact` 阈值对齐 squeezed 区间（<480px 上半区），squeezed 且 compact 时副歌词单行省略；避免长副歌词把三行小歌词推入自动隐藏。
- **虚拟歌词对唱行**：新增 `computeVirtualLyricTarget`，虚拟面板也先把隐藏角色行映射到相邻可见行，再用该行实际 tops/heights 居中。
- **可见性恢复竞态**：新增 `canRunWindowWorkAreaFit`，`fitWindowToWorkArea` 在 `snapAnimating` 等状态下拒绝并发执行，避免与拖拽/贴边过渡抢占窗口几何。
- **清理遗漏**：独立窗口 cleanup 调用 `endWindowDrag()` 并清理过渡预览，移除残留 `pointermove` 监听。
- **截图与文档**：重拍 `detached-window.png`、`detached-sidebar.png`、`detached-rail.png` 为当前 beta.3 实机界面；README 修正平台验证表述；`docs/DEVELOPMENT.md` 更新官方源隔离、版本、基线；`docs/USAGE.md` 说明紧凑副歌词单行省略。
- **插件元数据**：manifest/package 描述收敛为短句，manifest 与 `echo-plugins.json` 标签同步 GitHub Topics；删除冗长描述与泛标签。
- **测试**：三份插件测试 **86/86** 通过，`build --check` **82 个共享导出**；`v250-test/release-common.test.mjs` 1/1 通过。远端 `main` 已恢复 2.7.0 且保持 Latest，本版在独立 `beta` 分支发布为 Pre-release。

## v2.8.0-beta.2 — 2027-01-01

> 基于 v2.8.0-beta.1 的三行小歌词布局修复，以 GitHub Pre-release 发布，不升为正式版。

- 修复主窗口在 800px 内容区高度、无翻译 / 罗马音时三行小歌词被自动隐藏：此前 squeezed 顶部间距 16px，上半区 400px 下内容高度 323px + 三行歌词 82px = 405px，超出 5px 触发自动隐藏。现在 `squeezed` 且未启用 `ers-subs-compact` 时把顶部间距收到 10px，内容高度降为 317px，317 + 82 = 399px ≤ 400px，三行小歌词保留，上半区仍为 50%。
- 自动隐藏判定抽成共享纯函数 `shouldAutoHideSmallLyrics(baseNowHeight, compactNowHeight, stripNeedHeight)`，补充边界测试；带翻译 / 罗马音时仍沿用既有紧凑布局规则。
- 验证：`build --check` 78 个共享导出；三份测试 **82/82** 通过。实机：主窗口精确 800px 高度下 `nowHeight=400`、`stripClass=ers-strip-wrap`、`stripHeight=78`、`actionsBottom=399`；独立窗口 260×816 同样显示三行小歌词。

## v2.8.0-beta.1 — 2027-01-01

> 基于正式版 v2.7.0 的下一版本测试版；以 GitHub Pre-release 发布，不升为正式版。

- 独立窗口拖动：拖离边缘后仍在 260ms 过渡中松手时，继续按松手时的最新指针位置完成收尾，不再回跳到刚越过阈值的位置；快速松手后再次抓住窗口使用当前过渡预览几何，并用拖拽会话代次防止旧 `finishWindowDrag` 清除新拖拽状态。
- 贴边宽度：贴边目标宽度严格取设置里的「侧栏宽度」（260–440，2px 步进），不再主动 `roundTo4` 把 270 改成 272；125% DPI 下由 `resizeUntilStable` 按误差反向修正请求值，找不到精确命中值时保留误差最小结果，不向单侧漂移。
- 对唱歌词：非虚拟完整歌词面板按 `data-ers-lyric-index` 查找实际渲染行，单独角色标记隐藏后不再导致自动居中 / 键盘选行错位或末尾不滚动；新增 `resolveVisibleLyricIndex` 纯函数回归测试。
- 面板同步：`panelView` 的本地持有只记录真实本地操作，远程桥快照应用期间同步屏蔽 watcher；被暂时压下的远程 `panelView` 在持有期结束后重新核对，不会丢失；清理时同时停止本地 panel watcher 与重核定时器。
- 歌词布局与窗口同步：根元素宽度变化时防抖重测三行小歌词高度；独立窗口歌词快照签名纳入翻译 / 罗马音内容；`refreshSnapshot()` 与 `pollBounds()` 增加 in-flight 并发保护。
- 验证：`node src/build.mjs --check` 通过（77 个共享导出）；三份测试 **80/80** 通过；实机确认拖离松手 `x=1032`（不再回到 `1122`）、270px 贴边实测 270px、快速再抓连续跟手、远程 `queue → lyrics → queue` 与旧桥回声均正常。实机记录见 `RELEASE_NOTES-v2.8.0-beta.1.md`。

## v2.7.0 — 2026-12-31

> 本版本把 v2.6.3 之后的所有改动合并为正式版（含 v2.6.4–v2.6.6 与 v2.6.7-beta.1～beta.7 的全部修复 / 功能；beta 的逐条过程记录保留在下方）。正式版自本版起使用 X.Y.Z 版本号，后续迭代只作为下一版本的 beta。

- 独立窗口拖动由插件接管：靠近 / 拖离边缘实时吸附 + 约 260ms 四边过渡（rAF 非阻塞）、拖离 1:1 跟手、贴边宽度取「侧栏宽度」、贴边外框内边距全 0、收窄条 / 展开缓动、快捷操作行第 5 位停靠按钮、去掉右上角重复停靠按钮（迷你模式保留）、panelView 本地持有防抽搐、拖离边缘锚定。
- 歌词：带翻译 / 罗马音时三行小歌词不再被自动隐藏（封面 0.21 系数 + strip gap 3px）；关闭「显示歌词」隐藏完整歌词面板并回队列，重开恢复三行小歌词；滚轮浏览 3 秒回位（rAF 缓动、内部滚动不重置计时、回位中滚轮可打断续滚）。
- 验证：`build --check` 75 个共享导出；三份测试 77 项通过；完整实机记录见下方 v2.6.7-beta.1～beta.7 各节与 `RELEASE_NOTES-v2.7.0.md`。

## v2.6.7-beta.7 — 2026-12-31

### 修复：滚轮浏览后回位超过 3 秒 / 回位动画有时消失

- **回位超过 3 秒**：`onScroll` 把滚轮 rAF 缓动过程中写 `scrollTop` 触发的 scroll 事件也当成“用户滚动”，每次都 `markBrowsing()` 重置 3 秒定时器，实际回位被拖到「缓动结束 + 3 秒」。现在 `stepWheelAnimation` / `scrollToIndex` 写 `scrollTop` 时记录 `wheelWriteUntil = Date.now() + 160`，`onScroll` 在 `programmaticUntil` 或 `wheelWriteUntil` 时间窗内直接忽略（虚拟滚动的行高补偿也会顺延 `programmaticUntil`），3 秒严格从最后一次滚轮 / 键盘 / 滚动输入起算。
- **回位动画有时消失**：`scrollToIndex` 原来用原生 `el.scrollTo({ behavior: "smooth" })` 并把 `document.hasFocus()` 作为条件——窗口失焦时退化成 `behavior: "auto"` 瞬间跳到位；长歌词虚拟滚动的行高补偿写 `scrollTop` 也会打断原生平滑滚动。现在「回位 / 跟随」改走和滚轮同一套 rAF 指数缓动（`followAnim = true; wheelTarget = targetTop; startWheelAnimation()`），只要页面 `visibilityState === "visible"` 就有动画，不再看窗口焦点；用户滚轮会 `stopWheelAnimation()` 打断回位并从当前位置续滚。
- 其余不变。`tests/build.test.mjs` 新增静态断言 → 三份测试 76 → **77** 项。

### 实机验证（v2.6.7-beta.7）

- 环境：Windows + EchoMusic 2.3.4-beta.5，`plugins.list()` 确认 2.6.7-beta.7；主侧栏 260×818、`panelView=lyrics`、`lyricsVisible=true`；页面 `document.hasFocus()` 为 `false`（失焦状态）、`visibilityState=visible`；前置窗口后 rAF 正常。
- **3 秒回位（3 次）**：`WheelEvent deltaY=600` 后 scrollTop `2212.8 → 2598.4`（滚轮缓动 0.42s 内结束）；回位开始时间 `3043 / 3039 / 3015 ms`（从滚轮事件起算，约 3.0 秒，不再 >3 秒）。回位为 rAF 缓动：`2993ms 2598.4 → 3023ms 2488.8 → 3054ms 2414.4 → 3100ms 2348 → 3131ms 2296 → … → 3385ms 2212.8`（约 0.36s 逐帧回到当前句，10 个不同采样值）。失焦状态下同样有动画。
- **回位中滚轮打断**：回位进行到 `2413.6` 时再滚 `deltaY=500` → 从当前位置继续滚到 `2598.4`，新的回位在第二次滚轮后约 3.37s（≈3.0s 开始 + 0.36s 缓动）完成。
- **回归**：面板 `lyrics ↔ queue` 切换正常（nowH 286/409）；prefs 与 `prefs-before-v267b7.json` 完全一致。
- 收尾：优雅退出 → 普通启动：4 进程、9222 关闭、`plugins:safe-mode=false`、`plugins:active-session` 含 `echo-right-sidebar`（19:41:28）、prefs 落盘一致。
- 实机脚本：`v250-test/v267b7-browse-3s-test.js`、`v250-test/v267b7-wheel-interrupt-test.js`；快照 `v250-test/prefs-before-v267b7.json`。

## v2.6.7-beta.6 — 2026-12-31

### 修复：展开大歌词时关闭「显示歌词」没有隐藏歌词面板；滚轮浏览回位 5 秒 → 3 秒

- **关闭「显示歌词」要隐藏下方完整歌词面板并回到队列**：此前在完整歌词面板展开时把设置里的「显示歌词」关掉再打开，歌词面板仍留在界面上（与设置说明「关闭后隐藏三行歌词条、折叠窄条竖排歌词和下方歌词面板」不符），三行小歌词也就一直不显示。现在 `createSidebarUI` 新增 `stopLyricsVisibleWatch = watch(() => settings.lyricsVisible, …, { immediate: true })`：`lyricsVisible=false` 且正在歌词面板时 `setPanel("queue")`（同步 `panelView`），面板立即隐藏、信息区按内容收紧；重新打开后停在队列视图，三行小歌词按实测空间正常展开。`setPanel("lyrics")` 在 `!settings.lyricsVisible` 时直接 return（关闭显示歌词时点封面 / 「查看歌词」不再能展开歌词面板）。
- **滚轮浏览回位定时 5 秒 → 3 秒**：`LyricsWindow` 的 `markBrowsing()` 里 `browseTimer` 从 5000ms 改为 3000ms；完整歌词面板手动浏览后 3 秒无操作回到当前句。
- 其余不变。`tests/build.test.mjs` 新增静态断言 → 三份测试 75 → **76** 项。

### 实机验证（v2.6.7-beta.6）

- 环境：Windows + EchoMusic 2.3.4-beta.5，`plugins.list()` 确认 2.6.7-beta.6，主侧栏 260×818。
- **主窗口**：队列（strip 展开 78px、nowH 409）→ 展开大歌词（`panel=lyrics`、`is-now-compact`、nowH 325、歌词面板 487px）→ 设置里关闭「显示歌词」→ `panel=queue`、歌词面板 0、nowH 325；重新打开 → `panel=queue`、nowH 409、strip 展开 78px。关闭状态下点封面保持 `queue`。队列视图里开关同样正常（关：nowH 325 + strip 收起；开：nowH 409 + strip 展开）。
- **带翻译**（临时给当前歌曲注入 `translated` 后重载清除）：`ers-subs-compact`、nowH 286、cover 86；大歌词展开时关 → `panel=queue`、nowH 325、cover 102、歌词面板 0；再开 → nowH 409、cover 86、strip 97px（含翻译行）展开。
- **独立窗口**：分离窗口（root 816）大歌词展开（nowH 325）→ 宿主设置关 → 窗口自动 `panel=queue`、歌词面板 0、nowH 325；开 → `panel=queue`、nowH 408、strip 展开 78px。
- **滚轮 3 秒回位**：完整歌词面板 `WheelEvent deltaY=600` 后 scrollTop 0→595，2.5s 时仍停在 595；约 3.3s 开始回位（后台定时器 1s 节流）→ 1383（当前句居中）；另一轮 1311 → 1506 同样在约 3.0~3.6s 开始回位 → 1311。
- 收尾：prefs 还原（`prefs-before-v267b6.json`）→ 重载 → 优雅退出 → 普通启动：4 进程、9222 关闭、`plugins:safe-mode=false`、`plugins:active-session` 含 `echo-right-sidebar`、prefs 落盘一致（`panelView=lyrics`、`lyricsVisible=true`、`detached=false`、`floatBounds {1152,67,384,672}`）。
- 实机脚本：`v250-test/v267b6-lyrics-toggle-test.js`、`v250-test/v267b6-browse-3s-test.js`；快照 `v250-test/prefs-before-v267b6.json`。

## v2.6.7-beta.5 — 2026-12-31

### 修复：独立窗口点封面切歌词面板来回抽搐；拖离过渡改为「贴边侧边缘锚定」更丝滑

- **抽搐**：独立窗口的 `settings` 是桥快照回声。点封面 → `setPanel` 改 `settings.panelView` → `stopSettingsWatch` 发 prefs 给主窗口 → 主窗口写新桥；期间 `pollBridge → applyRemotePrefs` 若读到旧桥（`panelView` 还是旧值），`Object.assign(settings, merged)` 把 `panelView` 改回去 → `stopPanelWatch` 又把 `viewState.panel` 翻回 → 「展开→回缩→再展开」。修复：`window.js` 新增 `localPanelView / localPanelViewAt / LOCAL_PANEL_HOLD_MS(1500)`，`watch(() => settings.panelView)` 记录本地主动修改；`applyRemotePrefs` 合并前若桥值 ≠ 本地且 < 1500ms → `merged.panelView = localPanelView`；桥回声一致时清掉记录（与 `floatCollapsed` 的「窗口持有」同思路）。
- **拖离丝滑**：beta.3 把 x 直接设成自由窗口的 x（`baseX + dx`，`baseX = 屏幕右缘 − 浮动宽`）；右贴边越界瞬间 x 1276→1212 而宽仍 260 → **右缘从 1536 瞬跳 ~124px**（浮动宽 384 时）。修复：`animateWindowBounds` 的 live 分支带 `anchor`（离开时的贴边侧 `winDrag.leaveFrom`）：右贴边离开 → `right = live.x + to.width`（= 屏幕右缘 + dx）→ `x = right − 当前过渡宽`；左贴边 → `x = live.x`；`y = live.y`；宽 / 高照旧缓动。
- 其余不变：进入吸附 / 换边 / 松手逻辑、26px 阈值、贴边宽度 = 设置值、beta 版本规则。`tests/build.test.mjs` 新增静态检查 → 三份测试 74 → **75** 项。

### 实机验证（v2.6.7-beta.5）

- 环境：2.6.7-beta.5；独立窗口贴边 `1276,0,260,816`，`panelView=lyrics`，浮动 `384×672`。
- **封面点击**：点封面 `lyrics → queue` 后连续采样 5 次均 `queue`；再写一份 `panelView=lyrics`、`seq+1` 的假 `windowBridge` 旧回声 → 600ms 后及后续 4 次采样 `data-ers-panel` 仍是 `queue`（修复前会被翻回 lyrics 再翻回 → 抽搐）。
- **拖离锚定**：贴边态 drag dx=−30 → 采样右缘恒 ~1508（=1536−30+取整），x `1246 → 1237 → … → 1122` 随宽 `262 → 271 → … → 386` 渐变（不再瞬跳），高 `816 → 806 → … → 672`，y=0；松手后 `1122,0,386,672`。
- 收尾：prefs 还原 → 重载 → 优雅退出 → 普通启动：4 进程、9222 关闭。
- 实机脚本：`v250-test/v267b5-cover-toggle-race-test.js`、`v250-test/v267b5-leave-anchor-test.js`；快照 `v250-test/prefs-before-v267b5.json`。

## v2.6.7-beta.4 — 2026-12-31

### 修复：三行小歌词在 50/50 布局下被「按实测空间自动隐藏」误收起

- **现象**：主窗口停靠（260×818）与独立窗口贴边（260×816）时，封面下的三行小歌词都不见了（`ers-strip-wrap is-collapsed`、信息区收紧到 ~302、队列上浮）——与「未展开大歌词时上下各 50% + 上方三行小歌词」的设计不符。
- **实测原因**（`lyricsAutoHidden = baseNowHeight < compactNowHeight + stripNeedHeight`）：rootH 818 → base 409；`compactNowHeight ≈ 302`（封面 102 + meta 44 + 进度 40.8 + 控制 60 + 按钮 34 + 间距）；`stripNeedHeight = 113（三行小歌词 78 + 翻译/罗马音 35）+ 4（gap）= 117`；**302 + 117 = 419 > 409**（差 10px）→ 自动隐藏。带翻译 / 罗马音时 v2.6.0 那套「328 宽 407/408 只余 1px」已不够。
- **修复**：`coverSize` 计算里 `squeezed && subsCompact`（带翻译 / 罗马音且 baseNowHeight < 430）时系数 `0.25 → 0.21`（409 → 封面 102 → 86px，省 16px）；`style.css` 新增 `.ers-root.ers-subs-compact.is-now-squeezed .ers-strip-wrap { --ers-strip-gap: 3px }`（4→3px；要带 `.is-now-squeezed` 才压得过后面同权重规则）。
- 结果：主侧栏 818 → `compact 286 + strip 116 = 402 ≤ 409`（操作区底部 401.6）；独立窗口贴边 816 → 401.6 ≤ 408；`nowHeight` 仍为 50%（409 / 408），三行小歌词显示。无翻译 / 罗马音时封面仍是 0.25 不变；展开大歌词（panelView=lyrics）仍 `is-collapsed` 收起 + 上浮（实测 286）。`tests/build.test.mjs` 新增静态检查 → 三份测试 73 → **74** 项。

### 实机验证（v2.6.7-beta.4）

- 主侧栏 260×818：`stripClass: ers-strip-wrap`（非 collapsed）、`nowH 409`、`coverVar 86px`、`stripH 112.8`、`stripGap 3px`、`actionsBottom 401.6 ≤ 409`。
- 独立窗口贴边 260×816：`stripClass: ers-strip-wrap`、`nowH 408`、`coverVar 86`、`stripGap 3px`、`actionsBottom 401.6 ≤ 408`。
- 点封面切到完整歌词面板：`data-ers-panel=lyrics`、`stripClass: is-collapsed`、`nowH 286`；切回队列后回到 `nowH 408`、strip 重新显示。
- 收尾：prefs 还原 → 重载 → 优雅退出 → 普通启动：4 进程、9222 关闭。

## v2.6.7-beta.3 — 2026-12-31

### 过渡动画改 rAF + 非阻塞 move；拖离过渡 1:1 跟手

- **掉帧**：`animateWindowBounds` 原来是 `setTimeout(step, 16)` + 每帧 `await ctx.window.move(...)`（一次 IPC 往返）再排下一帧，实际帧间隔 ~25–30ms。现在改用 `requestAnimationFrame` + `performance.now()` 算进度，每帧 `void ctx.window.move({x,y,width,height})` **不 await**（不等回包）；Promise / token / `cancelSnapAnimation` 契约不变（进入吸附、拖离、settle 的贴边吸入一起受益）。rAF 被暂停（窗口被遮挡 / 最小化）时有 `setTimeout(finish, duration + 120)` 兜底收尾；`cancelSnapAnimation` 同时 `cancelAnimationFrame`。
- **拖离不跟手**：拖离过渡期间 `onWindowDragMove` 把最新自由候选位置写进 `winDrag.liveTarget`；`animateWindowBounds` 新增可选 `live` 回调——有 live 时 **x / y 直接用 live 目标（1:1 跟指针，不再缓动滞后）**，只有宽 / 高在过渡；进入吸附（live 为空）仍 x / y / 宽 / 高一起缓动。过渡收尾的最终 `move` 用最新 `liveTarget`。
- 其余不变：260ms easeOutCubic、26px 阈值、贴边宽=设置里的侧栏宽度、松手等过渡收尾后广播。`tests/build.test.mjs` 新增静态检查 → 三份测试 72 → **73** 项。

### 实机验证（v2.6.7-beta.3）

- 环境：Windows + EchoMusic 2.3.4-beta.5，`plugins.list()` 确认 2.6.7-beta.3；`width=260`、浮动 `300×612`。
- **吸附过渡（~8ms 采样）**：`300×631 → 286×696 → 282×720 → 277×740 → 274×756 → 270×772 → 268×780 → 266×796 → 265×804 → 262×810 → 263×812 → 262×814 → 261×816 → 260×816`（约 15 个不同帧 / 250ms，≈60fps），x 1146 → 1276 同步。
- **拖离过渡 + 中途再拉指针**：拖离触发后 60ms 再把指针拉 dx=−90 → 采样第一帧 x 已是 `1146`（live 目标，1:1 跟手），宽 / 高在 260ms 内渐变：`289×680 → 290×672 → 294×651 → 297×640 → 298×632 → 299×624 → 300×622 → 301×616 → 302×615 → 302×614 → 302×612`；松手后 prefs `floatEdge:""`、`floatBounds {1146,0,300,612}`。
- 收尾：prefs 还原 → 重载 → 优雅退出 → 普通启动：9222 关闭、5 进程（独立窗口按快照打开）。实机脚本：`v250-test/v267b3-drag-anim-perf-test.js`；快照 `v250-test/prefs-before-v267b3.json`。

## v2.6.7-beta.2 — 2026-12-31

### 吸附 / 拖离 / 换边：补全四边过渡动画（x、y、宽、高同时插值）

- **问题**：beta.1 的拖动接管里，进入吸附 / 拖离 / 换边都是一次 `ctx.window.move(...)` 一步到位——高度从浮动高（如 600）瞬间跳到 816（或反向瞬间缩回），横向也因为直接吸附到位而没有过渡。
- **做法**：新增 `runDragTransition(to, edge)`：`cancelSnapAnimation()` → `token = ++snapAnimToken; snapAnimating = true; snapStartedAt = Date.now()` → 从当前实际 bounds 调 `animateWindowBounds(from, to, 260, token)`（逐帧 `ctx.window.move({x,y,width,height})`，easeOutCubic，与 v2.6.2 贴边吸入同款）→ 贴边目标 `resizeUntilStable(to, edge)` 收敛取整；自由目标只做一次收尾 `move(to)`（125% 缩放下对自由宽高的迭代会越取整越大：296 → 298 → 301 → 305）→ 更新 `lastObserved / lastCommitted`。
- **触发**：`onWindowDragMove` 里 `wantEdge !== winDrag.side` 时改状态并 `void runDragTransition(target, wantEdge)`；`winDrag.transitioning` 期间自由态不再直接跟手（等过渡收尾），拖离过渡结束后再继续跟手；过渡中再次跨阈值会取消旧过渡、从当前实际 bounds 接续（token 防竞争）。
- **松手**：`finishWindowDrag` 先等过渡收尾（`for (i < 44 && snapAnimating) await sleep(16)`）再读 bounds 广播；`dragEdgeOwned` 期间 `applyRemotePrefs` 不覆盖 `currentEdge / edgeState`。
- 其余不变：吸附阈值 26px、贴边宽度 = 设置里的侧栏宽度、贴边隐藏缩放手柄、松手立即结算（等动画收尾后立刻广播）。`tests/build.test.mjs` 新增静态检查 → 三份测试 71 → **72** 项。

### 实机验证（v2.6.7-beta.2）

- 环境：Windows + EchoMusic 2.3.4-beta.5，`plugins.list()` 确认 2.6.7-beta.2；用户当前 `width=260`、浮动 `296×608`。
- **进入吸附过渡**（从浮动 `1166,49,294,606` 拖 +60px 进吸附区 → 目标 `1276,0,260,816`，25ms 采样）：高 `606 → 632 → 707 → 738 → 772 → 789 → 809 → 814 → 816`，宽 `294 → 292 → 279 → 274 → 268 → 267 → 262 → 261 → 260`，x `1166 → 1179 → … → 1276`，y `49 → 43 → 26 → 18 → 11 → 7 → 2 → 1 → 0`。
- **拖离过渡**（从 `1276,0,260,816` 拖 −30px → 目标 `1210,0,296,608`）：高 `816 → 730 → 683 → 648 → 634 → 615 → 610 → 608`，宽 `260 → 276 → 285 → 290 → 294 → 296 → 298`，x `1276 → 1249 → 1234 → 1223 → 1218 → 1212 → 1210`；松手后 prefs `floatEdge:""`、`floatBounds {1210,0,296,608}`。
- **中途松手**：拖离过渡进行到 60ms（`1238,0,282,696`）时松手 → 等过渡收尾 → `1210,0,298,608`、prefs `floatEdge:""`。
- **再吸附**：拖回边缘 → 高 `660 → 707 → 768 → 799 → 815 → 816`，宽 / x 同步回 `260 / 1276` → `afterEnter 1276,0,260,816`、`frameClass=ers-window-frame is-snapped-right`。
- 收尾：prefs 还原（含原 `detached:true`）→ 重载 → 优雅退出 → 普通启动：9222 关闭、`safe-mode=false`、`active-session` 含插件、主窗口 / 独立窗口 `topmost=False`。
- 实机脚本：`v250-test/v267b2-drag-anim-test.js`、`v267b2-drag-anim-test2.js`；测试前快照 `v250-test/prefs-before-v267b2.json`。

## v2.6.7-beta.1 — 2026-12-31

> 版本规则（用户 2026-12-31 要求）：之后的迭代先用 `2.6.7-beta.N`，不再一改就升版本号；等用户说“正式发布”时才升回 `2.6.7` 并发布。

### 窗口拖动实时吸附 + 贴边宽度取设置里的侧栏宽度（beta.1）

- **贴边宽度 = 设置里的「侧栏宽度」**：新增 `snapWidthValue() = clamp(roundTo4(settings.width), 260, 440)`；`settleBounds` 的贴边 target 覆盖为 `snappedFloatTarget(edge, snapWidthValue(), area)`，`pollBounds` 的 `widthForSnap`、`fitWindowToWorkArea`、`applyWindowCollapsed` 展开目标宽度都用它。未贴边时窗口宽高照旧自由（`restoreBounds` 的浮动宽高，如 280×600），贴边 / 离开互不影响。贴边时隐藏右下角缩放手柄并拦掉它的 pointerdown（`.is-snapped-* .ers-window-resize-grip { display:none }`）。
- **拖动全部由插件接管、实时吸附**：`beginWindowDrag` 在 `kind===1` 的 pointerdown 一律接管（`event.stopPropagation()` 拦住宿主 `drag.bind`）；`onWindowDragMove` 用 `baseX + dx` 算自由窗口候选位置，`computeFloatSnap(candidate)` 返回 left/right → 立刻 `ctx.window.move(snappedFloatTarget(edge, snapWidthValue(), area))`（**不松手就吸附**）；仍在吸附区就保持不动；拖离 → 立刻恢复浮动宽高跟手；拖到另一侧 → 直接换边。拖离 / 贴边时把 `restoreBounds` 同步为当前浮动几何（x / y / width / height）。
- **松手立即收尾**：`onInteractionPointerEnd` 的 `winDrag` 路径走 `finishWindowDrag()`（读实际 bounds → `broadcastBounds(actual, currentEdge)` → 清 `dragEdgeOwned`），不再走 `settleBounds` 的 260ms 定时器；`dragEdgeOwned` 期间 `applyRemotePrefs` 不覆盖 `currentEdge / edgeState`。
- 移除旧 `snapDrag / beginSnapDrag / onSnapDragMove / endSnapDrag / snapDragConverted`。

### 独立窗口：贴边拖动跟手（拖离即恢复原尺寸，松手立即结算）

- **问题**：贴边时窗口是满工作区高度的侧边栏（816）。宿主的 `ctx.window.drag.bind()` 拖动会话在 pointerdown 时记下窗口 bounds（origin），之后每次 dragMove 都按 `origin.width/height` 设置窗口 —— 拖离过程中窗口始终是 816 满高的一整块，松手后还要再等 260ms（`afterInteractionTimer`）才开始 260ms 的缩回动画，拖起来像一块硬板。
- **修复**：贴边状态（`currentEdge` 为 left / right 且未收窄）下，可拖动区域的 pointerdown 由插件接管（`beginSnapDrag`）：
  - `onWindowPointerDownCapture` 里 `beginPointerInteraction` 之后调 `beginSnapDrag(event)`，成功则 `event.stopPropagation()` —— pointerdown 不再到达宿主挂在 `.ers-window-body` / `.ers-window-drag-region` 上的 `drag.bind` 监听，宿主不启动拖动会话。
  - 插件在 `window` 捕获阶段监听 `pointermove`：指针仍在吸附区（`computeFloatSnap(candidate, area).edge` 为 left / right）时窗口保持不动；**一旦拖离吸附区（>26px）立即 `ctx.window.move` 成未贴边几何（恢复宽度 / 恢复高度、y 夹紧到工作区），随后逐帧跟随指针**；同时对事件目标 `setPointerCapture`，指针滑出窗口也不丢 move。
  - 转换时把 `currentEdge` / `edgeState` 置空，`settleBounds` 的 `planFloatSettle` 走「未贴边普通移动」分支；再拖回边缘松手仍会按原逻辑吸附回满高。
  - `onInteractionPointerEnd`：`snapDrag` 激活时结算延迟 `260 → 0`ms（没有宿主拖动会话要收尾），松手立即结算并广播 prefs。
- 非贴边拖动 / 缩放（resize grip）路径不变（仍走宿主 drag.bind / resize.bind）。

### 实机验证（v2.6.7-beta.1）

- **beta.1 补测（同环境；用户当前 `width=260`、浮动窗口 `280×600`）**：贴边后窗口 `1276,0,260,816`（宽 = 设置 260，不再是浮动宽 280）；缩放手柄 `display:none`；贴边时 drag −10px 不动，−30px 立刻 `1226,0,282,600`（282 为首次 setBounds 取整），−100/+20 → `1156,20,280,600`，松手 prefs `floatEdge:""`、`floatBounds {1156,20,280,600}`；从浮动 `1156,20` 按下拖 +74px（候选 x 1230，距右缘 26）**不松手当场吸附** `1276,0,260,816`，再 +26px 仍贴边，回退到 dx=40 立刻脱离 `1196,20,280,600`，再 +74 又吸附；松手后 `floatEdge:"right"`、`floatBounds {1256,20,280,600}`（恢复几何保留浮动宽 280）。收尾：prefs 还原（`floatBounds {1256,49,280,600}`、`floatEdge right`、`detached false`）→ 普通启动 → `safe-mode=false`、`active-session` 含插件、仅主窗口可见 `topmost=False`。
- 环境：Windows + EchoMusic 2.3.4-beta.5，`plugins.list()` 确认已加载 2.6.7（调试端口 9222 重启后），工作区 1536×816；`v250-test/v267-snap-drag-test.js` 用合成 PointerEvent（带 screenX/screenY）模拟贴边拖动。
- **吸附区内不动**：贴右满高窗口 `1180,0,356,816`，pointerdown 后移动 −10px（<26）→ bounds 不变，松手后仍贴边。
- **拖离即跟手**：pointerdown（screen 1400,300）→ 移到 1370（dx=−30），约 60ms 后 bounds 已是 `1150,0,358,688`（立即恢复 688 高度；宽 358 是 125% 缩放下首次 setBounds 的取整，下一步回到 356）；再移到 1300,320 → `1080,20,356,688`（x 跟 dx、y 跟 dy，夹紧在 0–128）。
- **松手立即结算**：pointerup 后 0ms 定时器结算（不再等 260ms）；250ms 时 bounds `1080,20,356,688`、`frameClass=ers-window-frame`（无 `is-snapped-*`）、padding 4px；主窗口轮询 mailbox 后 prefs 变为 `floatEdge:""`、`floatBounds={1080,20,356,688}`。
- **修过的竞态**：第一版在「先小位移（触发一次贴边广播）再拖离」时会失败——桥里旧的 `floatEdge:"right"` 经 `pollBridge → applyRemotePrefs` 把 `currentEdge` 刷回 `"right"`，`settleBounds` 把这次移动当成「贴边状态缩放」吸回满高。已加 `snapDragConverted`：接管期间（含拖离后到结算结束）`applyRemotePrefs` 不覆盖 `currentEdge / edgeState`，`settleBounds` 用 `previousEdge=""` 结算；重跑通过。
- **再吸附回归**：浮动状态下把窗口挪到距右缘 10px（`1170,20`）→ 自动吸回 `1180,0,356,816`、`floatEdge:"right"`、`floatBounds` 保留恢复几何 `{1180,20,356,688}`。
- **收尾**：还原 prefs（`floatBounds={1180,62,356,688}`、`floatEdge=right`、`detached=false`）→ 重载 → 优雅退出 → 普通启动：9222 关闭、`plugins:safe-mode=false`、`plugins:startup-session` absent、`plugins:active-session` 含 `echo-right-sidebar`（17:30:14）、prefs 落盘一致；Win32 仅主窗口可见、`topmost=False`。
- 实机脚本：`v250-test/v267-snap-drag-test.js`；测试前快照 `v250-test/prefs-before-v267.json`。

## v2.6.6 — 2026-12-31

### 独立窗口：贴边时上下左右完整贴满

- **贴边时外框 padding 全收为 0**：v2.6.2 起 `.is-snapped-left` / `.is-snapped-right` 只把贴边那一侧的 4px 透明内边距收到 0，另外三边仍是 4px —— 窗口本体虽是满工作区高度（y=0、h=816），面板上下各留 4px 透明缝、内侧也留 4px（实测 `.ers-root` 在窗口内 x=4、y=4、352×808，窗口底边到 812 就结束）。现在两条规则合并为 `padding: 0`：面板贴满整个窗口（实测窗口 1180,0,356,816 → `.ers-root` 356×816 贴边满高，窗口上下边缘与面板完全重合）。
- 其余不变：`snappedFloatTarget` 仍是 `y=area.top, height=area.height`；贴边即直角（`border-radius: 0`）；离开边缘仍按恢复高度缓动缩回；收窄条 / 展开缓动、停靠按钮位置均同 v2.6.5。

### 实机验证（v2.6.6）

- 环境：Windows + EchoMusic 2.3.4-beta.5，`plugins.list()` 确认已加载 2.6.6（调试端口 9222 重启后），工作区 1536×816。
- **贴边贴满**：贴右边缘窗口 bounds `1180,0,356,816`，`getComputedStyle(frame).padding = "0px"`，frame / panel / root 三个 rect 都是 `0,0,356,816`，gapTop / gapBottom / gapLeft / gapRight 全 0，`border-radius: 0px`（v2.6.5 时 root 是 `4,4,352,808`、上下各 4px 缝）。
- **离开边缘恢复**：合成 pointerdown → `windows.move(700,0)` → pointerup，松手约 0.5s 后 bounds `700,0,356,688`，`padding: 4px`，frameClass 回到 `ers-window-frame`（无 is-snapped），root `4,4,348,680`。
- **收尾**：还原 prefs（`floatBounds={1180,62,356,688}`、`floatEdge=right`、`detached=false`）→ 重载 → 优雅退出 → 普通启动：9222 关闭、`plugins:safe-mode=false`、`plugins:startup-session` absent、`plugins:active-session` 含 `echo-right-sidebar`（17:20:29）、prefs 落盘一致；Win32 仅主窗口可见、`topmost=False`。
- 实机脚本：`v250-test/v266-snap-fill-test.js`；测试前快照 `v250-test/prefs-before-v266.json`。

## v2.6.5 — 2026-12-31

> v2.6.4 未单独发布：v2.6.4 的两项改动（收窄条 / 展开缓动、快捷操作行第 5 位停靠按钮）都包含在本版里，一起发布。

### 独立窗口：去掉右上角重复的停靠按钮

- **停靠入口只留快捷操作行第 5 位**：v2.6.4 把「停靠回主界面右侧」放进了快捷操作行（与停靠时主侧栏「分离为独立窗口」同位，相对动作行中心 +84px），但右上角原有的停靠小按钮还在，独立窗口里成了两个停靠按钮。现在右上角不再渲染它。
- **迷你模式例外**：迷你模式会隐藏 `.ers-actions`（`ers-window-mini .ers-actions { display:none }`），那是唯一没有操作行的状态；`src/window.js` 的 chrome 停靠按钮改为 `settings.floatMini ? … : null`，只在迷你模式显示这颗 26px 的停靠小按钮。
- **「收为窄条」按钮位置**：v2.6.4 起它在停靠按钮左侧（`right: 38px`）；现在右上角常规只有它，改为 `right: 6px` 贴最右；迷你模式（右上角仍有停靠按钮）时用外壳新增的 `is-window-mini` class 保持 `right: 38px`。
- 其他不变：收窄条 / 展开的 260ms easeOutCubic 缓动、停靠握手、`floatCollapsed` / `floatBounds` 语义、prefs 结构全部同 v2.6.4。

### 实机验证（v2.6.5）

- 环境：Windows + EchoMusic 2.3.4-beta.5，`plugins.list()` 确认已加载 2.6.5（调试端口 9222 重启后），工作区 1536×816。
- **常规模式只有 1 个停靠按钮**：贴右边缘满高窗口（1180,0,356,816）里 `[data-ers-action="dock"]` 共 1 个（快捷操作行第 5 位，title「停靠回主界面右侧」），可见的也是这 1 个；`.ers-window-dock:not(.ers-window-collapse)` 不存在（`chromeDock:false`）；`[data-ers-action="collapse-window"]`（收为窄条）在右上角、`right: 6px`；`.ers-actions` 为 `display:flex`，5 个按钮（第 5 个 `dock`，相对动作行中心 +84px）。
- **动画与停靠不变**：重跑收窄采样 9 帧 `192 → 155 → 116 → 92 → 76 → 62 → 55 → 51 → 48`（x 1345 → 1488，右缘恒 1536；中途 frameClass 含 `is-collapsed-window is-window-animating`，rail 右缘 48px），展开 9 帧 `210 → 252 → 292 → 315 → 332 → 344 → 352 → 355 → 356`；收窄后 `1488,0,48,816`、展开回 `1180,0,356,816`，`floatCollapsed` / `floatBounds` 语义不变；点快捷操作行第 5 位 dock → `disabled` +「正在停靠…」+ `aria-busy=true` → 主窗口 `detached=false`、主侧栏 260px。
- **迷你模式**：把 `floatMini=true` 写进 prefs 并重载主页面读入后分离 → `rootClass` 含 `ers-window-mini`、`frameClass` 含 `is-window-mini`、`.ers-actions` 为 `display:none`；此时 `[data-ers-action="dock"]` 共 2 个但可见的只有右上角 chrome 那 1 个（`chromeDock:true`），收为窄条按钮 `right: 38px`（让到停靠按钮左侧）；点它仍能停靠回主界面（`detached=false`）。
- **收尾**：还原 prefs（`floatMini=false`、`width=260`、`panelView=queue`、`floatBounds={1180,75,356,688}`、`floatEdge=right`、`floatCollapsed=false`、`detached=false`）→ 重载 → 优雅退出 → 普通启动：9222 关闭、`plugins:safe-mode=false`、`plugins:startup-session` absent、`plugins:active-session` 含 `echo-right-sidebar`、prefs 落盘一致（16:54:26）；Win32 仅主窗口可见、`topmost=False`。
- 实机脚本：`v250-test/v265-chrome-dock-test.js`（另复用 `v264-collapse-anim-test.js`、`v264-dock-action-click.js`）；测试前快照 `v250-test/prefs-before-v265.json`。

## v2.6.4 — 2026-12-31

### 独立窗口：收窄条 / 展开加入缓动过渡

- **收窄条不再一步跳成 48px**：`applyWindowCollapsed(true)` 改走与贴边相同的 `runSnapTransition`（260ms easeOutCubic 同时插值 x 与宽度，结束后 `resizeUntilStable` 收敛到宿主取整后的 48px 满高窄条）；展开（`applyWindowCollapsed(false)`）同样缓动加宽回收起前的宽度，并把展开 UI 提前切回让面板随 CSS 淡入，和主侧栏展开一致。`prefers-reduced-motion` 时仍直接到位。
- **动画期间样式**：新增 `windowAnimating` 状态（窗口外壳 `.is-window-animating`）：收窄过程中 rail 固定 48px 宽并贴住窗口不动的一侧（右侧贴边固定右缘、左侧贴边固定左缘），不会跟着窗口中心漂移；动画期间隐藏顶部 chrome 与缩放抓手，避免窗口还在 48px 宽时被裁出半截按钮。
- **状态与几何不变**：`floatCollapsed` 仍由窗口持有并显式上报主窗口；`floatBounds` 仍只保存未贴边恢复几何（48px 不写回）；收窄 / 展开被中途打断（例如收窄动画中马上点展开）时用递增序号保证旧过渡不会清掉新过渡的标记。

### 独立窗口：停靠按钮与「分离为独立窗口」同位

- 独立窗口展开时，快捷操作行第 5 个按钮（停靠时「分离为独立窗口」所在的位置）变为「停靠回主界面右侧」（`dockRight` 图标，`data-ers-action="dock"`，停靠握手进行中禁用并显示「正在停靠…」）。
- 右上角原有的停靠小按钮保留（迷你模式下快捷操作行隐藏时仍可停靠）。
- `createSidebarUI` 的窗口模式新增 `windowDockPending` / `dockWindow` 环境项，`src/window.js` 传入 `dockPending` 与 `dock`。
### 实机验证（v2.6.4）

- 环境：Windows + EchoMusic 2.3.4-beta.5，已安装插件版本 2.6.4（`plugins.list()` 确认），工作区 1536×816、125% 缩放。
- **收窄条动画**：贴右边缘的满高窗口（bounds 1180,0,356,816）点「收为窄条」后，从约 55ms 起逐帧采样到 10 个不同尺寸：宽 204 → 164 → 127 → 100 → 80 → 67 → 59 → 52 → 50 → 48（全段约 250ms，easeOutCubic），x 同步 1332 → 1488、右缘恒为 1536；动画中 `frameClass` 为 `ers-window-frame is-snapped-right is-collapsed-window is-window-animating`，rail 固定在右缘 48px（左 210 → 右 258 = 窗口内宽）、chrome `display:none`；结束于 1488,0,48,816，`floatCollapsed=true`、`floatBounds` 仍为 1180,128,356,688（48 没有写回）。
- **展开动画**：点窄条展开后逐帧 199 → 243 → 278 → 304 → 323 → 338 → 347 → 352 → 356（约 190ms 到达 356），结束回到 1180,0,356,816，`floatCollapsed=false`、`floatBounds` 不变；动画中 `frameClass` 为 `ers-window-frame is-snapped-right is-window-animating`（已不是 `is-collapsed-window`）。
- **中途打断**：收窄动画进行到宽 122（x 1415）时立刻点展开，1s 后回到 1180,0,356,816，`frameClass` 不再带 `is-window-animating`、`floatCollapsed=false`，无残留状态。
- **停靠按钮同位**：停靠时主侧栏快捷操作行 5 个按钮，第 5 个为 `detach`（相对动作行中心 +84px）；独立窗口展开时第 5 个为 `dock`（相对中心 +84px，34×34，title / aria「停靠回主界面右侧」），右上角 chrome 停靠小按钮仍在（`.ers-window-dock:not(.ers-window-collapse)`）。点击新按钮：立即 `disabled` + title「正在停靠…」+ `aria-busy=true`，约 1s 后主窗口 `detached=false`、主侧栏恢复 260px（`rootClass` 展开、`--echo-right-sidebar-width:260px`、`floatCollapsed=false`）；再次分离仍以满高展开状态（1180,0,356,816）打开，未变成窄条。
- **收尾**：还原测试前 prefs（`width=260`、`panelView=queue`、`floatBounds={1180,128,356,688}`、`floatEdge=right`、`floatCollapsed=false`、`detached=false`）并重载页面确认；优雅退出后普通启动：9222 关闭、`plugins:safe-mode=false`、`plugins:startup-session` 无、`plugins:active-session` 含 `echo-right-sidebar`、prefs 落盘一致；Win32 仅主窗口可见、`topmost=False`，无可见插件窗口。
- 本次实机脚本：`v250-test/v264-collapse-anim-test.js`、`v264-collapse-interrupt-test.js`、`v264-main-actions.js`、`v264-dock-action-click.js`；测试前快照 `v250-test/prefs-before-v264.json`。

## v2.6.3 — 2026-12-30

### 独立窗口几何纯函数化

- **12 个纯函数**：把独立窗口的贴边 / 恢复 / 持久化几何从 `src/window.js` 抽到 `src/sidebar-ui.js` 并导出（共享导出 63 → 75）：`FLOAT_SNAP_THRESHOLD`、`roundTo4`、`hasHorizontalEdge`、`snappedFloatTarget`、`computeFloatSnap`、`clampFloatToArea`、`floatRestoreWidth`、`persistFloatBounds`、`planFloatSettle`、`applyFloatSettleActual`、`floatNeedsSnapLayout`、`clampFloatWindowToArea`。
- **`src/window.js` 只负责执行**：`settleBounds` 改为调用 `planFloatSettle` 得到 edge / target / 是否过渡 / 推进后的恢复几何，再执行 `move`、吸入动画与广播；`pollBounds` 用 `floatNeedsSnapLayout` 判断贴边布局是否失效，`fitWindowToWorkArea` 用 `clampFloatWindowToArea` 收回工作区；动画时长、`afterInteractionTimer` 竞态拦截与消息广播逻辑不变。
- **行为不变**：贴左 / 右边缘满工作区高度侧边栏、约 260ms 吸入动画、离开恢复原高度、贴边 48px 满高窄条、上 / 下边缘不吸附、`floatBounds` 始终保存未贴边恢复几何等 v2.6.2 行为逐项保持。
- **单元测试**：新增 `tests/window-geometry.test.mjs`（34 项），覆盖 12 个纯函数的正常与边界分支，以及“贴边 → 窄条 → 离开”持久化回归；`tests/build.test.mjs` 的版本断言改为与 `package.json` 联动，并校验 12 个几何导出已内联进 `index.js` / `window.js`。`node --test tests/sidebar-ui.test.mjs tests/build.test.mjs tests/window-geometry.test.mjs` 共 67 项全部通过。

### 发布与 CI 工程化

- **发布脚本参数化**：`v250-test/publish.mjs <version>` 与 `v250-test/verify-remote.mjs <version>` 取代按版本复制的 `publish-v2xx.mjs` / `verify-remote-v2xx.mjs`；版本号支持带或不带前导 `v`，自动定位 `echo-right-sidebar-<version>` 工作副本，结果写入 `publish-v<version>-result.json`；联网前先校验目录存在且 `manifest.json` / `package.json` 版本与参数一致；`--dry-run` 只做本地检查（不调用 `gh auth token`、不联网）。
- **CI / Release 去重**：新增可复用工作流 `.github/workflows/verify.yml`（构建一致性与 75 个共享导出校验、`node --check` 两个入口、三份测试），`ci.yml` 与 `release.yml` 都改为 `uses: ./.github/workflows/verify.yml`；`release.yml` 的 `release` job 依赖 `verify`，tag 校验、打包与 `gh release create` 流程不变。
- **Release ZIP 瘦身**：只打包安装必需文件 `manifest.json`、`index.js`、`window.js`、`style.css`、`icon.svg`、`echo-plugins.json`、`README.md`、`CHANGELOG.md`、`LICENSE` 及本版 `RELEASE_NOTES-*.md`；不再把 `package.json`、`.gitignore`、`docs/`、`src/`、`tests/`、`.github/` 打进安装包。

### 文档与测试目录整理

- `README.md` 瘦身：顶部只保留当前版本（v2.6.3）说明与 CHANGELOG 链接，原 7 段历史版本亮点与 8 条实机验证记录原文移入本文件末尾的“历史版本亮点（原 README）”“实机验证记录（原 README）”两节；安装、设置入口、操作说明、常见问题等内容不变。
- 新增 `RELEASE_NOTES-v2.6.3.md`。
- `v250-test/` 整理：删除可重新下载的 Release 解压副本、用户数据库副本（`echo-sqlite-copy`，需要时由 `v261-dump-prefs.mjs` 重建）与一次性截图 / 探针脚本；保留交接指南引用的实机验证脚本、prefs 快照与诊断脚本；旧版发布 / 校验脚本与历史结果归档到 `v250-test/archive/`；新增 `v250-test/README.md` 说明用途与用法。

## v2.6.2 — 2026-12-30

### 独立窗口：贴边变为满工作区高度的侧边栏

- **贴到左 / 右边缘即满高侧边栏**：未贴边时保持用户窗口大小；只要松手时距左 / 右边缘在 26px 内，窗口就吸附成“侧边栏形态”：`x` 贴住屏幕边缘、`y = 工作区顶部`、高度占满整个工作区；上 / 下边缘仍不单独吸附。侧边栏会保留贴边一侧的直角与 0 内边距。
- **平滑吸入 / 缩回**：新增 `runSnapTransition` / `animateWindowBounds`，在 260ms 内用 easeOutCubic 同时插值 x、y、宽度、高度（宽度在贴边过渡中保持 / 收敛到恢复宽度），之后 `resizeUntilStable` 迭代到宿主 / Windows 取整后的稳定尺寸；离开边缘按贴边前高度以同样方式缩回；`prefers-reduced-motion` 直接到位。实测从右边缘拖离：高度 816→815→804→796→790→783→779→776→772→771→770→768；从中间贴回：x 1170→1184、y 48→0、height 768→816，逐帧平滑、无回弹。
- **恢复几何（`restoreBounds`）**：`floatBounds` 在贴边 / 窄条期间始终保存未贴边恢复几何（展开宽度、未贴边 y 与高度；贴边时 x 记贴边位置），满高与 48px 实际尺寸不写回；`restoreBounds` 在未贴边移动时只更新 x / y，只有真正 resize 才更新宽高。首次贴边时记录恢复几何，离开边缘恢复高度但 y 使用当前拖拽位置并夹紧到工作区；贴边内左右换边只换 x；贴边内缩放仍保持满工作区高度并同步恢复宽度；贴边满高窗口重新分离 / 重启仍以满高打开，离开边缘恢复上次未贴边高度（实测 352×768 与 352×520 两组）。
- **窄条同样满高**：贴边状态下收窄条为 48×工作区高度，展开恢复原展开宽度并仍满高；`floatBounds` 继续保持未贴边恢复几何。
- **启动 / 重新显示兜底**：主窗口 `showFloatWindow` 在贴边时按工作区高度满高打开（x 保持保存的贴边位置、不搬回主显示器），窗口加载后按自身屏幕工作区精确校正；`fitWindowToWorkArea` 与轮询在贴边时校验 x / y / 高度 / 宽度是否满足满高侧边栏或 48px 窄条，未贴边时保留超过工作区高度收回工作区的逻辑。**修复轮询竞态**：松手到 settle 的 260ms 及结算进行中用 `afterInteractionTimer` 拦住 450ms 轮询和 fit，避免旧贴边把窗口按回原边缘（实测左右换边、离开边缘不再回弹）。

### 图标区分

- 新增 `ICONS.railCollapse`：左右两侧箭头向中间收拢，用于贴边“收为窄条”按钮（替换原先的 `chevronsLeft` / `chevronsRight`）。
- 新增 `ICONS.dockRight`：右侧停靠栏竖条 + 指向停靠栏的箭头，用于“停靠”按钮（替换原先的 `chevronsRight`）。
- 两枚图标形状明显不同（实机截图中分别为 `→ ←` 与 `→|` 造型），title / aria-label 仍分别为“收为窄条”“停靠回主界面右侧”。

### 测试与文档

- 版本 2.6.2；构建校验 2 个产物一致、63 个共享导出；纯函数与构建测试 33 项全部通过。
- 实机（Windows + EchoMusic 2.3.4-beta.5）：右 / 左边缘贴边满高、352×768 与 352×520 恢复高度、贴边内缩放满高、贴边满高窄条 48×816 与展开、关闭后重新分离仍满高、离开边缘恢复未贴边高度、`floatBounds` 不被满高覆盖、动画逐帧采样与 `floatEdge` / `floatCollapsed` 同步均通过；停靠握手、主窗口置顶 / 普通启动回归通过（两窗口 `topmost=False`）。
- 截图：新增 `docs/screenshots/detached-sidebar.png`（贴边满高侧边栏，含两枚新图标），并用 v2.6.2 重拍 `docs/screenshots/detached-rail.png`（48×816 满高窄条）；README、RELEASE_NOTES-v2.6.2.md、manifest 描述同步更新。

## v2.6.1 — 2026-12-30

### 独立窗口拖动与吸附修复

- **只保留左 / 右边缘吸附**：`computeSnap`、`anchorToEdge`、`enforceSavedEdge` 不再处理 `top` / `bottom`；吸附只改 `x`，`y` 与高度保持不变（仅窗口越出工作区时做 clamp）。旧 `floatEdge`（如 `right+bottom`、`right+top`）经新增的 `normalizeFloatEdge` 收敛为 `right` / `left` / 空，丢弃上 / 下边缘值；`normalizePrefs`、主窗口 `bounds` 消息、窗口端 `applyRemotePrefs` 统一处理，吸附提示只显示左 / 右。
- **修复拖动时窗口疯狂抽搐**：`window.js` 新增指针交互状态（拖动 / 缩放 pointerdown → pointerup / pointercancel / blur）。交互期间暂停 `pollBounds` / `settleBounds`，取消正在进行的吸附动画；松手后延迟 260ms 只结算一次，最多播放一次 200ms 吸附动画，缩放同样适用。旧版本中窗口高度 824 大于工作区 816 时，`dBottom` 恒 ≤26，每次轮询都会判定底边吸附并启动动画，与拖拽的 `drag-move` 逐帧互相覆盖，这正是抽搐与“拖到边缘高度拉满”的根因。
- **吸附动画不再逐帧改尺寸**：逐帧 `move` 显式传固定 `width/height`；程序化移动 / 收起 / 展开的宽高对齐到 4 的倍数并迭代到 Windows 取整后的稳定值，避免 125% 缩放下每次回写 ±1~4px、反复收起展开时窗口慢慢“长高”。
- **扩大拖动热区**：除顶部透明拖拽条外，把整个 `.ers-window-body` 绑定 `ctx.window.drag.bind`，绑定前注册同元素冒泡阶段 guard；`button` / `[role=button]` / `[role=slider]` / `input` / `select` / `textarea` / `a` / `[contenteditable]` / 菜单弹层 / `.ers-queue-list` / `.ers-lyrics-viewport--panel` 等交互元素与滚动容器不触发拖动。歌名 / 歌手、封面周围空白、时间标签、面板标题栏空白与各处留白均可拖；封面（点击切面板）、进度条、歌词行、队列行、按钮、搜索框、右键菜单、音量弹层保持原交互。收起窄条时禁用窗口拖动 / 缩放。
- **打开 / 恢复时收回超高窗口**：轮询与首次同步 / 可见时调用 `fitWindowToWorkArea`，把高于当前显示器工作区的窗口高度收回工作区（实测 824→816；多显示器按窗口所在屏幕的 `screen.avail*`），并同步 `floatBounds`；不再只依赖页面 `visibilitychange`（实测本机宿主隐藏插件窗口时页面仍为 `visible`）。

### 独立窗口贴边收窄条（v2.6.1 新增）

- 新增 `floatCollapsed` 设置。窗口贴住左 / 右边缘时，右上角停靠按钮左侧出现“收为窄条”按钮（按贴边方向显示 `chevronsLeft` / `chevronsRight`）；非贴边时按钮不存在，无法收起。
- 点击后真实窗口宽度收为 **48px**（manifest `contributes.windows.minWidth` 由 260 降为 48；展开状态在 `settleBounds` 中仍强制 ≥260），外框 padding 0、面板圆角 0，显示与主侧栏一致的 `.ers-rail`（展开、小封面、上一首 / 播放暂停 / 下一首、竖排歌词），顶部 chrome、停靠按钮、缩放抓手与吸附提示隐藏；窄条仅贴边时可用，状态不可拖动 / 缩放。
- 点窄条展开按钮恢复收起前宽度（`expandedWidthBeforeCollapse`，旧宽度也可从 `floatBounds.width` 恢复）并继续贴住原边缘；`floatBounds` 始终保存展开几何，收起时不写入 48px 宽度。`floatCollapsed` 由窗口持有并经显式 `prefs` 消息同步主窗口，重启 / 停靠后再分离仍以窄条打开；恢复默认设置保留该状态。
- 主窗口 `showFloatWindow` 在 `floatCollapsed && 贴边` 时以 48px 宽、按展开几何计算贴边 x 打开；窗口端首次拿到权威 bridge prefs 后再做工作区适配，避免窄条 / 展开状态与真实宽度短暂错位。

### 完整歌词面板滚轮平滑

- 完整歌词面板 `onWheel` 从 `el.scrollTop += delta` 的瞬跳改为：累积 `wheelTarget`（限制在 0..maxScroll）后用 `requestAnimationFrame` 按 `1 - exp(-dt/90)` 逐帧逼近，真实帧间隔计算，帧率无关；连续滚轮顺滑叠加，接近目标自然减速。
- 自动居中 / 跳句 / 歌词内容切换 / 虚拟化模式切换 / 指针按下（歌词行点击、滚动条）/ 组件卸载时停止滚轮动画，避免与自动跟随冲突；5 秒无操作后仍自动平滑居中当前句。新增纯函数 `computeWheelScrollStep` 供测试。

### 同步与置顶

- **修复窗口 → 主窗口 prefs 同步失败**：`postToMain` 现在先做 JSON 快照再写 `windowMailbox`——`settings` 是 Vue reactive，嵌套 `floatBounds` / `lyricOffsets` 为 Proxy，直接写邮箱会在 IPC 结构化克隆时失败并被静默忽略，导致独立窗口改设置、收窄条状态无法回写主窗口。收窄条折叠 / 展开另显式上报 `floatCollapsed`，主窗口 prefs 合并键含该字段。
- **主窗口置顶排查**：主窗口 `WS_EX_TOPMOST` 来自上一轮实机验证脚本为置前调用 `SetWindowPos(HWND_TOPMOST)`，不是插件行为；已用 `HWND_NOTOPMOST` 解除并复查 `topmost=False`。插件 `ctx.host.showOnTop("main")` 仅执行 show / restore / moveTop / focus，不设置 alwaysOnTop；后续验证不再使用 HWND_TOPMOST。设置面板中“独立窗口置顶”说明明确只影响独立窗口。

### 测试与文档

- 新增纯函数测试：`normalizeFloatEdge`（左右保留、上下丢弃、旧值迁移）、`floatCollapsed` 归一化、`computeWheelScrollStep`（帧率无关、收敛）；版本断言更新 2.6.1；测试总数 **33 项**，共享导出 **63 个**（新增 `normalizeFloatEdge`、`computeWheelScrollStep`、`FLOAT_COLLAPSED_WIDTH`）。
- 实机：按住状态移到距右边缘 16px 保持 850ms 不吸附、松手吸附到 1236；距上 8px / 下 10px 松手 y 不变；真实 OS 拖动采样单调无回弹；328×824 收回 328×816；4 次收起 / 展开 48×560 ↔ 300×560 稳定；收起状态重开保持；滚轮 scrollTop 逐帧 0→42.4→66.4→…→257.6；停靠后主侧栏 260px 恢复、两窗口 topmost=False。详见 README「验证（v2.6.1）」。

## v2.6.0 — 2026-12-29

### 布局与歌词外观

- **关闭三行小歌词后信息区自动上浮**：在设置里关闭“显示歌词”，或小歌词因空间不足被自动隐藏时，音乐信息区收紧到内容高度，播放列表 / 歌词面板直接接在信息区下方，不再留出一段空白；重新显示时恢复上下各半。继续使用 0.34s 的高度过渡与三行小歌词收起 / 展开动画，独立窗口同样生效。
- **小歌词自动隐藏改为按实测空间判断**：不再使用固定的 405px（含翻译 / 罗马音时 +18px）阈值，而是比较“收起小歌词后的信息区高度 + 三行小歌词实际高度（含翻译 / 罗马音与间距）”与当前可用高度（50%）；空间足够就显示，不足才自动收起并上浮。这样独立窗口去掉标题条后（内容区 808px 高）在播放列表视图也能显示三行小歌词，与停靠在主侧栏时一致。
- **歌词字重只保留两项**：`常规（400）` / `加粗（700）`。Windows 系统字体只有 400 与 700，旧的四档中 500 实际落到 400、600 落到 700；`normalizePrefs` 自动迁移旧值（低于 600 → 400，600 及以上 → 700），默认改为 400。
- **歌词对齐新增右对齐**：选项为 居中 / 左对齐 / 右对齐，`normalizePrefs`、根变量、设置面板与三行小歌词 / 完整歌词面板 / 折叠窄条统一生效。
- **修复歌词字体下拉选项“全白”**：为 `.ers-select option` 显式设置随宿主主题的背景与文字颜色（`--surface-dialog-base` / `--text-main`，深色另有兜底），深色设置面板里可正常阅读。
- **删除“歌词文字阴影”“歌词文字描边”**：移除两个开关、`lyricsTextShadow` / `lyricsTextStroke` prefs、normalizePrefs 解析、根 class、`--ers-lyric-shadow` / `--ers-lyric-stroke` 变量与全部对应样式；旧 prefs 中的残留字段被忽略。
- **删除“歌词面板不透明度”**：移除设置与 `lyricsPanelOpacity` prefs；`.ers-lyrics-panel` 背景固定透明（与原先默认 0% 相同的效果），保留毛玻璃强度 `lyricsPanelBlur`。
- **删除“窗口阴影”**：移除设置与 `floatShadow` prefs；独立窗口面板始终 `box-shadow: none`，其余窗口设置（置顶、透明度、圆角、迷你模式）保留。

### 对唱歌词（仅完整歌词面板）

- **按角色标签左右分列**：EchoMusic 的歌词快照没有 Apple Music TTML 的声部字段，插件据歌词文本里的角色标签自动识别：`男：` / `女声：` / `（合）` / `[A]` / `Male:` 等行首或行尾的标签。仅当至少出现两个不同的单人角色时启用；没有角色标签的对唱歌曲保持普通居中排版。
- **左右映射参考 Apple Music**：先出现的单人角色左对齐，另一位右对齐；`合` / `合唱` / `全体` / `Both` / `Chorus` 等合唱居中；无标签的续行沿用最近一次单人角色的方向（行内合唱只影响本行）。**单独成行的角色标记**（如珊瑚海歌词里独立的 `男：` / `女：` / `合：`）会被隐藏并作为段落的声部 / 居中标记，其后无标签的行跟随该方向；行内 `男：歌词` 只去掉标签本身。
- **样式**：左角色行左对齐并在右侧留出约 18% 缩进，右角色行右对齐并在左侧留出约 18% 缩进，合唱行居中；翻译 / 罗马音跟随所属行的对齐。高亮、点击 / 双击跳句、键盘选行、自动居中、虚拟化全部保留；虚拟化行高估算按缩进后的可用宽度计算。
- **仅改完整歌词面板**：三行小歌词与折叠窄条保持原文与居中排版，不显示 / 不隐藏角色标签，也不新增设置项。主侧栏与独立窗口共用同一组件和样式，表现一致。

### 独立窗口外观与动画

- **去掉顶部实体标题条**：移除 36px 的黑色标题条、标题文字与点阵手柄；改为顶部 18px 的透明拖拽区 + 右上角 26px 的“停靠”小按钮（图标风格与主侧栏右上角按钮一致），内容整体上移、更一体。仍可在顶部拖动，停靠按钮保留 `aria-label` 与禁用 / `aria-busy` 状态。
- **贴到左 / 右边缘变直角矩形**：未贴边保持圆角与四周透明内边距；拖到屏幕左 / 右边缘吸附后面板圆角变 0、贴边一侧的透明内边距收为 0，真正贴住屏幕边缘；离开边缘后恢复圆角与内边距。只贴上 / 下边缘时维持原样。外框内边距由 8px 调为 4px（贴边侧 0）。
- **贴边吸入动画**：拖到边缘附近松手后，用约 200ms 的缓出插值把真实窗口位置逐帧滑到贴边位置，同时过渡圆角与内边距（0.22s）。首次启动恢复贴边位置、窗口缩放导致的贴边不播放动画；`prefers-reduced-motion: reduce` 下直接到位。逐帧推进用定时器实现，窗口被遮挡 / 最小化时动画不会卡在“进行中”。

### 独立窗口布局与停靠修复

- **同步停靠时的布局**：独立窗口内容区在去掉标题条并采用 4px 内边距后，默认窗口尺寸在关闭大歌词时会显示三行小歌词，且信息区与下方列表 / 歌词面板无缝衔接；空间不足时按实测规则自动隐藏并上浮。
- **修复“点停靠后界面消失”**：原逻辑在点击停靠 360ms 后无条件隐藏窗口，而主窗口被遮挡 / 最小化时邮箱轮询会被节流或暂停，且 `detached=false` 后 `writeBridge()` 直接返回、窗口收不到确认，于是两边都可能不显示。现在改为**握手式停靠**：
  1. 窗口点停靠只发送 `dock` 请求并进入 busy 防连点，不立即隐藏；同时尝试让主窗口回到前台（`ctx.host.showOnTop("main")`）。
  2. 主窗口收到 `dock` 后恢复主侧栏（`detached=false`），并**强制写一份最终桥快照**（`prefs.detached=false`）作为确认；主窗口恢复可见 / 获得焦点时立即处理一次邮箱，不再只依赖后台定时器。
  3. 窗口轮询到确认后才隐藏自己；500ms 未确认则重试（最多 30 次），重试用尽后恢复按钮但保持窗口可见并提示，避免“两边都消失”。
  4. 桥快照变化判断同时比较 `seq` 与 `updatedAt`，主窗口插件重载后桥序号重新计数也不会漏读确认。

### 测试与文档

- 新增纯函数测试：字重迁移（400/500/700/600）、右对齐与非法值回退、已移除设置字段被忽略、对唱角色标签解析（冒号 / 括号 / 行尾 / 单独成行 / 误判词）、对唱布局（左右映射、合唱居中、续行、隐藏标记行、单声部与无标签不启用）；测试总数 **30 项**。
- `parseLyricRoleTag`、`buildDuetLayout` 为新增共享导出；`LYRICS_AUTO_HIDE_BELOW` 随实测自动隐藏逻辑移除。构建校验 **60 个共享导出**。
- 实机（Windows + EchoMusic 2.3.4-beta.5，260px 宽、818px 高）：播放列表视图 `.ers-now` 409px、三行小歌词 78px、队列顶部 409px；关闭“显示歌词”后 `.ers-now` 325px、小歌词收起为 0（`inert` / `aria-hidden`）、队列顶部 325px（无空隙）；重新开启恢复 409px。当前曲《七里香》实测自动隐藏判断：紧凑高度 325 + 小歌词 82（78 + 4px 间距）= 407 ≤ 409，显示小歌词。
- 独立窗口（窗口内容 328×824，去掉标题条、4px 内边距后 `.ers-root` 高 816px）：播放列表视图 `.ers-now` 408px、三行小歌词 78px、队列顶部 408px（操作区底部 407px，有 1px 余量），不再隐藏小歌词；窗口面板 `border-radius` 18px / `box-shadow: none` / 折叠时半径 0 / 贴边侧内边距 0 均实测。贴边动画采样：x = 1196 → 1202 → 1204（受宿主窗口宽度 332 影响，终点 x=1204 + 332 = 1536 = 屏幕右边缘）；离开右边缘恢复圆角 18px 与 4px 内边距。
- 停靠实测：主窗口正常时、主窗口最小化时点击停靠，均为主侧栏恢复（`detached=false`、`inert=false`、宽度 260）、窗口隐藏（Win32 `IsWindowVisible=false`）；连续 3 次“分离 → 停靠”循环全部正常，未出现两边都消失。
- 对唱实测（《珊瑚海》，116 句、45 个单独成行的角色标记）：完整歌词面板渲染 71 行，`男` 段左对齐（右侧缩进约 33.6px，右侧内边距 0）、`女` 段右对齐（左侧缩进约 33.6px）、`合` 段居中；`男：` / `女：` / `合：` 标记行不显示、高度为 0 且原索引与时间轴保持；三行小歌词与折叠窄条无对唱 class、保持居中。独立窗口内的歌词面板同样带 `is-duet`。
- 设置面板实测：移除“歌词文字阴影 / 描边 / 歌词面板不透明度 / 窗口阴影”四行；字重只有“常规 / 加粗”两项；对齐为“居中 / 左对齐 / 右对齐”；歌词字体下拉选项在深色主题下计算样式为背景 `rgb(41, 41, 43)`、文字 `rgb(255, 255, 255)`。
- README、CHANGELOG、`RELEASE_NOTES-v2.6.0.md` 更新为 v2.6.0；重新实机拍摄四张截图并新增对唱歌词截图（对唱：《珊瑚海》；其余：《七里香》）。

## v2.5.3 — 2026-12-29

### 布局与交互

- **打开完整歌词面板后整体上浮**：顶部三行小歌词自动收起（仍保留在 DOM 中，裁切为 0 高度并带 `inert` / `aria-hidden`，不参与点击与 Tab），音乐信息区按内容高度收紧，进度条、播放控制与快捷操作随之上浮；歌词面板直接从信息区下方开始并占满剩余高度。切回播放列表后恢复三行小歌词与上下各半的信息区。
- **移除可拖动分界线与“音乐信息区高度”设置**：不再渲染分界线手柄，不再支持上下拖动或 `↑` / `↓` / `Home` / `End` 调整，也没有 33%–67% 的比例设置；播放列表视图信息区固定占侧栏高度的 50%、下方队列占 50%。`splitRatio` 从 `DEFAULT_SETTINGS`、`normalizePrefs`、设置面板与窗口 prefs 合并键中移除，旧 prefs 中的残留值会被忽略。
- 独立窗口普通模式同样生效；迷你模式仍保持信息区 `height: 100%` 的居中布局；折叠窄条竖排歌词不变。信息区较紧时原有的自动隐藏小歌词与紧凑间距规则保留（按固定 50% 高度计算）。

### 过渡动画

- **上浮 / 下浮主过渡**：信息区高度改由 JS 计算的 `--ers-now-h` 驱动，`.ers-now` 过渡 0.34s；三行小歌词外层 `.ers-strip-wrap` 用 `grid-template-rows: 1fr ↔ 0fr` + 透明度同步收起 / 展开；下方歌词面板随 flex 布局上浮 / 下浮。首次挂载在 `.ers-layout-ready` 前不播放高度动画，避免启动时跳动。
- **内容与切歌**：队列 / 歌词面板进入时淡入并上移（0.24s / 0.26s）；歌词换歌时面板内 `.ers-lyrics-track` 淡入（0.3s）、三行小歌词淡入（0.28s）；封面换歌淡入 + 0.92→1 缩放（0.32s）。
- **图标反馈**：播放 / 暂停 / 加载图标切换时小弹入（0.24s）；喜欢 / 取消喜欢时爱心轻弹（0.28s）。
- **浮层入场 / 退场**：右键菜单与播放列表切换菜单进场 `ers-menu-in`（0.18s）、退场 `ers-menu-out`（0.16s）；歌曲详情背景淡入 / 淡出（0.18s）、弹窗入场 `ers-dialog-in`（0.22s）/ 退场 `ers-dialog-out`（0.18s）。退场期间 `pointer-events: none`，关闭后焦点仍正常归还（原队列行 / 切换按钮），退出动画结束后才移除节点。菜单打开时会生成新 key 重新播放入场动画，退场途中再次打开会先取消关闭定时器。
- **其他**：“回到正在播放”悬浮按钮淡入上移（0.22s）；队列搜索框展开淡入下移（0.2s）；空状态 / 歌词占位淡入（0.24s）；设置分组内容使用 `grid-template-rows: 1fr ↔ 0fr` 过渡（0.24s），折叠时同时 `inert` 并 `aria-hidden`。
- **无障碍**：`prefers-reduced-motion: reduce` 下所有新增与原有过渡 / 动画瞬时完成（全局把 animation / transition 时长收敛到约 0s）。

### 体验修正

- **修复歌词面板首次打开时高亮句未居中**：`measure()` 写入的顶部留白 `viewportPad` 要等下一次渲染才进入 DOM，但同一微任务里紧接着调用的 `scrollToIndex()` 用 `node.offsetTop` 读到了旧留白（差值正好是半视口高度 173px），高亮句因此落在视口底部。现在非虚拟模式计算居中位置时，用已渲染留白（`getComputedStyle(track).paddingTop`）与当前 `viewportPad` 的差值纠正偏移；启动首帧、从队列切到歌词都能正确居中。
- **窗口隐藏 / 失焦时歌词自动居中照常生效**：页面被遮挡、最小化或窗口失焦时浏览器会暂停平滑滚动，歌词会停在旧位置；这类情况下改用即时滚动，页面可见且聚焦时仍保持平滑滚动。恢复窗口或后台切歌后再打开，当前句都在正确位置。
- **队列切歌自动跟随不打断浏览**：切歌时只有上一首仍完整可见（用户正在看当前歌曲）才自动滚动到新的当前歌曲；用户手动滚动浏览队列别处时不再被拉走，底部“回到正在播放”悬浮按钮可一键返回并恢复跟随。`showLocatePill` 与跟随判断共用同一个可见性纯函数。

### 性能

- **独立窗口桥轮询去重读**：主窗口只在 `writeBridge()` 里写 `windowQueueSnapshot` 并同步递增桥序号；窗口现在仅在 `windowBridge.seq` 变化（或桥缺失）时读取队列快照，空闲时每 450ms 少 1 次 `ctx.storage.get`。
- **主窗口 2 秒窗口检查定时器按需启停**：`windowWatchTimer` 改为在 `settings.detached` 变为 true 时启动、false 时停止，停靠状态不再有空转的 2 秒定时器；初始加载已分离时启动，清理时停止。
- **停靠时不再深度遍历整份队列**：队列桥的深度监听 getter 在非分离状态返回 `null`，不收集 `activeQueue` / `queues` 依赖；大歌单在停靠时不再每次变动都遍历所有歌曲。分离、停靠切换时仍会正常写入并同步桥数据。

### 测试与文档

- 新增纯函数 `isQueueRowFullyVisible`、`shouldFollowActiveChange` 及对应边界测试；`lyricLinesSignature` 测试补充时间变化断言；测试总数 **24 项**。
- `window.js` 桥读取条件、`index.js` 定时器启停与队列监听、`sidebar-ui.js` 歌词居中与队列跟随均有对应改动注释；构建校验 **59 个共享导出**（移除了 `SPLIT_MIN` / `SPLIT_MAX`）。
- 实机布局测量（260px 宽、818px 高，当前曲目为 203 首队列中的《简单爱》）：播放列表视图 `.ers-now` 高 409px（= 一半）、无分界线节点；打开完整歌词后三行小歌词收起为 0 高度（保留 DOM、`inert` / `aria-hidden`）、`.ers-now` 409→325px、进度条 Y 262→180、播放控制 Y 307→225（上移 82px）、歌词面板顶部 409→331px、面板高度 487px、歌词视口高度 437px，高亮句仍居中；切回播放列表全部恢复。
- 过渡采样：打开歌词时 `.ers-now` 高度 409→394.8→374.2→351.7→338.5→331.1→327.1→325.7→325px，小歌词高度 78→64.8→45.7→24.8→12.5→5.6→1.9→0px、不透明度 1→0，约 0.36s 完成；反向 325→409 且小歌词 0→78px；快速连续切换后终态正确且无裁切。动画名实测：`ers-panel-in` / `ers-fade-in` / `ers-cover-in` / `ers-icon-pop` / `ers-heart-pop` / `ers-search-in` / `ers-pill-in`；右键菜单与队列菜单 `ers-menu-in`→`ers-menu-out`、详情弹窗 `ers-fade-in` + `ers-dialog-in`→`ers-fade-out` + `ers-dialog-out`，退场时 `pointer-events: none`，关闭后焦点分别回到原队列行 / 切换按钮；`prefers-reduced-motion: reduce` 模拟下过渡 / 动画时长约 0s；无页面异常。
- README、CHANGELOG 更新为 v2.5.3；四张截图用 v2.5.3 实机重拍（当前队列为周杰伦 203 首）；版本号 2.5.3。

## v2.5.2 — 2026-12-28

### 默认外观

- **默认音乐信息区高度改为 50%**：`DEFAULT_SETTINGS.splitRatio` 从 `0.6` 调整为 `0.5`。仅影响新用户默认值和“恢复默认设置”，已保存的 `prefs.splitRatio` 不被覆盖。
- **默认歌词面板不透明度改为 0%**：`DEFAULT_SETTINGS.lyricsPanelOpacity` 从 `100` 调整为 `0`（完全透明）。仅影响新用户默认值和“恢复默认设置”，已保存的 `prefs.lyricsPanelOpacity` 不被覆盖。设置项说明与恢复默认按钮提示同步更新为 0% 默认透明、50% 分界。

### 歌词面板上移

- **偏移工具条改为不占高度的悬浮层**：`.ers-lyrics-toolbar` 从 flex 文档流移到绝对定位浮层（`position: absolute; top: 42px; z-index: 5`），不再占用 52px 布局高度；面板标题行底部与歌词视口顶部间距变为 0px，歌词整体上移。
- **默认隐藏且不拦截歌词点击**：工具条默认 `opacity: 0` + `pointer-events: none`，隐藏时点中的是歌词文本；显示时带半透明浮层背景 / 细边框 / 阴影，不改变布局高度。
- **显示方式**：光标进入歌词面板顶部区域（标题行或工具条附近，72px 区域）时显示，移出顶部区域后隐藏；键盘聚焦工具条按钮时同样显示（`:focus-within`），失焦后隐藏。`prefers-reduced-motion` 下关闭过渡。歌词偏移逻辑、高亮、跳句、虚拟滚动与自动居中均未改动。

### 测试与文档

- 新增默认值测试：`normalizePrefs(null)` 返回 `splitRatio = 0.5`、`lyricsPanelOpacity = 0`，且已保存值不被覆盖；测试总数 23 项。
- README 更新默认值表格、重置说明、工具条浮层说明；四张截图用 v2.5.2 实机重拍（歌词面板截图为顶部悬停显示浮动工具条的状态）。
- 版本号更新为 **2.5.2**（保留 v2.5.1 / v2.5.0 历史）。

## v2.5.1 — 2026-12-28

### 体验修正

- **播放列表歌名去重**：宿主返回的歌曲标题常带有“歌手 - ”前缀（如 `The Beatles - Hey Jude`），而列表下方已经单独显示歌手行，导致窄侧栏里歌名被挤到后面。新增纯函数 `stripArtistPrefix` / 标题候选处理：只有标题确实以当前歌曲的某个已知歌手名开头、且紧跟 `-` / `–` / `—` / `:` / `：` / `|` 分隔符时才剥离前缀；没有匹配时保持原样。该处理统一作用于播放列表行、正在播放标题、提示文案、复制内容与独立窗口快照，歌手行不变。
- **歌词偏移工具条默认隐藏**：完整歌词面板顶部的偏移控件默认 `opacity: 0` 不可见；光标移到工具条区域（`:hover`）或键盘聚焦到其中按钮（`:focus-within`）时才显示，移开 / 失焦后隐藏；支持 `prefers-reduced-motion` 关闭过渡。工具条仍保留占位，避免显示 / 隐藏时歌词跳动。

### 测试与文档

- 新增 `songTitle` / `stripArtistPrefix` 测试：覆盖单歌手、大小写、多歌手拼接分隔符、标题本身含连字符但非歌手前缀等情形；测试总数 22 项。
- README 四张截图用 v2.5.1 实机重拍（当前队列为周杰伦歌曲，列表行只显示歌名、歌手单独一行；歌词面板截图为悬停显示偏移工具条的显示状态）。
- 版本号更新为 **2.5.1**（保留已归档的 2.5.0 作为历史）。

## v2.5.0 — 2026-12-28

### 交互与无障碍

- **播放列表切换菜单键盘化**：`role="menu"` 打开后自动聚焦首项；支持 `↑` / `↓` 循环、`Home` / `End`、`Esc` 关闭并回到切换按钮，选中队列后（加载结束按钮恢复可用时）焦点也回到按钮。
- **音量弹层焦点管理**：打开后自动聚焦音量滑块；滑块、静音按钮、弹层和文档级 `Esc` 都能关闭弹层，并把焦点还给音量按钮。
- **切换播放列表加载态**：切换期间按钮 `disabled` + `aria-busy="true"`，显示旋转加载标识和“切换中…”状态；防止连续点击重复切换，切换失败会提示并恢复按钮。
- **恢复默认设置可撤销**：点击“恢复默认设置”后显示行内提示“已恢复默认设置 · 撤销”，无确认弹窗；撤销会完整恢复重置前的设置（含歌词偏移与设置搜索词）。

### 独立窗口同步

- **队列桥签名补齐**：`refreshBridgeQueue` 的签名改为覆盖队列标题、活动项以及每首歌的标题、歌手、专辑、时长、封面（含回退地址）。重命名播放列表或歌曲元数据变化时，独立窗口的队列切换菜单与元数据也会刷新。

### 歌词

- **每首歌独立歌词偏移校准**：完整歌词面板顶部新增 `-0.5s` / `-0.1s` / `归零` / `+0.1s` / `+0.5s` 按钮与当前偏移显示；正值让歌词延后、负值让歌词提前。偏移按歌曲 ID 存入 `prefs.lyricOffsets`，换歌自动恢复各自偏移；同时作用于当前高亮计算和点击歌词跳转的时间，误差按 0.1 秒舍入并限制在 ±5 秒。
- **歌词可读性增强**：新增歌词字体选择（跟随主题 / 无衬线 / 衬线 / 楷体 / 等宽）、字重（常规 / 中等 / 半粗 / 加粗）、对齐方式（居中 / 左对齐），以及歌词文字阴影、文字描边两个独立开关；对三行小歌词、完整歌词面板和折叠窄条歌词统一生效。
- **超长歌词窗口化渲染**：完整歌词面板超过 240 句时启用按需渲染，只输出可视区及上下 8 行 overscan 附近的歌词行；支持翻译 / 罗马音造成的变高行：先按估算行高定位，再只测量已渲染行，并保持滚动锚点、自动居中当前句、键盘选句与点击跳句。三行小歌词与队列虚拟滚动保持不变。

### 工程与文档

- 新增 `package.json`（`build` / `build:check` / `test` / `verify` 脚本，无第三方依赖）。
- 新增纯函数测试（`tests/sidebar-ui.test.mjs`）：覆盖 `normalizePrefs`、`songIdOf`、`rowMatchesId`、队列签名、`sanitizeFloatBounds`、封面升级与回退、`formatTime`、歌词偏移、字体栈、行高估算、虚拟窗口与歌词内容签名等。
- 增强 `src/build.mjs`：校验共享模块导出语法与重复导出名、校验入口导入名称确实存在且无重复、构建后无残留顶层 `import`；新增 `--check` 模式，不写盘校验 `index.js` / `window.js` 与源码可复现一致。
- 新增 GitHub Actions：`CI` 在 push / PR 时执行构建一致性校验、语法检查和测试；`Release` 在 `v*` tag 时校验 tag 与 manifest 版本、打包并创建 GitHub Release。
- 新增 `CHANGELOG.md`，从 README 拆分历史更新记录；README 增加本版功能说明与实机截图区。

## v2.4.0 — 2026-12-28

1. **性能**：主窗口仅在独立窗口存在时才轮询消息邮箱、写桥快照与队列快照；独立窗口按页面可见性（Page Visibility API）在页面报告隐藏时暂停快照 / 位置 / 状态轮询、恢复可见时立即补一次，暂停且无乐观操作时停止进度定时器。
2. **队列同步修复**：主窗口深度监听播放队列变化；窗口队列快照签名覆盖标题、歌手、封面、专辑、时长，避免只换元数据不刷新。
3. **歌曲 ID 兼容**：统一用 `songIdOf` 读取 `id / songId / mixSongId / fileId / hash / sourceId`，修复切歌、移出队列、下一首播放和窗口快照中只认 `id` 的问题。
4. **销毁清理**：保存并释放所有 watcher、设置面板注册、DOM 观察与挂载清理句柄，禁用 / 启用插件不再残留监听。
5. **无障碍**：队列容器改为 `group`，歌曲行恢复按钮语义；右键菜单支持 `ContextMenu` 键 / `Shift+F10` 打开、方向键 / `Home` / `End` 导航、`Esc` 关闭并回到原行；歌曲详情弹窗自动聚焦关闭按钮、`Tab` 焦点圈定、关闭后回到原歌曲行；音量弹层 `role="dialog"` 与按钮 `aria-haspopup="dialog"` 一致。
6. **体验修复**：背景透明度范围统一为 40%–100%；“恢复默认设置”保留独立窗口状态、位置与贴边；封面 `http://` 被升级为 `https://` 后加载失败时自动回退原始地址。

## v2.3.3

1. 删除 `.ers-lyrics:hover` 下对三行小歌词视口 / 占位提示的整体背景高亮；鼠标停在三行小歌词上时不再整块变亮，仍无逐句悬停高亮与时间气泡。
2. 键盘 `:focus-visible` 的焦点轮廓保留；整条点击仍只展开 / 收起下方歌词面板、不跳句；当前播放句的主题色高亮和完整歌词面板的悬停高亮、时间气泡、按设置跳句均不变。

## v2.3.2

1. 三行小歌词去掉逐句悬停底色高亮与时间气泡，不再看起来像可逐句点击的按钮；当前播放句的主题色高亮保留。
2. 三行小歌词整条点击仍与封面一致：只展开下方歌词面板，不跳句；完整歌词面板中的逐句悬停高亮、时间气泡及单击 / 双击跳句全部保留。

## v2.3.1

1. 三行小歌词不再按句单击 / 双击跳转，整条（包含歌词行与空白处）与专辑封面一致：点按只展开下方完整歌词面板；面板内跳句设置（单击 / 双击）保持不变。
2. 三行小歌词改为整条可聚焦（Tab 聚焦后 Enter / 空格展开），辅助标签同步为“展开下方完整歌词面板”。
3. 设置里“歌词跳转方式”的说明更新为仅对完整歌词面板生效。

## v2.3.0

1. **歌词翻译 / 罗马音**：增加两个开关（默认开启）；读取 `ctx.lyrics` 快照里每句的 `translated`、`romanized`，三行条在当前句下方显示，完整歌词面板逐句显示；没有数据不留空。
2. **记住下方区域**：`panelView`（`queue` / `lyrics`）写入 prefs，重启后仍停留在上次的播放列表或歌词面板。
3. **歌词外观设置**：字号、行高、完整歌词面板不透明度、毛玻璃强度、背景封面模糊开关；随主题变量适配，实时生效。
4. **独立窗口增强**：置顶、窗口透明度、窗口圆角、窗口阴影、迷你模式、吸附提示；吸附按窗口所在显示器的可用区域；通过 storage 桥同步完整活动队列（专辑、时长）让悬停详情完整，并支持窗口内队列切换。
5. **折叠窄条小控制**：46px 窄条加入上一首 / 播放暂停 / 下一首三个 24px 小按钮。
6. **队列右键菜单**：下一首播放、从队列移除、查看歌曲详情、复制“歌名 - 歌手”。
7. **播放列表面板切换**：队列标题旁加入切换按钮，当前队列置顶 + “最近播放”列出其它队列（按最近使用排序）；按需加载懒加载队列。
8. **主题扩展**：强调色“跟随宿主”默认 + 4 个预设 + 自定义色；“背景透明度”滑块。
9. **设置分组 / 搜索**：布局 / 显示 / 歌词 / 窗口 四组可折叠；顶部搜索框过滤设置项。
10. **小歌词改纯展示**：三行小歌词不再响应滚轮、不再有单独展开小按钮；点封面 / 点小歌词（整条）效果相同，只切换面板。
11. **悬停详情就地显示**：删除独立浮层卡片，改在原曲目行 54px 栏位内显示完整歌名、歌手、专辑与时长；不改变行高、不拦截点击 / 滚动 / 高亮。
12. **折叠状态歌词切换动画**：窄条竖排当前歌词换句时淡入并轻微上移。

## v2.2.0 及以前

保留 v2.2.0 及以前的功能与设置项：260–440px 宽度与快捷档位、分界线 33%–67%、旋转封面、折叠、进度拖动 / 键盘、音量弹层、队列搜索 / 空状态 / 回到正在播放、队列虚拟滚动、歌词轮播与时间气泡（逐句时间气泡仅完整歌词面板保留）、完整歌词面板、独立窗口基础、主题适配等。详细记录见 GitHub Releases 历史。

## 历史版本亮点（原 README）

**v2.6.2** 将独立窗口的横向贴边升级为**满工作区高度的侧边栏形态**：未贴边时保持用户窗口大小；只要贴到左 / 右边缘（26px 内），窗口自动变成贴边、`y=工作区顶部`、高度占满整个工作区的侧边栏，并以约 260ms 的 easeOutCubic 同时缓动 x / y / 高度完成“吸入”动画；离开边缘后按贴边前高度缓动缩回（可反复贴边 / 离开）；上 / 下边缘仍不单独吸附。贴边时缩放仍保持满工作区高度；收窄条在贴边时也是满高 48px。`floatBounds` 始终保存未贴边恢复几何，重启 / 重新分离后贴边状态仍以满高打开，但离开边缘会回到之前的窗口高度。**“收为窄条”和“停靠”换成明显不同的两枚图标**：收窄条是左右向内收拢的箭头（`railCollapse`），停靠是右侧停靠栏 + 指向停靠栏的箭头（`dockRight`），不再都用双箭头。v2.6.1 的拖动防抽搐、扩大热区、滚轮缓动与 prefs 同步修复全部保留。

**v2.6.1** 聚焦独立窗口稳定性与滚动体验：**只保留左 / 右吸附，关闭上 / 下吸附**；修复**拖动时窗口疯狂抽搐**（拖拽 / 缩放期间不做位置结算、取消进行中的吸附动画，松手后最多一次 200ms 吸入）；**扩大独立窗口拖动热区**（顶部拖拽条 + 整窗非交互空白，歌名 / 歌手、时间、面板标题栏空白与各处留白都能拖；按钮、封面、进度条、歌词行、队列行、搜索框、滚动条、菜单不触发拖动）；**打开 / 恢复时把超过工作区的高度收回工作区**，贴边不再改变纵向位置与高度；新增**独立窗口贴左 / 右边缘可收为 48px 窄条**（贴边出现折叠按钮，窄条保留展开、封面与播放控制；状态持久化；非贴边不显示折叠按钮）；**完整歌词面板滚轮改为 rAF 指数缓动**，连续滚轮更顺滑，5 秒无操作后自动居中保持；修复独立窗口 → 主窗口 `prefs` 因 Vue reactive Proxy 无法结构化克隆而同步失败的问题。无标题条外观与 v2.6.0 一致。

**v2.6.0** 是一次外观精简、独立窗口与歌词体验更新：**关闭三行小歌词后信息区自动上浮**，小歌词改为按实测空间自动隐藏，独立窗口去掉标题条后在默认尺寸也能显示三行小歌词、与停靠在主侧栏时一致；**歌词字重只保留常规 / 加粗两项**、**对齐新增右对齐**、修复**歌词字体下拉选项全白**，并**删除歌词文字阴影 / 描边、歌词面板不透明度、窗口阴影**等无效或不需要的设置；**独立窗口去掉顶部黑色标题条**，改为透明拖拽区 + 右上角停靠小按钮，**贴到左 / 右边缘时变直角矩形并带约 200ms 的吸入动画**；**修复点击停靠后两边界面都消失**（改为握手式停靠）；新增**对唱歌词左右分列**（只改完整歌词面板，参考 Apple Music 的左右声部；没有角色标签的对唱保持普通居中）。其他界面与 v2.5.3 一致。

**v2.5.3** 是一次布局、动画、性能与体验打磨：**打开下方完整歌词面板时，顶部三行小歌词自动隐藏，音乐信息区按内容收紧、进度条与控制按钮上浮，下方歌词面板同步上移并占满剩余高度**；**移除可拖动分界线与“音乐信息区高度”设置**，未打开歌词时上下固定各占一半（旧 `splitRatio` 设置被忽略）；修正**歌词面板首次打开时高亮句未居中**（此前首帧定位按旧顶部留白计算；现在按最新布局居中，窗口隐藏 / 失焦时改用即时滚动）；**切歌时只在用户仍看着上一首时才自动滚动队列**，手动浏览队列别处时不再被拉走，底部“回到正在播放”可一键返回并恢复跟随；同时精简**独立窗口桥轮询**、**主窗口 2 秒窗口检查定时器按需启停**（仅分离状态运行）、**停靠时不再深度遍历整份队列**。并为布局上浮 / 下浮、面板切换、切歌、封面、播放 / 喜欢图标、浮层菜单与弹窗（进场 + 退场）、搜索框、设置分组与空状态补上**过渡动画**（约 0.18–0.34s，遵循 `prefers-reduced-motion`）。其他界面与默认设置不变。

**v2.5.2** 调整默认外观并修正歌词面板留白：**默认音乐信息区高度改为 50%**、**默认歌词面板不透明度改为 0%（完全透明）**；歌词偏移工具条改为**不占布局高度的悬浮层**，默认隐藏且不拦截歌词点击，光标移到面板顶部区域或键盘聚焦时才显示，歌词整体回到标题行下方，不再被透明工具条顶下去。新默认只用于新用户和“恢复默认设置”，不强制覆盖已保存设置。

**v2.5.1** 在 v2.5.0 基础上微调两处体验：**播放列表歌曲标题去掉与歌手行重复的“歌手 - ”前缀**（标题空间留给歌名，歌手仍单独显示在下一行）；**歌词偏移工具条默认隐藏**，光标移到该区域或键盘聚焦时才显示。其余 v2.5.0 功能不变。

**v2.5.0** 是一次歌词体验、键盘无障碍与工程化更新：新增**每首歌独立的歌词偏移校准**（`-0.5s / -0.1s / 归零 / +0.1s / +0.5s`，同时作用于当前高亮与点击跳转）、歌词字体 / 字重 / 对齐 / 阴影描边可读性设置，以及**超长歌词面板虚拟化渲染**；补齐播放列表切换菜单与音量弹层的焦点管理、切换加载态与防连点、“恢复默认设置 · 撤销”；队列桥签名纳入队列标题与歌曲元数据；同时加入纯函数测试、构建一致性校验与 GitHub Actions。完整历史见 [CHANGELOG.md](./CHANGELOG.md)。

## 实机验证记录（原 README）

- 验证（v2.6.2）：在 **Windows + EchoMusic 2.3.4-beta.5** 实机加载 2.6.2（插件面板版本 2.6.2、minWidth 48）。**贴边满高**：352×816 的贴边窗口从右边缘按住拖到中间（x=700）保持全高，松手后高度逐帧 816→815→804→796→790→783→779→776→772→771→770→768（约 200ms，easeOutCubic），最终 x=700、y=0、352×768；`floatBounds` 更新为 `{x:700,y:0,width:352,height:768}`、`floatEdge=""`。**吸入动画**：把 352×768 未贴边窗口放在 y=48，按住移到 x=1170（距右边缘 14px）松手，采样：x 1170→1174→1176→1179→1180→1181→1183→1184，y 48→35→26→18→13→9→5→3→2→1→0，height 768→782→791→799→804→808→812→814→815→816（约 260ms + 收敛），最终 x=1184、y=0、352×816，`.ers-window-frame.is-snapped-right`；同时 `floatBounds` 仍为 `{x:1184,y:48,width:352,height:768}`（未贴边恢复几何没有被满高覆盖）。**左边缘 / 小窗口**：352×816 贴边窗口拖到 x=6 松手变为 x=0、y=0、高 816，`floatEdge=left`；离开后恢复 768；未贴边 352×520（y=100）拖到右边缘松手变为 352×816（y=0），离开后恢复 352×520；`floatBounds` 相应保存 `{x:1184,y:100,width:352,height:520}`。**窄条 / 重新分离**：贴边满高窗口收为 48×816（x=1488、y=0），展开恢复 352×816（x=1184、y=0），`floatBounds` 仍保存 `{x:1184,y:48,width:352,height:768}`；左边缘收为 48×816（x=0）再展开为 352×816；关闭独立窗口后重新分离，仍以贴边满高 352×816 打开，离开边缘可恢复 768。**图标**：收窄条按钮 SVG 为 4 条 path（左右向内箭头，`railCollapse`），停靠按钮为右竖条 + 右向箭头（`dockRight`），DOM 形状 / 截图均明显不同；title / aria 分别为“收为窄条”“停靠回主界面右侧”。**回归**：拖拽 hold 期间 450ms 轮询不会提前按旧贴边拉回（修复了轮询在松手到结算的 260–520ms 内用旧 edge 抢先吸附的竞态）；代码保留 `prefers-reduced-motion` 直接到位分支（本机未单独模拟）；构建校验 2 产物一致、63 共享导出；测试 33 项全部通过；新增截图 `docs/screenshots/detached-sidebar.png` 并用 v2.6.2 重拍 `detached-rail.png`（48×816 满高）。
- 验证（v2.6.1）：在 **Windows + EchoMusic 2.3.4-beta.5** 实机加载 2.6.1。**吸附 / 拖拽不抽搐**：300×560 窗口远离边缘时，按住拖动状态用宿主移动模拟到距右边缘 16px，保持 850ms 位置仍为 x=1220（未被提前吸附），松手后 1.1s 吸附到 x=1236（1536−300），y=120、高度 560 均不变；在距上边缘 8px（y=8）、距下边缘 10px（y=246，工作区高 816、窗高 560）分别松手，y 均保持原值，不再吸附上 / 下边缘；真实 OS 拖拽从歌名区域（新热区）拖动时位置采样单调变化（如 x 1106→1091→1076→1060→1041→1027），拖动中无回弹、无 y 被拉到 0；帧动画显式带固定宽高后，连续贴边 / 缩放不再逐帧长大。**吸附动画**：松手后仅一次 200ms 吸附；hold 期间不结算、动画被取消。**最左 / 右边缘与旧值迁移**：`floatEdge` 旧值 `right+top` 读入后归一化为 `right`，上 / 下吸附关闭；启动 / 显示时 328×824 窗口经轮询兜底收回为 328×816，`floatBounds.height` 同步 816。**窄条**：贴右边缘后右上角出现折叠按钮（非贴边时不存在）；点击后窗口实际边界 x=1488、宽 48（1536−48）、高 560，`.ers-window-frame.is-snapped-right.is-collapsed-window`、外框 padding 0、面板圆角 0、`.ers-rail` 宽 48（CSS 100% 填充，主侧栏 rail 仍 46px）、chrome / 缩放抓手 `display:none`、`.ers-root.ers-collapsed`；窄条内有展开按钮、上一首 / 播放 / 下一首可用；4 次收起 / 展开循环尺寸稳定在 48×560 ↔ 300×560、x 1488 ↔ 1236、y 120 不变；只贴边时可收起，非贴边时无按钮；收起状态下拖动 / 缩放不触发（chrome / 抓手隐藏且 guard / capture 拦截）；收起状态在关闭插件窗口再重新分离后仍以 48×560 窄条打开，展开恢复 300×560；`floatCollapsed` 经显式 `prefs` 消息写入主窗口（修复后邮箱可见 `prefs fc:false/true`，主窗口 `prefsCollapsed` 同步变更）。**拖动热区**：单元探测 `.ers-title` / `.ers-artist` / `.ers-now` / `.ers-lyrics-panel-head` / `.ers-window-drag-region` 的 pointerdown 能到达 document（可拖），`.ers-cover` / `.ers-progress` / `.ers-btn-play` / `.ers-action-fav` / `.ers-lyric-line` / `.ers-lyrics-back` / `.ers-lyrics-viewport--panel` / `.ers-lyrics--strip` 被 guard 拦住（不触发拖动）；停靠 / 折叠按钮不进入拖动状态。**歌词滚轮**：完整歌词面板单次 `deltaY=260` 后逐帧采样 `scrollTop`：0 → 42.4 → 66.4 → 98.4 → 125.6 → 148 → 168 → 183.2 → … → 257.6（约 24 帧 / 384ms 收敛，非瞬跳；scrollHeight 2041 / clientHeight 234）；5 秒无操作后自动居中回到 `scrollTop=1785.6`、当前句在视口内居中。**停靠 / 置顶回归**：点击停靠后主侧栏恢复（宽度 260、`--echo-right-sidebar-width: 260px`、`detached=false`、`floatCollapsed=false`）、插件窗口隐藏；Win32 检查 EchoMusic 两个可见窗口 `topmost=False`（此前主窗口置顶是上一轮验证脚本调用 `SetWindowPos(HWND_TOPMOST)` 的副作用，v2.6.1 已解除；插件 `ctx.host.showOnTop('main')` 只 show/restore/moveTop/focus，不设置 alwaysOnTop）。构建校验 2 个产物一致、**63 个共享导出**；纯函数与构建测试 **33 项**全部通过；开始前另存了用户原始 prefs（`floatBounds 340×748`、`floatEdge right+top` 等）并在验证后恢复。
- 验证（v2.6.0）：在 **Windows + EchoMusic 2.3.4-beta.5** 实机加载 2.6.0（插件列表确认版本、主侧栏挂载正常）。**布局**（260px 宽、818px 高）：播放列表视图 `.ers-now` 高 409px、三行小歌词 78px、队列顶部 409px；关闭“显示歌词”后 `.ers-now` 325px、三行小歌词收起为 0（仍保留 DOM、`inert` / `aria-hidden`）、队列顶部 325px（无空隙）；重新开启恢复 409px。自动隐藏按实测空间：紧凑 325 + 小歌词 82 = 407 ≤ 409，因此显示三行小歌词。**设置面板**：歌词字重只有“常规（400）/ 加粗（700）”两项；对齐为“居中 / 左对齐 / 右对齐”；“歌词文字阴影 / 歌词文字描边 / 歌词面板不透明度 / 窗口阴影”四行已移除；字体下拉选项在深色主题下计算样式为背景 `rgb(41, 41, 43)`、文字 `rgb(255, 255, 255)`；右对齐与 700 字重切换后 `.ers-lyric-line` 的 `text-align` / `font-weight` 实时变化。**独立窗口**（328×824，去标题条后 `.ers-root` 816px）：无 `.ers-window-bar` / `.ers-window-grip`，顶部有 18px 透明拖拽区与 26px 停靠按钮；播放列表视图 `.ers-now` 408px、三行小歌词 78px、队列顶部 408px（操作区底部 407px）——不再隐藏小歌词；离开右边缘时面板圆角 18px、四边内边距 4px，贴右边缘时圆角 0、右侧内边距 0，`box-shadow: none`；贴边动画采样 x = 1196 → 1202 → 1204（窗口宽 332，1204 + 332 = 1536 = 屏幕右边缘），离开边缘后恢复圆角 18px。**停靠**：主窗口正常时、主窗口最小化时点击停靠，主侧栏均恢复（`detached=false`、`inert=false`）、独立窗口经 Win32 `IsWindowVisible` 确认隐藏；连续 3 次“分离 → 停靠”全部正常，无两边都消失。**对唱歌词**（《珊瑚海》，116 句、45 个单独成行的角色标记）：完整歌词面板渲染 71 行，`.ers-lyrics-panel.is-duet`；`男` 段左对齐、右侧内边距约 33.6px，`女` 段右对齐、左侧内边距约 33.6px，`合` 段居中；`男：` / `女：` / `合：` 标记行隐藏且高度为 0，原索引与时间轴保持；三行小歌词与折叠窄条无对唱 class、保持居中；独立窗口的歌词面板同样带 `is-duet`。构建校验 2 个产物一致、**60 个共享导出**；纯函数与构建测试 **30 项**全部通过；README 四张截图用 v2.6.0 实机重拍，并新增 `docs/screenshots/duet-lyrics.png`。
- 验证（v2.5.3）：在 **Windows + EchoMusic 2.3.4-beta.5** 实机加载 2.5.3（插件列表确认版本、主侧栏挂载正常）。布局实测（260px 宽、818px 高）：播放列表视图 `.ers-now` 高 409px（侧栏的一半），页面中不再有 `.ers-splitter` 或 `role="separator"` 节点；打开完整歌词后三行小歌词收起为 0 高度（仍保留 DOM，带 `inert` / `aria-hidden`），`.ers-now` 高度 409→325px，进度条 Y 262→180、播放控制 Y 307→225（上移 82px），歌词面板顶部 409→331px、面板高度 487px、歌词视口高度 437px，高亮句仍居中；切回播放列表后全部恢复（信息区 409px、小歌词展开、无分界线）。过渡采样：打开歌词时 `.ers-now` 高度 409→394.8→374.2→351.7→338.5→331.1→327.1→325.7→325px，小歌词高度 78→64.8→45.7→24.8→12.5→5.6→1.9→0px、不透明度 1→0，约 0.36s 完成；反向 325→409 且小歌词 0→78px；快速连续切换后终态正确（队列 409px、小歌词完整）且无裁切。动画名实测：面板 `ers-panel-in`、队列 `ers-fade-in`、封面 `ers-cover-in`、播放图标 `ers-icon-pop`、喜欢图标 `ers-heart-pop`、搜索框 `ers-search-in`、“回到正在播放” `ers-pill-in`；右键菜单 / 播放列表切换菜单 `ers-menu-in`→`ers-menu-out`，详情弹窗 `ers-fade-in` / `ers-dialog-in`→`ers-fade-out` / `ers-dialog-out`，退场时 `pointer-events: none`，关闭后焦点分别回到原队列行 / 切换按钮，无页面异常；`prefers-reduced-motion: reduce` 模拟下过渡与动画时长均为约 0s。`normalizePrefs` 丢弃旧 `splitRatio`（0.62），设置面板移除“音乐信息区高度”。歌词面板实测：修复前（v2.5.2）启动后首次显示时高亮句中心在视口底部（`scrollTop 770`、应为约 `944`，差值 173px 即顶部留白）；修复后启动（`scrollTop 943.2` / 预期 `943.5`）、从队列切到歌词、以及从 60s / 135s / 200s 跳转，高亮句中心与视口中心偏差均 ≤1px；页面隐藏 / 失焦时改用即时滚动，不再停在旧位置。队列跟随实测（每日推荐 30 首）：手动滚到底部后点“下一首”，`scrollTop` 保持 1275 不被拉回并出现“回到正在播放”；点击悬浮按钮回到当前行（`scrollTop 226`）；上一行完整可见时切歌自动把新当前行居中（`scrollTop 173`）。独立窗口实测：窗口内点队列行主窗口同步切歌、窗口内切换 The Beatles 队列后两侧同步、再点回原歌曲并暂停正常；停靠后主侧栏恢复（`inert=false`、`detached=false`）。定时器实测：停靠状态重载后插件未创建任何 `setInterval`（无 2 秒窗口检查定时器）。构建校验 2 个产物一致、59 个共享导出通过；纯函数与构建测试 **24 项**全部通过；README 四张截图已用 v2.5.3 实机重拍。
- 验证（v2.5.2）：在 **Windows + EchoMusic 2.3.4-beta.5** 实机加载 2.5.2（插件列表确认版本、主侧栏挂载正常）。`normalizePrefs(null)` 默认值为 `splitRatio = 0.5`、`lyricsPanelOpacity = 0`；已保存的自定义值不被覆盖。歌词面板实测：工具条 `position: absolute`、高度 63px、`top: 42px`，标题行底部与歌词视口顶部间距为 **0px**（v2.5.1 中工具条在流内占 52px）；默认 `opacity: 0`、`pointer-events: none`，工具条中心位置点中的是歌词翻译文本而非工具条；光标移入视口顶部 72px 区域后变为 `opacity: 1`、`pointer-events: auto`，点中位置为偏移按钮；移出顶部区域后回到隐藏；键盘聚焦按钮时显示、失焦后隐藏。重挂载歌词面板后当前高亮句正常居中（scrollTop 1999 / 预期 1999）。构建校验 2 个产物一致、59 个共享导出通过；纯函数与构建测试 23 项全部通过；README 四张截图已用 v2.5.2 实机重拍。
- 验证（v2.5.1）：在 **Windows + EchoMusic 2.3.4-beta.5** 实机加载 2.5.1（插件列表确认版本、主侧栏挂载正常）。实测周杰伦队列的播放列表行标题显示为“晴天”“半岛铁盒”“七里香”等，不再包含重复的“周杰伦 - ”前缀，歌手仍在下一行单独显示；正在播放标题与独立窗口标题也同步去除重复前缀。歌词偏移工具条实测初始 `opacity: 0`（默认不可见），键盘聚焦按钮后变为 `1`、失焦回到 `0`；真实鼠标移入工具条区域后变为 `1`，移开后回到 `0`。构建校验 2 个产物一致、59 个共享导出通过；纯函数与构建测试 22 项全部通过；README 四张截图已用 v2.5.1 实机重拍。
- 验证（v2.5.0）：在 **Windows + EchoMusic 2.3.4-beta.5** 实机加载 2.5.0（插件列表确认版本、主侧栏挂载正常）。实测音量弹层打开聚焦滑块、`Esc` 关闭并回到音量按钮；播放列表切换菜单打开聚焦首项、方向键 / `Home` / `End` / `Esc` 与焦点归位正常；1927 首大队列切换时观察到 `disabled` / `aria-busy` / 加载图标 / “切换中…”且能切回原队列；恢复默认后显示“已恢复默认设置 · 撤销”，撤销后 prefs 与测试前逐字段一致。歌词偏移实测：归零时双击第 14 句跳到 59.346s；加 `+0.5s` 后同一时间高亮回退到第 13 句；再双击第 14 句跳到 59.857s；切到 Hey Jude 显示 `0s`、切回原曲恢复 `+0.5s`。可读性实测：楷体、700 字重、左对齐、阴影、描边实时生效并写入 prefs。虚拟化通过临时把阈值降到 8 对 33 句歌词实测（只渲染 10–21 行、滚动到底部包含第 32 句、Home/End 键盘高亮与跳句正常），随后恢复阈值 240 并重建校验。独立窗口实测：分离后队列切换菜单显示 4 个与主窗口一致的队列标题，桥快照包含活动队列标题与歌曲元数据；队列标题 / 元数据变化触发签名变化由纯函数测试覆盖（未实际改名用户歌单）。截图见上方“界面截图”，均在本次实机运行中抓取。
- 验证：v2.3.0 已在 Windows + EchoMusic 2.3.4-beta.4 实机验证：主题切换、歌词翻译、面板切换与持久化、字号 / 行高 / 面板透明度 / 毛玻璃 / 背景封面模糊、设置搜索与分组折叠、就地悬停详情、右键菜单（下一首 / 移除 / 详情 / 复制）、播放列表切换、折叠窄条控制与动画、独立窗口置顶 / 透明度 / 圆角 / 阴影 / 迷你模式 / 吸附提示、窗口内队列切换与右键操作。v2.3.1 另行验证：三行小歌词任意位置单击只展开歌词面板且不改变播放位置、完整歌词面板内单击跳句仍正常。v2.3.2 另行验证：三行小歌词悬停无逐句高亮与时间提示、点击仍只展开面板且不改变播放进度；完整歌词面板悬停高亮与单击跳句仍正常。v2.3.3 另行验证：三行小歌词整块悬停背景无色、无时间气泡，整条点击不跳句；键盘焦点轮廓、面板内悬停高亮与单击跳句仍正常。v2.4.0 在 Windows + EchoMusic 2.3.4-beta.5 实机验证：宿主识别版本 2.4.0；队列容器 `group` 与行按钮语义、右键菜单 `ContextMenu` / `Shift+F10` 打开与方向键 / `Home` / `End` / `Esc` 焦点恢复、歌曲详情弹窗初始聚焦 / `Tab` 圈定 / 关闭后焦点回到原行、音量弹层 `role="dialog"` 均正常；分离窗口、悬停详情（专辑 / 时长）与“停靠”恢复主侧栏正常；停靠状态不写窗口桥 / 队列快照，分离后才开始同步。另实测本机宿主隐藏独立窗口后页面 `visibilityState` 仍为 `visible`，因此页面隐藏降频仅在宿主上报隐藏时生效，不影响正常轮询。多显示器仅验证了按 `window.screen.avail*` 读取当前屏幕的逻辑路径，本机只有一块显示器。
