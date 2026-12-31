# 开发与结构说明

本文档面向维护者，说明项目的源码结构、构建与测试、独立窗口状态机和发布流程。面向用户的设置与操作见 [USAGE.md](./USAGE.md)。

## 目录结构

```text
echo-right-sidebar/
├── manifest.json         插件清单（当前版本 2.8.0-beta.3；含 contributes.windows）
├── index.js              主窗口入口（由 src 构建生成，勿直接修改）
├── window.js             独立窗口入口（由 src 构建生成，勿直接修改）
├── style.css             主侧栏、歌词、队列与独立窗口样式
├── echo-plugins.json     EchoMusic 在线插件源索引
├── README.md             仓库首页
├── CHANGELOG.md          版本更新日志
├── RELEASE_NOTES-v*.md   各版本发布说明
├── docs/
│   ├── USAGE.md          设置、操作与常见问题
│   ├── DEVELOPMENT.md    本文件
│   └── screenshots/      实机截图
├── src/
│   ├── sidebar-ui.js     主窗口 / 独立窗口共享 UI 与纯函数
│   ├── index.js          主窗口入口源码
│   ├── window.js         独立窗口入口源码
│   └── build.mjs         内联构建与导出校验
├── tests/
│   ├── sidebar-ui.test.mjs
│   ├── window-geometry.test.mjs
│   └── build.test.mjs
└── .github/workflows/
    ├── verify.yml        可复用校验（构建 / 语法 / 测试）
    ├── ci.yml            push / PR 校验
    └── release.yml       v* tag 校验、打包与 GitHub Release
```

EchoMusic 把入口源码读取为字符串后用 Blob URL `import()`，相对路径 `import "./sidebar-ui.js"` 在 Blob 中无法解析，因此 `index.js` / `window.js` 由 `src/build.mjs` 自动内联生成。只修改 `src/`，然后重新构建。

## 构建与测试

```powershell
node src/build.mjs
node src/build.mjs --check
node --test tests/sidebar-ui.test.mjs tests/build.test.mjs tests/window-geometry.test.mjs
```

当前基线：`build --check` 通过（82 个共享导出），三份测试共 86 项通过；`v250-test/release-common.test.mjs` 另验证 beta 发布分支策略。项目无第三方依赖；`tests/build.test.mjs` 负责版本、构建产物和关键源码断言，`tests/window-geometry.test.mjs` 与 `tests/sidebar-ui.test.mjs` 覆盖几何和 UI 纯函数。

GitHub Actions 的 `CI` 与 `Release` 共用 `.github/workflows/verify.yml`。Release ZIP 只打包安装必需文件：`manifest.json`、`index.js`、`window.js`、`style.css`、`icon.svg`、`echo-plugins.json`、`README.md`、`CHANGELOG.md`、`LICENSE` 与本版 `RELEASE_NOTES-*.md`。

## 技术要点

- 主窗口入口为 `activate(ctx)`；独立窗口入口为 `activateWindow(ctx)`。主窗口通过 `ctx.ui.mount` 挂载到 `.main-layout`，用 `--echo-right-sidebar-width` 控制主布局宽度。
- 歌词来自 `ctx.lyrics.getSnapshot()` / `onSnapshot`，用 `trackId` 与歌曲 id / hash 匹配；`translated` / `romanized` 可空。每首歌的偏移存 `prefs.lyricOffsets[songId]`（0.1s 精度、±5s）。
- 完整歌词面板超过 240 句启用虚拟化（上下各 8 行 overscan）；播放队列超过 240 首使用另一套窗口化渲染。
- 独立窗口由 `contributes.windows` 的 `right-sidebar-window` 声明（`minWidth=48` 仅用于贴边窄条，展开状态下窗口代码强制 ≥260×480，max 600×1600）。
- 两个窗口处于不同 storage partition，不能使用 `BroadcastChannel`；通过插件 `ctx.storage` 通信：
  - 主窗口写 `windowBridge`（seq、prefs、playMode、queueList、queueMeta）与 `windowQueueSnapshot`；
  - 独立窗口写 `windowMailbox` 消息队列；
  - `prefs` 始终由主窗口保存，窗口的设置变更经消息队列合并；`postToMain` 先 JSON 快照再写入，避免 Vue Proxy 结构化克隆失败。

