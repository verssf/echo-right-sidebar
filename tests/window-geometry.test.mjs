import test from "node:test";
import assert from "node:assert/strict";
import {
  FLOAT_SNAP_THRESHOLD,
  FLOAT_MIN_WIDTH,
  roundTo4,
  hasHorizontalEdge,
  snappedFloatTarget,
  computeFloatSnap,
  clampFloatToArea,
  floatRestoreWidth,
  snapWidthForSettings,
  persistFloatBounds,
  planFloatSettle,
  applyFloatSettleActual,
  floatNeedsSnapLayout,
  clampFloatWindowToArea,
  floatNeedsWorkAreaFit,
} from "../src/sidebar-ui.js";

// 主屏：1920x1040，左上角 (0,0)
const AREA = { left: 0, top: 0, width: 1920, height: 1040 };
// 第二块屏：原点不为 0，保证几何计算不假设 area.left/top 为 0
const AREA2 = { left: 100, top: 50, width: 1000, height: 800 };

test("roundTo4：对齐到 4 的倍数且最小为 4", () => {
  assert.equal(roundTo4(0), 4);
  assert.equal(roundTo4(1), 4);
  assert.equal(roundTo4(3), 4);
  assert.equal(roundTo4(5), 4);
  assert.equal(roundTo4(6), 8);
  assert.equal(roundTo4(47.6), 48);
  assert.equal(roundTo4(303), 304);
  assert.equal(roundTo4(310), 312);
  assert.equal(roundTo4(730), 732);
  assert.equal(roundTo4(-10), 4);
  assert.equal(roundTo4(undefined), 4);
  assert.equal(roundTo4("abc"), 4);
});

test("贴边宽度：严格保持设置值，不主动按 4px 取整", () => {
  for (const width of [260, 262, 266, 270, 272, 440]) {
    assert.equal(snapWidthForSettings(width), width);
  }
  assert.equal(snapWidthForSettings(220), 260);
  assert.equal(snapWidthForSettings(500), 440);
  assert.equal(snapWidthForSettings(undefined), 260);
});

test("floatNeedsWorkAreaFit：自由窗口飘出工作区时也应触发适配", () => {
  const area = { left: 100, top: 50, width: 1000, height: 800 };
  const inside = { x: 100, y: 50, width: 304, height: 760 };
  assert.equal(floatNeedsWorkAreaFit(inside, area), false);
  assert.equal(floatNeedsWorkAreaFit({ ...inside, x: -200 }, area), true);
  assert.equal(floatNeedsWorkAreaFit({ ...inside, x: 1000 }, area), true);
  assert.equal(floatNeedsWorkAreaFit({ ...inside, y: -100 }, area), true);
  assert.equal(floatNeedsWorkAreaFit({ ...inside, y: 200 }, area), true);
  assert.equal(floatNeedsWorkAreaFit(inside, area, true), true);
});

test("hasHorizontalEdge：只认左右边缘", () => {
  assert.equal(hasHorizontalEdge("left"), true);
  assert.equal(hasHorizontalEdge("right"), true);
  assert.equal(hasHorizontalEdge(""), false);
  assert.equal(hasHorizontalEdge("top"), false);
  assert.equal(hasHorizontalEdge("bottom"), false);
  assert.equal(hasHorizontalEdge("left+bottom"), false);
  assert.equal(hasHorizontalEdge(undefined), false);
  assert.equal(hasHorizontalEdge(null), false);
});

test("computeFloatSnap：左边缘 26px 内吸附，超出不吸附", () => {
  assert.equal(FLOAT_SNAP_THRESHOLD, 26);
  const inside = computeFloatSnap({ x: 26, y: 100, width: 304, height: 760 }, AREA);
  assert.deepEqual(inside, { x: 0, y: 100, edge: "left" });
  const outer = computeFloatSnap({ x: 27, y: 100, width: 304, height: 760 }, AREA);
  assert.deepEqual(outer, { x: 27, y: 100, edge: "" });
  const zero = computeFloatSnap({ x: 0, y: 100, width: 304, height: 760 }, AREA);
  assert.deepEqual(zero, { x: 0, y: 100, edge: "left" });
});

