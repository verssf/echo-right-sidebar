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
  assert.match(pkg.version, /^\d+\.\d+\.\d+$/);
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
