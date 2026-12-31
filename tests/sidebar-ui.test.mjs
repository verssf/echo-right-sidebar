import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_SETTINGS,
  normalizePrefs,
  songTitle,
  stripArtistPrefix,
  songIdOf,
  rowMatchesId,
  queueBridgeSignature,
  sanitizeFloatBounds,
  normalizeFloatEdge,
  computeWheelScrollStep,
  getCoverUrl,
  getCoverFallbackUrl,
  formatTime,
  contrastTextFor,
  lyricFontStack,
  normalizeLyricOffset,
  normalizeLyricOffsets,
  getLyricOffset,
  formatLyricOffset,
  estimateLyricRowHeight,
  computeLyricVirtualWindow,
  lyricLinesSignature,
  isQueueRowFullyVisible,
  shouldFollowActiveChange,
  LYRICS_FONT_WEIGHT_OPTIONS,
  LYRICS_TEXT_ALIGN_OPTIONS,
  parseLyricRoleTag,
  buildDuetLayout,
  resolveVisibleLyricIndex,
  shouldAutoHideSmallLyrics,
  canRunWindowWorkAreaFit,
  computeVirtualLyricTarget,
  shouldUseCompactLyricSubs,
} from "../src/sidebar-ui.js";

test("normalizePrefs：空值返回一份独立默认值", () => {
  const first = normalizePrefs(null);
  const second = normalizePrefs(undefined);
  assert.deepEqual(first, { ...DEFAULT_SETTINGS, floatBounds: null, lyricOffsets: {} });
  assert.notEqual(first.lyricOffsets, second.lyricOffsets);
  assert.notEqual(first.lyricOffsets, DEFAULT_SETTINGS.lyricOffsets);
});

test("normalizeFloatEdge：只保留左右吸附，旧版上下边缘值被丢弃", () => {
  assert.equal(normalizeFloatEdge("right+bottom"), "right");
  assert.equal(normalizeFloatEdge("top+left"), "left");
  assert.equal(normalizeFloatEdge("bottom"), "");
  assert.equal(normalizeFloatEdge("top"), "");
  assert.equal(normalizeFloatEdge("left+right"), "left");
  assert.equal(normalizeFloatEdge(""), "");
  assert.equal(normalizeFloatEdge(null), "");
  assert.equal(normalizePrefs({ floatEdge: "right+bottom" }).floatEdge, "right");
  assert.equal(normalizePrefs({ floatEdge: "top" }).floatEdge, "");
});

test("floatCollapsed：布尔值归一化，默认 false", () => {
  assert.equal(DEFAULT_SETTINGS.floatCollapsed, false);
  assert.equal(normalizePrefs(null).floatCollapsed, false);
  assert.equal(normalizePrefs({ floatCollapsed: true }).floatCollapsed, true);
  assert.equal(normalizePrefs({ floatCollapsed: "yes" }).floatCollapsed, false);
});

test("computeWheelScrollStep：按帧间隔指数缓动，帧率无关且最终收敛", () => {
  let a = 0;
  let b = 0;
  for (let i = 0; i < 6; i += 1) a = computeWheelScrollStep(a, 100, 16);
  for (let i = 0; i < 12; i += 1) b = computeWheelScrollStep(b, 100, 8);
  assert.ok(Math.abs(a - b) < 1e-6);
  assert.ok(a > 0 && a < 100);
  let cur = 0;
  for (let i = 0; i < 160; i += 1) cur = computeWheelScrollStep(cur, 100, 16);
  assert.ok(Math.abs(100 - cur) < 0.01);
  assert.equal(computeWheelScrollStep(50, 50, 16), 50);
  assert.ok(computeWheelScrollStep(100, 0, 16) < 100);
});