test("computeFloatSnap：右边缘 26px 内吸附，超出不吸附", () => {
  // 1920 - 304 = 1616 是右贴边位置
  const inside = computeFloatSnap({ x: 1590, y: 100, width: 304, height: 760 }, AREA);
  assert.deepEqual(inside, { x: 1616, y: 100, edge: "right" });
  const outer = computeFloatSnap({ x: 1589, y: 100, width: 304, height: 760 }, AREA);
  assert.deepEqual(outer, { x: 1589, y: 100, edge: "" });
});

test("computeFloatSnap：上 / 下边缘不吸附，y 永不改写", () => {
  const top = computeFloatSnap({ x: 500, y: 0, width: 304, height: 760 }, AREA);
  assert.deepEqual(top, { x: 500, y: 0, edge: "" });
  const bottom = computeFloatSnap({ x: 500, y: 280, width: 304, height: 760 }, AREA);
  assert.deepEqual(bottom, { x: 500, y: 280, edge: "" });
});

test("computeFloatSnap：同时落入左右阈值时优先左边缘，自定义阈值生效", () => {
  const narrow = { left: 0, top: 0, width: 320, height: 800 };
  const both = computeFloatSnap({ x: 10, y: 100, width: 300, height: 600 }, narrow);
  assert.deepEqual(both, { x: 0, y: 100, edge: "left" });
  const custom = computeFloatSnap({ x: 30, y: 100, width: 304, height: 760 }, AREA, 40);
  assert.deepEqual(custom, { x: 0, y: 100, edge: "left" });
  const defaulted = computeFloatSnap({ x: 30, y: 100, width: 304, height: 760 }, AREA);
  assert.equal(defaulted.edge, "");
});

test("computeFloatSnap：工作区原点不为 0 时按 area.left 计算", () => {
  const left = computeFloatSnap({ x: 110, y: 200, width: 300, height: 600 }, AREA2);
  assert.deepEqual(left, { x: 100, y: 200, edge: "left" });
  const right = computeFloatSnap({ x: 780, y: 200, width: 300, height: 600 }, AREA2);
  assert.deepEqual(right, { x: 800, y: 200, edge: "right" });
});

test("snappedFloatTarget：贴边目标贴着边缘、y=工作区顶、高度占满工作区", () => {
  assert.deepEqual(snappedFloatTarget("left", 304, AREA), { x: 0, y: 0, width: 304, height: 1040 });
  assert.deepEqual(snappedFloatTarget("right", 304, AREA), { x: 1616, y: 0, width: 304, height: 1040 });
  assert.deepEqual(snappedFloatTarget("left", 48, AREA), { x: 0, y: 0, width: 48, height: 1040 });
  assert.deepEqual(snappedFloatTarget("right", 48, AREA), { x: 1872, y: 0, width: 48, height: 1040 });
  assert.deepEqual(snappedFloatTarget("left", 304, AREA2), { x: 100, y: 50, width: 304, height: 800 });
  assert.deepEqual(snappedFloatTarget("right", 304, AREA2), { x: 796, y: 50, width: 304, height: 800 });
});

test("clampFloatToArea：只夹位置，不改宽高", () => {
  const inside = { x: 100, y: 100, width: 304, height: 760 };
  assert.deepEqual(clampFloatToArea(inside, AREA), inside);

  assert.deepEqual(clampFloatToArea({ x: -50, y: -20, width: 304, height: 760 }, AREA), {
    x: 0,
    y: 0,
    width: 304,
    height: 760,
  });
  assert.deepEqual(clampFloatToArea({ x: 1900, y: 900, width: 304, height: 760 }, AREA), {
    x: 1616,
    y: 280,
    width: 304,
    height: 760,
  });
  // 比工作区还大的窗口：位置贴到工作区左上角，宽高保持原样
  assert.deepEqual(clampFloatToArea({ x: 100, y: 50, width: 1200, height: 900 }, AREA2), {
    x: 100,
    y: 50,
    width: 1200,
    height: 900,
  });
});

