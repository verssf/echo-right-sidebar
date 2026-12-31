# echo-right-sidebar v2.8.0-beta.3 测试说明

日期：2027-01-01  
基线：v2.8.0-beta.2  
性质：GitHub Pre-release（beta），发布在独立 `beta` 分支，不更新 `main`。

## 修复

- **官方源不暴露 beta（流程）**：beta 发布默认目标为 `beta` 分支，`publish.mjs` 明确拒绝 beta → main；正式版仍发 `main`。远端 `main` 已用非 force 新提交恢复为正式版 2.7.0，beta.3 发布在独立 `beta` 分支并标记 Pre-release，`v2.7.0` 保持 Latest；`v2.8.0-beta.1` / `beta.2` 的历史 tag 与提交未改动。
- **离屏自由窗口**：`floatNeedsWorkAreaFit` 检查 x/y/宽高的越界，`pollBounds` 会触发工作区适配，避免显示器断开或工作区变化后窗口留在屏幕外。
- **长翻译 / 罗马音**：`subsCompact` 阈值对齐 squeezed（<480px 上半区）；紧凑布局下副歌词单行省略，防止长副歌词触发三行小歌词自动隐藏。
- **虚拟歌词对唱行**：`computeVirtualLyricTarget` 在虚拟化歌词中同样解析隐藏角色行，按相邻可见行高度居中。
- **可见性动画竞态**：`canRunWindowWorkAreaFit` 在 `snapAnimating` 等状态存在时拒绝并发的可见性适配。
- **拖拽清理**：插件窗口 cleanup 调用 `endWindowDrag()` 并清理 `transitionPreview`。
- **截图**：重拍当前 beta.3 的独立窗口 `detached-window.png`、贴边侧栏 `detached-sidebar.png` 与窄条 `detached-rail.png`。
- **文档与元数据**：README 平台表述改为“仅 Windows 实机验证”；manifest/package 描述缩短；manifest 与 `echo-plugins.json` 标签对齐 GitHub Topics。历史 `v2.8.0-beta.2` Release 的 ZIP 附件只替换其中旧 README，不改 tag、不移动 tag 引用。

## 验证

- `node src/build.mjs --check`：2 个产物一致，82 个共享导出。
- `node --test tests/sidebar-ui.test.mjs tests/build.test.mjs tests/window-geometry.test.mjs`：86/86 通过。
- `node --test v250-test/release-common.test.mjs`：1/1 通过。
- 实机：主窗口 800px 高度三行小歌词显示；独立窗口/贴边/窄条截图已更新；离屏测试窗口被拉回工作区；紧凑副歌词 `-webkit-line-clamp: 1` 生效。
- 远端：`main` 恢复 v2.7.0（非 force 新提交），`beta` 分支与 `v2.8.0-beta.3` tag 指向本版提交；`v2.8.0-beta.3` 为 Pre-release，`v2.7.0` 仍为 Latest。`v2.8.0-beta.2` 附件 README 已更新，tag 仍指向原提交。