## 独立窗口状态机

- `restoreBounds` 始终保存未贴边恢复几何；`floatBounds` 通过 `persistFloatBounds` 持久化，贴边时不会写回满高或窄条宽度。
- 贴边目标由 `snappedFloatTarget(edge, width, area)` 生成：`x` 贴边、`y=area.top`、`height=area.height`。
- 拖动由插件接管：`beginWindowDrag` / `onWindowDragMove` / `endWindowDrag`；状态切换调用 `runDragTransition`，以 260ms easeOutCubic 同步插值 x / y / width / height。
- 拖离过渡使用 `dragSession.liveTarget` 实时跟手；`finishWindowDrag(session)` 通过 `dragSessionSeq` 防止旧会话影响新拖拽。松手后仍使用该会话最新 `liveTarget` 收尾，新增 `transitionPreview` 供快速再抓估算当前几何。
- 贴边 / 窄条 / 展开经 `runSnapTransition` 与 `resizeUntilStable` 收敛到稳定尺寸；125% DPI 下 `snapWidthForSettings` 保持设置宽度，`resizeUntilStable` 通过误差反向修正请求值（例如设置 270 时请求 269，宿主机返回 270），不把实际取整值单向回写导致 270→271→272 漂移。
- 轮询兜底与竞态防护：`afterInteractionTimer` 在松手结算期间阻止 450ms 轮询提前按旧边缘拉回；`snapAnimToken` / `collapseAnimSeq` 防止旧动画竞争；`boundsBusy`、`snapshotBusy`、`bridgeBusy` 防止异步重叠。
- 面板同步：`localPanelView` 只记录真实本地操作，`applyingRemotePrefs` 在远程 `Object.assign` 期间同步屏蔽 watcher；被暂压的远程 `panelView` 通过 `remotePanelRecheckTimer` 在持有期结束后重核。`panelView` watcher 使用 `{ flush: "sync" }`。
- 歌词布局：`shouldAutoHideSmallLyrics(base, compact, stripNeed)` 统一自动隐藏判定；squeezed 且无翻译/罗马音时的顶部间距见 `style.css`，800px 高度下保持三行小歌词显示。

## 版本与发布

- 版本按整版递增：`2.7.0 → 2.8.0 → 2.9.0 → 2.10.0`，不再发布小补丁版本。
- 每次新迭代先放在 `测试版\echo-right-sidebar-<下个整版>-beta.N`；每个 beta 目录独立保留，不覆盖、不改名。只有用户明确要求正式发布时，才复制为 `正式版\echo-right-sidebar-<X.Y.Z>`。
- beta 发布为 GitHub **Pre-release**；`.github/workflows/release.yml` 对 `-beta.N` 自动追加 `--prerelease --latest=false`，正式版仍按普通 Release 发布。
- 本地发布与远端校验：`node v250-test\publish.mjs <version>` → `node v250-test\verify-remote.mjs <version>`（先执行 `Remove-Item Env:GITHUB_TOKEN`；`--dry-run` 只做本地检查）。`--branch <name>` 可显式指定目标分支。
- `v250-test\release-common.mjs` 同时支持 `X.Y.Z` 与 `X.Y.Z-beta.N`，并在 `正式版/`、`测试版/` 下定位工作副本；正式版默认目标 `main`，beta 默认目标 `beta`，显式把 beta 指向 `main` 会直接拒绝。
- **官方插件源隔离策略**：官方源读取默认分支 `main` 的 `manifest.json` 并以 `archive/HEAD.zip` 下载。2027-01-01 已用非 force 新提交把 `main` 恢复为正式版 `2.7.0`；后续 beta 只发布到 `beta` 分支并创建 Pre-release，不更新 `main`；只有正式版才允许更新 `main`。`publish.mjs` 与 `verify-remote.mjs` 已按此实现。

## 相关链接

- [README](../README.md)
- [使用与设置说明](./USAGE.md)
- [更新日志](../CHANGELOG.md)
- [GitHub Releases](https://github.com/verssf/echo-right-sidebar/releases)
- [问题反馈](https://github.com/verssf/echo-right-sidebar/issues)
