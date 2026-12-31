# 右侧播放栏（echo-right-sidebar）

为 EchoMusic 打造的右侧常驻播放栏：播放信息、三行歌词、完整歌词与队列集中在一个侧栏里，也可以分离成可贴边的独立窗口。

[![Latest Release](https://img.shields.io/github/v/release/verssf/echo-right-sidebar?label=release&sort=semver)](https://github.com/verssf/echo-right-sidebar/releases/latest)
[![License](https://img.shields.io/github/license/verssf/echo-right-sidebar)](./LICENSE)
![EchoMusic](https://img.shields.io/badge/EchoMusic-%3E%3D2.3.0-2ea043)

> 当前正式版：**v2.7.0**（Latest） · 当前测试版：**v2.8.0-beta.3**（Pre-release）  
> [下载正式版](https://github.com/verssf/echo-right-sidebar/releases/latest) · [查看 beta.3 说明](https://github.com/verssf/echo-right-sidebar/releases/tag/v2.8.0-beta.3) · [更新日志](./CHANGELOG.md)

## 界面预览

| 主侧栏 | 独立窗口 |
| --- | --- |
| <img src="docs/screenshots/sidebar-queue.png" width="280" alt="主侧栏与播放队列"> | <img src="docs/screenshots/detached-window.png" width="280" alt="独立窗口"> |

| 完整歌词面板 | 对唱歌词分列 |
| --- | --- |
| <img src="docs/screenshots/lyrics-panel.png" width="280" alt="完整歌词面板"> | <img src="docs/screenshots/duet-lyrics.png" width="280" alt="对唱歌词左右分列"> |

<sub>截图来自 Windows + EchoMusic 实机；折叠窄条、贴边侧栏等更多截图见 `docs/screenshots/`。</sub>

## 核心功能

- **正在播放与歌词**：旋转封面、进度与播放控制、三行小歌词、翻译 / 罗马音、完整歌词面板、对唱歌词左右分列；支持每首歌独立歌词偏移、长歌词虚拟化、滚轮浏览 3 秒回位。
- **播放队列**：队列搜索、右键菜单（下一首播放 / 移除 / 歌曲详情 / 复制）、悬停详情、播放列表切换、切歌自动跟随；超过 240 首自动虚拟化。
- **独立窗口**：左右贴边后成为满工作区高度的侧边栏，支持四边过渡动画、拖离 1:1 跟手、快速再抓、收窄为 48px 窄条、停靠回主侧栏与迷你模式。
- **外观与设置**：跟随 EchoMusic 主题，支持强调色、背景透明度、歌词字体 / 字重 / 对齐 / 字号 / 行高、窗口圆角与透明度；设置即时生效并自动保存。

## 安装

### 1. Release ZIP（推荐）

1. 打开 [最新正式版 Release](https://github.com/verssf/echo-right-sidebar/releases/latest)，下载 `echo-right-sidebar-2.7.0.zip`。想体验测试版请前往 [v2.8.0-beta.3 Pre-release](https://github.com/verssf/echo-right-sidebar/releases/tag/v2.8.0-beta.3) 下载对应 ZIP（测试版功能以该版本说明为准）。
2. 在 EchoMusic 打开「设置 → 插件 → 管理面板」，选择本地安装 / 导入插件并选中 ZIP。
3. 启用「右侧播放栏」；若没有出现，重启一次 EchoMusic。覆盖安装保留原有设置。

### 2. 在线插件源

在 EchoMusic 的插件源中添加：

```text
https://github.com/verssf/echo-right-sidebar
```

刷新在线插件列表后找到「右侧播放栏」并安装、启用。官方源读取仓库 `main` 的正式版；beta 发布在独立 `beta` 分支并标记 Pre-release，不更新 `main`，因此不会作为普通用户的稳定更新进入官方源。

### 3. 手动复制（可选）

将插件文件夹放到 `%APPDATA%\echo-music\plugins\echo-right-sidebar\`（`manifest.json` 位于该目录根部），重启 EchoMusic 后启用。

## 兼容性

- EchoMusic **>= 2.3.0**（`manifest.json` 的 `requires.echoMusicVersion`）。
- 独立窗口需要宿主提供 `contributes.windows` / `ctx.windows` 支持；已在 Windows + EchoMusic 2.3.4-beta.5 / beta.6 实机验证。
- 主侧栏代码不依赖 Windows 专属 API；目前仅 Windows 实机验证，macOS / Linux 及其他宿主版本待验证；独立窗口行为以对应宿主版本为准。

## 开发

```powershell
node src/build.mjs                  # 生成根目录 index.js / window.js
node src/build.mjs --check          # 校验共享导出与构建产物一致
node --test tests/sidebar-ui.test.mjs tests/build.test.mjs tests/window-geometry.test.mjs
```

- 只修改 `src/`，根目录入口由构建脚本内联生成，不要直接改。
- 版本按整版递增：`2.7.0 → 2.8.0 → 2.9.0 → 2.10.0`，不再发小补丁；测试版使用对应整版的 `-beta.N`，每个 beta 目录各自保留。
- 详细结构、窗口状态机、测试脚本和发布流程见 [开发与结构说明](./docs/DEVELOPMENT.md)。

## 文档

- [使用与设置说明](./docs/USAGE.md)：设置项、操作方式、常见问题
- [开发与结构说明](./docs/DEVELOPMENT.md)：源码结构、构建、测试与发布
- [更新日志](./CHANGELOG.md)：各版本改动与实机验证记录
- [Releases](https://github.com/verssf/echo-right-sidebar/releases)：正式版与 Pre-release
- [问题反馈](https://github.com/verssf/echo-right-sidebar/issues)

## 许可证

[MIT License](./LICENSE) · Copyright (c) 2026 verssf
