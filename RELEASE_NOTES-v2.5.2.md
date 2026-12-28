# 右侧播放栏 v2.5.2

EchoMusic 插件 `echo-right-sidebar` 的默认外观与歌词面板布局修正版本。版本号 **2.5.2**，兼容 EchoMusic **>= 2.3.0**。本版包含 v2.5.1 / v2.5.0 的全部功能。

## 本版更新

### 默认外观调整

- **默认音乐信息区高度 50%**：`DEFAULT_SETTINGS.splitRatio` 由 `0.6` 改为 `0.5`。
- **默认歌词面板不透明度 0%**：`DEFAULT_SETTINGS.lyricsPanelOpacity` 由 `100` 改为 `0`（完全透明）。
- 仅影响新用户默认值与“恢复默认设置”；已保存的 `prefs.splitRatio` / `prefs.lyricsPanelOpacity` 不强制覆盖，原有设置保留。设置面板中的不透明度说明和恢复默认按钮提示已同步更新。

### 歌词面板上移

- 歌词偏移工具条改为**绝对定位悬浮层**，不再占用 52px 的布局高度；歌词面板标题行底部与歌词视口顶部间距变为 **0px**，歌词整体向上移动。
- 工具条默认 `opacity: 0` 且 `pointer-events: none`，不拦截歌词点击；光标进入面板顶部区域（标题行或工具条附近，约 72px 区域）时显示，移出后隐藏；键盘聚焦工具条按钮时显示、失焦后隐藏。
- 显示时工具条使用半透明浮层背景、边框与阴影，不改变布局高度，也不影响歌词自动居中、滚动、点击跳句、键盘选词、虚拟滚动与歌词偏移算法。
- `prefers-reduced-motion` 下关闭工具条过渡动画。

## 验证

- `node src/build.mjs --check`：2 个入口产物一致，59 个共享导出校验通过。
- `node --check index.js` / `node --check window.js`：通过。
- 纯函数与构建测试：**23 项全部通过**；新增默认值测试确认 `normalizePrefs(null)` 返回 `splitRatio = 0.5`、`lyricsPanelOpacity = 0`，已保存的自定义值不被覆盖。
- 实机环境：**Windows + EchoMusic 2.3.4-beta.5**；插件列表确认版本 `2.5.2`、主侧栏挂载正常。
- 布局实测：工具条 `position: absolute`、高度 63px、`top: 42px`；标题行底部与歌词视口顶部间距 `0px`（v2.5.1 中工具条在流内占 52px）。
- 交互实测：隐藏时 `opacity: 0` / `pointer-events: none`，工具条中心位置点中的是歌词翻译文本；鼠标移入视口顶部区域后 `opacity: 1` / `pointer-events: auto`，点中位置为偏移按钮；移出顶部区域恢复隐藏；键盘聚焦按钮显示、失焦隐藏。重挂载歌词面板后当前高亮句正常居中。
- README 四张截图用 v2.5.2 实机重拍（歌词面板截图为顶部悬停显示浮动工具条的状态）。

## 安装

1. 下载本 Release 的 `echo-right-sidebar-2.5.2.zip`。
2. 打开 EchoMusic「设置 → 插件 → 管理面板」，选择从本地安装 / 导入插件，选中该 ZIP。
3. 启用「右侧播放栏」。若已安装旧版，可直接覆盖安装，原有设置保留。

也可以使用在线插件源（官方源已收录）：

```
https://github.com/verssf/echo-right-sidebar
```

## 许可证

[MIT License](https://github.com/verssf/echo-right-sidebar/blob/main/LICENSE)