test("默认值：已移除的旧设置不再出现，旧 prefs 中的残留字段被忽略", () => {
  assert.equal("splitRatio" in DEFAULT_SETTINGS, false);
  const defaults = normalizePrefs(null);
  assert.equal("splitRatio" in defaults, false);
  for (const key of ["lyricsTextShadow", "lyricsTextStroke", "lyricsPanelOpacity", "floatShadow"]) {
    assert.equal(key in DEFAULT_SETTINGS, false);
    assert.equal(key in defaults, false);
  }
  assert.equal(DEFAULT_SETTINGS.lyricsFontWeight, 400);
  const saved = normalizePrefs({
    splitRatio: 0.62,
    lyricsPanelOpacity: 42,
    lyricsTextShadow: true,
    lyricsTextStroke: true,
    floatShadow: false,
  });
  assert.equal("splitRatio" in saved, false);
  for (const key of ["lyricsTextShadow", "lyricsTextStroke", "lyricsPanelOpacity", "floatShadow"]) {
    assert.equal(key in saved, false);
  }
});

test("normalizePrefs：数值范围钳制与非法枚举回退", () => {
  const prefs = normalizePrefs({
    width: 100,
    lyricsFontSize: 99,
    lyricsLineHeight: 9,
    lyricsPanelBlur: -5,
    themeBackgroundOpacity: 1,
    floatOpacity: 500,
    floatRadius: 99,
    floatBounds: { x: 1.4, y: 2.6, width: 10, height: 9999 },
    themeAccent: "bogus",
    panelView: "bogus",
    lyricJumpMode: "bogus",
    lyricsFontFamily: "bogus",
    lyricsFontWeight: 123,
    lyricsTextAlign: "right",
    lyricOffsets: { a: 0.26, b: -9, c: 0, d: "x", e: -0.04 },
  });
  assert.equal(prefs.width, 260);
  assert.equal("splitRatio" in prefs, false);
  assert.equal(prefs.lyricsFontSize, 20);
  assert.equal(prefs.lyricsLineHeight, 2.4);
  assert.equal(prefs.lyricsPanelBlur, 0);
  assert.equal(prefs.themeBackgroundOpacity, 40);
  assert.equal(prefs.floatOpacity, 100);
  assert.equal(prefs.floatRadius, 24);
  assert.deepEqual(prefs.floatBounds, { x: 1, y: 3, width: 260, height: 1600 });
  assert.equal(prefs.themeAccent, "host");
  assert.equal(prefs.panelView, "queue");
  assert.equal(prefs.lyricJumpMode, "single");
  assert.equal(prefs.lyricsFontFamily, "inherit");
  assert.equal(prefs.lyricsFontWeight, 400);
  assert.equal(prefs.lyricsTextAlign, "right");
  assert.deepEqual(prefs.lyricOffsets, { a: 0.3, b: -5 });
});

test("normalizePrefs：保留合法的歌词设置", () => {
  const prefs = normalizePrefs({
    lyricsFontFamily: "kai",
    lyricsFontWeight: 700,
    lyricsTextAlign: "left",
    lyricOffsets: { songA: 0.4, songB: -0.5 },
  });
  assert.equal(prefs.lyricsFontFamily, "kai");
  assert.equal(prefs.lyricsFontWeight, 700);
  assert.equal(prefs.lyricsTextAlign, "left");
  assert.deepEqual(prefs.lyricOffsets, { songA: 0.4, songB: -0.5 });
});

test("normalizePrefs：布尔值只接受 boolean", () => {
  const prefs = normalizePrefs({ rotateCover: "false", queueCover: 0, lyricsVisible: "yes", floatMini: "true" });
  assert.equal(prefs.rotateCover, true);
  assert.equal(prefs.queueCover, true);
  assert.equal(prefs.lyricsVisible, true);
  assert.equal(prefs.floatMini, false);
});

test("歌词字重：只保留常规 / 加粗两项，旧四档数值迁移到最接近的可用字重", () => {
  assert.deepEqual(
    LYRICS_FONT_WEIGHT_OPTIONS.map((option) => option.value),
    [400, 700],
  );
  assert.equal(normalizePrefs(null).lyricsFontWeight, 400);
  assert.equal(normalizePrefs({ lyricsFontWeight: 400 }).lyricsFontWeight, 400);
  assert.equal(normalizePrefs({ lyricsFontWeight: 500 }).lyricsFontWeight, 400);
  assert.equal(normalizePrefs({ lyricsFontWeight: 600 }).lyricsFontWeight, 700);
  assert.equal(normalizePrefs({ lyricsFontWeight: 700 }).lyricsFontWeight, 700);
  assert.equal(normalizePrefs({ lyricsFontWeight: "bad" }).lyricsFontWeight, 400);
});

