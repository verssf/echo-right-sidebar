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
} from "../src/sidebar-ui.js";

test("normalizePrefs：空值返回一份独立默认值", () => {
  const first = normalizePrefs(null);
  const second = normalizePrefs(undefined);
  assert.deepEqual(first, { ...DEFAULT_SETTINGS, floatBounds: null, lyricOffsets: {} });
  assert.notEqual(first.lyricOffsets, second.lyricOffsets);
  assert.notEqual(first.lyricOffsets, DEFAULT_SETTINGS.lyricOffsets);
});

test("默认值：歌词面板不透明度 0%，已移除 splitRatio 设置且不覆盖其他已保存设置", () => {
  assert.equal("splitRatio" in DEFAULT_SETTINGS, false);
  assert.equal(DEFAULT_SETTINGS.lyricsPanelOpacity, 0);
  const defaults = normalizePrefs(null);
  assert.equal("splitRatio" in defaults, false);
  assert.equal(defaults.lyricsPanelOpacity, 0);
  const saved = normalizePrefs({ splitRatio: 0.62, lyricsPanelOpacity: 42 });
  assert.equal("splitRatio" in saved, false);
  assert.equal(saved.lyricsPanelOpacity, 42);
  const oldSaved = normalizePrefs({ splitRatio: 0.6, lyricsPanelOpacity: 100 });
  assert.equal("splitRatio" in oldSaved, false);
  assert.equal(oldSaved.lyricsPanelOpacity, 100);
});

test("normalizePrefs：数值范围钳制与非法枚举回退", () => {
  const prefs = normalizePrefs({
    width: 100,
    lyricsFontSize: 99,
    lyricsLineHeight: 9,
    lyricsPanelOpacity: 200,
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
  assert.equal(prefs.lyricsPanelOpacity, 100);
  assert.equal(prefs.lyricsPanelBlur, 0);
  assert.equal(prefs.themeBackgroundOpacity, 40);
  assert.equal(prefs.floatOpacity, 100);
  assert.equal(prefs.floatRadius, 24);
  assert.deepEqual(prefs.floatBounds, { x: 1, y: 3, width: 260, height: 1600 });
  assert.equal(prefs.themeAccent, "host");
  assert.equal(prefs.panelView, "queue");
  assert.equal(prefs.lyricJumpMode, "single");
  assert.equal(prefs.lyricsFontFamily, "inherit");
  assert.equal(prefs.lyricsFontWeight, 500);
  assert.equal(prefs.lyricsTextAlign, "center");
  assert.deepEqual(prefs.lyricOffsets, { a: 0.3, b: -5 });
});

test("normalizePrefs：保留合法的新歌词设置", () => {
  const prefs = normalizePrefs({
    lyricsFontFamily: "kai",
    lyricsFontWeight: 700,
    lyricsTextAlign: "left",
    lyricsTextShadow: true,
    lyricsTextStroke: true,
    lyricOffsets: { songA: 0.4, songB: -0.5 },
  });
  assert.equal(prefs.lyricsFontFamily, "kai");
  assert.equal(prefs.lyricsFontWeight, 700);
  assert.equal(prefs.lyricsTextAlign, "left");
  assert.equal(prefs.lyricsTextShadow, true);
  assert.equal(prefs.lyricsTextStroke, true);
  assert.deepEqual(prefs.lyricOffsets, { songA: 0.4, songB: -0.5 });
});

test("normalizePrefs：布尔值只接受 boolean", () => {
  const prefs = normalizePrefs({ rotateCover: "false", lyricsTextShadow: 1, lyricsTextStroke: 0 });
  assert.equal(prefs.rotateCover, true);
  assert.equal(prefs.lyricsTextShadow, false);
  assert.equal(prefs.lyricsTextStroke, false);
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
