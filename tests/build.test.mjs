import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (name) => fs.readFileSync(path.join(root, name), "utf8");

test("版本号：package.json 与 manifest.json 一致，且为三段式语义版本", () => {
  const pkg = JSON.parse(read("package.json"));
  const manifest = JSON.parse(read("manifest.json"));
  assert.match(pkg.version, /^\d+\.\d+\.\d+(-beta\.\d+)?$/);
  assert.equal(manifest.version, pkg.version);
  assert.equal(manifest.id, "echo-right-sidebar");
  assert.equal(manifest.main, "index.js");
  assert.equal(manifest.style, "style.css");
  assert.ok(Array.isArray(manifest.contributes?.windows));
  assert.equal(manifest.contributes.windows[0].main, "window.js");
});

test("构建产物：存在、带生成说明、没有残留的顶层 import", () => {
  for (const name of ["index.js", "window.js"]) {
    const code = read(name);
    assert.match(code, /^\/\* 本文件由 src\/build\.mjs 自动生成/);
    assert.doesNotMatch(code, /^\s*import\s/m, `${name} 不应包含顶层 import`);
    assert.doesNotMatch(code, /from\s*["']\.\/sidebar-ui\.js["']/, `${name} 不应残留共享模块路径`);
    assert.ok(code.length > 10000);
  }
});

test("两个入口都内联了 v2.5.0 与 v2.5.1 共享能力", () => {
  for (const name of ["index.js", "window.js"]) {
    const code = read(name);
    assert.match(code, /function queueBridgeSignature/);
    assert.match(code, /function normalizeLyricOffset/);
    assert.match(code, /const LyricsWindow = defineComponent/);
    assert.match(code, /ers-lyrics-offset-btn/);
    assert.match(code, /ers-queue-switching/);
    assert.match(code, /stripArtistPrefix/);
  }
});

test("共享源码：存在 v2.5.0 新导出且没有重复导出名", () => {
  const source = read("src/sidebar-ui.js");
  const names = [];
  const pattern = /^export\s+(?:const|let|var|function|class)\s+([A-Za-z_$][\w$]*)/gm;
  let match;
  while ((match = pattern.exec(source)) !== null) names.push(match[1]);
  assert.equal(new Set(names).size, names.length, "共享源码不应有重复导出名");
  for (const expected of [
    "queueBridgeSignature",
    "normalizeLyricOffset",
    "normalizeLyricOffsets",
    "getLyricOffset",
    "lyricFontStack",
    "estimateLyricRowHeight",
    "computeLyricVirtualWindow",
    "lyricLinesSignature",
    "stripArtistPrefix",
    "songTitle",
  ]) {
    assert.ok(names.includes(expected), `缺少导出 ${expected}`);
  }
});

test("共享源码：v2.6.3 窗口几何纯函数导出齐全，并内联进两个入口", () => {
  const source = read("src/sidebar-ui.js");
  const names = [];
  const pattern = /^export\s+(?:const|let|var|function|class)\s+([A-Za-z_$][\w$]*)/gm;
  let match;
  while ((match = pattern.exec(source)) !== null) names.push(match[1]);
  for (const expected of [
    "FLOAT_SNAP_THRESHOLD",
    "roundTo4",
    "hasHorizontalEdge",
    "snappedFloatTarget",
    "computeFloatSnap",
    "clampFloatToArea",
    "floatRestoreWidth",
    "persistFloatBounds",
    "planFloatSettle",
    "applyFloatSettleActual",
    "floatNeedsSnapLayout",
    "clampFloatWindowToArea",
  ]) {
    assert.ok(names.includes(expected), `缺少导出 ${expected}`);
  }
  for (const name of ["index.js", "window.js"]) {
    const code = read(name);
    assert.match(
      code,
      /const planFloatSettle = \(\{ bounds, area, previousEdge, restoreBounds, previous \}\) =>/,
      `${name} 缺少内联的 planFloatSettle`,
    );
    assert.match(code, /const clampFloatWindowToArea = \(/, `${name} 缺少内联的 clampFloatWindowToArea`);
  }
});

test("v2.6.4：独立窗口收窄条缓动与快捷操作行停靠按钮已内联进产物", () => {
  const win = read("window.js");
  assert.match(win, /const runCollapseTransition = async/, "window.js 缺少收窄条缓动包装");
  assert.match(win, /windowAnimating\.value && "is-window-animating"/, "window.js 缺少动画期间的外壳类");
  assert.match(win, /windowDockPending: dockPending/, "window.js 未把停靠状态传给共享 UI");
  assert.match(win, /dockWindow: \(\) => dock\(\)/, "window.js 未把停靠动作传给共享 UI");
  for (const name of ["index.js", "window.js"]) {
    const code = read(name);
    assert.ok(code.includes("ers-action-dock"), `${name} 缺少快捷操作行停靠按钮`);
    assert.ok(
      code.includes('title: windowDockPendingRef?.value ? "正在停靠…" : "停靠回主界面右侧"'),
      `${name} 缺少停靠按钮的 busy / 标题逻辑`,
    );
  }
  assert.match(read("style.css"), /\.ers-window-frame\.is-window-animating \.ers-window-chrome/, "style.css 缺少动画期间的 chrome 隐藏规则");
  assert.match(read("style.css"), /\.is-collapsed-window\.is-window-animating\.is-snapped-right \.ers-rail/, "style.css 缺少动画期间的 rail 固定边规则");
});

test("v2.6.5：独立窗口右上角停靠按钮只在迷你模式渲染，窄条按钮默认贴右上角", () => {
  const src = read("src/window.js");
  assert.match(src, /settings\.floatMini\s*\n\s*\?\s*h\(/, "右上角停靠按钮应由 settings.floatMini 控制");
  assert.match(src, /settings\.floatMini && "is-window-mini"/, "窗口外壳缺少 is-window-mini class");
  const css = read("style.css");
  assert.match(css, /\.ers-window-dock\.ers-window-collapse \{\s*right: 6px;/, "收为窄条按钮应贴右上角（right: 6px）");
  assert.match(css, /\.ers-window-frame\.is-window-mini \.ers-window-dock\.ers-window-collapse \{\s*right: 38px;/, "迷你模式下收为窄条按钮应让到停靠按钮左侧");
  const win = read("window.js");
  assert.equal((win.match(/"data-ers-action": "dock"/g) || []).length, 2, "window.js 里应只有两处 dock 按钮定义：快捷操作行（共享 UI）+ 迷你模式右上角");
});

test("v2.6.6：贴边时外框内边距全部为 0（上下完整贴满）", () => {
  const css = read("style.css");
  assert.match(
    css,
    /\.ers-window-frame\.is-snapped-left,\s*\n\.ers-window-frame\.is-snapped-right \{\s*\n\s*padding: 0;/,
    "贴边时外框 padding 应全部为 0",
  );
  assert.doesNotMatch(css, /\.ers-window-frame\.is-snapped-left \{\s*padding-left: 0;/, "不应再只收贴边侧 padding");
  assert.doesNotMatch(css, /\.ers-window-frame\.is-snapped-right \{\s*padding-right: 0;/, "不应再只收贴边侧 padding");
});

test("v2.6.7-beta.1：窗口拖动由插件接管（实时吸附 / 拖离），贴边宽度取设置里的侧栏宽度", () => {
  const src = read("src/window.js");
  assert.match(src, /let winDrag = null;/);
  assert.match(src, /function beginWindowDrag\(/);
  assert.match(src, /if \(kind === 1 && beginWindowDrag\(event\)\) event\.stopPropagation\(\);/);
  assert.match(src, /const snapWidthValue = \(\) =>/, "缺少 snapWidthValue");
  assert.match(src, /if \(hasHorizontalEdge\(edge\)\) target = snappedFloatTarget\(edge, snapWidthValue\(\), area\);/, "settle 里应按 snapWidthValue 覆盖贴边宽度");
  const css = read("style.css");
  assert.match(css, /\.ers-window-frame\.is-snapped-left \.ers-window-resize-grip,\s*\n\.ers-window-frame\.is-snapped-right \.ers-window-resize-grip \{/, "贴边时应隐藏缩放手柄");
  const win = read("window.js");
  assert.match(win, /function onWindowDragMove\(event\)/, "构建产物缺少拖动 pointermove 处理");
  assert.match(win, /snapWidthValue/, "构建产物缺少贴边宽度取设置值的逻辑");
});

test("v2.6.7-beta.2：吸附 / 拖离 / 换边播 260ms 过渡（x、y、宽、高同时插值）", () => {
  const src = read("src/window.js");
  assert.match(src, /const runDragTransition = async \(to, edge\) =>/);
  assert.match(src, /await animateWindowBounds\(from, to, 260, token, live\)/);
  assert.match(src, /void runDragTransition\(target, wantEdge\)/);
  assert.match(src, /for \(let i = 0; i < 44 && snapAnimating; i \+= 1\)/, "finishWindowDrag 应等待过渡收尾");
  const win = read("window.js");
  assert.match(win, /const runDragTransition = async/, "构建产物缺少拖动过渡动画");
});

test("v2.6.7-beta.3：过渡动画改 rAF + 不阻塞 move，拖离时目标实时跟指针", () => {
  const src = read("src/window.js");
  assert.match(src, /requestAnimationFrame\(frame\)/);
  assert.match(src, /void ctx\.window\?\.move\?\.\(\{ x, y, width, height \}\);/);
  assert.match(src, /winDrag\.liveTarget = \{ x: cx, y: cy \};/);
  assert.match(src, /animateWindowBounds\(from, to, 260, token, live\)/);
  assert.match(src, /setTimeout\(finish, duration \+ 120\)/, "应有 rAF 兜底收尾定时器");
  const win = read("window.js");
  assert.match(win, /snapAnimRaf/, "构建产物缺少 rAF 动画循环");
});

test("v2.6.7-beta.4：带翻译/罗马音且分栏偏紧时压缩封面与间距，50/50 布局下三行小歌词不再被自动隐藏", () => {
  const src = read("src/sidebar-ui.js");
  assert.match(src, /subsCompact\.value \? 0\.21 : 0\.25/);
  const css = read("style.css");
  assert.match(css, /\.ers-root\.ers-subs-compact\.is-now-squeezed \.ers-strip-wrap \{\s*\n\s*--ers-strip-gap: 3px;/, "ers-subs-compact 下 strip gap 应为 3px");
  const index = read("index.js");
  assert.match(index, /subsCompact\.value \? 0\.21 : 0\.25/, "构建产物缺少封面压缩系数");
});

test("v2.6.7-beta.5：独立窗口 panelView 不被旧桥回声翻回；拖离按贴边侧边缘锚定跟手", () => {
  const src = read("src/window.js");
  assert.match(src, /let localPanelView = "";/);
  assert.match(src, /LOCAL_PANEL_HOLD_MS = 1500/);
  assert.match(src, /merged\.panelView = localPanelView;/, "applyRemotePrefs 应保留本地 panelView");
  assert.match(src, /winDrag\.leaveFrom = leaveFrom;/);
  assert.match(src, /x = liveAnchor === "right" \? Math\.round\(tx \+ to\.width - width\) : Math\.round\(tx\);/, "右贴边应按右缘锚定");
  const win = read("window.js");
  assert.match(win, /localPanelView/, "构建产物缺少 panelView 本地持有逻辑");
});

test("v2.6.7-beta.6：关闭显示歌词时隐藏完整歌词面板回队列；滚轮浏览 3 秒后回到当前句", () => {
  const src = read("src/sidebar-ui.js");
  assert.match(src, /const stopLyricsVisibleWatch = watch\(/, "缺少 lyricsVisible 监听（关闭显示歌词时收起歌词面板）");
  assert.match(src, /if \(!visible && viewState\.panel === "lyrics"\)|if \(viewState\.panel === "lyrics"\) setPanel\("queue"\);/, "关闭显示歌词时应回到队列");
  assert.match(src, /if \(next === "lyrics" && !settings\.lyricsVisible\) return;/, "关闭显示歌词时不应再展开歌词面板");
  assert.match(src, /browsing\.value = false;\r?\n\s*\}, 3000\);/, "滚轮浏览后的回位定时器应为 3000ms");
  const index = read("index.js");
  assert.match(index, /stopLyricsVisibleWatch/, "构建产物 index.js 缺少关闭显示歌词回队列逻辑");
  assert.match(index, /\}, 3000\);/, "构建产物 index.js 的回位定时器应为 3000ms");
  const win = read("window.js");
  assert.match(win, /stopLyricsVisibleWatch/, "构建产物 window.js 缺少关闭显示歌词回队列逻辑");
});

test("v2.6.7-beta.7：回位不再依赖原生 smooth 与窗口焦点；内部滚动不重置 3 秒计时", () => {
  const src = read("src/sidebar-ui.js");
  assert.doesNotMatch(src, /document\.hasFocus\(\)/, "回位动画不应再受窗口焦点影响");
  assert.match(src, /let wheelWriteUntil = 0;/, "缺少内部滚动时间窗");
  assert.match(src, /let followAnim = false;/, "缺少回位缓动标记");
  assert.match(src, /wheelWriteUntil = Date\.now\(\) \+ 160;/, "滚轮 / 回位写 scrollTop 时应打开内部滚动窗口");
  assert.match(src, /if \(smooth && canAnimate && Math\.abs\(targetTop - el\.scrollTop\) > 1\)/, "回位应走 rAF 缓动");
  assert.match(src, /startWheelAnimation\(\);\r?\n\s*return;/, "回位平滑分支应启动 rAF 缓动并返回");
  assert.match(src, /if \(now < programmaticUntil \|\| now < wheelWriteUntil\) return;/, "内部 scroll 不应触发 markBrowsing");
  assert.match(src, /if \(followAnim\) return;/, "回位缓动期间应忽略自身 scroll");
  assert.match(src, /if \(followAnim\) stopWheelAnimation\(\);/, "用户滚轮应打断回位缓动");
  const index = read("index.js");
  assert.match(index, /wheelWriteUntil/, "构建产物 index.js 缺少内部滚动判定");
  assert.match(index, /followAnim/, "构建产物 index.js 缺少回位缓动标记");
  const win = read("window.js");
  assert.match(win, /wheelWriteUntil/, "构建产物 window.js 缺少内部滚动判定");
});

test("v2.8.0-beta.1：拖拽松手、对唱滚动、贴边宽度、面板同步与轮询保护", () => {
  const winSrc = read("src/window.js");
  assert.match(winSrc, /const finishWindowDrag = async \(session = null\) =>/, "finishWindowDrag 应接收已结束的拖拽会话");
  assert.match(winSrc, /finishWindowDrag\(finishedSession\)/, "pointerup 应把会话传给 finishWindowDrag");
  assert.match(winSrc, /const dragSession = winDrag;/, "runDragTransition 应持有本会话引用");
  assert.match(winSrc, /dragSession && dragSession\.liveTarget/, "松手后过渡仍应读取本会话 liveTarget");
  assert.match(winSrc, /token: \+\+dragSessionSeq/, "每次拖拽应有独立代次");
  assert.match(winSrc, /if \(dragSessionSeq === token\) dragEdgeOwned = false;/, "旧会话不能清除新拖拽所有权");
  assert.match(winSrc, /const snapWidthValue = \(\) => snapWidthForSettings\(settings\.width\);/, "贴边宽度应直接取设置值");
  assert.match(winSrc, /Math\.sign\(targetWidth - actual\.width\)/, "125% DPI 下应按目标误差反向修正请求宽度");
  assert.doesNotMatch(winSrc, /next = \{ \.\.\.next, width: actual\.width, height: actual\.height \}/, "不能把取整后的实际宽度直接回写导致 270→271→272 漂移");
  assert.match(winSrc, /applyingRemotePrefs = true;/, "远程 prefs 应用应有同步标记");
  assert.match(winSrc, /flush: "sync"/, "panelView watcher 应同步执行以区分本地/远程");
  assert.match(winSrc, /pendingRemotePanelView/, "被暂压的远程 panelView 应保存并在持有期后核对");
  assert.match(winSrc, /remotePanelRecheckTimer/, "应有远程 panelView 重核定时器");
  assert.match(winSrc, /lyricLinesSignature\(lyricLines\)/, "歌词快照签名应覆盖翻译/罗马音内容");
  assert.match(winSrc, /let boundsBusy = false;/, "pollBounds 应有并发保护");
  assert.match(winSrc, /let snapshotBusy = false;/, "refreshSnapshot 应有并发保护");

  const uiSrc = read("src/sidebar-ui.js");
  assert.match(uiSrc, /export const resolveVisibleLyricIndex = /, "应有原始行号到可见行号的映射");
  assert.match(uiSrc, /data-ers-lyric-index="\$\{renderedIndex\}"/, "非虚拟歌词应按原始行号查找渲染节点");
  assert.doesNotMatch(uiSrc, /nodes\[targetIndex\]/, "不能再用 DOM 节点序号直接索引原始歌词行号");
  assert.match(uiSrc, /export const snapWidthForSettings = /, "应有设置宽度归一化函数");
  assert.match(uiSrc, /const rootWidth = ref\(0\);/, "根元素应记录宽度以触发重测");
  assert.match(uiSrc, /const scheduleCompactMeasure = /, "宽度变化重测应防抖");

  const indexBuilt = read("index.js");
  assert.match(indexBuilt, /resolveVisibleLyricIndex/, "构建产物 index.js 缺少对唱滚动映射");
  assert.match(indexBuilt, /snapWidthForSettings/, "构建产物 index.js 缺少设置宽度函数");
  assert.match(indexBuilt, /rootWidth/, "构建产物 index.js 缺少宽度变化重测");
  const winBuilt = read("window.js");
  assert.match(winBuilt, /dragSessionSeq/, "构建产物 window.js 缺少拖拽代次");
  assert.match(winBuilt, /remotePanelRecheckTimer/, "构建产物 window.js 缺少面板同步重核");
  assert.match(winBuilt, /boundsBusy/, "构建产物 window.js 缺少 bounds 并发保护");
  assert.match(winBuilt, /snapshotBusy/, "构建产物 window.js 缺少快照并发保护");
});

test("v2.8.0-beta.2：800px 高度无翻译时三行小歌词不再被自动隐藏", () => {
  const ui = read("src/sidebar-ui.js");
  assert.match(ui, /export const shouldAutoHideSmallLyrics = /, "缺少三行小歌词自动隐藏判定");
  assert.match(ui, /shouldAutoHideSmallLyrics\(\s*\r?\n\s*baseNowHeight\.value,/, "RightSidebar 应使用共享自动隐藏判定");
  const css = read("style.css");
  assert.match(css, /\.ers-root\.is-now-squeezed:not\(\.ers-subs-compact\) \.ers-now \{\s*\r?\n\s*padding-top: 10px;/, "squeezed 且无翻译时应把顶部间距收到 10px");
  const indexBuilt = read("index.js");
  assert.match(indexBuilt, /shouldAutoHideSmallLyrics/, "构建产物 index.js 缺少三行小歌词自动隐藏判定");
});