test("歌词对齐：新增右对齐，非法值回退居中", () => {
  assert.deepEqual(
    LYRICS_TEXT_ALIGN_OPTIONS.map((option) => option.value),
    ["center", "left", "right"],
  );
  assert.equal(normalizePrefs({ lyricsTextAlign: "right" }).lyricsTextAlign, "right");
  assert.equal(normalizePrefs({ lyricsTextAlign: "left" }).lyricsTextAlign, "left");
  assert.equal(normalizePrefs({ lyricsTextAlign: "justify" }).lyricsTextAlign, "center");
  assert.equal(normalizePrefs(null).lyricsTextAlign, "center");
});

test("对唱角色标签：识别行首 / 行尾的角色写法并去掉标签文本", () => {
  const male = parseLyricRoleTag("男：海平面远方开始阴霾");
  assert.equal(male.role, "male");
  assert.equal(male.text, "海平面远方开始阴霾");
  const female = parseLyricRoleTag("(女) 我的脸上始终挟带");
  assert.equal(female.role, "female");
  assert.equal(female.text, "我的脸上始终挟带");
  const chorus = parseLyricRoleTag("合唱：转身离开");
  assert.equal(chorus.role, "chorus");
  assert.equal(chorus.text, "转身离开");
  const alpha = parseLyricRoleTag("A: hello");
  assert.equal(alpha.role, "a");
  assert.equal(alpha.text, "hello");
  const tail = parseLyricRoleTag("歌词（合）");
  assert.equal(tail.role, "chorus");
  assert.equal(tail.text, "歌词");
  // 单独成行的角色标记（珊瑚海等歌词的写法）没有正文，标记为 standalone
  const solo = parseLyricRoleTag("男：");
  assert.equal(solo.role, "male");
  assert.equal(solo.text, "");
  assert.equal(solo.standalone, true);
  // 普通歌词里的同名单词不应被误判
  assert.equal(parseLyricRoleTag("男人的好").role, "");
  assert.equal(parseLyricRoleTag("A love so beautiful").role, "");
  assert.equal(parseLyricRoleTag("").role, "");
});

test("对唱布局：先出现的声部在左、另一位在右，合唱居中，续行沿用上一位", () => {
  const layout = buildDuetLayout([
    { text: "前奏" },
    { text: "男：A" },
    { text: "B" },
    { text: "女：C" },
    { text: "D" },
    { text: "合：E" },
    { text: "F" },
  ]);
  assert.equal(layout.duet, true);
  assert.deepEqual(layout.sides, { left: "male", right: "female" });
  assert.deepEqual(
    layout.lines.map((line) => line.alignment),
    ["center", "left", "left", "right", "right", "center", "right"],
  );
  assert.deepEqual(
    layout.lines.map((line) => line.text),
    ["前奏", "A", "B", "C", "D", "E", "F"],
  );
});

test("对唱布局：只有一位声部或没有角色标签时保持普通居中排版", () => {
  const single = buildDuetLayout([
    { text: "男：A" },
    { text: "合唱：B" },
    { text: "C" },
  ]);
  assert.equal(single.duet, false);
  assert.deepEqual(
    single.lines.map((line) => line.alignment),
    ["center", "center", "center"],
  );
  assert.deepEqual(
    single.lines.map((line) => line.text),
    ["男：A", "合唱：B", "C"],
  );
  assert.equal(buildDuetLayout([]).duet, false);
  assert.equal(buildDuetLayout(null).duet, false);
  assert.equal(buildDuetLayout([{ text: "没有标签" }, { text: "普通歌词" }]).duet, false);
});

