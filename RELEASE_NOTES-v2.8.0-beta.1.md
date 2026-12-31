# echo-right-sidebar v2.8.0-beta.1 测试说明

日期：2027-01-01  
基线：正式版 v2.7.0  
性质：GitHub Pre-release（beta），不升为正式版 v2.8.0。

## 修复

- **拖离松手回跳**：拖离过渡仍在 260ms 缓动时松手，会继续用该拖拽会话的最新 `liveTarget` 收尾；拖拽会话带代次，旧 `finishWindowDrag` 不会清除新拖拽状态；快速再抓使用当前过渡预览几何。
- **对唱歌词滚动错位**：非虚拟歌词面板改为按 `data-ers-lyric-index` 查找实际渲染节点；隐藏的单独角色行通过 `resolveVisibleLyricIndex` 映射到相邻可见行，自动跟随、键盘选行和末尾滚动不再错位。
- **贴边宽度取整**：取消对设置宽度的主动 `roundTo4`，贴边宽度严格按 260–440 设置值；125% DPI 下通过误差反向修正请求值，例如设置 270 时请求 269，宿主实际返回 270，右缘仍精确贴边。
- **面板连续同步丢失**：`panelView` 本地持有只记录真实本地操作，远程快照应用时不触发 watcher；被压下的远程变化在持有期结束后重核，旧桥回声不会把面板翻回。

## 优化

- 根元素宽度变化时防抖重测三行小歌词高度，避免翻译/罗马音换行后沿用旧高度。
- 独立窗口歌词快照签名纳入翻译、罗马音内容变化，暂停状态下内容后到也能刷新。
- `refreshSnapshot()`、`pollBounds()` 增加 in-flight 并发保护，保持现有 450ms 轮询节奏不变。

## 自动化验证

- `node src/build.mjs --check`：2 个产物一致，77 个共享导出已校验。
- `node --test tests/sidebar-ui.test.mjs tests/build.test.mjs tests/window-geometry.test.mjs`：80 项全部通过。

## 实机验证（2027-01-01）

- 环境：Windows、125% DPI、工作区 1536×816，独立窗口右贴边 260×816，恢复几何 384×672。
- **拖离提前松手（修复前回归点）**：从 `x=1276` 触发脱离 `dx=-30`，继续拖到 `dx=-120` 后松手；最终 `x=1032`（预期 `baseX-120=1032`），不再回到 `1122`；`settledXDeltaFromMovedTo=0`。
- **快速再抓**：第一次拖离过渡中二次按下，`secondDown={(x:1079,width:378)}` → 第二抓移动 `dx=-50` → 最终 `x=1029`，`secondDownToMoveDelta=-50`，无回跳。
- **贴边宽度**：设置宽度 270px 时实际窗口 `x=1266,width=270,height=816`，差值 0；修复前为 272px。
- **面板连续更新**：桥快照 `queue → lyrics → queue`（1 秒内）后最终 `queue`；本地点封面到 `lyrics` 后注入旧桥回声 `queue`，面板仍保持 `lyrics`，持有期后仍为 `lyrics`，本地返回 `queue` 正常。
- 歌词签名、宽度重测、轮询并发保护：自动化回归与构建断言通过；当前歌曲无翻译/罗马音，未做实机歌词内容注入验证。

## 收尾

- 自动化与实机验证完成后已恢复设置快照，关闭调试端口 9222；通过资源管理器普通启动 EchoMusic，确认独立任务栏按钮与 `plugins:safe-mode=false`。本版本以 GitHub Pre-release 发布，正式版仍为 v2.7.0。