test("floatRestoreWidth：对齐 4 的倍数并夹在 260–600", () => {
  assert.equal(floatRestoreWidth({ width: 304 }), 304);
  assert.equal(floatRestoreWidth({ width: 303 }), 304);
  assert.equal(floatRestoreWidth({ width: 250 }), 260);
  assert.equal(floatRestoreWidth({ width: 48 }), 260);
  assert.equal(floatRestoreWidth({ width: 0 }), 260);
  assert.equal(floatRestoreWidth({ width: 700 }), 600);
  assert.equal(floatRestoreWidth({ width: 599 }), 600);
});

test("persistFloatBounds：未贴边时保存窗口当前位置与恢复宽高", () => {
  const persisted = persistFloatBounds({
    bounds: { x: 100, y: 120, width: 304, height: 760 },
    edge: "",
    restoreBounds: { x: 10, y: 20, width: 304, height: 760 },
    area: AREA,
  });
  assert.deepEqual(persisted, { x: 100, y: 120, width: 304, height: 760 });

  // 宽度对齐到 260–600、高度对齐到 480–1600
  assert.deepEqual(
    persistFloatBounds({
      bounds: { x: 100, y: 120, width: 304, height: 760 },
      edge: "",
      restoreBounds: { x: 10, y: 20, width: 251, height: 100 },
      area: AREA,
    }),
    { x: 100, y: 120, width: 260, height: 480 },
  );
  assert.deepEqual(
    persistFloatBounds({
      bounds: { x: 100, y: 120, width: 304, height: 760 },
      edge: "",
      restoreBounds: { x: 10, y: 20, width: 304, height: 1700 },
      area: AREA,
    }),
    { x: 100, y: 120, width: 304, height: 1600 },
  );
});

test("persistFloatBounds：贴边时贴边位置按工作区算，y / 宽度 / 高度仍是未贴边恢复值", () => {
  const left = persistFloatBounds({
    bounds: { x: 0, y: 0, width: 304, height: 1040 },
    edge: "left",
    restoreBounds: { x: 500, y: 119.6, width: 304, height: 760 },
    area: AREA,
  });
  // 不能把满高的 1040 或贴边前的 x=500 写回
  assert.deepEqual(left, { x: 0, y: 120, width: 304, height: 760 });

  const right = persistFloatBounds({
    bounds: { x: 1616, y: 0, width: 304, height: 1040 },
    edge: "right",
    restoreBounds: { x: 500, y: 120, width: 304, height: 760 },
    area: AREA,
  });
  assert.deepEqual(right, { x: 1616, y: 120, width: 304, height: 760 });

  const wider = persistFloatBounds({
    bounds: { x: 1520, y: 0, width: 400, height: 1040 },
    edge: "right",
    restoreBounds: { x: 500, y: 120, width: 400, height: 760 },
    area: AREA,
  });
  assert.deepEqual(wider, { x: 1520, y: 120, width: 400, height: 760 });

  const second = persistFloatBounds({
    bounds: { x: 100, y: 50, width: 304, height: 800 },
    edge: "left",
    restoreBounds: { x: 500, y: 120, width: 304, height: 760 },
    area: AREA2,
  });
  assert.deepEqual(second, { x: 100, y: 120, width: 304, height: 760 });
});