test("对唱布局：单独成行的角色标记被隐藏，并作为后续无标签行的段落方向", () => {
  const layout = buildDuetLayout([
    { text: "男：" },
    { text: "A" },
    { text: "B" },
    { text: "女：" },
    { text: "C" },
    { text: "合：" },
    { text: "D" },
    { text: "E" },
  ]);
  assert.equal(layout.duet, true);
  assert.deepEqual(
    layout.lines.map((line) => line.hidden),
    [true, false, false, true, false, true, false, false],
  );
  assert.deepEqual(
    layout.lines.map((line) => line.alignment),
    ["left", "left", "left", "right", "right", "center", "center", "center"],
  );
  assert.deepEqual(
    layout.lines.filter((line) => !line.hidden).map((line) => line.text),
    ["A", "B", "C", "D", "E"],
  );
});

test("songIdOf：兼容多种字段并跳过无效值", () => {
  assert.equal(songIdOf(null), "");
  assert.equal(songIdOf({ id: "0", songId: "s2", mixSongId: "m3", hash: "h4" }), "s2");
  assert.equal(songIdOf({ id: "null", hash: "ABC" }), "ABC");
  assert.equal(songIdOf({ fileId: 123 }), "123");
  assert.equal(songIdOf({ sourceId: "source" }), "source");
  assert.equal(songIdOf({ id: "  ", title: "无 ID" }), "");
});

test("songTitle：剥离宿主标题中与歌手行重复的前缀", () => {
  assert.equal(
    songTitle({ title: "The Beatles - Happiness Is A Warm Gun (Remastered 2009)", artist: "The Beatles" }),
    "Happiness Is A Warm Gun (Remastered 2009)",
  );
  assert.equal(songTitle({ title: "The Beatles - Hey Jude", artist: "the beatles" }), "Hey Jude");
  assert.equal(songTitle({ title: "周杰伦 - 晴天", artist: "周杰伦" }), "晴天");
  assert.equal(songTitle({ title: "Artist A – Song B", artist: "Artist A" }), "Song B");
  assert.equal(songTitle({ title: "Artist A — Song B", artist: "Artist A" }), "Song B");
  assert.equal(songTitle({ title: "Artist A: Song B", artist: "Artist A" }), "Song B");
  // 没有重复歌手前缀时保持原样
  assert.equal(songTitle({ title: "Happiness Is A Warm Gun", artist: "The Beatles" }), "Happiness Is A Warm Gun");
  assert.equal(songTitle({ title: "A - B", artist: "Other" }), "A - B");
  assert.equal(songTitle({ title: "歌手不相关的标题", artist: "The Beatles" }), "歌手不相关的标题");
  assert.equal(songTitle({ title: "The Beatles - ", artist: "The Beatles" }), "The Beatles -");
  assert.equal(songTitle({ title: "", artist: "The Beatles" }), "未知歌曲");
  // 多歌手列表与分隔符
  assert.equal(
    songTitle({ title: "歌手甲 / 歌手乙 - 合唱歌曲", artists: [{ name: "歌手甲" }, { name: "歌手乙" }] }),
    "合唱歌曲",
  );
  assert.equal(stripArtistPrefix("歌手甲、歌手乙 - 合唱歌曲", ["歌手甲", "歌手乙"]), "歌手甲、歌手乙 - 合唱歌曲");
  assert.equal(stripArtistPrefix("歌手甲、歌手乙 - 合唱歌曲", ["歌手甲、歌手乙"]), "合唱歌曲");
});

test("rowMatchesId：精确匹配与 hash 大小写匹配", () => {
  const song = { id: "10", songId: "20", hash: "AbC" };
  assert.equal(rowMatchesId(song, "10"), true);
  assert.equal(rowMatchesId(song, "20"), true);
  assert.equal(rowMatchesId(song, "abc"), true);
  assert.equal(rowMatchesId(song, "other"), false);
  assert.equal(rowMatchesId(song, ""), false);
  assert.equal(rowMatchesId(null, "10"), false);
});

test("sanitizeFloatBounds：无效输入返回 null，边界与舍入正确", () => {
  assert.equal(sanitizeFloatBounds(null), null);
  assert.equal(sanitizeFloatBounds({ x: 1, y: 2, width: "abc", height: 3 }), null);
  assert.deepEqual(sanitizeFloatBounds({ x: 10.6, y: -2.4, width: 9999, height: 1 }), {
    x: 11,
    y: -2,
    width: 600,
    height: 480,
  });
});

