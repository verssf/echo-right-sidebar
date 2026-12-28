/**
 * EchoMusic 插件的入口 JS 是宿主读成字符串后用 Blob URL import 的，
 * 相对路径 import 在 blob: 里无法解析（Invalid relative url or base scheme）。
 * 因此这里把共享的 src/sidebar-ui.js 内联进两个入口，生成根目录的 index.js / window.js。
 *
 * 用法：
 *   node src/build.mjs          重新生成 index.js / window.js
 *   node src/build.mjs --check  不写盘，只校验现有产物是否与 src 完全一致
 *
 * 构建前会校验：
 *   - sidebar-ui.js 只使用可内联的 export 语法，且没有重复导出名
 *   - 入口只从 ./sidebar-ui.js 导入，且导入的每个名字确实被共享模块导出
 *   - 生成产物没有残留的顶层 import
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const checkOnly = process.argv.includes("--check");
const entryNames = ["index", "window"];
const exportPattern = /^export\s+(const|let|var|function|class)\s+([A-Za-z_$][\w$]*)/gm;
const sharedImportPattern =
  /^import\s*\{([\s\S]*?)\}\s*from\s*["']\.\/sidebar-ui\.js["'];?\s*\r?\n/m;

function parseSharedExports(source) {
  const names = [];
  exportPattern.lastIndex = 0;
  let match;
  while ((match = exportPattern.exec(source)) !== null) names.push(match[2]);
  if (!names.length) throw new Error("src/sidebar-ui.js 没有找到可内联的导出");

  const seen = new Set();
  const duplicates = [];
  for (const name of names) {
    if (seen.has(name) && !duplicates.includes(name)) duplicates.push(name);
    seen.add(name);
  }
  if (duplicates.length) {
    throw new Error(`src/sidebar-ui.js 存在重复导出：${duplicates.join(", ")}`);
  }
  return names;
}

function readShared() {
  const source = fs.readFileSync(path.join(here, "sidebar-ui.js"), "utf8");
  const exportNames = parseSharedExports(source);
  // 共享模块的 export 关键字去掉，变成同作用域的普通声明
  const body = source.replace(/^export\s+(?=(const|let|var|function|class)\b)/gm, "");
  if (/^\s*export\s/m.test(body)) {
    throw new Error("src/sidebar-ui.js 存在无法内联的导出语法（仅支持 export const/let/var/function/class）");
  }
  return { source, body, exportNames, exportSet: new Set(exportNames) };
}

function validateEntry(name, entry, shared) {
  const match = entry.match(sharedImportPattern);
  if (!match) {
    throw new Error(`src/${name}.js 缺少 from "./sidebar-ui.js" 的导入语句`);
  }
  const specs = match[1]
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  const imported = [];
  for (const spec of specs) {
    if (/\s+as\s+/.test(spec)) {
      throw new Error(`src/${name}.js 的共享导入不支持 as 别名：${spec}`);
    }
    const local = spec.trim();
    if (!local) continue;
    if (!shared.exportSet.has(local)) {
      throw new Error(`src/${name}.js 导入了 src/sidebar-ui.js 未导出的名称：${local}`);
    }
    if (imported.includes(local)) {
      throw new Error(`src/${name}.js 重复导入了：${local}`);
    }
    imported.push(local);
  }
  if (!imported.length) throw new Error(`src/${name}.js 的共享导入为空`);

  const stripped = entry.replace(sharedImportPattern, "");
  if (/^\s*import\s/m.test(stripped)) {
    throw new Error(`src/${name}.js 中还残留 import，Blob URL 里无法解析相对路径`);
  }
  if (/\bfrom\s*["']\.\/sidebar-ui\.js["']/.test(stripped)) {
    throw new Error(`src/${name}.js 中还残留指向 ./sidebar-ui.js 的导入`);
  }
  return { stripped, imported };
}

function buildOutputs() {
  const shared = readShared();
  const outputs = [];
  for (const name of entryNames) {
    const entry = fs.readFileSync(path.join(here, `${name}.js`), "utf8");
    const { stripped } = validateEntry(name, entry, shared);
    const banner = `/* 本文件由 src/build.mjs 自动生成：src/sidebar-ui.js（共享 UI）+ src/${name}.js（入口）。直接改 src 下的文件后重新 build。 */\n`;
    const content = banner + shared.body + "\n" + stripped;
    outputs.push({ name, file: path.join(root, `${name}.js`), content });
  }
  return { shared, outputs };
}

function main() {
  const { shared, outputs } = buildOutputs();
  let mismatches = 0;
  for (const output of outputs) {
    let current = "";
    try {
      current = fs.readFileSync(output.file, "utf8");
    } catch {
      current = "";
    }
    const same = current === output.content;
    const size = Math.floor(Buffer.byteLength(output.content, "utf8") / 1024);
    if (checkOnly) {
      if (same) {
        console.log(`ok ${output.name}.js matches src (${size} KB)`);
      } else {
        console.error(`MISMATCH ${output.name}.js：构建产物与 src 不一致，请运行 node src/build.mjs`);
        mismatches += 1;
      }
    } else if (same) {
      console.log(`up-to-date ${output.name}.js (${size} KB)`);
    } else {
      fs.writeFileSync(output.file, output.content, "utf8");
      console.log(`built ${output.name}.js (${size} KB)`);
    }
  }
  if (checkOnly) {
    if (mismatches > 0) {
      process.exitCode = 1;
      return;
    }
    console.log(`check ok：${outputs.length} 个产物一致，${shared.exportNames.length} 个共享导出已校验`);
  }
}

main();