test("persistFloatBounds：旧版本组合 edge 归一化，窄条宽度不会写进恢复几何", () => {
  const old = persistFloatBounds({
    bounds: { x: 1616, y: 0, width: 304, height: 1040 },
    edge: "right+top",
    restoreBounds: { x: 500, y: 120, width: 304, height: 760 },
    area: AREA,
  });
  assert.deepEqual(old, { x: 1616, y: 120, width: 304, height: 760 });

  const oldLeft = persistFloatBounds({
    bounds: { x: 0, y: 0, width: 304, height: 1040 },
    edge: "left+bottom",
    restoreBounds: { x: 500, y: 120, width: 304, height: 760 },
    area: AREA,
  });
  assert.deepEqual(oldLeft, { x: 0, y: 120, width: 304, height: 760 });

  const rail = persistFloatBounds({
    bounds: { x: 0, y: 0, width: 48, height: 1040 },
    edge: "left",
    restoreBounds: { x: 0, y: 120, width: 304, height: 760 },
    area: AREA,
  });
  assert.deepEqual(rail, { x: 0, y: 120, width: 304, height: 760 });
});

test("planFloatSettle：未贴边普通移动只刷新 x / y", () => {
  const restoreIn = { x: 100, y: 100, width: 304, height: 760 };
  const plan = planFloatSettle({
    bounds: { x: 150, y: 120, width: 304, height: 760 },
    area: AREA,
    previousEdge: "",
    restoreBounds: restoreIn,
    previous: { x: 100, y: 100, width: 304, height: 760 },
  });
  assert.equal(plan.edge, "");
  assert.equal(plan.transition, false);
  assert.deepEqual(plan.target, { x: 150, y: 120, width: 304, height: 760 });
  assert.deepEqual(plan.restoreBounds, { x: 150, y: 120, width: 304, height: 760 });
  assert.deepEqual(restoreIn, { x: 100, y: 100, width: 304, height: 760 });
});

test("planFloatSettle：首次贴左记录未贴边恢复几何，并吸成满工作区高度", () => {
  const plan = planFloatSettle({
    bounds: { x: 10, y: 100, width: 304, height: 760 },
    area: AREA,
    previousEdge: "",
    restoreBounds: { x: 50, y: 90, width: 304, height: 730 },
    previous: { x: 20, y: 100, width: 304, height: 760 },
  });
  assert.equal(plan.edge, "left");
  assert.equal(plan.transition, true);
  assert.deepEqual(plan.target, { x: 0, y: 0, width: 304, height: 1040 });
  assert.deepEqual(plan.restoreBounds, { x: 0, y: 100, width: 304, height: 732 });
});

test("planFloatSettle：首次贴右时恢复几何的 x 记在右贴边位置", () => {
  const plan = planFloatSettle({
    bounds: { x: 780, y: 200, width: 300, height: 600 },
    area: AREA2,
    previousEdge: "",
    restoreBounds: { x: 500, y: 150, width: 304, height: 600 },
    previous: { x: 800, y: 200, width: 300, height: 600 },
  });
  assert.equal(plan.edge, "right");
  assert.equal(plan.transition, true);
  assert.deepEqual(plan.target, { x: 796, y: 50, width: 304, height: 800 });
  assert.deepEqual(plan.restoreBounds, { x: 796, y: 200, width: 304, height: 600 });
});

test("planFloatSettle：已贴边时保持贴边前记录的恢复几何", () => {
  const restore = { x: 1616, y: 120, width: 304, height: 760 };
  const plan = planFloatSettle({
    bounds: { x: 1620, y: 0, width: 304, height: 1040 },
    area: AREA,
    previousEdge: "right",
    restoreBounds: restore,
    previous: { x: 1616, y: 0, width: 304, height: 1040 },
  });
  assert.equal(plan.edge, "right");
  assert.equal(plan.transition, true);
  assert.deepEqual(plan.target, { x: 1616, y: 0, width: 304, height: 1040 });
  assert.deepEqual(plan.restoreBounds, restore);
});