test("getCoverUrl / getCoverFallbackUrl：优先 https，失败回退原始 http", () => {
  const httpSong = { coverUrl: "http://img.example.com/a.jpg" };
  assert.equal(getCoverUrl(httpSong), "https://img.example.com/a.jpg");
  assert.equal(getCoverFallbackUrl(httpSong), "http://img.example.com/a.jpg");

  assert.equal(getCoverUrl({ picUrl: "//cdn.example.com/b.jpg" }), "https://cdn.example.com/b.jpg");
  assert.equal(getCoverFallbackUrl({ picUrl: "//cdn.example.com/b.jpg" }), "https://cdn.example.com/b.jpg");

  const explicit = {
    coverUrl: "http://img.example.com/a.jpg",
    coverFallbackUrl: "http://fallback.example.com/a.jpg",
  };
  assert.equal(getCoverFallbackUrl(explicit), "http://fallback.example.com/a.jpg");
  assert.equal(getCoverUrl({}), "");
  assert.equal(getCoverFallbackUrl(null), "");
});

test("formatTime：秒、超过一小时、负数与非法值", () => {
  assert.equal(formatTime(0), "0:00");
  assert.equal(formatTime(65), "1:05");
  assert.equal(formatTime(3661), "1:01:01");
  assert.equal(formatTime(-10), "0:00");
  assert.equal(formatTime("abc"), "0:00");
  assert.equal(formatTime("125.9"), "2:05");
});

test("contrastTextFor：亮色与暗色前景", () => {
  assert.equal(contrastTextFor("#ffffff"), "#000000");
  assert.equal(contrastTextFor("#000000"), "#ffffff");
  assert.equal(contrastTextFor("not-a-color"), "#000000");
});

test("歌词偏移：0.1s 舍入、±5s 钳制与格式化", () => {
  assert.equal(normalizeLyricOffset(0.14), 0.1);
  assert.equal(normalizeLyricOffset(0.26), 0.3);
  assert.equal(normalizeLyricOffset(-9), -5);
  assert.equal(normalizeLyricOffset(9), 5);
  assert.ok(Object.is(normalizeLyricOffset(-0.01), 0));
  assert.equal(normalizeLyricOffset("abc"), 0);
  assert.equal(formatLyricOffset(0), "0s");
  assert.equal(formatLyricOffset(0.2), "+0.2s");
  assert.equal(formatLyricOffset(-0.5), "-0.5s");
  assert.equal(formatLyricOffset(3), "+3.0s");
});

test("歌词偏移：按歌曲 ID 读取、无效表与未知歌曲归零", () => {
  assert.equal(getLyricOffset({ songA: 0.3 }, "songA"), 0.3);
  assert.equal(getLyricOffset({ songA: 0.3 }, "songB"), 0);
  assert.equal(getLyricOffset({ songA: 99 }, "songA"), 5);
  assert.equal(getLyricOffset(null, "songA"), 0);
  assert.equal(getLyricOffset([], "songA"), 0);
  assert.equal(getLyricOffset({ songA: 0.3 }, ""), 0);

  const normalized = normalizeLyricOffsets({ "": 0.2, a: 0.1, b: 0, c: 8, d: -8, e: "bad" });
  assert.deepEqual(normalized, { a: 0.1, c: 5, d: -5 });
  assert.deepEqual(normalizeLyricOffsets(["bad"]), {});
  assert.deepEqual(normalizeLyricOffsets(null), {});
});

test("字体栈：已知预设返回 CSS 字符串，未知回退 inherit", () => {
  assert.equal(lyricFontStack("inherit"), "inherit");
  assert.match(lyricFontStack("sans"), /sans-serif/);
  assert.match(lyricFontStack("serif"), /serif/);
  assert.match(lyricFontStack("kai"), /KaiTi/);
  assert.match(lyricFontStack("mono"), /monospace/);
  assert.equal(lyricFontStack("unknown"), "inherit");
});

