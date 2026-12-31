# v2.6.3 — 独立窗口几何纯函数化与发布工程化

v2.6.3 不改变界面与操作：独立窗口的贴边 / 恢复 / 持久化几何抽成可测试的纯函数并补齐单元测试，发布脚本参数化，CI 与 Release 共用一套校验，Release 安装包只保留安装必需文件。

## 功能与 v2.6.2 一致

- 贴到左 / 右边缘成为满工作区高度的侧边栏（约 260ms easeOutCubic 吸入，离开恢复原高度）；上 / 下边缘不吸附。
- 贴边可收为 48px 满高窄条；“收为窄条”与“停靠”两枚图标保持 v2.6.2 的区分。
- `floatBounds` 始终保存未贴边恢复几何；贴边内缩放、重启 / 重新分离仍以满高打开，离开边缘回到之前的窗口高度。
- v2.6.1 的拖动防抽搐、扩大热区、滚轮缓动与 prefs 同步修复全部保留。

## 本次改动

- **几何纯函数**：`src/sidebar-ui.js` 新增 12 个共享导出（`FLOAT_SNAP_THRESHOLD`、`roundTo4`、`hasHorizontalEdge`、`snappedFloatTarget`、`computeFloatSnap`、`clampFloatToArea`、`floatRestoreWidth`、`persistFloatBounds`、`planFloatSettle`、`applyFloatSettleActual`、`floatNeedsSnapLayout`、`clampFloatWindowToArea`），共享导出 63 → 75；`src/window.js` 只保留 move / 吸入动画 / 广播等执行逻辑。
- **单元测试**：新增 `tests/window-geometry.test.mjs`（34 项），覆盖 12 个纯函数的正常与边界分支，以及“贴边 → 窄条 → 离开”持久化回归；三份测试合计 67 项全部通过，`node src/build.mjs --check` 校验 2 个产物一致。
- **发布脚本参数化**：`v250-test/publish.mjs <version>` 与 `v250-test/verify-remote.mjs <version>`，支持 `--dry-run`，联网前先校验工作副本存在且 `manifest.json` / `package.json` 版本与参数一致。
- **CI / Release 去重**：新增可复用工作流 `.github/workflows/verify.yml`，`ci.yml` 与 `release.yml` 共用；`release.yml` 的 `release` job 依赖 `verify`，tag 校验、打包与 `gh release create` 流程不变。
- **安装包瘦身**：Release ZIP 只包含 `manifest.json`、`index.js`、`window.js`、`style.css`、`icon.svg`、`echo-plugins.json`、`README.md`、`CHANGELOG.md`、`LICENSE` 与本版发布说明，不再携带 `src/`、`tests/`、`docs/`、`.github/`、`package.json`、`.gitignore`。
- **文档**：README 瘦身，历史版本亮点与实机验证记录原文移入 `CHANGELOG.md` 末尾；`v250-test/` 清理并新增 `README.md`。

## 兼容性与升级

- 直接覆盖安装（EchoMusic >= 2.3.0）；prefs 结构与 v2.6.2 相同，无需迁移。
- 安装包只含运行时文件；需要重新构建或跑测试时请使用仓库源码（`npm test` / `npm run build`）。