test("planFloatSettle：离开左右边缘恢复未贴边高度，并沿当前拖拽位置落位", () => {
  const plan = planFloatSettle({
    bounds: { x: 1500, y: 200, width: 304, height: 1040 },
    area: AREA,
    previousEdge: "right",
    restoreBounds: { x: 1616, y: 120, width: 304, height: 760 },
    previous: { x: 1616, y: 0, width: 304, height: 1040 },
  });
  assert.equal(plan.edge, "");
  assert.equal(plan.transition, true);
  assert.deepEqual(plan.target, { x: 1500, y: 200, width: 304, height: 760 });
  assert.deepEqual(plan.restoreBounds, { x: 1500, y: 200, width: 304, height: 760 });
});

test("planFloatSettle：离开边缘时高度按工作区 3/4 封顶、y 夹回工作区", () => {
  const plan = planFloatSettle({
    bounds: { x: 1500, y: 900, width: 304, height: 1040 },
    area: AREA,
    previousEdge: "right",
    restoreBounds: { x: 1616, y: 120, width: 304, height: 1600 },
    previous: { x: 1616, y: 0, width: 304, height: 1040 },
  });
  assert.equal(plan.edge, "");
  assert.equal(plan.transition, true);
  assert.deepEqual(plan.target, { x: 1500, y: 0, width: 304, height: 1040 });
  assert.deepEqual(plan.restoreBounds, { x: 1500, y: 0, width: 304, height: 1040 });
});

test("planFloatSettle：贴着边缘缩放宽度后继续贴边，并同步未贴边恢复宽度", () => {
  const plan = planFloatSettle({
    bounds: { x: 0, y: 0, width: 380, height: 1040 },
    area: AREA,
    previousEdge: "left",
    restoreBounds: { x: 0, y: 120, width: 304, height: 760 },
    previous: { x: 0, y: 0, width: 304, height: 1040 },
  });
  assert.equal(plan.edge, "left");
  assert.equal(plan.transition, true);
  assert.deepEqual(plan.target, { x: 0, y: 0, width: 380, height: 1040 });
  assert.deepEqual(plan.restoreBounds, { x: 0, y: 120, width: 380, height: 760 });
});

test("planFloatSettle：未贴边缩放同步恢复几何，并收回工作区", () => {
  const plan = planFloatSettle({
    bounds: { x: 100, y: 100, width: 380, height: 700 },
    area: AREA,
    previousEdge: "",
    restoreBounds: { x: 100, y: 100, width: 304, height: 760 },
    previous: { x: 100, y: 100, width: 304, height: 760 },
  });
  assert.equal(plan.edge, "");
  assert.equal(plan.transition, false);
  assert.deepEqual(plan.target, { x: 100, y: 100, width: 380, height: 700 });
  assert.deepEqual(plan.restoreBounds, { x: 100, y: 100, width: 380, height: 700 });
});

test("planFloatSettle：移动时 ≤4px 的尺寸抖动不算 resize", () => {
  const plan = planFloatSettle({
    bounds: { x: 110, y: 100, width: 306, height: 760 },
    area: AREA,
    previousEdge: "",
    restoreBounds: { x: 100, y: 100, width: 304, height: 760 },
    previous: { x: 100, y: 100, width: 304, height: 760 },
  });
  assert.equal(plan.transition, false);
  assert.deepEqual(plan.target, { x: 110, y: 100, width: 306, height: 760 });
  assert.deepEqual(plan.restoreBounds, { x: 110, y: 100, width: 304, height: 760 });
});