test("队列签名：同内容稳定，标题、活动项与歌曲元数据变化会变化", () => {
  const queues = () => [
    {
      id: "a",
      title: "我喜欢的音乐",
      songs: [{ id: "s1", title: "歌一", artist: "歌手一", album: "专辑一", duration: 180 }],
    },
    { id: "b", queueId: "b", title: "最近播放", songCount: 0, songs: [] },
  ];
  const base = queueBridgeSignature(queues(), "a");
  assert.equal(base, queueBridgeSignature(queues(), "a"));
  assert.notEqual(base, queueBridgeSignature(queues(), "b"));

  const renamedQueue = queues();
  renamedQueue[0].title = "重命名后的歌单";
  assert.notEqual(base, queueBridgeSignature(renamedQueue, "a"));

  const renamedSong = queues();
  renamedSong[0].songs[0].title = "歌一（新版）";
  assert.notEqual(base, queueBridgeSignature(renamedSong, "a"));

  const changedAlbum = queues();
  changedAlbum[0].songs[0].album = "专辑二";
  assert.notEqual(base, queueBridgeSignature(changedAlbum, "a"));

  const changedDuration = queues();
  changedDuration[0].songs[0].duration = 181;
  assert.notEqual(base, queueBridgeSignature(changedDuration, "a"));

  const changedCover = queues();
  changedCover[0].songs[0].coverUrl = "https://img.example.com/new.jpg";
  assert.notEqual(base, queueBridgeSignature(changedCover, "a"));

  assert.equal(queueBridgeSignature(null, "a"), queueBridgeSignature([], "a"));
});

test("estimateLyricRowHeight：长文本与翻译会增加估算高度，最小 26", () => {
  const short = estimateLyricRowHeight({ text: "短句" }, { fontSize: 13, lineHeight: 2, width: 220 });
  const long = estimateLyricRowHeight(
    { text: "很长的歌词".repeat(20) },
    { fontSize: 13, lineHeight: 2, width: 220 },
  );
  assert.equal(short, 36);
  assert.ok(long > short);
  const translated = estimateLyricRowHeight(
    { text: "短句", translated: "a long translation ".repeat(10) },
    { fontSize: 13, lineHeight: 2, translation: true, width: 220 },
  );
  assert.ok(translated > short);
  assert.equal(estimateLyricRowHeight({}, {}), 36);
});

test("computeLyricVirtualWindow：只返回可视区及 overscan 附近的行", () => {
  const tops = [0, 50, 100, 150, 200, 250];
  const heights = [50, 50, 50, 50, 50, 50];
  assert.deepEqual(computeLyricVirtualWindow([], [], 0, 100), { start: 0, end: 0 });
  assert.deepEqual(computeLyricVirtualWindow(tops, heights, 125, 80, 0, 1), { start: 1, end: 6 });
  const nearTop = computeLyricVirtualWindow(tops, heights, 0, 80, 0, 1);
  assert.equal(nearTop.start, 0);
  assert.ok(nearTop.end >= 2 && nearTop.end <= 6);
  const middle = computeLyricVirtualWindow(tops, heights, 100, 80, 30, 1);
  assert.ok(middle.start >= 0 && middle.end <= tops.length);
  assert.ok(middle.end - middle.start <= 6);
});

test("lyricLinesSignature：忽略播放索引，只对内容变化敏感", () => {
  const lines = [
    { time: 1, text: "第一句", translated: "one" },
    { time: 5, text: "第二句", romanized: "di er ju" },
  ];
  const base = lyricLinesSignature(lines);
  assert.equal(base, lyricLinesSignature(lines.map((line) => ({ ...line, current: 1 }))));
  const changed = lines.map((line, index) => (index === 1 ? { ...line, text: "第二句（改）" } : line));
  assert.notEqual(base, lyricLinesSignature(changed));
  assert.notEqual(base, lyricLinesSignature([{ ...lines[0], translated: "changed" }, lines[1]]));
  assert.notEqual(base, lyricLinesSignature([{ ...lines[0], time: 2 }, lines[1]]));
  assert.match(lyricLinesSignature([]), /^0:/);
});

