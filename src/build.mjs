/**
 * EchoMusic 插件的入口 JS 是宿主读成字符串后用 Blob URL import 的，
 * 相对路径 import 在 blob: 里无法解析（Invalid relative url or base scheme）。
 * 因此这里把共享的 src/sidebar-ui.js 内联进两个入口，生成根目录的 index.js / window.js。
 *
 * 用法：node src/build.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");

const coreSource = fs.readFileSync(path.join(here, "sidebar-ui.js"), "utf8");
// 共享模块的 export 关键字去掉，变成同作用域的普通声明
const coreBody = coreSource.replace(/^export\s+(?=(const|let|var|function|class)\b)/gm, "");

for (const name of ["index", "window"]) {
  let entry = fs.readFileSync(path.join(here, `${name}.js`), "utf8");
  entry = entry.replace(
    /^import\s*\{[\s\S]*?\}\s*from\s*["']\.\/sidebar-ui\.js["'];?\s*\r?\n/m,
    "",
  );
  if (/^\s*import\s/m.test(entry)) {
    throw new Error(`${name}.js 中还残留 import，Blob URL 里无法解析相对路径`);
  }
  const banner = `/* 本文件由 src/build.mjs 自动生成：src/sidebar-ui.js（共享 UI）+ src/${name}.js（入口）。直接改 src 下的文件后重新 build。 */\n`;
  fs.writeFileSync(path.join(root, `${name}.js`), banner + coreBody + "\n" + entry, "utf8");
  console.log(`built ${name}.js (${(banner.length + coreBody.length + 1 + entry.length) / 1024 | 0} KB)`);
}