test("planFloatSettle：位置没变但尺寸变了仍算 resize，超过 4px 的尺寸变化对齐到 4", () => {
  const samePlace = planFloatSettle({
    bounds: { x: 100, y: 100, width: 304, height: 764 },
    area: AREA,
    previousEdge: "",
    restoreBounds: { x: 100, y: 100, width: 304, height: 760 },
    previous: { x: 100, y: 100, width: 304, height: 760 },
  });
  assert.equal(samePlace.transition, false);
  assert.deepEqual(samePlace.restoreBounds, { x: 100, y: 100, width: 304, height: 764 });

  const bigger = planFloatSettle({
    bounds: { x: 110, y: 100, width: 310, height: 760 },
    area: AREA,
    previousEdge: "",
    restoreBounds: { x: 100, y: 100, width: 304, height: 760 },
    previous: { x: 100, y: 100, width: 304, height: 760 },
  });
  assert.equal(bigger.transition, false);
  assert.deepEqual(bigger.target, { x: 110, y: 100, width: 310, height: 760 });
  assert.deepEqual(bigger.restoreBounds, { x: 110, y: 100, width: 312, height: 760 });
});

test("planFloatSettle：旧版本组合 edge 先归一化再判断是否已贴边", () => {
  const restore = { x: 0, y: 120, width: 304, height: 760 };
  const plan = planFloatSettle({
    bounds: { x: 0, y: 0, width: 304, height: 1040 },
    area: AREA,
    previousEdge: "left+bottom",
    restoreBounds: restore,
    previous: { x: 0, y: 0, width: 304, height: 1040 },
  });
  assert.equal(plan.edge, "left");
  assert.equal(plan.transition, true);
  assert.deepEqual(plan.target, { x: 0, y: 0, width: 304, height: 1040 });
  assert.deepEqual(plan.restoreBounds, restore);
});

test("planFloatSettle：从左边缘直接拖到右边缘，切换边缘但恢复几何不变", () => {
  const restore = { x: 0, y: 120, width: 304, height: 760 };
  const plan = planFloatSettle({
    bounds: { x: 1616, y: 0, width: 304, height: 1040 },
    area: AREA,
    previousEdge: "left",
    restoreBounds: restore,
    previous: { x: 0, y: 0, width: 304, height: 1040 },
  });
  assert.equal(plan.edge, "right");
  assert.equal(plan.transition, true);
  assert.deepEqual(plan.target, { x: 1616, y: 0, width: 304, height: 1040 });
  assert.deepEqual(plan.restoreBounds, restore);
});

test("planFloatSettle：lastCommitted 为空（首次结算）时按未贴边普通移动处理", () => {
  const plan = planFloatSettle({
    bounds: { x: 100, y: 100, width: 304, height: 760 },
    area: AREA,
    previousEdge: "",
    restoreBounds: { x: 100, y: 100, width: 304, height: 760 },
    previous: null,
  });
  assert.equal(plan.edge, "");
  assert.equal(plan.transition, false);
  assert.deepEqual(plan.target, { x: 100, y: 100, width: 304, height: 760 });
  assert.deepEqual(plan.restoreBounds, { x: 100, y: 100, width: 304, height: 760 });
});

test("applyFloatSettleActual：只有未贴边才把实际 x / y 写回恢复几何", () => {
  const restore = { x: 100, y: 120, width: 304, height: 760 };
  const sidebar = { x: 0, y: 0, width: 304, height: 1040 };
  assert.deepEqual(applyFloatSettleActual(restore, "left", sidebar), restore);
  assert.deepEqual(applyFloatSettleActual(restore, "right", sidebar), restore);
  assert.deepEqual(applyFloatSettleActual(restore, "left+bottom", sidebar), restore);
  assert.deepEqual(applyFloatSettleActual(restore, "", { x: 150, y: 160, width: 500, height: 700 }), {
    x: 150,
    y: 160,
    width: 304,
    height: 760,
  });
  assert.deepEqual(applyFloatSettleActual(restore, "", { x: 150, y: 160, width: 304, height: 760 }), {
    x: 150,
    y: 160,
    width: 304,
    height: 760,
  });
});