test("队列跟随：上一首仍完整可见时才自动跟随切歌", () => {
  // ROW_HEIGHT = 54；视口 540px 时 0–9 行完整可见
  assert.equal(isQueueRowFullyVisible(0, 0, 540), true);
  assert.equal(isQueueRowFullyVisible(9, 0, 540), true);
  assert.equal(isQueueRowFullyVisible(10, 0, 540), false);
  assert.equal(isQueueRowFullyVisible(1, 100, 540), false);
  assert.equal(isQueueRowFullyVisible(2, 100, 540), true);
  assert.equal(isQueueRowFullyVisible(-1, 0, 540), false);
  assert.equal(isQueueRowFullyVisible(3, 0, 0), false);
  assert.equal(isQueueRowFullyVisible(Number.NaN, 0, 540), false);

  assert.equal(shouldFollowActiveChange(-1, 5, 0, 540), true);
  assert.equal(shouldFollowActiveChange(2, 3, 0, 540), true);
  assert.equal(shouldFollowActiveChange(20, 21, 0, 540), false);
  assert.equal(shouldFollowActiveChange(2, -1, 0, 540), false);
  assert.equal(shouldFollowActiveChange(2, Number.NaN, 0, 540), false);
});

test("对唱歌词隐藏行：原始行号映射到下一行可见行，末尾回落到上一行", () => {
  const hidden = [true, false, false, true, false];
  assert.equal(resolveVisibleLyricIndex(hidden, 0), 1);
  assert.equal(resolveVisibleLyricIndex(hidden, 1), 1);
  assert.equal(resolveVisibleLyricIndex(hidden, 2), 2);
  assert.equal(resolveVisibleLyricIndex(hidden, 3), 4);
  assert.equal(resolveVisibleLyricIndex(hidden, 4), 4);
  assert.equal(resolveVisibleLyricIndex([true, true], 0), -1);
  assert.equal(resolveVisibleLyricIndex([], 3), 3);
  assert.equal(resolveVisibleLyricIndex([false, false], -5), 0);
  assert.equal(resolveVisibleLyricIndex([false, false], 99), 1);
});

test("三行小歌词自动隐藏：800px 高度收紧顶部间距后 317+82 可以显示", () => {
  assert.equal(shouldAutoHideSmallLyrics(400, 317, 82), false);
  assert.equal(shouldAutoHideSmallLyrics(400, 323, 82), true);
  assert.equal(shouldAutoHideSmallLyrics(409, 317, 82), false);
  assert.equal(shouldAutoHideSmallLyrics(0, 317, 82), false);
  assert.equal(shouldAutoHideSmallLyrics(400, 0, 82), false);
});

test("可见性恢复适配：动画中的贴边过渡不应被 fit 并发打断", () => {
  assert.equal(canRunWindowWorkAreaFit({}), true);
  assert.equal(canRunWindowWorkAreaFit({ stopped: true }), false);
  assert.equal(canRunWindowWorkAreaFit({ pointerInteraction: 1 }), false);
  assert.equal(canRunWindowWorkAreaFit({ afterInteractionTimer: -1 }), false);
  assert.equal(canRunWindowWorkAreaFit({ fittingToWorkArea: true }), false);
  assert.equal(canRunWindowWorkAreaFit({ snapAnimating: true }), false);
});

test("虚拟歌词居中：隐藏角色行应映射到相邻可见行并使用其行高", () => {
  const layout = {
    tops: [0, 0, 30, 60, 90],
    heights: [0, 30, 30, 0, 30],
  };
  const hidden = [true, false, false, true, false];
  assert.equal(computeVirtualLyricTarget(layout, 0, hidden, 400, 200), 15);
  assert.equal(computeVirtualLyricTarget(layout, 1, hidden, 400, 200), 15);
  assert.equal(computeVirtualLyricTarget(layout, 3, hidden, 400, 200), 105);
  assert.equal(computeVirtualLyricTarget(layout, 99, hidden, 400, 200), 105);
  assert.equal(computeVirtualLyricTarget({ tops: [0], heights: [0] }, 0, [true], 400, 200), null);
});

test("带翻译或罗马音且紧凑布局时，副歌词只保留单行以保住三行小歌词", () => {
  assert.equal(shouldUseCompactLyricSubs(400, true), true);
  assert.equal(shouldUseCompactLyricSubs(440, true), true);
  assert.equal(shouldUseCompactLyricSubs(480, true), false);
  assert.equal(shouldUseCompactLyricSubs(400, false), false);
});