test("floatNeedsSnapLayout：贴边容差 1px，非左右边缘一律不要求", () => {
  assert.equal(floatNeedsSnapLayout({ x: 0, y: 0, width: 304, height: 1040 }, AREA, "left", 304), false);
  assert.equal(floatNeedsSnapLayout({ x: 1, y: 1, width: 305, height: 1039 }, AREA, "left", 304), false);
  assert.equal(floatNeedsSnapLayout({ x: 2, y: 0, width: 304, height: 1040 }, AREA, "left", 304), true);
  assert.equal(floatNeedsSnapLayout({ x: 0, y: 2, width: 304, height: 1040 }, AREA, "left", 304), true);
  assert.equal(floatNeedsSnapLayout({ x: 0, y: 0, width: 302, height: 1040 }, AREA, "left", 304), true);
  assert.equal(floatNeedsSnapLayout({ x: 0, y: 0, width: 304, height: 1038 }, AREA, "left", 304), true);

  assert.equal(floatNeedsSnapLayout({ x: 1616, y: 0, width: 304, height: 1040 }, AREA, "right", 304), false);
  assert.equal(floatNeedsSnapLayout({ x: 1615, y: 0, width: 304, height: 1040 }, AREA, "right", 304), false);
  assert.equal(floatNeedsSnapLayout({ x: 1614, y: 0, width: 304, height: 1040 }, AREA, "right", 304), true);

  // 窄条：宽度参数为 48
  assert.equal(floatNeedsSnapLayout({ x: 0, y: 0, width: 48, height: 1040 }, AREA, "left", 48), false);
  assert.equal(floatNeedsSnapLayout({ x: 0, y: 0, width: 48, height: 1040 }, AREA, "left", 304), true);

  // 非贴边 / 上下边缘 / 旧组合 edge
  assert.equal(floatNeedsSnapLayout({ x: 0, y: 0, width: 304, height: 1040 }, AREA, "", 304), false);
  assert.equal(floatNeedsSnapLayout({ x: 0, y: 0, width: 304, height: 1040 }, AREA, "top", 304), false);
  assert.equal(floatNeedsSnapLayout({ x: 0, y: 0, width: 304, height: 1040 }, AREA, "left+bottom", 304), false);
});

test("clampFloatWindowToArea：未超界时原样返回且 changed=false", () => {
  const before = { x: 100, y: 100, width: 304, height: 760 };
  const result = clampFloatWindowToArea({ bounds: before, area: AREA });
  assert.deepEqual(result.next, before);
  assert.equal(result.changed, false);
  assert.notEqual(result.next, before);
});

test("clampFloatWindowToArea：超出工作区的宽度 / 高度收回到工作区内", () => {
  const tall = clampFloatWindowToArea({ bounds: { x: 0, y: 0, width: 304, height: 1200 }, area: AREA });
  assert.deepEqual(tall.next, { x: 0, y: 0, width: 304, height: 1040 });
  assert.equal(tall.changed, true);

  const narrowScreen = { left: 0, top: 0, width: 500, height: 800 };
  const wide = clampFloatWindowToArea({ bounds: { x: 0, y: 0, width: 600, height: 700 }, area: narrowScreen });
  assert.deepEqual(wide.next, { x: 0, y: 0, width: 500, height: 700 });
  assert.equal(wide.changed, true);
});

test("clampFloatWindowToArea：把飘出工作区的位置拉回工作区", () => {
  const topLeft = clampFloatWindowToArea({ bounds: { x: -50, y: -30, width: 304, height: 760 }, area: AREA });
  assert.deepEqual(topLeft.next, { x: 0, y: 0, width: 304, height: 760 });
  assert.equal(topLeft.changed, true);

  const bottomRight = clampFloatWindowToArea({ bounds: { x: 1900, y: 800, width: 304, height: 760 }, area: AREA });
  assert.deepEqual(bottomRight.next, { x: 1616, y: 280, width: 304, height: 760 });
  assert.equal(bottomRight.changed, true);

  const onlyY = clampFloatWindowToArea({ bounds: { x: 100, y: 500, width: 304, height: 760 }, area: AREA });
  assert.deepEqual(onlyY.next, { x: 100, y: 280, width: 304, height: 760 });
  assert.equal(onlyY.changed, true);
});

test("clampFloatWindowToArea：异常残留的窄条状态按展开宽度处理，且不修改入参", () => {
  const input = { x: 100, y: 100, width: 48, height: 1040 };
  const result = clampFloatWindowToArea({ bounds: input, area: AREA, collapsed: true, expandedWidth: 304 });
  assert.deepEqual(result.next, { x: 100, y: 0, width: 304, height: 1040 });
  assert.equal(result.changed, true);
  assert.deepEqual(input, { x: 100, y: 100, width: 48, height: 1040 });

  const fallbackWidth = clampFloatWindowToArea({
    bounds: { x: 0, y: 100, width: 48, height: 760 },
    area: AREA,
    collapsed: true,
  });
  assert.deepEqual(fallbackWidth.next, { x: 0, y: 100, width: FLOAT_MIN_WIDTH, height: 760 });
  assert.equal(fallbackWidth.changed, true);

  const sameWidth = clampFloatWindowToArea({
    bounds: { x: 0, y: 0, width: 304, height: 760 },
    area: AREA,
    collapsed: true,
    expandedWidth: 304,
  });
  assert.equal(sameWidth.changed, true);
  assert.deepEqual(sameWidth.next, { x: 0, y: 0, width: 304, height: 760 });
});

test("回归：贴边 → 窄条 → 离开，持久化的始终是未贴边恢复几何", () => {
  const area = AREA;
  let restore = { x: 1400, y: 120, width: 304, height: 760 };
  let edge = "";
  let previous = { x: 1400, y: 120, width: 304, height: 760 };

  // 1) 把窗口拖到右边缘（此刻仍是未贴边高度）
  let plan = planFloatSettle({
    bounds: { x: 1616, y: 120, width: 304, height: 760 },
    area,
    previousEdge: edge,
    restoreBounds: restore,
    previous,
  });
  assert.equal(plan.edge, "right");
  assert.equal(plan.transition, true);
  assert.deepEqual(plan.target, { x: 1616, y: 0, width: 304, height: 1040 });
  restore = plan.restoreBounds;
  edge = plan.edge;
  previous = plan.target;

  // 2) 吸入动画结束后真实窗口是满高侧边栏，此时回写 prefs 不能把满高当成恢复几何
  assert.deepEqual(persistFloatBounds({ bounds: previous, edge, restoreBounds: restore, area }), {
    x: 1616,
    y: 120,
    width: 304,
    height: 760,
  });

  // 3) 再收成 48px 窄条，回写仍不能变成窄条宽度
  assert.deepEqual(
    persistFloatBounds({
      bounds: { x: 1616, y: 0, width: 48, height: 1040 },
      edge,
      restoreBounds: restore,
      area,
    }),
    { x: 1616, y: 120, width: 304, height: 760 },
  );

  // 4) 从右边缘拖离（此刻窗口还是满高）：恢复未贴边高度
  plan = planFloatSettle({
    bounds: { x: 1500, y: 200, width: 304, height: 1040 },
    area,
    previousEdge: edge,
    restoreBounds: restore,
    previous,
  });
  assert.equal(plan.edge, "");
  assert.equal(plan.transition, true);
  assert.deepEqual(plan.target, { x: 1500, y: 200, width: 304, height: 760 });
  restore = applyFloatSettleActual(plan.restoreBounds, plan.edge, plan.target);
  assert.deepEqual(restore, { x: 1500, y: 200, width: 304, height: 760 });

  // 5) 未贴边时保存的几何跟着窗口走
  assert.deepEqual(persistFloatBounds({ bounds: plan.target, edge: plan.edge, restoreBounds: restore, area }), {
    x: 1500,
    y: 200,
    width: 304,
    height: 760,
  });
});
