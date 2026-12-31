/* 本文件由 src/build.mjs 自动生成：src/sidebar-ui.js（共享 UI）+ src/window.js（入口）。直接改 src 下的文件后重新 build。 */
/**
 * 右侧播放栏（EchoMusic 插件）—— 共享界面与工具
 *
 * 主窗口侧栏与独立窗口共用这里的 UI，数据来源通过 env.ctx 注入：
 *   - 主窗口：宿主真实的 ctx.player / ctx.playlist / ctx.lyrics
 *   - 独立窗口：window.js 用 nowPlaying / miniPlayer 快照搭出的适配器
 */

const STORAGE_KEY = "prefs";

const DEFAULT_SETTINGS = Object.freeze({
  width: 288,
  rotateCover: true,
  collapsed: false,
  queueCover: true,
  lyricsVisible: true,
  lyricJumpMode: "single",
  lyricsTranslation: true,
  lyricsRomanization: true,
  lyricsFontSize: 13,
  lyricsLineHeight: 2,
  lyricsFontFamily: "inherit",
  lyricsFontWeight: 400,
  lyricsTextAlign: "center",
  lyricOffsets: {},
  lyricsPanelBlur: 0,
  coverBackdropBlur: true,
  panelView: "queue",
  themeAccent: "host",
  themeAccentColor: "#e9997c",
  themeBackgroundOpacity: 100,
  detached: false,
  floatBounds: null,
  floatEdge: "",
  floatAlwaysOnTop: false,
  floatOpacity: 100,
  floatRadius: 18,
  floatMini: false,
  floatCollapsed: false,
});

const THEME_ACCENT_PRESETS = [
  { id: "host", label: "跟随宿主", color: "" },
  { id: "coral", label: "珊瑚", color: "#e9997c" },
  { id: "blue", label: "天蓝", color: "#5aa9f8" },
  { id: "mint", label: "薄荷", color: "#54c7a1" },
  { id: "violet", label: "紫罗兰", color: "#b58cf2" },
  { id: "custom", label: "自定义", color: "" },
];

const THEME_ACCENT_IDS = THEME_ACCENT_PRESETS.map((preset) => preset.id);

/** 歌词字体预设：UI 选择值 → CSS font-family。 */
const LYRICS_FONT_OPTIONS = [
  { id: "inherit", label: "跟随主题", stack: "inherit" },
  {
    id: "sans",
    label: "无衬线",
    stack: '"Microsoft YaHei", "PingFang SC", "Noto Sans SC", sans-serif',
  },
  {
    id: "serif",
    label: "衬线",
    stack: '"SimSun", "Songti SC", "Noto Serif SC", serif',
  },
  {
    id: "kai",
    label: "楷体",
    stack: '"KaiTi", "Kaiti SC", "STKaiti", serif',
  },
  {
    id: "mono",
    label: "等宽",
    stack: '"Cascadia Mono", "Consolas", "Noto Sans Mono", monospace',
  },
];
const LYRICS_FONT_FAMILY_IDS = LYRICS_FONT_OPTIONS.map((option) => option.id);
const LYRICS_FONT_WEIGHT_OPTIONS = [
  { value: 400, label: "常规" },
  { value: 700, label: "加粗" },
];
const LYRICS_TEXT_ALIGN_OPTIONS = [
  { value: "center", label: "居中" },
  { value: "left", label: "左对齐" },
  { value: "right", label: "右对齐" },
];
const LYRIC_OFFSET_MIN = -5;
const LYRIC_OFFSET_MAX = 5;
const LYRIC_OFFSET_PRESETS = [
  { delta: -0.5, label: "-0.5s", title: "歌词提前 0.5 秒" },
  { delta: -0.1, label: "-0.1s", title: "歌词提前 0.1 秒" },
  { delta: null, label: "归零", title: "清除当前歌曲的歌词偏移" },
  { delta: 0.1, label: "+0.1s", title: "歌词延后 0.1 秒" },
  { delta: 0.5, label: "+0.5s", title: "歌词延后 0.5 秒" },
];

const lyricFontStack = (id) => {
  const option = LYRICS_FONT_OPTIONS.find((item) => item.id === id);
  return option ? option.stack : "inherit";
};

/** 单首歌的歌词偏移（秒），保留 0.1s 精度并限制在 ±5s。 */
const normalizeLyricOffset = (value) => {
  const number = Number(value);
  if (!Number.isFinite(number)) return 0;
  const rounded = Math.round(clamp(number, LYRIC_OFFSET_MIN, LYRIC_OFFSET_MAX) * 10) / 10;
  return Object.is(rounded, -0) ? 0 : rounded;
};

const formatLyricOffset = (value) => {
  const offset = normalizeLyricOffset(value);
  if (offset === 0) return "0s";
  return `${offset > 0 ? "+" : ""}${offset.toFixed(1)}s`;
};

function normalizeLyricOffsets(saved) {
  const out = {};
  if (!saved || typeof saved !== "object" || Array.isArray(saved)) return out;
  let count = 0;
  for (const [key, value] of Object.entries(saved)) {
    if (count >= 5000) break;
    const id = String(key || "").trim();
    if (!id) continue;
    const offset = normalizeLyricOffset(value);
    if (offset === 0) continue;
    out[id] = offset;
    count += 1;
  }
  return out;
}

const getLyricOffset = (offsets, songId) => {
  if (!offsets || typeof offsets !== "object" || Array.isArray(offsets)) return 0;
  const id = toId(songId);
  if (!id) return 0;
  return normalizeLyricOffset(offsets[id]);
};

/** 按 sRGB 亮度选一个能在强调色上读得清的前景色。 */
const contrastTextFor = (hex) => {
  const match = /^#?([0-9a-f]{6})$/i.exec(String(hex || "").trim());
  if (!match) return "#000000";
  const value = parseInt(match[1], 16);
  const r = ((value >> 16) & 255) / 255;
  const g = ((value >> 8) & 255) / 255;
  const b = (value & 255) / 255;
  const lin = (c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  const luma = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  return luma > 0.55 ? "#000000" : "#ffffff";
};

const WIDTH_MIN = 260;
const WIDTH_MAX = 440;
const COLLAPSED_WIDTH = 46;
const WIDTH_PRESETS = [
  { label: "紧凑", value: 260 },
  { label: "标准", value: 288 },
  { label: "宽", value: 360 },
];

const LYRICS_LINE_HEIGHT = 26;
const ROW_HEIGHT = 54;
// 浮层 / 弹窗退场动画时长（与 style.css 中的动画保持一致）。
const MENU_EXIT_MS = 180;
const DIALOG_EXIT_MS = 200;
// 对唱歌词左右行各自让出的对侧缩进（与 CSS 中 padding 的百分比保持一致）。
const DUET_SIDE_WIDTH_RATIO = 0.82;
const VIRTUALIZE_AFTER = 240;
const VIRTUAL_OVERSCAN = 8;

const FLOAT_WINDOW_ID = "right-sidebar-window";
/** 主窗口 → 独立窗口的状态快照（轮询）。BroadcastChannel 跨 storage partition 不互通。 */
const BRIDGE_KEY = "windowBridge";
/** 独立窗口 → 主窗口的消息队列（id 单调递增，主窗口按 id 消费）。 */
const WINDOW_MAILBOX_KEY = "windowMailbox";
/** 当前活动队列的轻量快照（窗口用它显示与主侧栏一致的队列，含专辑 / 时长）。 */
const WINDOW_QUEUE_KEY = "windowQueueSnapshot";
const FLOAT_MIN_WIDTH = 260;
const FLOAT_MAX_WIDTH = 600;
const FLOAT_MIN_HEIGHT = 480;
const FLOAT_MAX_HEIGHT = 1600;
const FLOAT_DEFAULT_WIDTH = 304;
const FLOAT_DEFAULT_HEIGHT = 760;
// 独立窗口收为窄条时的真实窗口宽度：Windows 上无边框窗口的最小实际宽度约 48px（46px 会被系统补到 48）。
const FLOAT_COLLAPSED_WIDTH = 48;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const classNames = (...parts) => parts.flat().filter(Boolean).join(" ");

const formatTime = (seconds) => {
  const total = Math.max(0, Math.floor(Number(seconds) || 0));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return `${m}:${String(s).padStart(2, "0")}`;
};

const toId = (value) => {
  if (value === null || value === undefined) return "";
  const text = String(value).trim();
  return text === "0" || text === "null" || text === "undefined" ? "" : text;
};

const TITLE_ARTIST_SEPARATOR = /^\s*[-–—:：|]\s*/;

const artistTitleCandidates = (song) => {
  if (!song) return [];
  const names = [];
  const add = (value) => {
    if (typeof value !== "string" && typeof value !== "number") return;
    const text = String(value).trim();
    if (text && !names.includes(text)) names.push(text);
  };
  for (const list of [song.artists, song.singers]) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      if (typeof item === "string") add(item);
      else if (item && typeof item === "object") add(item.name || item.title || item.nickname);
    }
  }
  for (const key of ["artist", "singer", "artistName"]) {
    if (typeof song[key] === "string") add(song[key]);
  }
  const baseNames = names.slice();
  if (baseNames.length > 1) {
    for (const separator of ["、", "/", " / ", " & ", "&", ", ", "，", " | "]) {
      add(baseNames.join(separator));
    }
  }
  return names;
};

/**
 * 去掉宿主标题里与下方歌手行重复的“歌手 - ”前缀。
 * 只有标题确实以某个已知歌手名开头、且紧跟分隔符时才剥离，并保留其余原始标题。
 */
const stripArtistPrefix = (title, artists) => {
  let text = String(title ?? "").trim();
  if (!text) return "";
  const list = Array.isArray(artists) ? artists : [artists];
  const candidates = [...new Set(list.map((value) => String(value ?? "").trim()).filter(Boolean))].sort(
    (a, b) => b.length - a.length,
  );
  for (const artist of candidates) {
    if (text.length <= artist.length) continue;
    if (text.slice(0, artist.length).toLowerCase() !== artist.toLowerCase()) continue;
    const rest = text.slice(artist.length);
    if (!TITLE_ARTIST_SEPARATOR.test(rest)) continue;
    const cleaned = rest.replace(TITLE_ARTIST_SEPARATOR, "").trim();
    if (cleaned) {
      text = cleaned;
      break;
    }
  }
  return text;
};

const songTitle = (song) => {
  const raw = song?.title || song?.name || "";
  const text = String(raw).trim();
  if (!text) return "未知歌曲";
  return stripArtistPrefix(text, artistTitleCandidates(song)) || text;
};

const songArtist = (song) => {
  if (!song) return "未知歌手";
  for (const list of [song.artists, song.singers]) {
    if (Array.isArray(list)) {
      const names = list
        .map((item) => {
          if (typeof item === "string") return item.trim();
          return String(item?.name || item?.title || item?.nickname || "").trim();
        })
        .filter(Boolean);
      if (names.length > 0) return names.join("、");
    }
  }
  const fallback = String(song.artist || song.singer || song.artistName || "").trim();
  return fallback || "未知歌手";
};

const songAlbum = (song) => {
  if (!song) return "";
  const raw = song.albumName || song.album?.name || song.album || "";
  return typeof raw === "string" ? raw.trim() : "";
};

/** 兼容秒 / 毫秒 / "mm:ss" 三种写法。 */
const songDuration = (song) => {
  if (!song) return 0;
  let raw = song.duration ?? song.dt ?? song.interval ?? song.length ?? 0;
  if (typeof raw === "string") {
    const text = raw.trim();
    if (text.includes(":")) {
      const parts = text.split(":").map((part) => Number(part));
      if (parts.every((part) => Number.isFinite(part))) {
        return parts.reduce((total, part) => total * 60 + part, 0);
      }
      return 0;
    }
    raw = Number(text);
  }
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) return 0;
  return value > 10000 ? value / 1000 : value;
};

const pickCoverUrl = (song) => {
  if (!song) return "";
  const raw =
    song.coverUrl ||
    song.cover ||
    song.albumCoverUrl ||
    song.album?.coverUrl ||
    song.album?.cover ||
    song.picUrl ||
    song.img ||
    "";
  let url = String(raw).trim();
  if (!url) return "";
  if (url.startsWith("//")) url = `https:${url}`;
  return url;
};

const getCoverUrl = (song) => {
  let url = pickCoverUrl(song);
  if (/^http:\/\//i.test(url)) url = url.replace(/^http:/i, "https:");
  return url;
};

/** 封面优先用 https；加载失败时可回退到这个原始地址（仅当原始地址是 http:// 时不同）。 */
const getCoverFallbackUrl = (song) => {
  const explicit =
    song && typeof song.coverFallbackUrl === "string" ? String(song.coverFallbackUrl).trim() : "";
  if (explicit) return explicit.startsWith("//") ? `https:${explicit}` : explicit;
  return pickCoverUrl(song);
};

/** 统一从歌曲对象里取 ID，兼容宿主不同的字段命名。 */
const songIdOf = (song) => {
  if (!song) return "";
  return (
    toId(song.id) ||
    toId(song.songId) ||
    toId(song.mixSongId) ||
    toId(song.fileId) ||
    toId(song.hash) ||
    toId(song.sourceId)
  );
};

const rowMatchesId = (song, id) => {
  if (!song || !id) return false;
  const candidates = [song.id, song.songId, song.mixSongId, song.fileId, song.hash, song.sourceId];
  return candidates.some((value) => {
    const text = toId(value);
    if (!text) return false;
    return text === id || (song.hash && text.toLowerCase() === id.toLowerCase());
  });
};

const sanitizeFloatBounds = (value) => {
  if (!value || typeof value !== "object") return null;
  const x = Number(value.x);
  const y = Number(value.y);
  const width = Number(value.width);
  const height = Number(value.height);
  if (![x, y, width, height].every((number) => Number.isFinite(number))) return null;
  return {
    x: Math.round(x),
    y: Math.round(y),
    width: Math.round(clamp(width, FLOAT_MIN_WIDTH, FLOAT_MAX_WIDTH)),
    height: Math.round(clamp(height, FLOAT_MIN_HEIGHT, FLOAT_MAX_HEIGHT)),
  };
};

/**
 * 贴边状态只保留左右边缘（上/下吸附在 v2.6.1 关闭）。
 * 旧版本可能保存了 "right+bottom" / "top" 等组合，这里统一收敛为 left / right / ""。
 */
const normalizeFloatEdge = (value) => {
  if (typeof value !== "string") return "";
  const parts = value.split(/[+,\s]+/).filter(Boolean);
  return parts.find((part) => part === "left" || part === "right") || "";
};

/* ------------------------------------------------------------------ */
/* 独立窗口几何（纯函数）                                              */
/* window.js 的贴边 / 恢复 / 持久化 / 兜底逻辑都用这里的纯函数计算，     */
/* 状态机分支因此可以直接用 node --test 覆盖，不需要 Electron 宿主。     */
/* ------------------------------------------------------------------ */

const FLOAT_SNAP_THRESHOLD = 26;

// 125% 缩放下非 4 的倍数的窗口宽高会被系统取整后回写，再次当作目标就会每次 +1；
// 收起 / 展开这类程序化尺寸统一对齐到 4 的倍数，避免反复切换慢慢“长高”。
const roundTo4 = (value) => Math.max(4, Math.round((Number(value) || 0) / 4) * 4);

const hasHorizontalEdge = (edge) => edge === "left" || edge === "right";

// 贴边侧边栏的完整目标：贴住左 / 右边缘、y = 工作区顶部、高度占满整个工作区。
const snappedFloatTarget = (side, width, area) => ({
  x: side === "left" ? area.left : area.left + area.width - width,
  y: area.top,
  width,
  height: area.height,
});

// 只吸附左 / 右边缘；上 / 下边缘不吸附。贴住左右后由 planFloatSettle 扩成满工作区高度的侧边栏。
const computeFloatSnap = (bounds, area, threshold = FLOAT_SNAP_THRESHOLD) => {
  let x = bounds.x;
  let edge = "";
  const dLeft = bounds.x - area.left;
  const dRight = area.left + area.width - (bounds.x + bounds.width);
  if (dLeft <= threshold && dLeft <= dRight) {
    x = area.left;
    edge = "left";
  } else if (dRight <= threshold) {
    x = area.left + area.width - bounds.width;
    edge = "right";
  }
  return { x, y: bounds.y, edge };
};

const clampFloatToArea = (bounds, area) => ({
  x: clamp(bounds.x, area.left, Math.max(area.left, area.left + area.width - bounds.width)),
  y: clamp(bounds.y, area.top, Math.max(area.top, area.top + area.height - bounds.height)),
  width: bounds.width,
  height: bounds.height,
});

const floatRestoreWidth = (restoreBounds) =>
  clamp(roundTo4(restoreBounds.width), FLOAT_MIN_WIDTH, FLOAT_MAX_WIDTH);

// 贴边宽度严格取设置值（260–440，设置滑块为 2px 步进）；不在这里主动做 4px 取整。
const snapWidthForSettings = (value) =>
  clamp(Math.round(Number(value) || WIDTH_MIN), WIDTH_MIN, WIDTH_MAX);

// 主窗口保存的 floatBounds 始终是未贴边恢复几何（展开宽度；贴边时 x 记在贴边位置，y / 高度仍是未贴边值）。
// 贴边时真实窗口是满高侧边栏，不能把满高 / 全宽尺寸写回，否则离开边缘或重启后回不到用户原来的大小。
const persistFloatBounds = ({ bounds, edge, restoreBounds, area }) => {
  const side = normalizeFloatEdge(edge);
  const width = floatRestoreWidth(restoreBounds);
  const height = clamp(roundTo4(restoreBounds.height), FLOAT_MIN_HEIGHT, FLOAT_MAX_HEIGHT);
  if (!hasHorizontalEdge(side)) {
    return { x: bounds.x, y: bounds.y, width, height };
  }
  return {
    x: side === "left" ? area.left : area.left + area.width - width,
    y: Math.round(restoreBounds.y),
    width,
    height,
  };
};

/**
 * settleBounds 的纯决策部分：给定当前 bounds、工作区、上一次提交的 bounds、当前贴边状态与恢复几何，
 * 算出这次要落到的 edge / target / 是否走动画过渡，以及推进后的未贴边恢复几何。
 * window.js 只负责执行（move / transition / 广播）。
 */
const planFloatSettle = ({ bounds, area, previousEdge, restoreBounds, previous }) => {
  const prev = previous || null;
  const dx = prev ? bounds.x - prev.x : 0;
  const dy = prev ? bounds.y - prev.y : 0;
  const dw = prev ? bounds.width - prev.width : 0;
  const dh = prev ? bounds.height - prev.height : 0;
  const sizeDelta = Math.max(Math.abs(dw), Math.abs(dh));
  const moved = Math.abs(dx) > 0 || Math.abs(dy) > 0;
  // 125% 缩放下 Windows 会舍入窗口矩形，移动时宽度可能抖动 1–3px；
  // 只有明显尺寸变化，或位置没变但尺寸变了，才算真正的 resize。
  const resized = sizeDelta > 4 || (!moved && sizeDelta > 0);
  const before = normalizeFloatEdge(previousEdge);
  const wasSnapped = hasHorizontalEdge(before);
  let edge = before;
  let target = { ...bounds };
  let transition = false;
  let nextRestore = restoreBounds;

  if (resized) {
    if (hasHorizontalEdge(edge)) {
      // 贴边状态缩放：宽度变化后继续贴边并保持满工作区高度；未贴边几何的宽度同步更新。
      nextRestore = { ...restoreBounds, width: roundTo4(bounds.width) };
      target = snappedFloatTarget(edge, roundTo4(bounds.width), area);
      transition = true;
    } else {
      target = clampFloatToArea({ ...bounds }, area);
      nextRestore = {
        x: target.x,
        y: target.y,
        width: roundTo4(target.width),
        height: roundTo4(target.height),
      };
    }
  } else {
    const snapped = computeFloatSnap(bounds, area);
    edge = snapped.edge;
    if (hasHorizontalEdge(edge)) {
      if (!wasSnapped) {
        // 首次贴边（或重新贴边）：记录贴边前的未贴边高度 / y / 宽度，之后离开边缘恢复它。
        // 宽 / 高取一直维护的恢复几何，而不是当前可能被系统取整 ±2px 的 bounds，避免每次贴边都“长胖”。
        const width = floatRestoreWidth(restoreBounds);
        nextRestore = {
          x: edge === "left" ? area.left : area.left + area.width - width,
          y: bounds.y,
          width,
          height: roundTo4(restoreBounds.height),
        };
      }
      target = snappedFloatTarget(edge, floatRestoreWidth(restoreBounds), area);
      transition = true;
    } else if (wasSnapped) {
      // 离开左 / 右边缘：恢复未贴边高度，纵向停在当前拖拽位置（按恢复高度夹紧）。
      const width = floatRestoreWidth(restoreBounds);
      const height = Math.min(
        roundTo4(restoreBounds.height),
        Math.max(FLOAT_MIN_HEIGHT, Math.floor(area.height / 4) * 4),
      );
      const y = clamp(bounds.y, area.top, Math.max(area.top, area.top + area.height - height));
      target = { x: bounds.x, y, width, height };
      nextRestore = {
        x: target.x,
        y: target.y,
        width: roundTo4(target.width),
        height: roundTo4(target.height),
      };
      transition = true;
    } else {
      // 未贴边普通移动：保持用户尺寸，刷新未贴边几何。
      target = { ...bounds };
      nextRestore = { ...restoreBounds, x: bounds.x, y: bounds.y };
    }
  }

  return { edge, target, transition, restoreBounds: nextRestore };
};

// settle 执行完之后：只有未贴边时才把实际 x / y 写回恢复几何；贴边期间保持贴边前记录的未贴边几何。
const applyFloatSettleActual = (restoreBounds, edge, actual) =>
  hasHorizontalEdge(normalizeFloatEdge(edge)) ? restoreBounds : { ...restoreBounds, x: actual.x, y: actual.y };

// 贴边状态下窗口是否已经不再是“满工作区侧边栏 / 48px 窄条”（pollBounds 兜底用）。
const floatNeedsSnapLayout = (bounds, area, side, width) => {
  const snappedSide = normalizeFloatEdge(side);
  if (!hasHorizontalEdge(snappedSide)) return false;
  const target = snappedFloatTarget(snappedSide, width, area);
  return (
    Math.abs(bounds.height - target.height) > 1 ||
    Math.abs(bounds.y - target.y) > 1 ||
    Math.abs(bounds.width - target.width) > 1 ||
    Math.abs(bounds.x - target.x) > 1
  );
};

const floatNeedsWorkAreaFit = (bounds, area, collapsed = false) => {
  if (!bounds || !area) return false;
  if (collapsed) return true;
  return (
    bounds.width > area.width + 1 ||
    bounds.height > area.height + 1 ||
    bounds.x < area.left - 1 ||
    bounds.y < area.top - 1 ||
    bounds.x + bounds.width > area.left + area.width + 1 ||
    bounds.y + bounds.height > area.top + area.height + 1
  );
};

const canRunWindowWorkAreaFit = (state = {}) =>
  !state.stopped &&
  !state.pointerInteraction &&
  !state.afterInteractionTimer &&
  !state.fittingToWorkArea &&
  !state.snapAnimating;

// 未贴边窗口超出工作区时收回工作区（fitWindowToWorkArea 的纯几何部分）。
// collapsed=true 表示异常状态下仍是窄条却没有贴边，先按展开宽度处理。
const clampFloatWindowToArea = ({ bounds, area, collapsed = false, expandedWidth = FLOAT_MIN_WIDTH }) => {
  let next = { ...bounds };
  let changed = false;
  const maxHeight = Math.max(1, Math.floor(area.height / 4) * 4);
  const maxWidth = Math.max(1, Math.floor(area.width / 4) * 4);
  if (collapsed) {
    next.width = expandedWidth;
    changed = true;
  }
  if (next.width > area.width + 1) {
    next.width = Math.min(maxWidth, FLOAT_MAX_WIDTH);
    changed = true;
  }
  if (next.height > area.height + 1) {
    next.height = Math.min(maxHeight, FLOAT_MAX_HEIGHT);
    changed = true;
  }
  const clampedY = clamp(next.y, area.top, Math.max(area.top, area.top + area.height - next.height));
  if (clampedY !== next.y) {
    next.y = clampedY;
    changed = true;
  }
  const clampedX = clamp(next.x, area.left, Math.max(area.left, area.left + area.width - next.width));
  if (clampedX !== next.x) {
    next.x = clampedX;
    changed = true;
  }
  return { next, changed };
};

/**
 * 歌词滚轮平滑滚动的一帧位置：按帧间隔 dt 做指数缓动（帧率无关），
 * 返回当前 scrollTop 应向目标逼近到的位置。
 */
const computeWheelScrollStep = (current, target, dtMs, timeConstant = 90) => {
  const from = Number(current) || 0;
  const to = Number(target) || 0;
  const dt = clamp(Number(dtMs) || 16, 1, 48);
  const tau = Math.max(1, Number(timeConstant) || 90);
  return from + (to - from) * (1 - Math.exp(-dt / tau));
};

/**
 * 队列桥签名：除了队列 ID 与数量，还覆盖队列标题、当前活动项和每首歌的
 * 元数据。只要重命名播放列表或歌曲标题 / 歌手 / 专辑 / 封面 / 时长变化，
 * 签名就会变化，独立窗口下次写桥时会拿到新数据。
 */
function queueBridgeSignature(queues, activeId) {
  const list = Array.isArray(queues) ? queues : [];
  const currentId = toId(activeId);
  const songPart = (song) =>
    [
      songIdOf(song),
      songTitle(song),
      songArtist(song),
      songAlbum(song),
      songDuration(song),
      getCoverUrl(song),
      getCoverFallbackUrl(song),
    ].join("\u0001");
  return JSON.stringify({
    active: currentId,
    queues: list.map((queue) => {
      const id = toId(queue?.id ?? queue?.queueId);
      return {
        id,
        title: String(queue?.title || "播放列表"),
        count: Number(queue?.songCount ?? queue?.songs?.length ?? 0) || 0,
        active: id === currentId,
        songs: Array.isArray(queue?.songs) ? queue.songs.map(songPart) : [],
      };
    }),
  });
}

const lyricTextUnits = (text) => {
  let units = 0;
  for (const char of String(text || "")) {
    units += char.codePointAt(0) > 0x2e80 ? 1 : 0.56;
  }
  return units;
};

/** 长歌词虚拟化时，未测量行的保守行高估算（真实高度渲染后会覆盖）。 */
function estimateLyricRowHeight(line, options = {}) {
  const fontSize = Math.max(1, Number(options.fontSize) || 13);
  const lineHeight = Math.max(1, Number(options.lineHeight) || 2);
  const width = Math.max(40, Number(options.width) || 240);
  const linesFor = (text, size) =>
    Math.max(1, Math.ceil(lyricTextUnits(text) / Math.max(1, width / size)));
  let height = linesFor(line?.text, fontSize) * fontSize * lineHeight + 10;
  const subSize = fontSize * 0.84;
  if (options.translation) {
    const translated = String(line?.translated ?? "").trim();
    if (translated) height += linesFor(translated, subSize) * subSize * 1.38 + 2;
  }
  if (options.romanization) {
    const romanized = String(line?.romanized ?? "").trim();
    if (romanized) height += linesFor(romanized, subSize) * subSize * 1.38 + 2;
  }
  return Math.max(26, Math.ceil(height));
}

/** 根据前缀位置数组计算虚拟列表需要渲染的 [start, end) 行号区间。 */
function computeLyricVirtualWindow(
  tops,
  heights,
  scrollTop,
  viewportHeight,
  pad = 0,
  overscan = VIRTUAL_OVERSCAN,
) {
  const count = Array.isArray(tops) ? tops.length : 0;
  if (!count) return { start: 0, end: 0 };
  const top = Math.max(0, Number(scrollTop) || 0);
  const bottom = top + Math.max(0, Number(viewportHeight) || 0);
  const rowTop = (index) => (Number(pad) || 0) + (Number(tops[index]) || 0);
  const rowHeight = (index) => Math.max(0, Number(heights?.[index]) || 0);
  let first = 0;
  while (first < count - 1 && rowTop(first) + rowHeight(first) < top) first += 1;
  let last = first;
  while (last < count - 1 && rowTop(last) + rowHeight(last) < bottom) last += 1;
  const extra = Math.max(0, Math.round(Number(overscan) || 0));
  return {
    start: Math.max(0, first - extra),
    end: Math.min(count, last + 1 + extra),
  };
}

/** 歌词内容签名：只比较文本、时间与翻译/罗马音，忽略播放时的 currentIndex 更新。 */
function lyricLinesSignature(lines) {
  const list = Array.isArray(lines) ? lines : [];
  let hash = 2166136261;
  const feed = (value) => {
    const text = value === null || value === undefined ? "" : String(value);
    for (let index = 0; index < text.length; index += 1) {
      hash ^= text.charCodeAt(index);
      hash = Math.imul(hash, 16777619);
    }
    hash ^= 31;
    hash = Math.imul(hash, 16777619);
  };
  feed(list.length);
  for (const line of list) {
    feed(line?.time);
    feed(line?.text);
    feed(line?.translated);
    feed(line?.romanized);
  }
  return `${list.length}:${hash >>> 0}`;
}

/* -------------------------------------------------------------------------- */
/* 对唱歌词：从歌词文本的角色标签推断声部（EchoMusic 的歌词快照没有声部字段）   */
/* -------------------------------------------------------------------------- */

const DUET_CHORUS_WORDS = new Set([
  "合",
  "合唱",
  "齐唱",
  "全体",
  "两人",
  "二人",
  "双人",
  "一起",
  "对唱",
  "both",
  "all",
  "everyone",
  "chorus",
  "together",
  "duet",
]);
const DUET_MALE_WORDS = new Set(["男", "男声", "男歌手", "男生", "男方", "他", "male", "boy", "man", "he"]);
const DUET_FEMALE_WORDS = new Set(["女", "女声", "女歌手", "女生", "女方", "她", "female", "girl", "woman", "she"]);
const DUET_ROLE_WORDS = [
  "男歌手",
  "女歌手",
  "男声",
  "女声",
  "男生",
  "女生",
  "男方",
  "女方",
  "合唱",
  "齐唱",
  "全体",
  "两人",
  "二人",
  "双人",
  "一起",
  "对唱",
  "male",
  "female",
  "woman",
  "girl",
  "boy",
  "man",
  "chorus",
  "everyone",
  "together",
  "both",
  "duet",
  "all",
  "he",
  "she",
  "男",
  "女",
  "他",
  "她",
  "甲",
  "乙",
  "合",
  "a",
  "b",
];
const DUET_ROLE_PATTERN = DUET_ROLE_WORDS.slice()
  .sort((a, b) => b.length - a.length)
  .join("|");
const DUET_LEADING_BRACKET_RE = new RegExp(
  "^\\s*[\\(（\\[【]\\s*(" + DUET_ROLE_PATTERN + ")\\s*[\\)）\\]】]\\s*[:：\\-–—]?\\s*",
  "i",
);
const DUET_LEADING_SEPARATOR_RE = new RegExp(
  "^\\s*(" + DUET_ROLE_PATTERN + ")\\s*[:：\\-–—]\\s*",
  "i",
);
const DUET_TRAILING_BRACKET_RE = new RegExp(
  "\\s*[\\(（\\[【]\\s*(" + DUET_ROLE_PATTERN + ")\\s*[\\)）\\]】]\\s*$",
  "i",
);

const duetRoleCategory = (word) => {
  const value = String(word || "").trim().toLowerCase();
  if (!value) return "";
  if (DUET_CHORUS_WORDS.has(value)) return "chorus";
  if (DUET_MALE_WORDS.has(value)) return "male";
  if (DUET_FEMALE_WORDS.has(value)) return "female";
  if (value === "甲" || value === "a") return "a";
  if (value === "乙" || value === "b") return "b";
  return "";
};

/**
 * 解析歌词行首 / 行尾的角色标签（男：/ 女声：/（合）/ [A] / Male: …）。
 * 只认“标签后带冒号或短横”或“括号包裹”的写法，避免把“男人的好”误判成角色。
 */
const parseLyricRoleTag = (text) => {
  const source = String(text ?? "");
  if (!source.trim()) return { text: source, role: "", label: "" };
  let match = source.match(DUET_LEADING_BRACKET_RE);
  if (!match) match = source.match(DUET_LEADING_SEPARATOR_RE);
  if (match) {
    const role = duetRoleCategory(match[1]);
    if (role) {
      const cleaned = source.slice(match[0].length).trim();
      // 只有标签、没有歌词文本时(如单独一行的“男：”)标记为 standalone，由布局隐藏该行并作为段落标记。
      return { text: cleaned, role, label: match[1], standalone: !cleaned };
    }
  }
  const tail = source.match(DUET_TRAILING_BRACKET_RE);
  if (tail) {
    const role = duetRoleCategory(tail[1]);
    if (role) {
      const cleaned = source.slice(0, source.length - tail[0].length).trim();
      return { text: cleaned, role, label: tail[1], standalone: !cleaned };
    }
  }
  return { text: source, role: "", label: "", standalone: false };
};

/**
 * 构建对唱歌词布局：至少出现两个不同单人角色才启用。
 * 先出现的单人角色 → 左对齐（Apple Music 的第一位声部在左）；另一位 → 右对齐（第二位在右）；
 * 合 / 合唱 → 居中；无标签的续行沿用最近一次单人角色的方向，首个角色之前则居中。
 */
const buildDuetLayout = (lines) => {
  const list = Array.isArray(lines) ? lines : [];
  const parsed = list.map((line) => parseLyricRoleTag(line?.text ?? ""));
  const soloOrder = [];
  for (const item of parsed) {
    if (item.role && item.role !== "chorus" && !soloOrder.includes(item.role)) soloOrder.push(item.role);
  }
  if (soloOrder.length < 2) {
    return {
      duet: false,
      lines: list.map((line) => ({
        text: String(line?.text ?? ""),
        alignment: "center",
        role: "",
        hidden: false,
      })),
    };
  }
  const sideOf = new Map();
  sideOf.set(soloOrder[0], "left");
  sideOf.set(soloOrder[1], "right");
  let lastSide = "center";
  const out = list.map((line, index) => {
    const raw = String(line?.text ?? "");
    const item = parsed[index];
    if (item.role === "chorus") {
      // 单独一行的“合：”是段落标记：后续无标签行也居中；行内 “合：歌词” 只影响本行。
      if (item.standalone) lastSide = "center";
      return { text: item.text, alignment: "center", role: "chorus", hidden: item.standalone };
    }
    if (item.role && sideOf.has(item.role)) {
      lastSide = sideOf.get(item.role);
      return { text: item.text, alignment: lastSide, role: item.role, hidden: item.standalone };
    }
    if (item.role) {
      // 第三个及之后的单人角色：居中显示，但不改变上一位角色的左右延续。
      return { text: item.text, alignment: "center", role: item.role, hidden: item.standalone };
    }
    return { text: raw, alignment: lastSide, role: "", hidden: false };
  });
  return { duet: true, lines: out, sides: { left: soloOrder[0], right: soloOrder[1] } };
};

/**
 * 把歌词原始行号映射到实际渲染的可见行号：单独成行的角色标记会被对唱布局隐藏，
 * 不能再用原始行号直接索引 DOM 节点。隐藏行优先落到下一条可见行，末尾则回落到上一条。
 */
const resolveVisibleLyricIndex = (hiddenFlags, targetIndex) => {
  const hidden = Array.isArray(hiddenFlags) ? hiddenFlags : [];
  if (hidden.length === 0) return Math.max(0, Math.floor(Number(targetIndex) || 0));
  const count = hidden.length;
  const index = clamp(Math.floor(Number(targetIndex) || 0), 0, count - 1);
  if (!hidden[index]) return index;
  for (let next = index + 1; next < count; next += 1) {
    if (!hidden[next]) return next;
  }
  for (let previous = index - 1; previous >= 0; previous -= 1) {
    if (!hidden[previous]) return previous;
  }
  return -1;
};

const computeVirtualLyricTarget = (
  layout,
  targetIndex,
  hiddenFlags = [],
  viewportHeight = 0,
  pad = 0,
) => {
  const visibleIndex = resolveVisibleLyricIndex(hiddenFlags, targetIndex);
  if (visibleIndex < 0) return null;
  const tops = Array.isArray(layout?.tops) ? layout.tops : [];
  const heights = Array.isArray(layout?.heights) ? layout.heights : [];
  const top = Number(tops[visibleIndex]) || 0;
  const height = Number(heights[visibleIndex]) || 0;
  return Math.max(
    0,
    (Number(pad) || 0) + top - ((Number(viewportHeight) || 0) - height) / 2,
  );
};

/** 三行小歌词按上半区实际可用高度决定是否自动隐藏；0 表示尚未测量完成。 */
const shouldAutoHideSmallLyrics = (baseNowHeight, compactNowHeight, stripNeedHeight) =>
  baseNowHeight > 0 &&
  compactNowHeight > 0 &&
  baseNowHeight < compactNowHeight + stripNeedHeight;

const shouldUseCompactLyricSubs = (baseNowHeight, hasVisibleSubs) =>
  Boolean(hasVisibleSubs) && Number(baseNowHeight) > 0 && Number(baseNowHeight) < 480;

/** 队列某一行在可视区是否完整可见（与“回到正在播放”按钮的显示条件一致）。 */
const isQueueRowFullyVisible = (position, scrollTop, viewportHeight) => {
  if (!Number.isFinite(position) || position < 0) return false;
  const top = Math.max(0, Number(scrollTop) || 0);
  const height = Math.max(0, Number(viewportHeight) || 0);
  const rowTop = position * ROW_HEIGHT;
  return rowTop >= top - 1 && rowTop + ROW_HEIGHT <= top + height + 1;
};

/**
 * 切歌时是否自动跟随队列：上一首仍完整可见（用户正在看当前歌）或此前没有当前歌时才跟随。
 * 用户手动滚动到队列别处时不打断浏览，由“回到正在播放”按钮负责一键返回。
 */
const shouldFollowActiveChange = (prevPosition, nextPosition, scrollTop, viewportHeight) => {
  if (!Number.isFinite(nextPosition) || nextPosition < 0) return false;
  if (!Number.isFinite(prevPosition) || prevPosition < 0) return true;
  return isQueueRowFullyVisible(prevPosition, scrollTop, viewportHeight);
};

/** 旧版本 prefs 只有 width / rotateCover / collapsed，这里逐项校验并补齐默认值。 */
function normalizePrefs(saved) {
  const out = { ...DEFAULT_SETTINGS, floatBounds: null, lyricOffsets: {} };
  if (!saved || typeof saved !== "object") return out;

  if (saved.width !== undefined && saved.width !== null && Number.isFinite(Number(saved.width))) {
    out.width = clamp(Math.round(Number(saved.width) / 2) * 2, WIDTH_MIN, WIDTH_MAX);
  }
  if (typeof saved.rotateCover === "boolean") out.rotateCover = saved.rotateCover;
  if (typeof saved.collapsed === "boolean") out.collapsed = saved.collapsed;
  if (typeof saved.queueCover === "boolean") out.queueCover = saved.queueCover;
  if (typeof saved.lyricsVisible === "boolean") out.lyricsVisible = saved.lyricsVisible;
  if (saved.lyricJumpMode === "single" || saved.lyricJumpMode === "double") {
    out.lyricJumpMode = saved.lyricJumpMode;
  }
  if (typeof saved.lyricsTranslation === "boolean") out.lyricsTranslation = saved.lyricsTranslation;
  if (typeof saved.lyricsRomanization === "boolean") out.lyricsRomanization = saved.lyricsRomanization;
  if (saved.lyricsFontSize !== undefined && Number.isFinite(Number(saved.lyricsFontSize))) {
    out.lyricsFontSize = clamp(Math.round(Number(saved.lyricsFontSize)), 11, 20);
  }
  if (saved.lyricsLineHeight !== undefined && Number.isFinite(Number(saved.lyricsLineHeight))) {
    out.lyricsLineHeight = clamp(Math.round(Number(saved.lyricsLineHeight) * 100) / 100, 1.2, 2.4);
  }
  if (typeof saved.lyricsFontFamily === "string" && LYRICS_FONT_FAMILY_IDS.includes(saved.lyricsFontFamily)) {
    out.lyricsFontFamily = saved.lyricsFontFamily;
  }
  if (saved.lyricsFontWeight !== undefined && Number.isFinite(Number(saved.lyricsFontWeight))) {
    // 旧版四档（400/500/600/700）在系统字体下实际只有常规/加粗两种视觉：
    // 500 落到 400、600 落到 700；这里把旧值直接收敛到两项。
    out.lyricsFontWeight = Number(saved.lyricsFontWeight) >= 600 ? 700 : 400;
  }
  if (saved.lyricsTextAlign === "left" || saved.lyricsTextAlign === "center" || saved.lyricsTextAlign === "right") {
    out.lyricsTextAlign = saved.lyricsTextAlign;
  }
  out.lyricOffsets = normalizeLyricOffsets(saved.lyricOffsets);
  if (saved.lyricsPanelBlur !== undefined && Number.isFinite(Number(saved.lyricsPanelBlur))) {
    out.lyricsPanelBlur = clamp(Math.round(Number(saved.lyricsPanelBlur)), 0, 24);
  }
  if (typeof saved.coverBackdropBlur === "boolean") out.coverBackdropBlur = saved.coverBackdropBlur;
  if (saved.panelView === "queue" || saved.panelView === "lyrics") out.panelView = saved.panelView;
  if (THEME_ACCENT_IDS.includes(saved.themeAccent)) out.themeAccent = saved.themeAccent;
  if (typeof saved.themeAccentColor === "string" && /^#[0-9a-f]{6}$/i.test(saved.themeAccentColor)) {
    out.themeAccentColor = saved.themeAccentColor;
  }
  if (saved.themeBackgroundOpacity !== undefined && Number.isFinite(Number(saved.themeBackgroundOpacity))) {
    out.themeBackgroundOpacity = clamp(Math.round(Number(saved.themeBackgroundOpacity)), 40, 100);
  }
  if (typeof saved.detached === "boolean") out.detached = saved.detached;
  out.floatBounds = sanitizeFloatBounds(saved.floatBounds);
  out.floatEdge = normalizeFloatEdge(saved.floatEdge);
  if (typeof saved.floatAlwaysOnTop === "boolean") out.floatAlwaysOnTop = saved.floatAlwaysOnTop;
  if (saved.floatOpacity !== undefined && Number.isFinite(Number(saved.floatOpacity))) {
    out.floatOpacity = clamp(Math.round(Number(saved.floatOpacity)), 40, 100);
  }
  if (saved.floatRadius !== undefined && Number.isFinite(Number(saved.floatRadius))) {
    out.floatRadius = clamp(Math.round(Number(saved.floatRadius)), 0, 24);
  }
  if (typeof saved.floatMini === "boolean") out.floatMini = saved.floatMini;
  if (typeof saved.floatCollapsed === "boolean") out.floatCollapsed = saved.floatCollapsed;
  return out;
}

const ICONS = {
  play: {
    fill: true,
    nodes: [
      [
        "path",
        {
          d: "M8 5.35v13.3c0 .93 1.02 1.5 1.82.98l10.45-6.65c.75-.48.75-1.57 0-2.05L9.82 4.37C9.02 3.85 8 4.42 8 5.35Z",
        },
      ],
    ],
  },
  pause: {
    fill: true,
    nodes: [
      ["rect", { x: 6.1, y: 4.8, width: 4.3, height: 14.4, rx: 1.5 }],
      ["rect", { x: 13.6, y: 4.8, width: 4.3, height: 14.4, rx: 1.5 }],
    ],
  },
  prev: {
    fill: false,
    nodes: [
      ["path", { d: "M19.2 5.4 9.3 12l9.9 6.6V5.4Z" }],
      ["path", { d: "M5.3 5.2v13.6" }],
    ],
  },
  next: {
    fill: false,
    nodes: [
      ["path", { d: "M4.8 5.4 14.7 12l-9.9 6.6V5.4Z" }],
      ["path", { d: "M18.7 5.2v13.6" }],
    ],
  },
  heart: {
    fill: false,
    nodes: [
      [
        "path",
        {
          d: "M12 20.35s-7.4-4.35-9.18-8.65C1.3 8.15 3.55 4.95 6.82 4.95c2.06 0 3.72 1.08 5.18 2.78 1.46-1.7 3.12-2.78 5.18-2.78 3.27 0 5.52 3.2 4 6.75C19.4 16 12 20.35 12 20.35Z",
        },
      ],
    ],
  },
  heartFilled: {
    fill: true,
    nodes: [
      [
        "path",
        {
          d: "M12 20.35s-7.4-4.35-9.18-8.65C1.3 8.15 3.55 4.95 6.82 4.95c2.06 0 3.72 1.08 5.18 2.78 1.46-1.7 3.12-2.78 5.18-2.78 3.27 0 5.52 3.2 4 6.75C19.4 16 12 20.35 12 20.35Z",
        },
      ],
    ],
  },
  sequential: {
    fill: false,
    nodes: [
      ["path", { d: "M4 7h10" }],
      ["path", { d: "M4 12h8" }],
      ["path", { d: "M4 17h6" }],
      ["path", { d: "m15.5 8.5 3.5 3.5-3.5 3.5" }],
    ],
  },
  repeat: {
    fill: false,
    nodes: [
      ["path", { d: "m17 2.8 3.8 3.8L17 10.4" }],
      ["path", { d: "M3.6 11.2V10a3.4 3.4 0 0 1 3.4-3.4h13.8" }],
      ["path", { d: "m7 21.2-3.8-3.8L7 13.6" }],
      ["path", { d: "M20.4 12.8V14a3.4 3.4 0 0 1-3.4 3.4H3.2" }],
    ],
  },
  repeatOne: {
    fill: false,
    nodes: [
      ["path", { d: "m17 2.8 3.8 3.8L17 10.4" }],
      ["path", { d: "M3.6 11.2V10a3.4 3.4 0 0 1 3.4-3.4h13.8" }],
      ["path", { d: "m7 21.2-3.8-3.8L7 13.6" }],
      ["path", { d: "M20.4 12.8V14a3.4 3.4 0 0 1-3.4 3.4H3.2" }],
      ["path", { d: "M10.9 10.2h1.25v4.1" }],
    ],
  },
  shuffle: {
    fill: false,
    nodes: [
      ["path", { d: "M16 3.2h4.6v4.6" }],
      ["path", { d: "M4.2 19.8 20.6 3.4" }],
      ["path", { d: "M20.6 16.2v4.6H16" }],
      ["path", { d: "m15 15 5.6 5.8" }],
      ["path", { d: "m4.2 4.2 4.9 5.1" }],
    ],
  },
  speaker: {
    fill: false,
    nodes: [
      ["path", { d: "M4 9.4v5.2h3.3l4.5 3.8V5.6L7.3 9.4H4Z" }],
      ["path", { d: "M15.6 9.4a3.7 3.7 0 0 1 0 5.2" }],
      ["path", { d: "M18.2 6.8a7.4 7.4 0 0 1 0 10.4" }],
    ],
  },
  mute: {
    fill: false,
    nodes: [
      ["path", { d: "M4 9.4v5.2h3.3l4.5 3.8V5.6L7.3 9.4H4Z" }],
      ["path", { d: "m15.6 9.5 5 5" }],
      ["path", { d: "m20.6 9.5-5 5" }],
    ],
  },
  lyrics: {
    fill: false,
    nodes: [
      ["path", { d: "M4 6.3h16" }],
      ["path", { d: "M4 11h11.5" }],
      ["path", { d: "M4 15.7h8.5" }],
      ["path", { d: "M18.8 16.2V8.4l2.7-.7v7.6" }],
      ["circle", { cx: 17.2, cy: 16.3, r: 1.9 }],
      ["circle", { cx: 19.9, cy: 15.3, r: 1.9 }],
    ],
  },
  music: {
    fill: false,
    nodes: [
      ["path", { d: "M9 17.5V5.2l11-2v12.3" }],
      ["circle", { cx: 6, cy: 17.5, r: 3 }],
      ["circle", { cx: 17, cy: 15.5, r: 3 }],
    ],
  },
  search: {
    fill: false,
    nodes: [
      ["circle", { cx: 11, cy: 11, r: 6.4 }],
      ["path", { d: "m15.8 15.8 4.3 4.3" }],
    ],
  },
  close: {
    fill: false,
    nodes: [
      ["path", { d: "M6.2 6.2 17.8 17.8" }],
      ["path", { d: "M17.8 6.2 6.2 17.8" }],
    ],
  },
  locate: {
    fill: false,
    nodes: [
      ["circle", { cx: 12, cy: 12, r: 6.3 }],
      ["circle", { cx: 12, cy: 12, r: 1.4 }],
      ["path", { d: "M12 2.9v3.2" }],
      ["path", { d: "M12 17.9v3.2" }],
      ["path", { d: "M2.9 12h3.2" }],
      ["path", { d: "M17.9 12h3.2" }],
    ],
  },
  chevronsRight: {
    fill: false,
    nodes: [
      ["path", { d: "m6.8 6.2 5.8 5.8-5.8 5.8" }],
      ["path", { d: "m13.4 6.2 5.8 5.8-5.8 5.8" }],
    ],
  },
  chevronsLeft: {
    fill: false,
    nodes: [
      ["path", { d: "m10.6 6.2-5.8 5.8 5.8 5.8" }],
      ["path", { d: "m17.2 6.2-5.8 5.8 5.8 5.8" }],
    ],
  },
  expand: {
    fill: false,
    nodes: [["path", { d: "m6.5 9.5 5.5 5.5 5.5-5.5" }]],
  },
  detach: {
    fill: false,
    nodes: [
      ["rect", { x: 3.2, y: 5.2, width: 11.5, height: 14.3, rx: 2.2 }],
      ["path", { d: "M15.5 4.5H20V9" }],
      ["path", { d: "m20 4.5-6.6 6.6" }],
    ],
  },
  // 收为窄条：左右两侧箭头向中间收拢（与“停靠回主界面”的单向箭头 + 停靠栏明显区分）。
  railCollapse: {
    fill: false,
    nodes: [
      ["path", { d: "M4 12h6" }],
      ["path", { d: "m7 9 3 3-3 3" }],
      ["path", { d: "M20 12h-6" }],
      ["path", { d: "m17 9-3 3 3 3" }],
    ],
  },
  // 停靠回主界面右侧：右侧竖条 + 指向停靠栏的箭头。
  dockRight: {
    fill: false,
    nodes: [
      ["path", { d: "M20 4.5v15" }],
      ["path", { d: "M4 12h11.5" }],
      ["path", { d: "m11.5 7.8 4.2 4.2-4.2 4.2" }],
    ],
  },
};

const PLAY_MODES = [
  { id: "list", label: "列表循环", icon: "repeat" },
  { id: "sequential", label: "顺序播放", icon: "sequential" },
  { id: "random", label: "随机播放", icon: "shuffle" },
  { id: "single", label: "单曲循环", icon: "repeatOne" },
];

/**
 * 生成侧栏 UI 组件。env = { ctx, settings, vue, openLyricsPage, windowMode }。
 * ctx 只需要 player / playlist / lyrics / toast 四块能力。
 */
function createSidebarUI(env) {
  const ctx = env.ctx;
  const settings = env.settings;
  const vue = env.vue || {};
  const windowMode = Boolean(env.windowMode);
  const {
    h,
    defineComponent,
    ref,
    reactive,
    computed,
    watch,
    nextTick,
    onMounted,
    onBeforeUnmount,
  } = vue;

  const openLyricsPage = typeof env.openLyricsPage === "function" ? env.openLyricsPage : () => {};
  // 独立窗口专用：贴边收窄条状态（windowMode 下由 window.js 持有并控制真实窗口宽度）。
  const windowCollapsedRef = env.windowCollapsed || null;
  const windowEdgeRef = env.windowEdge || null;
  // 独立窗口专用：停靠握手状态（dockPending）与停靠触发（dockWindow）。
  const windowDockPendingRef = env.windowDockPending || null;
  const dockWindow = typeof env.dockWindow === "function" ? env.dockWindow : () => {};
  const setWindowCollapsed =
    typeof env.setWindowCollapsed === "function" ? env.setWindowCollapsed : () => {};
  const readCurrentTrack = () => ctx.player.currentTrack?.value ?? null;

  const renderIcon = (name, size = 20, strokeWidth = 1.8) => {
    const def = ICONS[name] || ICONS.music;
    return h(
      "svg",
      {
        class: "ers-icon",
        width: size,
        height: size,
        viewBox: "0 0 24 24",
        fill: def.fill ? "currentColor" : "none",
        stroke: def.fill ? "none" : "currentColor",
        "stroke-width": def.fill ? undefined : strokeWidth,
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        "aria-hidden": "true",
        focusable: "false",
      },
      def.nodes.map(([tag, attrs]) => h(tag, attrs)),
    );
  };

  /* ------------------------------------------------------------------ */
  /* 共享歌词数据：主侧栏歌词条、歌词面板、折叠窄条共用                    */
  /* ------------------------------------------------------------------ */

  const lyricSnapshot = ref(null);
  const viewState = reactive({
    panel: settings.panelView === "lyrics" ? "lyrics" : "queue",
    jumpOverride: -1,
    followNonce: 0,
  });
  let lyricsDisposed = false;
  let lyricSubStop = null;
  let jumpTimer = 0;

  const trackKey = computed(() => {
    const track = readCurrentTrack();
    return toId(track?.id) || toId(track?.hash) || toId(ctx.player.currentTrackId?.value) || "";
  });
  const trackIds = computed(() => {
    const track = readCurrentTrack();
    const candidates = [
      toId(ctx.player.currentTrackId?.value),
      toId(track?.id),
      toId(track?.hash),
      toId(track?.mixSongId),
      toId(track?.songId),
      toId(track?.sourceId),
    ];
    return new Set(candidates.filter(Boolean).map((value) => value.toLowerCase()));
  });

  const loadLyricSnapshot = async () => {
    try {
      const snapshot = await ctx.lyrics?.getSnapshot?.();
      if (!lyricsDisposed && snapshot) lyricSnapshot.value = snapshot;
    } catch (error) {
      console.warn("[echo-right-sidebar] 读取歌词失败", error);
    }
  };
  void loadLyricSnapshot();

  try {
    const stop = ctx.lyrics?.onSnapshot?.((snapshot) => {
      if (!lyricsDisposed && snapshot) lyricSnapshot.value = snapshot;
    });
    if (typeof stop === "function") lyricSubStop = stop;
  } catch (error) {
    console.warn("[echo-right-sidebar] 订阅歌词失败", error);
  }

  const stopTrackWatch = watch(trackKey, () => {
    if (!readCurrentTrack()) {
      lyricSnapshot.value = null;
      return;
    }
    void loadLyricSnapshot();
  });

  const matchedLyric = computed(() => {
    const snapshot = lyricSnapshot.value;
    if (!snapshot || !Array.isArray(snapshot.lines)) return null;
    const id = toId(snapshot.trackId).toLowerCase();
    if (!id) return snapshot.tips || snapshot.revision ? snapshot : null;
    return trackIds.value.has(id) ? snapshot : null;
  });

  const lyricSongKey = computed(() => {
    const track = readCurrentTrack();
    return (
      songIdOf(track) ||
      toId(ctx.player.currentTrackId?.value) ||
      toId(track?.id) ||
      toId(track?.hash) ||
      toId(matchedLyric.value?.trackId) ||
      ""
    );
  });
  const currentLyricOffset = computed(() => getLyricOffset(settings.lyricOffsets, lyricSongKey.value));

  const lines = computed(() =>
    matchedLyric.value && Array.isArray(matchedLyric.value.lines) ? matchedLyric.value.lines : [],
  );

  const hasTrack = computed(() => Boolean(readCurrentTrack()));

  const isLoading = computed(() => {
    if (!hasTrack.value) return false;
    if (lyricSnapshot.value?.isLoading) return true;
    return !matchedLyric.value;
  });

  const activeIndex = computed(() => {
    const snapshot = matchedLyric.value;
    if (!snapshot || lines.value.length === 0) return -1;
    if (viewState.jumpOverride >= 0 && viewState.jumpOverride < lines.value.length) {
      return viewState.jumpOverride;
    }
    const now = Number(ctx.player.currentTime?.value);
    const hasNow = Number.isFinite(now) && now >= 0;
    const offset = currentLyricOffset.value;
    // 有偏移时不能再直接使用宿主给的无偏移 currentIndex，否则高亮会忽略校准。
    if (hasNow && offset !== 0) {
      let found = -1;
      for (let index = 0; index < lines.value.length; index += 1) {
        const time = Number(lines.value[index]?.time);
        if (!Number.isFinite(time)) continue;
        // 偏移 = 歌词自身的时间修正：正值让歌词延后，负值让歌词提前。
        if (time + offset <= now + 0.05) found = index;
        else break;
      }
      return found >= 0 ? found : 0;
    }
    const current = Number(snapshot.currentIndex);
    if (Number.isInteger(current) && current >= 0 && current < lines.value.length) return current;
    if (!hasNow) return -1;
    let found = -1;
    for (let index = 0; index < lines.value.length; index += 1) {
      const time = Number(lines.value[index]?.time);
      if (!Number.isFinite(time)) continue;
      if (time <= now + 0.05) found = index;
      else break;
    }
    return found >= 0 ? found : 0;
  });

  const statusText = computed(() => {
    if (!hasTrack.value) return "播放歌曲后显示歌词";
    if (isLoading.value) return "歌词加载中…";
    const tips = String(matchedLyric.value?.tips || "").trim();
    if (tips && tips !== "歌词已加载" && tips !== "暂无歌词") return tips;
    return "暂无歌词";
  });

  const activeLineText = computed(() => {
    const line = lines.value[activeIndex.value];
    return line ? String(line.text ?? "").trim() : "";
  });

  // 由 RightSidebar 注入：切换到歌词视图前先量出“收起小歌词后”的信息区高度，
  // 这样高度过渡和下方歌词面板的上浮能同步进行。
  let measureLyricsCompactHeight = () => {};

  const setPanel = (panel) => {
    const next = panel === "lyrics" ? "lyrics" : "queue";
    // v2.6.7-beta.6：关闭「显示歌词」后不再展开下方完整歌词面板（封面 / 查看歌词按钮不生效）。
    if (next === "lyrics" && !settings.lyricsVisible) return;
    if (next === "lyrics" && viewState.panel !== "lyrics") measureLyricsCompactHeight();
    viewState.panel = next;
    if (settings.panelView !== next) settings.panelView = next;
  };
  const togglePanel = () => setPanel(viewState.panel === "lyrics" ? "queue" : "lyrics");
  const stopPanelWatch = watch(
    () => settings.panelView,
    (value) => {
      const next = value === "lyrics" ? "lyrics" : "queue";
      if (viewState.panel !== next) {
        if (next === "lyrics") measureLyricsCompactHeight();
        viewState.panel = next;
      }
    },
  );
  // v2.6.7-beta.6：设置里关闭「显示歌词」时一并隐藏下方完整歌词面板并回到播放列表；
  // 重新打开后停留在队列视图，三行小歌词按可用空间正常显示（不再停在已展开的歌词面板里）。
  const stopLyricsVisibleWatch = watch(
    () => settings.lyricsVisible,
    (visible) => {
      if (visible) return;
      if (viewState.panel === "lyrics") setPanel("queue");
      else if (settings.panelView === "lyrics") settings.panelView = "queue";
    },
    { immediate: true },
  );

  const jumpToLyric = (index) => {
    const line = lines.value[index];
    if (!line) return;
    const time = Number(line.time);
    if (!Number.isFinite(time)) return;
    const target = Math.max(0, time + currentLyricOffset.value);
    viewState.jumpOverride = index;
    if (jumpTimer) clearTimeout(jumpTimer);
    jumpTimer = setTimeout(() => {
      jumpTimer = 0;
      viewState.jumpOverride = -1;
    }, 1600);
    viewState.followNonce += 1;
    try {
      const result = ctx.player.seek?.(target);
      if (result && typeof result.catch === "function") {
        result.catch((error) => console.warn("[echo-right-sidebar] 歌词跳转失败", error));
      }
    } catch (error) {
      console.warn("[echo-right-sidebar] 歌词跳转失败", error);
    }
  };

  /** 调整当前歌曲的歌词偏移；delta 为 null 时归零。返回是否已保存。 */
  const adjustLyricOffset = (delta) => {
    const key = lyricSongKey.value;
    if (!key) return false;
    const next = delta === null ? 0 : normalizeLyricOffset(currentLyricOffset.value + (Number(delta) || 0));
    const previous = settings.lyricOffsets && typeof settings.lyricOffsets === "object" ? settings.lyricOffsets : {};
    const map = { ...previous };
    if (next === 0) delete map[key];
    else map[key] = next;
    settings.lyricOffsets = map;
    return true;
  };

  /* ------------------------------------------------------------------ */
  /* 氛围背景                                                            */
  /* ------------------------------------------------------------------ */

  const AmbientBackdrop = defineComponent({
    name: "EchoRightSidebarAmbient",
    setup() {
      const failed = ref(false);
      const useFallback = ref(false);
      const coverUrl = computed(() => getCoverUrl(readCurrentTrack()));
      const fallbackUrl = computed(() => getCoverFallbackUrl(readCurrentTrack()));
      const coverSrc = computed(() => (useFallback.value ? fallbackUrl.value : coverUrl.value));
      watch(coverUrl, () => {
        failed.value = false;
        useFallback.value = false;
      });
      return () =>
        h("div", { class: "ers-ambient", "aria-hidden": "true" }, [
          coverSrc.value && !failed.value && settings.coverBackdropBlur !== false
            ? h("img", {
                class: "ers-ambient-img",
                src: coverSrc.value,
                alt: "",
                draggable: false,
                onError: () => {
                  if (!useFallback.value && fallbackUrl.value && fallbackUrl.value !== coverUrl.value) {
                    useFallback.value = true;
                    return;
                  }
                  failed.value = true;
                },
              })
            : null,
        ]);
    },
  });

  /* ------------------------------------------------------------------ */
  /* 歌词窗口：三行歌词条（strip）与完整歌词面板（panel）                  */
  /* ------------------------------------------------------------------ */

  const LyricsWindow = defineComponent({
    name: "EchoRightSidebarLyrics",
    props: { variant: { type: String, default: "strip" } },
    setup(props) {
      const isPanel = props.variant === "panel";
      const viewportEl = ref(null);
      const viewportPad = ref(0);
      const viewportHeight = ref(0);
      const viewportWidth = ref(0);
      const scrollTop = ref(0);
      const measuredHeights = reactive({});
      const browsing = ref(false);
      const keyboardIndex = ref(-1);
      const keyboardActive = ref(false);
      const offsetReveal = ref(false);
      let browseTimer = 0;
      let programmaticUntil = 0;
      let resizeObserver = null;
      let wheelAnimFrame = 0;
      let wheelTarget = 0;
      let wheelAnimLast = 0;
      // v2.6.7-beta.7：滚轮缓动 / 回位缓动 / 行高补偿自己写 scrollTop 触发的 scroll 事件，
      // 不能当作用户浏览去重置 3 秒计时，否则回位时间会被拖到 3 秒之后。
      let wheelWriteUntil = 0;
      let followAnim = false;

      const requestFrame = (cb) =>
        typeof requestAnimationFrame === "function"
          ? requestAnimationFrame(cb)
          : setTimeout(() => cb(Date.now()), 16);
      const cancelFrame = (id) => {
        if (!id) return;
        try {
          cancelAnimationFrame(id);
        } catch {
          /* ignore */
        }
        try {
          clearTimeout(id);
        } catch {
          /* ignore */
        }
      };
      const stopWheelAnimation = () => {
        cancelFrame(wheelAnimFrame);
        wheelAnimFrame = 0;
        wheelAnimLast = 0;
        wheelTarget = viewportEl.value?.scrollTop ?? 0;
        followAnim = false;
      };
      const stepWheelAnimation = (now) => {
        wheelAnimFrame = 0;
        const el = viewportEl.value;
        if (!el) return;
        const max = Math.max(0, el.scrollHeight - el.clientHeight);
        const target = clamp(wheelTarget, 0, max);
        const current = el.scrollTop;
        const diff = target - current;
        if (Math.abs(diff) < 0.4) {
          if (target !== current) {
            el.scrollTop = target;
            wheelWriteUntil = Date.now() + 160;
          }
          wheelAnimLast = 0;
          wheelTarget = target;
          followAnim = false;
          return;
        }
        const dt = wheelAnimLast ? clamp(now - wheelAnimLast, 1, 48) : 16;
        wheelAnimLast = now;
        const next = computeWheelScrollStep(current, target, dt);
        el.scrollTop = Math.abs(target - next) < 0.4 ? target : next;
        wheelWriteUntil = Date.now() + 160;
        if (el.scrollTop !== target) {
          wheelAnimFrame = requestFrame(stepWheelAnimation);
        } else {
          wheelAnimLast = 0;
          wheelTarget = target;
          followAnim = false;
        }
      };
      const startWheelAnimation = () => {
        if (wheelAnimFrame) return;
        wheelAnimLast = 0;
        wheelAnimFrame = requestFrame(stepWheelAnimation);
      };

      const hasLines = computed(() => lines.value.length > 0);
      const rowHeight = computed(() =>
        Math.max(16, Math.round(Number(settings.lyricsFontSize) * Number(settings.lyricsLineHeight))),
      );
      const isVirtualPanel = computed(() => isPanel && lines.value.length > VIRTUALIZE_AFTER);
      const lyricContentKey = computed(() => `${trackKey.value}\u0003${lyricLinesSignature(lines.value)}`);
      // 只有完整歌词面板启用对唱分列；三行小歌词与折叠窄条保持原文与居中。
      const duetLayout = computed(() => (isPanel ? buildDuetLayout(lines.value) : null));
      const duetActive = computed(() => Boolean(duetLayout.value && duetLayout.value.duet));

      const lineLayout = computed(() => {
        const list = lines.value;
        const count = list.length;
        const tops = new Array(count);
        const heights = new Array(count);
        let top = 0;
        for (let index = 0; index < count; index += 1) {
          tops[index] = top;
          const duetLine = duetActive.value ? duetLayout.value.lines[index] : null;
          // 单独成行的角色标记（“男：”“合：”）不参与显示，高度记 0，保持原索引与时间轴对齐。
          let height = 0;
          if (!(duetLine && duetLine.hidden)) {
            height = Number(measuredHeights[index]);
          }
          if (!(duetLine && duetLine.hidden) && !(height > 0)) {
            const baseWidth = Math.max(80, viewportWidth.value - 8);
            const availableWidth =
              duetLine && (duetLine.alignment === "left" || duetLine.alignment === "right")
                ? Math.max(80, baseWidth * DUET_SIDE_WIDTH_RATIO)
                : baseWidth;
            height = estimateLyricRowHeight(list[index], {
              fontSize: Number(settings.lyricsFontSize) || 13,
              lineHeight: Number(settings.lyricsLineHeight) || 2,
              translation: isPanel && settings.lyricsTranslation,
              romanization: isPanel && settings.lyricsRomanization,
              width: availableWidth,
            });
          }
          heights[index] = height;
          top += height;
        }
        return { tops, heights, totalHeight: top };
      });

      const virtualRange = computed(() => {
        if (!isVirtualPanel.value) return { start: 0, end: lines.value.length };
        const layout = lineLayout.value;
        return computeLyricVirtualWindow(
          layout.tops,
          layout.heights,
          scrollTop.value,
          viewportHeight.value,
          viewportPad.value,
          VIRTUAL_OVERSCAN,
        );
      });
      const virtualStart = computed(() => virtualRange.value.start);
      const virtualEnd = computed(() => virtualRange.value.end);

      const anchorIndex = computed(() => {
        const count = lines.value.length;
        if (!count) return 0;
        if (!isVirtualPanel.value) return Math.min(Math.max(0, activeIndex.value), count - 1);
        const layout = lineLayout.value;
        const top = scrollTop.value;
        const pad = viewportPad.value;
        for (let index = 0; index < count; index += 1) {
          if (pad + layout.tops[index] + layout.heights[index] > top) return index;
        }
        return count - 1;
      });

      const resetMeasuredHeights = () => {
        for (const key of Object.keys(measuredHeights)) delete measuredHeights[key];
      };

      const activeLine = computed(() => lines.value[activeIndex.value] || null);
      const activeTranslation = computed(() => {
        if (!settings.lyricsTranslation) return "";
        return String(activeLine.value?.translated ?? "").trim();
      });
      const activeRomanization = computed(() => {
        if (!settings.lyricsRomanization) return "";
        return String(activeLine.value?.romanized ?? "").trim();
      });

      const clearBrowseTimer = () => {
        if (browseTimer) {
          clearTimeout(browseTimer);
          browseTimer = 0;
        }
      };

      const measure = () => {
        const el = viewportEl.value;
        if (!el || el.clientHeight <= 0) return;
        viewportPad.value = Math.max(0, Math.round(el.clientHeight / 2));
        viewportHeight.value = el.clientHeight;
        const nextWidth = el.clientWidth;
        if (viewportWidth.value > 0 && Math.abs(nextWidth - viewportWidth.value) > 1) {
          viewportWidth.value = nextWidth;
          resetMeasuredHeights();
        } else {
          viewportWidth.value = nextWidth;
        }
      };

      const scrollToIndex = (index, smooth = true) => {
        if (!isPanel) return;
        const el = viewportEl.value;
        if (!el) return;
        stopWheelAnimation();
        const count = lines.value.length;
        if (!count) return;
        const targetIndex = index < 0 ? 0 : Math.min(index, count - 1);
        const hiddenFlags = duetActive.value
          ? duetLayout.value.lines.map((line) => Boolean(line.hidden))
          : [];
        let target;
        if (isVirtualPanel.value) {
          // 虚拟模式只渲染可视区附近的行，用缓存 / 估算的行高计算目标位置。
          target = computeVirtualLyricTarget(
            lineLayout.value,
            targetIndex,
            hiddenFlags,
            el.clientHeight,
            viewportPad.value,
          );
          if (target === null) return;
        } else {
          const renderedIndex = resolveVisibleLyricIndex(hiddenFlags, targetIndex);
          const node =
            renderedIndex >= 0
              ? el.querySelector(`.ers-lyric-line[data-ers-lyric-index="${renderedIndex}"]`)
              : null;
          if (!node) return;
          // 顶部留白由 measure() 写入 viewportPad，但 DOM 要等下一次渲染才生效。
          // 同一微任务里先 measure() 再量 offsetTop 会读到旧留白，高亮句会偏出一截；
          // 这里把“已渲染留白 → 当前留白”的差值补上，等价格式化后的歌词位置。
          const track = node.parentElement;
          const renderedPad = track ? parseFloat(getComputedStyle(track).paddingTop) || 0 : 0;
          const top = node.offsetTop + (viewportPad.value - renderedPad);
          // 面板里的歌词行因为翻译 / 罗马音而高度不一，用真实 DOM 位置居中
          target = Math.max(0, top - (el.clientHeight - node.offsetHeight) / 2);
        }
        programmaticUntil = Date.now() + 300;
        // v2.6.7-beta.7：回位 / 跟随改用和滚轮同一套 rAF 缓动，不再依赖原生 smooth 滚动——
        // 原生 smooth 在窗口失焦时会被浏览器直接跳到位（动画消失），也会被虚拟滚动的行高补偿打断；
        // rAF 动画期间写 scrollTop 产生的 scroll 事件由 wheelWriteUntil 吞掉，不会重置 3 秒计时。
        const canAnimate = document.visibilityState === "visible";
        const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
        const targetTop = clamp(target, 0, maxScroll);
        if (smooth && canAnimate && Math.abs(targetTop - el.scrollTop) > 1) {
          followAnim = true;
          wheelTarget = targetTop;
          startWheelAnimation();
          return;
        }
        followAnim = false;
        try {
          el.scrollTo({ top: targetTop, behavior: "auto" });
        } catch {
          el.scrollTop = targetTop;
        }
        wheelWriteUntil = Date.now() + 160;
        // 即时滚动（含虚拟模式）直接同步渲染范围。
        if (isVirtualPanel.value) scrollTop.value = targetTop;
      };

      const measureRenderedHeights = () => {
        if (!isPanel || !isVirtualPanel.value) return;
        const el = viewportEl.value;
        if (!el) return;
        const nodes = el.querySelectorAll(".ers-lyric-line[data-ers-lyric-index]");
        if (!nodes.length) return;
        const anchor = anchorIndex.value;
        const beforeTop = lineLayout.value.tops[anchor] ?? 0;
        let changed = false;
        for (const node of nodes) {
          const index = Number(node.getAttribute("data-ers-lyric-index"));
          if (!Number.isInteger(index) || index < 0 || index >= lines.value.length) continue;
          const height = node.getBoundingClientRect().height;
          if (!(height > 0)) continue;
          const rounded = Math.round(height * 100) / 100;
          if (Math.abs((Number(measuredHeights[index]) || 0) - rounded) > 0.5) {
            measuredHeights[index] = rounded;
            changed = true;
          }
        }
        if (!changed) return;
        // 只批量写入一次高度；下一帧把滚动位置按锚点行的位移补齐，避免测高时页面跳动。
        void nextTick(() => {
          const instance = viewportEl.value;
          if (!instance) return;
          const afterTop = lineLayout.value.tops[anchor] ?? 0;
          const delta = afterTop - beforeTop;
          if (delta) {
            instance.scrollTop = Math.max(0, instance.scrollTop + delta);
            scrollTop.value = instance.scrollTop;
            // v2.6.7-beta.7：行高补偿写入 scrollTop 产生的 scroll 事件不算用户浏览。
            programmaticUntil = Math.max(programmaticUntil, Date.now() + 200);
          }
        });
      };

      // v2.6.7-beta.6：完整歌词面板手动浏览后 3 秒无操作回到当前句（原 5 秒，用户要求 2.5s → 3s）。
      const markBrowsing = () => {
        browsing.value = true;
        clearBrowseTimer();
        browseTimer = setTimeout(() => {
          browseTimer = 0;
          browsing.value = false;
        }, 3000);
      };

      watch(browsing, (value) => {
        if (isPanel && !value) scrollToIndex(activeIndex.value, true);
      });

      watch(activeIndex, (value) => {
        if (isPanel && !browsing.value && value >= 0) scrollToIndex(value, true);
      });

      watch(
        () => viewState.followNonce,
        () => {
          browsing.value = false;
          clearBrowseTimer();
          if (isPanel) scrollToIndex(activeIndex.value, true);
        },
      );

      watch(
        () => [virtualStart.value, virtualEnd.value, isVirtualPanel.value],
        () => {
          void nextTick(measureRenderedHeights);
        },
        { flush: "post" },
      );

      watch(lyricContentKey, () => {
        stopWheelAnimation();
        resetMeasuredHeights();
        scrollTop.value = 0;
        void nextTick(() => {
          if (!isPanel) return;
          measure();
          const instance = viewportEl.value;
          if (instance) instance.scrollTop = 0;
          scrollToIndex(activeIndex.value, false);
          void nextTick(measureRenderedHeights);
        });
      });

      watch(isVirtualPanel, (isVirtual) => {
        stopWheelAnimation();
        resetMeasuredHeights();
        void nextTick(() => {
          if (!isPanel) return;
          measure();
          const instance = viewportEl.value;
          if (instance) {
            scrollTop.value = instance.scrollTop;
            if (isVirtual) scrollToIndex(activeIndex.value, false);
          }
          void nextTick(measureRenderedHeights);
        });
      });

      watch(
        () => [
          settings.lyricsFontSize,
          settings.lyricsLineHeight,
          settings.lyricsFontFamily,
          settings.lyricsFontWeight,
          settings.lyricsTextAlign,
          settings.lyricsTranslation,
          settings.lyricsRomanization,
        ],
        () => {
          resetMeasuredHeights();
          void nextTick(() => {
            if (!isPanel) return;
            measure();
            if (!browsing.value) scrollToIndex(activeIndex.value, false);
            void nextTick(measureRenderedHeights);
          });
        },
      );

      onMounted(() => {
        if (!isPanel) return;
        measure();
        if (typeof ResizeObserver !== "undefined" && viewportEl.value) {
          resizeObserver = new ResizeObserver(() => {
            measure();
            if (!browsing.value) scrollToIndex(activeIndex.value, false);
            void nextTick(measureRenderedHeights);
          });
          resizeObserver.observe(viewportEl.value);
        }
        void nextTick(() => {
          measure();
          scrollToIndex(activeIndex.value, false);
          void nextTick(measureRenderedHeights);
        });
      });

      onBeforeUnmount(() => {
        clearBrowseTimer();
        stopWheelAnimation();
        if (resizeObserver) {
          resizeObserver.disconnect();
          resizeObserver = null;
        }
      });

      // v2.3：三行小歌词不再响应滚轮；滚轮浏览全部歌词只保留在完整歌词面板。
      const onWheel = (event) => {
        if (!isPanel || !hasLines.value) return;
        event.preventDefault();
        event.stopPropagation();
        const el = viewportEl.value;
        if (!el) return;
        let delta = Number(event.deltaY) || 0;
        if (event.deltaMode === 1) delta *= rowHeight.value;
        else if (event.deltaMode === 2) delta *= el.clientHeight;
        if (!delta) return;
        const max = Math.max(0, el.scrollHeight - el.clientHeight);
        // v2.6.7-beta.7：用户滚轮打断正在进行的回位缓动，从当前滚动位置重新累计，
        // 避免把新的滚轮量叠加到回位目标上。
        if (followAnim) stopWheelAnimation();
        // 累积滚轮目标并用 rAF 缓动逼近：连续滚轮会叠加成顺滑的滑动，而不是每次瞬时跳一行。
        const base = wheelAnimFrame ? wheelTarget : el.scrollTop;
        wheelTarget = clamp(base + delta, 0, max);
        markBrowsing();
        startWheelAnimation();
      };

      const onScroll = (event) => {
        if (!isPanel) return;
        if (isVirtualPanel.value) {
          scrollTop.value =
            event?.currentTarget?.scrollTop ?? viewportEl.value?.scrollTop ?? scrollTop.value;
        }
        // v2.6.7-beta.7：程序化滚动（滚轮缓动 / 回位缓动 / 行高补偿）自身触发的 scroll 不算用户浏览，
        // 不再重置 3 秒计时；回位途中也不会被误判成新的手动浏览而反复触发回位。
        const now = Date.now();
        if (now < programmaticUntil || now < wheelWriteUntil) return;
        if (followAnim) return;
        markBrowsing();
      };

      const commitJump = (index) => {
        if (!Number.isInteger(index) || index < 0 || index >= lines.value.length) return;
        jumpToLyric(index);
      };

      const onLineClick = (event, index) => {
        event.stopPropagation();
        if (settings.lyricJumpMode === "single") commitJump(index);
      };

      const onLineDblClick = (event, index) => {
        event.stopPropagation();
        if (settings.lyricJumpMode === "double") commitJump(index);
      };

      // v2.3.1：三行小歌词与封面一致——整条点按只展开下方歌词面板，不再按句跳转。
      const onLyricsClick = () => {
        if (isPanel) return;
        togglePanel();
      };

      const moveKeyboard = (delta) => {
        const count = lines.value.length;
        if (!count) return;
        let next = keyboardIndex.value;
        if (next < 0 || next >= count) next = activeIndex.value >= 0 ? activeIndex.value : 0;
        next = clamp(next + delta, 0, count - 1);
        keyboardIndex.value = next;
        keyboardActive.value = true;
        markBrowsing();
        scrollToIndex(next, true);
      };

      const onViewportKeydown = (event) => {
        if (!hasLines.value) return;
        let handled = true;
        if (event.key === "ArrowDown") moveKeyboard(1);
        else if (event.key === "ArrowUp") moveKeyboard(-1);
        else if (event.key === "PageDown") moveKeyboard(3);
        else if (event.key === "PageUp") moveKeyboard(-3);
        else if (event.key === "Home") {
          keyboardIndex.value = 0;
          keyboardActive.value = true;
          markBrowsing();
          scrollToIndex(0, true);
        } else if (event.key === "End") {
          keyboardIndex.value = lines.value.length - 1;
          keyboardActive.value = true;
          markBrowsing();
          scrollToIndex(lines.value.length - 1, true);
        } else if (event.key === "Enter" || event.key === " ") {
          if (keyboardIndex.value < 0 || keyboardIndex.value >= lines.value.length) {
            keyboardIndex.value = activeIndex.value >= 0 ? activeIndex.value : 0;
          }
          keyboardActive.value = true;
          commitJump(keyboardIndex.value);
        } else if (event.key === "Escape") {
          browsing.value = false;
          clearBrowseTimer();
        } else handled = false;
        if (handled) {
          event.preventDefault();
          event.stopPropagation();
        }
      };

      // 偏移工具条是悬浮层：默认不占歌词高度、不拦截鼠标。
      // 光标进入面板顶部（标题行或工具条将出现的位置）时显示，离开顶部后隐藏。
      const OFFSET_REVEAL_ZONE = 72;
      const onPanelPointerMove = (event) => {
        if (!isPanel) return;
        const viewport = viewportEl.value;
        if (!viewport) {
          offsetReveal.value = false;
          return;
        }
        offsetReveal.value =
          event.clientY <= viewport.getBoundingClientRect().top + OFFSET_REVEAL_ZONE;
      };
      const onPanelPointerLeave = () => {
        offsetReveal.value = false;
      };

      return () => {
        const current = activeIndex.value;
        const has = hasLines.value;
        const count = lines.value.length;
        const virtual = isVirtualPanel.value;
        const layout = virtual ? lineLayout.value : null;
        const indexes = [];
        if (virtual) {
          const start = clamp(virtualStart.value, 0, count);
          const end = clamp(virtualEnd.value, start, count);
          for (let index = start; index < end; index += 1) indexes.push(index);
        } else {
          for (let index = 0; index < count; index += 1) indexes.push(index);
        }

        const lineNodes = indexes.map((index) => {
          const line = lines.value[index];
          const duetLine = isPanel && duetActive.value ? duetLayout.value.lines[index] : null;
          if (duetLine && duetLine.hidden) return null;
          const duetRole = duetLine ? duetLine.alignment : "";
          const text = String((duetLine ? duetLine.text : line?.text) ?? "").trim() || " ";
          const time = Number(line?.time);
          const active = index === current;
          const keyboard = keyboardActive.value && keyboardIndex.value === index;
          const timeLabel = Number.isFinite(time) ? formatTime(time) : "";
          const translation = isPanel && settings.lyricsTranslation ? String(line?.translated ?? "").trim() : "";
          const romanization = isPanel && settings.lyricsRomanization ? String(line?.romanized ?? "").trim() : "";
          const children = [h("span", { class: "ers-lyric-text" }, text)];
          if (translation) {
            children.push(h("span", { class: "ers-lyric-translation" }, translation));
          }
          if (romanization) {
            children.push(h("span", { class: "ers-lyric-romanization" }, romanization));
          }
          if (timeLabel) {
            children.push(h("span", { class: "ers-lyric-time", "aria-hidden": "true" }, timeLabel));
          }
          return h(
            "div",
            {
              key: `lyric-${index}`,
              class: classNames(
                "ers-lyric-line",
                active && "is-active",
                keyboard && "is-keyboard",
                translation && "has-translation",
                romanization && "has-romanization",
                duetRole && `is-duet-${duetRole}`,
              ),
              "data-ers-lyric-index": index,
              "data-ers-lyric-time": timeLabel,
              // 只有完整歌词面板中的行才可点按跳句；三行条的行只是展示，点按冒泡到整条去展开面板。
              role: isPanel ? "button" : undefined,
              tabindex: isPanel ? -1 : undefined,
              "aria-label": isPanel ? (timeLabel ? `${text}，${timeLabel}` : text) : undefined,
              onClick: isPanel ? (event) => onLineClick(event, index) : undefined,
              onDblclick: isPanel ? (event) => onLineDblClick(event, index) : undefined,
              style: virtual
                ? {
                    position: "absolute",
                    top: `${viewportPad.value + layout.tops[index]}px`,
                    left: "0",
                    right: "0",
                  }
                : undefined,
            },
            children,
          );
        });

        const trackStyle = isPanel
          ? virtual
            ? {
                display: "block",
                position: "relative",
                paddingTop: "0px",
                paddingBottom: "0px",
                height: `${viewportPad.value * 2 + layout.totalHeight}px`,
              }
            : { paddingTop: `${viewportPad.value}px`, paddingBottom: `${viewportPad.value}px` }
          : { transform: `translateY(${(1 - (current >= 0 ? current : 0)) * rowHeight.value}px)` };

        const viewport = h(
          "div",
          {
            ref: viewportEl,
            class: classNames("ers-lyrics-viewport", isPanel && "ers-lyrics-viewport--panel"),
            tabindex: isPanel && has ? 0 : -1,
            role: "group",
            "aria-label": isPanel
              ? "完整歌词，滚轮浏览，方向键选择，回车跳转到该句"
              : "歌词，点击展开下方完整歌词面板",
            onWheel: isPanel ? onWheel : undefined,
            onPointerdown: isPanel ? stopWheelAnimation : undefined,
            onScroll: isPanel ? onScroll : undefined,
            onKeydown: isPanel ? onViewportKeydown : undefined,
            onFocus: () => {
              keyboardActive.value = true;
              if (keyboardIndex.value < 0) keyboardIndex.value = activeIndex.value >= 0 ? activeIndex.value : 0;
            },
            onBlur: () => {
              keyboardActive.value = false;
            },
          },
          [
            h(
              "div",
              {
                key: `lyrics-${trackKey.value || "empty"}`,
                class: "ers-lyrics-track",
                "data-ers-lyric-active": String(current),
                "data-ers-lyrics-virtualized": virtual ? "true" : "false",
                style: trackStyle,
              },
              lineNodes,
            ),
          ],
        );

        if (isPanel) {
          const offsetToolbar = has
            ? h("div", {
                class: classNames("ers-lyrics-toolbar", offsetReveal.value && "is-revealed"),
                role: "group",
                "aria-label": "歌词偏移校准",
              }, [
                h("span", { class: "ers-lyrics-offset-label" }, "歌词偏移"),
                h(
                  "span",
                  {
                    class: "ers-lyrics-offset-value",
                    title: "正值让歌词延后，负值让歌词提前；按歌曲自动记忆",
                    "data-ers-lyric-offset-current": String(currentLyricOffset.value),
                  },
                  formatLyricOffset(currentLyricOffset.value),
                ),
                h(
                  "div",
                  { class: "ers-lyrics-offset-buttons" },
                  LYRIC_OFFSET_PRESETS.map((preset) =>
                    h(
                      "button",
                      {
                        type: "button",
                        class: classNames(
                          "ers-lyrics-offset-btn",
                          preset.delta === null && currentLyricOffset.value !== 0 && "is-reset-available",
                        ),
                        "data-ers-lyric-offset": preset.delta === null ? "reset" : String(preset.delta),
                        title: preset.title,
                        "aria-label": preset.title,
                        disabled: !hasTrack.value || !lyricSongKey.value,
                        onClick: (event) => {
                          event.stopPropagation();
                          adjustLyricOffset(preset.delta);
                        },
                      },
                      preset.label,
                    ),
                  ),
                ),
              ])
            : null;
          return h(
            "section",
            {
            class: classNames("ers-queue ers-lyrics-panel", duetActive.value && "is-duet"),
              "data-ers-lyrics-panel": "true",
              "aria-label": "歌词面板",
              onPointerenter: onPanelPointerMove,
              onPointermove: onPanelPointerMove,
              onPointerleave: onPanelPointerLeave,
            },
            [
              h("div", { class: "ers-lyrics-panel-head" }, [
                h("div", { class: "ers-lyrics-panel-heading" }, [
                  h("span", { class: "ers-queue-title" }, "歌词"),
                  h("span", { class: "ers-queue-count" }, has ? `${count} 句` : ""),
                ]),
                h(
                  "button",
                  {
                    type: "button",
                    class: "ers-lyrics-back",
                    title: "返回播放列表",
                    "aria-label": "返回播放列表",
                    onClick: (event) => {
                      event.stopPropagation();
                      setPanel("queue");
                    },
                  },
                  [renderIcon("sequential", 14, 1.9), h("span", "播放列表")],
                ),
              ]),
              offsetToolbar,
              has
                ? viewport
                : h("div", { class: "ers-lyrics-placeholder ers-lyrics-placeholder--panel" }, [
                    renderIcon("lyrics", 16, 1.7),
                    h("span", statusText.value),
                  ]),
            ],
          );
        }

        if (!has) {
          return h(
            "div",
            {
              class: "ers-lyrics ers-lyrics--strip is-placeholder",
              "data-ers-lyrics": "true",
              role: "button",
              tabindex: hasTrack.value ? 0 : -1,
              title: "在下方查看歌词",
              "aria-label": `${statusText.value}，点击在下方查看歌词`,
              onClick: togglePanel,
              onKeydown: (event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  event.stopPropagation();
                  togglePanel();
                }
              },
            },
            [
              h("div", { class: "ers-lyrics-placeholder" }, [
                renderIcon("lyrics", 16, 1.7),
                h("span", statusText.value),
              ]),
            ],
          );
        }

        const subs = [];
        if (activeTranslation.value) {
          subs.push(
            h("div", { class: "ers-lyrics-sub ers-lyrics-translation" }, activeTranslation.value),
          );
        }
        if (activeRomanization.value) {
          subs.push(
            h("div", { class: "ers-lyrics-sub ers-lyrics-romanization" }, activeRomanization.value),
          );
        }

        return h(
          "div",
          {
            class: "ers-lyrics ers-lyrics--strip",
            "data-ers-lyrics": "true",
            role: "button",
            tabindex: 0,
            "aria-label": "展开下方完整歌词面板",
            title: "查看完整歌词",
            onClick: onLyricsClick,
            onKeydown: (event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                event.stopPropagation();
                onLyricsClick();
              }
            },
          },
          [viewport, subs.length > 0 ? h("div", { class: "ers-lyrics-subs" }, subs) : null],
        );
      };
    },
  });


  /* ------------------------------------------------------------------ */
  /* 正在播放                                                            */
  /* ------------------------------------------------------------------ */

  const NowPlaying = defineComponent({
    name: "EchoRightSidebarNowPlaying",
    props: {
      lyricsAutoHidden: { type: Boolean, default: false },
      lyricsPanelOpen: { type: Boolean, default: false },
    },
    setup(props) {
      const coverFailed = ref(false);
      const coverUseFallback = ref(false);
      const dragRatio = ref(null);
      const hoverRatio = ref(null);
      const progressEl = ref(null);
      const volumeWrapEl = ref(null);
      const volumeButtonEl = ref(null);
      const volumePopoverEl = ref(null);
      const volumeOpen = ref(false);
      const prevVolume = ref(60);
      let dragPointerId = null;

      const focusVolumeButton = () => {
        void nextTick(() => {
          const button = volumeButtonEl.value;
          if (button && typeof button.focus === "function") button.focus();
        });
      };
      const closeVolume = (restoreFocus = false) => {
        if (!volumeOpen.value) {
          if (restoreFocus) focusVolumeButton();
          return;
        }
        volumeOpen.value = false;
        if (restoreFocus) focusVolumeButton();
      };

      const track = computed(() => readCurrentTrack());
      const hasTrack = computed(() => Boolean(track.value));
      const trackKeyLocal = computed(() => toId(track.value?.id) || toId(track.value?.hash) || "");
      const title = computed(() => (hasTrack.value ? songTitle(track.value) : "未在播放"));
      const artist = computed(() => (hasTrack.value ? songArtist(track.value) : "挑一首歌开始吧"));
      const coverUrl = computed(() => getCoverUrl(track.value));
      const coverFallbackUrl = computed(() => getCoverFallbackUrl(track.value));
      const coverSrc = computed(() => (coverUseFallback.value ? coverFallbackUrl.value : coverUrl.value));

      watch(trackKeyLocal, () => {
        coverFailed.value = false;
        coverUseFallback.value = false;
        dragRatio.value = null;
        hoverRatio.value = null;
        dragPointerId = null;
        if (volumeOpen.value) {
          const focusInside = Boolean(volumePopoverEl.value?.contains(document.activeElement));
          closeVolume(focusInside);
        }
      });
      watch(coverUrl, () => {
        coverFailed.value = false;
        coverUseFallback.value = false;
      });
      watch(volumeOpen, (open) => {
        if (!open) return;
        void nextTick(() => {
          const popover = volumePopoverEl.value;
          const slider = popover?.querySelector('input[type="range"]');
          const target = slider || popover?.querySelector("button:not([disabled])");
          if (target && typeof target.focus === "function") target.focus();
        });
      });

      const isPlaying = computed(() => Boolean(ctx.player.isPlaying?.value));
      const playbackState = computed(() => {
        const value = ctx.player.playbackState?.value;
        return typeof value === "string" ? value : "";
      });
      const isLoading = computed(
        () =>
          Boolean(ctx.player.isLoading?.value) ||
          playbackState.value === "loading" ||
          playbackState.value === "buffering",
      );

      const currentTime = computed(() => {
        const value = Number(ctx.player.currentTime?.value);
        return Number.isFinite(value) && value > 0 ? value : 0;
      });

      const duration = computed(() => {
        const live = Number(ctx.player.duration?.value);
        if (Number.isFinite(live) && live > 0) return live;
        const fallback = Number(track.value?.duration);
        return Number.isFinite(fallback) && fallback > 0 ? fallback : 0;
      });

      const safeCurrentTime = computed(() => {
        if (duration.value <= 0) return 0;
        return clamp(currentTime.value, 0, duration.value);
      });

      const progressRatio = computed(() => {
        if (duration.value <= 0) return 0;
        if (dragRatio.value !== null) return clamp(dragRatio.value, 0, 1);
        return clamp(safeCurrentTime.value / duration.value, 0, 1);
      });

      const displayTime = computed(() => {
        if (duration.value <= 0) return 0;
        if (dragRatio.value !== null) return clamp(dragRatio.value, 0, 1) * duration.value;
        return safeCurrentTime.value;
      });

      const tipRatio = computed(() => {
        if (!hasTrack.value || duration.value <= 0) return null;
        if (dragRatio.value !== null) return clamp(dragRatio.value, 0, 1);
        if (hoverRatio.value !== null) return clamp(hoverRatio.value, 0, 1);
        return null;
      });

      const canSeek = computed(() => hasTrack.value && duration.value > 0);

      const volume = computed(() => {
        const raw = Number(ctx.player.volume?.value);
        return Number.isFinite(raw) ? clamp(raw, 0, 100) : 60;
      });
      const volumePercent = computed(() => Math.round(volume.value));
      const isMuted = computed(() => volume.value <= 0);

      watch(volume, (value) => {
        if (value > 0) prevVolume.value = value;
      });

      const favoriteView = computed(() => {
        try {
          return ctx.player.favoriteState?.value ?? null;
        } catch {
          return null;
        }
      });
      const isFavorite = computed(() => {
        const view = favoriteView.value;
        if (view) return Boolean(view.favorite);
        return Boolean(ctx.player.isFavorite?.value);
      });
      const favoriteAvailable = computed(() => favoriteView.value?.available !== false);
      const favoriteBusy = computed(() => {
        const view = favoriteView.value;
        return Boolean(view?.busy || view?.loading);
      });

      const playMode = computed(() => {
        const current = String(ctx.player.playMode?.value || "");
        return PLAY_MODES.find((mode) => mode.id === current) || PLAY_MODES[0];
      });

      const callSafely = (label, action, showToast = false) => {
        try {
          const result = action();
          if (result && typeof result.catch === "function") {
            result.catch((error) => {
              console.warn(`[echo-right-sidebar] ${label}失败`, error);
              if (showToast) ctx.toast?.danger?.(`${label}失败，请稍后重试`);
            });
          }
          return result;
        } catch (error) {
          console.warn(`[echo-right-sidebar] ${label}失败`, error);
          if (showToast) ctx.toast?.danger?.(`${label}失败，请稍后重试`);
          return undefined;
        }
      };

      const togglePlay = () => {
        if (!hasTrack.value) return;
        callSafely("播放操作", () => ctx.player.toggle?.());
      };

      const stepTrack = (direction) => {
        if (!hasTrack.value) return;
        callSafely(direction < 0 ? "上一首" : "下一首", () =>
          direction < 0 ? ctx.player.prev?.() : ctx.player.next?.(),
        );
      };

      const toggleFavorite = async () => {
        if (!hasTrack.value || !favoriteAvailable.value || favoriteBusy.value) return;
        try {
          const result = ctx.player.toggleFavorite?.();
          if (result && typeof result.then === "function") await result;
        } catch (error) {
          console.warn("[echo-right-sidebar] 收藏操作失败", error);
          ctx.toast?.warning?.("收藏操作失败");
        }
      };

      const cyclePlayMode = () => {
        if (!hasTrack.value) return;
        const index = PLAY_MODES.findIndex((mode) => mode.id === playMode.value.id);
        const next = PLAY_MODES[(index + 1) % PLAY_MODES.length];
        callSafely("切换播放模式", () => ctx.player.setPlayMode?.(next.id));
      };

      const setVolumeValue = (value) => {
        if (!hasTrack.value) return;
        const next = clamp(Math.round(Number(value) || 0), 0, 100);
        callSafely("调节音量", () => ctx.player.setVolume?.(next));
      };

      const toggleMute = () => {
        if (!hasTrack.value) return;
        if (isMuted.value) {
          setVolumeValue(prevVolume.value > 0 ? prevVolume.value : 60);
        } else {
          prevVolume.value = volume.value;
          setVolumeValue(0);
        }
      };

      const onVolumeWheel = (event) => {
        if (!hasTrack.value) return;
        event.preventDefault();
        event.stopPropagation();
        const step = event.shiftKey ? 2 : 5;
        const delta = event.deltaY < 0 ? step : -step;
        setVolumeValue(volume.value + delta);
      };

      const onDocumentPointerDown = (event) => {
        if (!volumeOpen.value) return;
        const wrap = volumeWrapEl.value;
        if (wrap && event.target instanceof Node && wrap.contains(event.target)) return;
        closeVolume(false);
      };

      const onDocumentKeyDown = (event) => {
        if (event.key !== "Escape" || !volumeOpen.value) return;
        event.preventDefault();
        event.stopPropagation();
        closeVolume(true);
      };

      onMounted(() => {
        document.addEventListener("pointerdown", onDocumentPointerDown, true);
        document.addEventListener("keydown", onDocumentKeyDown);
      });

      onBeforeUnmount(() => {
        document.removeEventListener("pointerdown", onDocumentPointerDown, true);
        document.removeEventListener("keydown", onDocumentKeyDown);
      });

      const ratioFromEvent = (event) => {
        const element = progressEl.value;
        if (!element) return 0;
        const rect = element.getBoundingClientRect();
        if (rect.width <= 0) return 0;
        return clamp((event.clientX - rect.left) / rect.width, 0, 1);
      };

      const seekTo = (seconds) => {
        if (!canSeek.value) return;
        callSafely("跳转进度", () => ctx.player.seek?.(clamp(seconds, 0, duration.value)));
      };

      const seekToRatio = (ratio) => {
        if (!canSeek.value) return;
        seekTo(clamp(ratio, 0, 1) * duration.value);
      };

      const onProgressDown = (event) => {
        if (!canSeek.value) return;
        if (event.pointerType === "mouse" && event.button !== 0) return;
        event.preventDefault();
        dragPointerId = event.pointerId;
        try {
          event.currentTarget?.setPointerCapture?.(event.pointerId);
        } catch {
          /* 指针捕获不可用时仍可点击定位 */
        }
        const ratio = ratioFromEvent(event);
        dragRatio.value = ratio;
        hoverRatio.value = ratio;
      };

      const onProgressMove = (event) => {
        if (!canSeek.value) return;
        const ratio = ratioFromEvent(event);
        hoverRatio.value = ratio;
        if (dragRatio.value === null) return;
        if (dragPointerId !== null && event.pointerId !== dragPointerId) return;
        dragRatio.value = ratio;
      };

      const onProgressLeave = () => {
        if (dragRatio.value === null) hoverRatio.value = null;
      };

      const finishDrag = (event, commit) => {
        if (dragRatio.value === null) return;
        const ratio = event && Number.isFinite(event.clientX) ? ratioFromEvent(event) : dragRatio.value;
        const pointerId = dragPointerId;
        dragRatio.value = null;
        dragPointerId = null;
        hoverRatio.value = null;
        if (pointerId !== null) {
          try {
            event?.currentTarget?.releasePointerCapture?.(pointerId);
          } catch {
            /* ignore */
          }
        }
        if (commit) seekToRatio(ratio);
      };

      const onProgressUp = (event) => finishDrag(event, true);
      const onProgressCancel = (event) => finishDrag(event, false);

      const onProgressKey = (event) => {
        if (!canSeek.value) return;
        const step = event.shiftKey ? 15 : 5;
        let target = null;
        if (event.key === "ArrowRight" || event.key === "ArrowUp") target = safeCurrentTime.value + step;
        else if (event.key === "ArrowLeft" || event.key === "ArrowDown") target = safeCurrentTime.value - step;
        else if (event.key === "Home") target = 0;
        else if (event.key === "End") target = duration.value;
        if (target === null) return;
        event.preventDefault();
        event.stopPropagation();
        seekTo(target);
      };

      const coverPanelLabel = computed(() =>
        viewState.panel === "lyrics" ? "收起下方歌词，返回播放列表" : "在下方显示歌词",
      );

      return () => {
        const trackAvailable = hasTrack.value;
        const hasCover = Boolean(coverSrc.value) && !coverFailed.value;
        const spinning = settings.rotateCover && isPlaying.value && trackAvailable;
        const coverClass = classNames(
          "ers-cover",
          settings.rotateCover && "is-rotatable",
          spinning && "is-spinning",
          !hasCover && "is-fallback",
        );
        const progressPercent = progressRatio.value * 100;
        const modeLabel = `播放模式：${playMode.value.label}`;
        const tip = tipRatio.value;
        const tipPercent = tip === null ? 0 : tip * 100;
        // 关闭“显示歌词”、空间不足自动隐藏，或打开下方完整歌词面板时，
        // 顶部三行小歌词保留在 DOM 里但收起到 0 高度（见 .ers-strip-wrap.is-collapsed），
        // 信息区随之收紧、下方面板自动上浮；重新显示时再平滑展开。
        const stripCollapsed = props.lyricsPanelOpen || !settings.lyricsVisible || props.lyricsAutoHidden;

        return h("section", { class: "ers-now", "aria-label": "正在播放" }, [
          /* 封面：点击切换下方歌词 / 播放列表 */
          h("div", { class: "ers-cover-stage" }, [
            h(
              "div",
              {
                key: `cover-${trackKeyLocal.value || "empty"}`,
                class: coverClass,
                role: trackAvailable ? "button" : undefined,
                tabindex: trackAvailable ? 0 : undefined,
                title: trackAvailable ? coverPanelLabel.value : "暂无播放歌曲",
                "aria-label": trackAvailable ? coverPanelLabel.value : "暂无播放歌曲",
                "data-ers-action": "cover-panel",
                onClick: togglePanel,
                onKeydown: (event) => {
                  if (!trackAvailable) return;
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    event.stopPropagation();
                    togglePanel();
                  }
                },
              },
              [
                hasCover
                  ? h("img", {
                      class: "ers-cover-img",
                      src: coverSrc.value,
                      alt: "",
                      draggable: false,
                      decoding: "async",
                      onError: () => {
                        if (
                          !coverUseFallback.value &&
                          coverFallbackUrl.value &&
                          coverFallbackUrl.value !== coverUrl.value
                        ) {
                          coverUseFallback.value = true;
                          return;
                        }
                        coverFailed.value = true;
                      },
                    })
                  : h("span", { class: "ers-cover-fallback" }, [renderIcon("music", 48, 1.6)]),
              ],
            ),
          ]),

          /* 歌名 / 歌手 */
          h("div", { class: "ers-meta" }, [
            h("div", { class: "ers-title", title: title.value }, title.value),
            h("div", { class: "ers-artist", title: artist.value }, artist.value),
          ]),

          /* 三行歌词窗口：收起时仍保留 DOM（inert/aria-hidden 不参与交互），供高度与透明度过渡 */
          h(
            "div",
            {
              class: classNames("ers-strip-wrap", stripCollapsed && "is-collapsed"),
              "aria-hidden": stripCollapsed ? "true" : undefined,
              inert: stripCollapsed,
            },
            [h(LyricsWindow, { variant: "strip" })],
          ),

          /* 进度 */
          h("div", { class: "ers-progress-block" }, [
            h(
              "div",
              {
                ref: progressEl,
                class: classNames(
                  "ers-progress",
                  dragRatio.value !== null && "is-dragging",
                  tip !== null && "is-hovering",
                ),
                role: "slider",
                tabindex: canSeek.value ? 0 : -1,
                "aria-label": "播放进度",
                "aria-valuemin": 0,
                "aria-valuemax": Math.max(1, Math.round(duration.value)),
                "aria-valuenow": Math.round(displayTime.value),
                "aria-valuetext": `${formatTime(displayTime.value)} / ${formatTime(duration.value)}`,
                "aria-disabled": canSeek.value ? "false" : "true",
                onPointerdown: onProgressDown,
                onPointermove: onProgressMove,
                onPointerleave: onProgressLeave,
                onPointerup: onProgressUp,
                onPointercancel: onProgressCancel,
                onLostPointercapture: (event) => {
                  if (dragRatio.value !== null) finishDrag(event, false);
                },
                onKeydown: onProgressKey,
              },
              [
                tip !== null
                  ? h(
                      "div",
                      {
                        class: "ers-progress-tip",
                        style: { left: `clamp(24px, ${tipPercent.toFixed(2)}%, calc(100% - 24px))` },
                        "aria-hidden": "true",
                      },
                      formatTime(tip * duration.value),
                    )
                  : null,
                h("div", { class: "ers-progress-track" }, [
                  h("div", {
                    class: "ers-progress-fill",
                    style: { width: `${progressPercent}%` },
                  }),
                ]),
                h("div", {
                  class: "ers-progress-thumb",
                  style: { left: `${progressPercent}%` },
                }),
              ],
            ),
            h("div", { class: "ers-times" }, [
              h("span", formatTime(displayTime.value)),
              h("span", formatTime(duration.value)),
            ]),
          ]),

          /* 播放控制 */
          h("div", { class: "ers-transport", role: "group", "aria-label": "播放控制" }, [
            h(
              "button",
              {
                type: "button",
                class: "ers-btn ers-btn-step",
                title: "上一首",
                "aria-label": "上一首",
                disabled: !trackAvailable,
                onClick: () => stepTrack(-1),
              },
              [renderIcon("prev", 26, 2)],
            ),
            h(
              "button",
              {
                type: "button",
                class: classNames("ers-btn", "ers-btn-play", isLoading.value && "is-loading"),
                title: isLoading.value ? "加载中" : isPlaying.value ? "暂停" : "播放",
                "aria-label": isLoading.value ? "加载中" : isPlaying.value ? "暂停" : "播放",
                "aria-busy": isLoading.value ? "true" : "false",
                disabled: !trackAvailable,
                onClick: togglePlay,
              },
              [
                h(
                  "span",
                  {
                    key: isLoading.value ? "loading" : isPlaying.value ? "pause" : "play",
                    class: "ers-play-icon",
                    "aria-hidden": "true",
                  },
                  [
                    isLoading.value
                      ? h("span", { class: "ers-spinner" })
                      : renderIcon(isPlaying.value ? "pause" : "play", 28),
                  ],
                ),
              ],
            ),
            h(
              "button",
              {
                type: "button",
                class: "ers-btn ers-btn-step",
                title: "下一首",
                "aria-label": "下一首",
                disabled: !trackAvailable,
                onClick: () => stepTrack(1),
              },
              [renderIcon("next", 26, 2)],
            ),
          ]),

          /* 快捷操作 */
          h("div", { class: "ers-actions", role: "group", "aria-label": "快捷操作" }, [
            h(
              "button",
              {
                type: "button",
                class: classNames("ers-btn", "ers-action-btn", "ers-action-fav", isFavorite.value && "is-active"),
                title: isFavorite.value ? "取消喜欢" : "喜欢",
                "aria-label": isFavorite.value ? "取消喜欢" : "喜欢",
                "aria-pressed": isFavorite.value ? "true" : "false",
                disabled: !trackAvailable || !favoriteAvailable.value || favoriteBusy.value,
                onClick: toggleFavorite,
              },
              [
                h(
                  "span",
                  {
                    key: isFavorite.value ? "favorite" : "unfavorite",
                    class: "ers-fav-icon",
                    "aria-hidden": "true",
                  },
                  [renderIcon(isFavorite.value ? "heartFilled" : "heart", 21)],
                ),
              ],
            ),
            h(
              "button",
              {
                type: "button",
                class: classNames(
                  "ers-btn",
                  "ers-action-btn",
                  playMode.value.id !== "list" && "is-active",
                ),
                title: modeLabel,
                "aria-label": modeLabel,
                disabled: !trackAvailable,
                onClick: cyclePlayMode,
              },
              [renderIcon(playMode.value.icon, 20)],
            ),
            h(
              "div",
              {
                ref: volumeWrapEl,
                class: classNames("ers-volume-wrap", volumeOpen.value && "is-open"),
                onWheel: onVolumeWheel,
              },
              [
                h(
                  "button",
                  {
                    ref: volumeButtonEl,
                    type: "button",
                    class: classNames(
                      "ers-btn",
                      "ers-action-btn",
                      "ers-action-volume",
                      isMuted.value && "is-active",
                    ),
                    title: `音量 ${volumePercent.value}%（点击打开音量调节）`,
                    "aria-label": `音量 ${volumePercent.value}%，点击打开音量调节`,
                    "aria-expanded": volumeOpen.value ? "true" : "false",
                    "aria-haspopup": "dialog",
                    "aria-controls": "ers-volume-dialog",
                    disabled: !trackAvailable,
                    onClick: (event) => {
                      event.stopPropagation();
                      if (volumeOpen.value) closeVolume(true);
                      else volumeOpen.value = true;
                    },
                  },
                  [renderIcon(isMuted.value ? "mute" : "speaker", 21)],
                ),
                h(
                  "div",
                  {
                    ref: volumePopoverEl,
                    class: "ers-volume-pop",
                    id: "ers-volume-dialog",
                    role: "dialog",
                    "aria-label": "音量调节",
                    "aria-hidden": volumeOpen.value ? "false" : "true",
                    onClick: (event) => event.stopPropagation(),
                    onKeydown: (event) => {
                      if (event.key !== "Escape") return;
                      event.preventDefault();
                      event.stopPropagation();
                      closeVolume(true);
                    },
                  },
                  [
                    h("div", { class: "ers-volume-head" }, [
                      h("span", { class: "ers-volume-label" }, "音量"),
                      h("span", { class: "ers-volume-value" }, `${volumePercent.value}%`),
                    ]),
                    h("div", { class: "ers-volume-slider" }, [
                      h("input", {
                        class: "ers-volume-range",
                        type: "range",
                        min: 0,
                        max: 100,
                        step: 1,
                        value: volumePercent.value,
                        style: { "--ers-vol-pct": `${volumePercent.value}%` },
                        "aria-label": "音量",
                        title: "上下拖动或方向键调节音量",
                        onInput: (event) => setVolumeValue(event.target.value),
                        onChange: (event) => setVolumeValue(event.target.value),
                        onKeydown: (event) => {
                          if (event.key === "Escape") {
                            event.preventDefault();
                            event.stopPropagation();
                            closeVolume(true);
                            return;
                          }
                          event.stopPropagation();
                        },
                        onKeyup: (event) => event.stopPropagation(),
                      }),
                    ]),
                    h(
                      "button",
                      {
                        type: "button",
                        class: "ers-volume-mute",
                        title: isMuted.value ? "取消静音" : "静音",
                        "aria-label": isMuted.value ? "取消静音" : "静音",
                        "aria-pressed": isMuted.value ? "true" : "false",
                        onClick: toggleMute,
                      },
                      [renderIcon(isMuted.value ? "mute" : "speaker", 17)],
                    ),
                  ],
                ),
              ],
            ),
            h(
              "button",
              {
                type: "button",
                class: "ers-btn ers-action-btn",
                title: "打开全屏歌词页",
                "aria-label": "打开全屏歌词页",
                "data-ers-action": "open-lyrics-page",
                disabled: !trackAvailable,
                onClick: openLyricsPage,
              },
              [renderIcon("lyrics", 21)],
            ),
            // v2.6.4：第 5 个快捷按钮在两种状态下同位——停靠时是“分离为独立窗口”，独立窗口里是“停靠回主界面右侧”。
            windowMode
              ? h(
                  "button",
                  {
                    type: "button",
                    class: classNames(
                      "ers-btn",
                      "ers-action-btn",
                      "ers-action-dock",
                      windowDockPendingRef?.value && "is-busy",
                    ),
                    title: windowDockPendingRef?.value ? "正在停靠…" : "停靠回主界面右侧",
                    "aria-label": "停靠回主界面右侧",
                    "aria-busy": windowDockPendingRef?.value ? "true" : undefined,
                    "data-ers-action": "dock",
                    disabled: Boolean(windowDockPendingRef?.value),
                    onClick: () => dockWindow(),
                  },
                  [renderIcon("dockRight", 21)],
                )
              : h(
                  "button",
                  {
                    type: "button",
                    class: "ers-btn ers-action-btn",
                    title: "分离为独立窗口",
                    "aria-label": "分离为独立窗口",
                    "data-ers-action": "detach",
                    onClick: () => {
                      settings.detached = true;
                    },
                  },
                  [renderIcon("detach", 21)],
                ),
          ]),
        ]);
      };
    },
  });

  /* ------------------------------------------------------------------ */
  /* 当前播放队列（含搜索、虚拟滚动、悬停详情）                            */
  /* ------------------------------------------------------------------ */

  const QueuePanel = defineComponent({
    name: "EchoRightSidebarQueue",
    setup() {
      const listEl = ref(null);
      const searchInputEl = ref(null);
      const detailDialogEl = ref(null);
      const detailCloseEl = ref(null);
      const ctxMenuEl = ref(null);
      const scrollTop = ref(0);
      const viewportHeight = ref(600);
      const pendingIndex = ref(-1);
      const searchOpen = ref(false);
      const searchQuery = ref("");
      const failedCovers = reactive(new Set());
      const fallbackCovers = reactive(new Set());
      const hoverIndex = ref(-1);
      const contextMenu = ref(null);
      const detailSong = ref(null);
      const queueMenuOpen = ref(false);
      const queueMenuClosing = ref(false);
      const detailClosing = ref(false);
      const queueMenuKey = ref(0);
      const detailKey = ref(0);
      const queueMenuEl = ref(null);
      const queueSwitchEl = ref(null);
      const queueSwitching = ref(false);
      const queueSwitchingId = ref("");
      let detailReturnIndex = -1;
      let pendingTimer = 0;
      let resizeObserver = null;
      let contextMenuCloseTimer = 0;
      let queueMenuCloseTimer = 0;
      let detailCloseTimer = 0;
      let contextMenuSeq = 0;

      const queue = computed(() => {
        const active = ctx.playlist.activeQueue?.value;
        if (active && Array.isArray(active.songs)) return active;
        let songs = [];
        try {
          const result = ctx.playlist.getQueueSongs?.();
          if (Array.isArray(result)) songs = result;
        } catch {
          songs = [];
        }
        return { id: "", title: "", songs };
      });

      const songs = computed(() => (Array.isArray(queue.value.songs) ? queue.value.songs : []));
      const count = computed(() => songs.value.length);
      const isPlaying = computed(() => Boolean(ctx.player.isPlaying?.value));

      const playerTrackId = computed(() => {
        const fromId = toId(ctx.player.currentTrackId?.value);
        if (fromId) return fromId;
        return toId(ctx.player.currentTrack?.value?.id);
      });

      const rawActiveIndex = computed(() => {
        const q = queue.value;
        const candidates = [playerTrackId.value, toId(q?.currentTrackId), toId(q?.currentTrack?.id)].filter(Boolean);
        for (const id of candidates) {
          const index = songs.value.findIndex((song) => rowMatchesId(song, id));
          if (index >= 0) return index;
        }
        return -1;
      });

      const displayIndex = computed(() => {
        if (pendingIndex.value >= 0 && pendingIndex.value < count.value) return pendingIndex.value;
        return rawActiveIndex.value;
      });

      const searchActive = computed(() => searchQuery.value.trim().length > 0);

      const entries = computed(() => {
        const all = songs.value.map((song, index) => ({ song, index }));
        const keyword = searchQuery.value.trim().toLowerCase();
        if (!keyword) return all;
        return all.filter(({ song }) => {
          const haystack = [songTitle(song), songArtist(song), songAlbum(song)].join(" ").toLowerCase();
          return haystack.includes(keyword);
        });
      });

      const entryCount = computed(() => entries.value.length);
      const activePos = computed(() => {
        const target = displayIndex.value;
        if (target < 0) return -1;
        return entries.value.findIndex((entry) => entry.index === target);
      });

      const countLabel = computed(() => {
        if (searchActive.value) return `${entryCount.value} / ${count.value} 首`;
        return `${count.value} 首`;
      });

      const clearPendingTimer = () => {
        if (pendingTimer) {
          clearTimeout(pendingTimer);
          pendingTimer = 0;
        }
      };

      const clearPending = () => {
        clearPendingTimer();
        pendingIndex.value = -1;
      };

      const armPendingTimer = () => {
        clearPendingTimer();
        pendingTimer = setTimeout(() => {
          pendingTimer = 0;
          pendingIndex.value = -1;
        }, 5000);
      };

      watch(rawActiveIndex, () => {
        if (pendingIndex.value >= 0) clearPending();
      });

      const isVirtual = computed(() => entryCount.value > VIRTUALIZE_AFTER);
      const windowSize = computed(() =>
        Math.max(24, Math.ceil(viewportHeight.value / ROW_HEIGHT) + VIRTUAL_OVERSCAN * 2 + 6),
      );

      const renderStart = computed(() => {
        if (!isVirtual.value) return 0;
        const first = Math.floor(scrollTop.value / ROW_HEIGHT) - VIRTUAL_OVERSCAN;
        return clamp(first, 0, Math.max(0, entryCount.value - windowSize.value));
      });

      const renderEnd = computed(() => {
        if (!isVirtual.value) return entryCount.value;
        return Math.min(entryCount.value, renderStart.value + windowSize.value);
      });

      const renderedItems = computed(() => entries.value.slice(renderStart.value, renderEnd.value));

      const showLocatePill = computed(() => {
        if (count.value <= 0 || displayIndex.value < 0) return false;
        const pos = activePos.value;
        if (pos < 0) return true;
        return !isQueueRowFullyVisible(pos, scrollTop.value, viewportHeight.value);
      });

      const clearHover = () => {
        hoverIndex.value = -1;
      };

      const focusQueueSwitch = () => {
        void nextTick(() => {
          const button = queueSwitchEl.value;
          if (button && typeof button.focus === "function") button.focus();
        });
      };

      const clearQueueMenuCloseTimer = () => {
        if (queueMenuCloseTimer) {
          clearTimeout(queueMenuCloseTimer);
          queueMenuCloseTimer = 0;
        }
      };
      const clearContextMenuCloseTimer = () => {
        if (contextMenuCloseTimer) {
          clearTimeout(contextMenuCloseTimer);
          contextMenuCloseTimer = 0;
        }
      };
      const clearDetailCloseTimer = () => {
        if (detailCloseTimer) {
          clearTimeout(detailCloseTimer);
          detailCloseTimer = 0;
        }
      };

      // 关闭队列切换菜单：焦点立即归还切换按钮，菜单本身短暂保留播放退场动画。
      const closeQueueMenu = (restoreFocus = false, immediate = false) => {
        if (restoreFocus) focusQueueSwitch();
        if (!queueMenuOpen.value) return;
        queueMenuOpen.value = false;
        clearQueueMenuCloseTimer();
        if (immediate) {
          queueMenuClosing.value = false;
          return;
        }
        queueMenuClosing.value = true;
        queueMenuCloseTimer = setTimeout(() => {
          queueMenuCloseTimer = 0;
          queueMenuClosing.value = false;
        }, MENU_EXIT_MS);
      };

      // 关闭右键菜单：标记 closing 播放退场动画，定时后真正移除。
      const closeContextMenu = (immediate = false) => {
        const current = contextMenu.value;
        if (!current || current.closing) return;
        clearContextMenuCloseTimer();
        if (immediate) {
          contextMenu.value = null;
          return;
        }
        contextMenu.value = { ...current, closing: true };
        contextMenuCloseTimer = setTimeout(() => {
          contextMenuCloseTimer = 0;
          if (contextMenu.value && contextMenu.value.closing) contextMenu.value = null;
        }, MENU_EXIT_MS);
      };

      const closeMenus = (immediate = false) => {
        closeContextMenu(immediate);
        closeQueueMenu(false, immediate);
      };

      // 关闭歌曲详情：先播放退场动画，再真正清空 detailSong（焦点恢复由 detailSong watcher 负责）。
      const closeDetailDialog = (immediate = false) => {
        if (!detailSong.value) return;
        clearDetailCloseTimer();
        if (immediate) {
          detailClosing.value = false;
          detailSong.value = null;
          return;
        }
        if (detailClosing.value) return;
        detailClosing.value = true;
        detailCloseTimer = setTimeout(() => {
          detailCloseTimer = 0;
          detailClosing.value = false;
          detailSong.value = null;
        }, DIALOG_EXIT_MS);
      };

      watch(queueMenuOpen, (open) => {
        if (!open) return;
        clearQueueMenuCloseTimer();
        queueMenuClosing.value = false;
        queueMenuKey.value += 1;
        void nextTick(() => {
          const menu = queueMenuEl.value;
          const items = menu ? Array.from(menu.querySelectorAll("button:not([disabled])")) : [];
          const target = items[0];
          if (target && typeof target.focus === "function") target.focus();
        });
      });

      const onQueueMenuKeydown = (event) => {
        if (queueMenuClosing.value) return;
        const menu = queueMenuEl.value || event.currentTarget;
        const items = menu ? Array.from(menu.querySelectorAll("button:not([disabled])")) : [];
        if (!items.length) return;
        const current = items.indexOf(document.activeElement);
        if (event.key === "ArrowDown") {
          event.preventDefault();
          event.stopPropagation();
          items[(current + 1 + items.length) % items.length].focus();
        } else if (event.key === "ArrowUp") {
          event.preventDefault();
          event.stopPropagation();
          items[(current - 1 + items.length) % items.length].focus();
        } else if (event.key === "Home") {
          event.preventDefault();
          event.stopPropagation();
          items[0].focus();
        } else if (event.key === "End") {
          event.preventDefault();
          event.stopPropagation();
          items[items.length - 1].focus();
        } else if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          closeQueueMenu(true);
        } else if (event.key === "Tab") {
          closeQueueMenu(false);
        }
      };

      const measureViewport = () => {
        const element = listEl.value;
        if (element && element.clientHeight > 0) viewportHeight.value = element.clientHeight;
      };

      const scrollToPosition = (position) => {
        if (position < 0) return;
        void nextTick(() => {
          const element = listEl.value;
          if (!element || position < 0 || position >= entryCount.value) return;

          const rowTop = position * ROW_HEIGHT;
          const rowHeight = ROW_HEIGHT;
          const viewTop = element.scrollTop;
          const viewBottom = viewTop + element.clientHeight;
          const fullyVisible = rowTop >= viewTop - 1 && rowTop + rowHeight <= viewBottom + 1;
          if (fullyVisible) return;

          const maxScroll = Math.max(0, element.scrollHeight - element.clientHeight);
          const target = clamp(rowTop - (element.clientHeight - rowHeight) / 2, 0, maxScroll);
          // 使用即时滚动而不是平滑滚动：窗口失焦/被遮挡时浏览器会暂停平滑滚动，
          // 即时定位能确保当前歌曲在任何情况下都立刻进入可视区域。
          try {
            element.scrollTo({ top: target, behavior: "auto" });
          } catch {
            element.scrollTop = target;
          }
          scrollTop.value = element.scrollTop;
        });
      };

      const scrollToActive = () => {
        const target = activePos.value >= 0 ? activePos.value : -1;
        scrollToPosition(target);
      };

      const currentQueueScrollTop = () => listEl.value?.scrollTop ?? scrollTop.value;
      const currentQueueViewportHeight = () => listEl.value?.clientHeight || viewportHeight.value;

      watch(activePos, (next, prev) => {
        if (next < 0) return;
        // 只有用户仍在看上一首（完整可见）时才自动跟随到新的当前歌；
        // 用户手动滚动浏览队列别处时不打断，底部“回到正在播放”可一键返回。
        if (
          !shouldFollowActiveChange(
            prev,
            next,
            currentQueueScrollTop(),
            currentQueueViewportHeight(),
          )
        ) {
          return;
        }
        scrollToPosition(next);
      });

      watch(
        [() => queue.value.id, count],
        () => {
          clearPending();
          clearHover();
          closeMenus(true);
          closeDetailDialog(true);
          scrollTop.value = 0;
          if (listEl.value) listEl.value.scrollTop = 0;
          void nextTick(() => {
            measureViewport();
            scrollToActive();
          });
        },
        { flush: "post" },
      );

      watch(searchQuery, () => {
        clearHover();
        scrollTop.value = 0;
        if (listEl.value) listEl.value.scrollTop = 0;
        void nextTick(() => {
          measureViewport();
          if (activePos.value >= 0) scrollToPosition(activePos.value);
        });
      });

      const onScroll = (event) => {
        clearHover();
        scrollTop.value = event.currentTarget?.scrollTop || 0;
      };

      onMounted(() => {
        measureViewport();
        void nextTick(() => scrollToActive());
        if (typeof ResizeObserver !== "undefined" && listEl.value) {
          resizeObserver = new ResizeObserver(() => measureViewport());
          resizeObserver.observe(listEl.value);
        }
        window.addEventListener("resize", clearHover);
        document.addEventListener("pointerdown", onDocumentPointerDown, true);
        document.addEventListener("keydown", onDocumentKeydown);
      });

      onBeforeUnmount(() => {
        clearPendingTimer();
        clearHover();
        clearQueueMenuCloseTimer();
        clearContextMenuCloseTimer();
        clearDetailCloseTimer();
        document.removeEventListener("pointerdown", onDocumentPointerDown, true);
        document.removeEventListener("keydown", onDocumentKeydown);
        if (resizeObserver) {
          resizeObserver.disconnect();
          resizeObserver = null;
        }
        window.removeEventListener("resize", clearHover);
      });

      const toggleSearch = () => {
        searchOpen.value = !searchOpen.value;
        if (!searchOpen.value) {
          searchQuery.value = "";
          return;
        }
        void nextTick(() => {
          searchInputEl.value?.focus?.();
        });
      };

      const clearSearch = () => {
        searchQuery.value = "";
        void nextTick(() => {
          searchInputEl.value?.focus?.();
        });
      };

      const locateActive = () => {
        if (rawActiveIndex.value < 0) return;
        if (searchOpen.value || searchQuery.value) {
          searchOpen.value = false;
          searchQuery.value = "";
        }
        void nextTick(() => {
          measureViewport();
          const pos = entries.value.findIndex((entry) => entry.index === rawActiveIndex.value);
          if (pos >= 0) scrollToPosition(pos);
        });
      };

      const queueId = computed(() => toId(queue.value?.id));

      const queues = computed(() => {
        try {
          const list = ctx.playlist.queues?.value;
          return Array.isArray(list) ? list.filter((item) => item && (item.id || item.queueId)) : [];
        } catch {
          return [];
        }
      });

      const queueCountOf = (item) => {
        const value = Number(item?.songCount ?? item?.songs?.length ?? 0);
        return Number.isFinite(value) ? value : 0;
      };

      const copyToClipboard = async (text) => {
        try {
          if (navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(text);
            return true;
          }
        } catch {
          /* fall back below */
        }
        try {
          const area = document.createElement("textarea");
          area.value = text;
          area.setAttribute("readonly", "");
          area.style.position = "fixed";
          area.style.opacity = "0";
          document.body.appendChild(area);
          area.select();
          const ok = document.execCommand("copy");
          area.remove();
          return ok;
        } catch {
          return false;
        }
      };

      const callPlaylistAction = async (label, action) => {
        try {
          await Promise.resolve(action());
        } catch (error) {
          console.warn(`[echo-right-sidebar] ${label}失败`, error);
          ctx.toast?.danger?.(`${label}失败，请稍后重试`);
        }
      };

      const focusRowByIndex = (index) => {
        if (!Number.isInteger(index) || index < 0) return;
        const root = listEl.value;
        const row = root ? root.querySelector(`[data-queue-index="${index}"]`) : null;
        if (row && typeof row.focus === "function") row.focus();
      };

      const openContextMenuAt = (x, y, song, index) => {
        clearContextMenuCloseTimer();
        closeQueueMenu(false);
        contextMenu.value = {
          key: ++contextMenuSeq,
          song,
          index,
          x: clamp(Number(x) || 0, 8, Math.max(8, window.innerWidth - 196)),
          y: clamp(Number(y) || 0, 8, Math.max(8, window.innerHeight - 190)),
        };
      };

      const openContextMenu = (event, song, index) => {
        if (event && typeof event.preventDefault === "function") event.preventDefault();
        if (event && typeof event.stopPropagation === "function") event.stopPropagation();
        openContextMenuAt(event?.clientX, event?.clientY, song, index);
      };

      watch(contextMenu, (menu) => {
        if (!menu || menu.closing) return;
        void nextTick(() => {
          const first = ctxMenuEl.value?.querySelector("button:not([disabled])");
          if (first && typeof first.focus === "function") first.focus();
        });
      });

      const onContextMenuKeydown = (event) => {
        if (!contextMenu.value || contextMenu.value.closing) return;
        const menuEl = ctxMenuEl.value || event.currentTarget;
        const items = menuEl ? Array.from(menuEl.querySelectorAll("button:not([disabled])")) : [];
        if (!items.length) return;
        const current = items.indexOf(document.activeElement);
        if (event.key === "ArrowDown") {
          event.preventDefault();
          event.stopPropagation();
          items[(current + 1 + items.length) % items.length].focus();
        } else if (event.key === "ArrowUp") {
          event.preventDefault();
          event.stopPropagation();
          items[(current - 1 + items.length) % items.length].focus();
        } else if (event.key === "Home") {
          event.preventDefault();
          event.stopPropagation();
          items[0].focus();
        } else if (event.key === "End") {
          event.preventDefault();
          event.stopPropagation();
          items[items.length - 1].focus();
        } else if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          const index = contextMenu.value?.index ?? -1;
          closeContextMenu();
          void nextTick(() => focusRowByIndex(index));
        } else if (event.key === "Tab") {
          closeContextMenu();
        }
      };

      const handlePlayNext = async () => {
        const menu = contextMenu.value;
        if (!menu || menu.closing) return;
        closeContextMenu();
        await callPlaylistAction("下一首播放", () => ctx.playlist.playNext?.(menu.song));
      };

      const handleRemoveFromQueue = async () => {
        const menu = contextMenu.value;
        if (!menu || menu.closing) return;
        closeContextMenu();
        if (menu.index === rawActiveIndex.value) return;
        await callPlaylistAction("从队列移除", () => {
          const id = songIdOf(menu.song);
          if (!id) throw new Error("歌曲 ID 为空");
          return ctx.playlist.remove?.(id, queueId.value || undefined);
        });
      };

      const handleCopySong = async () => {
        const menu = contextMenu.value;
        if (!menu || menu.closing) return;
        const text = `${songTitle(menu.song)} - ${songArtist(menu.song)}`;
        closeContextMenu();
        const ok = await copyToClipboard(text);
        if (ok) ctx.toast?.success?.("已复制歌曲信息");
        else ctx.toast?.warning?.("复制失败，请检查剪贴板权限");
      };

      const handleViewDetail = () => {
        const menu = contextMenu.value;
        if (!menu || menu.closing) return;
        clearDetailCloseTimer();
        detailClosing.value = false;
        detailKey.value += 1;
        detailReturnIndex = menu.index;
        detailSong.value = menu.song;
        closeContextMenu();
      };

      watch(detailSong, (song) => {
        if (song) {
          void nextTick(() => {
            const target = detailCloseEl.value || detailDialogEl.value;
            if (target && typeof target.focus === "function") target.focus();
          });
          return;
        }
        const index = detailReturnIndex;
        detailReturnIndex = -1;
        void nextTick(() => focusRowByIndex(index));
      });

      const onDetailDialogKeydown = (event) => {
        if (detailClosing.value) return;
        if (event.key !== "Tab") return;
        const dialog = detailDialogEl.value;
        if (!dialog) return;
        const nodes = Array.from(
          dialog.querySelectorAll(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
          ),
        );
        if (!nodes.length) {
          event.preventDefault();
          if (typeof dialog.focus === "function") dialog.focus();
          return;
        }
        const first = nodes[0];
        const last = nodes[nodes.length - 1];
        const active = document.activeElement;
        if (event.shiftKey) {
          if (active === first || !dialog.contains(active)) {
            event.preventDefault();
            last.focus();
          }
        } else if (active === last || !dialog.contains(active)) {
          event.preventDefault();
          first.focus();
        }
      };

      const onQueuePick = async (item) => {
        if (queueSwitching.value) return;
        if (!item) {
          closeQueueMenu(true);
          return;
        }
        const targetId = toId(item.id ?? item.queueId);
        if (!targetId || targetId === queueId.value) {
          closeQueueMenu(true);
          return;
        }
        closeQueueMenu(false);
        queueSwitching.value = true;
        queueSwitchingId.value = targetId;
        try {
          // 其它播放队列的歌曲可能还按需存在存储里；先加载，否则队列为空。
          try {
            const ensure = ctx.playlist.store?.ensurePlaybackQueueSongsLoaded?.(targetId);
            if (ensure && typeof ensure.then === "function") await ensure;
          } catch (error) {
            console.warn("[echo-right-sidebar] 加载播放列表失败", error);
          }
          await Promise.resolve(ctx.playlist.setActiveQueue?.(targetId));
        } catch (error) {
          console.warn("[echo-right-sidebar] 切换播放列表失败", error);
          ctx.toast?.danger?.("切换播放列表失败，请稍后重试");
        } finally {
          queueSwitching.value = false;
          queueSwitchingId.value = "";
          // 切换期间按钮是 disabled，等它恢复可聚焦后再把焦点还回去。
          focusQueueSwitch();
        }
      };

      const onRowContextMenu = (event, song, index) => {
        openContextMenu(event, song, index);
      };

      const onDocumentPointerDown = (event) => {
        if (!contextMenu.value && !queueMenuOpen.value) return;
        const target = event.target;
        if (target && typeof target.closest === "function") {
          if (
            target.closest(".ers-ctx-menu") ||
            target.closest(".ers-queue-menu") ||
            target.closest(".ers-queue-switch")
          ) {
            return;
          }
        }
        closeMenus();
      };

      const onDocumentKeydown = (event) => {
        if (event.key !== "Escape") return;
        const menuIndex = contextMenu.value?.index ?? -1;
        const hadQueueMenu = queueMenuOpen.value;
        if (contextMenu.value) closeMenus();
        else if (hadQueueMenu) closeQueueMenu(true);
        if (menuIndex >= 0) void nextTick(() => focusRowByIndex(menuIndex));
        if (detailSong.value) closeDetailDialog();
      };

      const handleRowClick = async (song, index) => {
        if (!song) return;

        if (index === rawActiveIndex.value && pendingIndex.value < 0) {
          callToggle();
          return;
        }
        if (pendingIndex.value === index) return;

        const songId = songIdOf(song);
        if (!songId) {
          ctx.toast?.danger?.("未找到歌曲 ID，无法切歌");
          return;
        }

        pendingIndex.value = index;
        armPendingTimer();
        try {
          const sourceQueueId = toId(queue.value?.id);
          const options = { autoPlay: true };
          if (sourceQueueId) options.sourceQueueId = sourceQueueId;
          const result = ctx.player.playTrack?.(songId, options);
          await Promise.resolve(result);
        } catch (error) {
          console.warn("[echo-right-sidebar] 切歌失败", error);
          if (pendingIndex.value === index) clearPending();
          ctx.toast?.danger?.("切歌失败，请稍后重试");
        }
      };

      const callToggle = () => {
        try {
          const result = ctx.player.toggle?.();
          if (result && typeof result.catch === "function") {
            result.catch((error) => console.warn("[echo-right-sidebar] 播放操作失败", error));
          }
        } catch (error) {
          console.warn("[echo-right-sidebar] 播放操作失败", error);
        }
      };

      const onRowEnter = (event, song, index) => {
        if (event.pointerType === "touch") return;
        hoverIndex.value = index;
      };

      const onRowLeave = (event, index) => {
        if (hoverIndex.value === index) hoverIndex.value = -1;
      };

      const renderRow = ({ song, index }) => {
        const active = index === displayIndex.value;
        const activePlaying = active && isPlaying.value;
        const name = songTitle(song);
        const artist = songArtist(song);
        const cover = getCoverUrl(song);
        const coverFallback = getCoverFallbackUrl(song);
        const coverKey = `${index}|${cover}`;
        const useCoverFallback = fallbackCovers.has(coverKey);
        const coverSrc = useCoverFallback ? coverFallback : cover;
        const showCover = Boolean(coverSrc) && !failedCovers.has(coverKey);
        const showCoverSlot = settings.queueCover;
        const hovered = hoverIndex.value === index;
        const album = songAlbum(song);
        const seconds = songDuration(song);
        const rowTitle = active
          ? `${name} - ${artist}（${activePlaying ? "正在播放，点击暂停" : "已暂停，点击继续"}）`
          : `${name} - ${artist}`;

        const metaParts = [artist];
        if (album) metaParts.push(album);
        if (seconds > 0) metaParts.push(formatTime(seconds));
        const detailChildren = [
          h("span", { class: "ers-row-detail-title" }, name),
          h("span", { class: "ers-row-detail-meta" }, metaParts.join(" · ")),
        ];
        return h(
          "button",
          {
            key: `${toId(queue.value?.id) || "queue"}:${songIdOf(song) || index}:${index}`,
            type: "button",
            class: classNames(
              "ers-row",
              active && "is-active",
              activePlaying && "is-playing",
              !showCoverSlot && "is-no-cover",
            ),
            "data-queue-index": index,
            "aria-current": active ? "true" : undefined,
            "aria-label": rowTitle,
            onClick: () => {
              void handleRowClick(song, index);
            },
            onKeydown: (event) => {
              if (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) {
                event.preventDefault();
                event.stopPropagation();
                const rect = event.currentTarget?.getBoundingClientRect?.();
                if (rect) {
                  openContextMenuAt(
                    rect.left + Math.min(96, Math.max(24, rect.width / 2)),
                    rect.top + rect.height / 2,
                    song,
                    index,
                  );
                }
              }
            },
            onPointerenter: (event) => onRowEnter(event, song, index),
            onPointerleave: (event) => onRowLeave(event, index),
            onContextmenu: (event) => onRowContextMenu(event, song, index),
          },
          hovered
            ? [
                h(
                  "span",
                  {
                    class: "ers-row-detail",
                    "data-ers-row-detail": String(index),
                  },
                  detailChildren,
                ),
              ]
            : [
                h("span", { class: "ers-row-index", "aria-hidden": "true" }, String(index + 1)),
                showCoverSlot
                  ? h(
                      "span",
                      { class: "ers-row-cover", "aria-hidden": "true" },
                      showCover
                        ? h("img", {
                            class: "ers-row-cover-img",
                            src: coverSrc,
                            alt: "",
                            loading: "lazy",
                            decoding: "async",
                            draggable: false,
                            onError: () => {
                              if (!useCoverFallback && coverFallback && coverFallback !== cover) {
                                fallbackCovers.add(coverKey);
                                return;
                              }
                              failedCovers.add(coverKey);
                            },
                          })
                        : h("span", { class: "ers-row-cover-fallback" }, [renderIcon("music", 16, 1.7)]),
                    )
                  : null,
                h("span", { class: "ers-row-text" }, [
                  h("span", { class: "ers-row-title" }, name),
                  h("span", { class: "ers-row-artist" }, artist),
                ]),
                activePlaying
                  ? h("span", { class: "ers-row-bars", "aria-hidden": "true" }, [h("i"), h("i"), h("i")])
                  : null,
              ],
        );
      };

      const renderContextMenu = () => {
        const menu = contextMenu.value;
        if (!menu) return null;
        const item = (label, action, opts = {}) =>
          h(
            "button",
            {
              type: "button",
              class: classNames("ers-ctx-item", opts.danger && "is-danger"),
              role: "menuitem",
              disabled: Boolean(opts.disabled),
              title: opts.title || label,
              onClick: (event) => {
                event.stopPropagation();
                if (opts.disabled) return;
                void action();
              },
            },
            [opts.icon ? renderIcon(opts.icon, 15, 1.9) : null, h("span", label)],
          );
        const isCurrent = menu.index === rawActiveIndex.value;
        return h(
          "div",
          {
            key: menu.key,
            ref: ctxMenuEl,
            class: classNames("ers-ctx-menu", menu.closing && "is-closing"),
            role: "menu",
            "data-ers-context-menu": "true",
            style: { left: `${menu.x}px`, top: `${menu.y}px` },
            onClick: (event) => event.stopPropagation(),
            onContextmenu: (event) => event.preventDefault(),
            onKeydown: onContextMenuKeydown,
          },
          [
            item("下一首播放", handlePlayNext, { icon: "play" }),
            item("从队列移除", handleRemoveFromQueue, {
              icon: "close",
              danger: true,
              disabled: isCurrent,
              title: isCurrent ? "正在播放的歌曲不能从队列移除" : "从队列移除",
            }),
            item("查看歌曲详情", handleViewDetail, { icon: "search" }),
            item("复制“歌名 - 歌手”", handleCopySong, { icon: "sequential" }),
          ],
        );
      };

      const renderQueueMenu = () => {
        if (!queueMenuOpen.value && !queueMenuClosing.value) return null;
        const list = queues.value;
        if (!list.length) return null;
        const currentId = String(queue.value?.id ?? "");
        const activeItem = list.find((item) => String(item.id ?? item.queueId ?? "") === currentId);
        const renderOption = (item) => {
          const id = String(item.id ?? item.queueId ?? "");
          const active = id === currentId;
          return h(
            "button",
            {
              type: "button",
              class: classNames("ers-queue-menu-item", active && "is-active"),
              role: "menuitemradio",
              tabindex: -1,
              "aria-checked": active ? "true" : "false",
              key: `queue-option-${id}`,
              onClick: () => {
                void onQueuePick(item);
              },
            },
            [
              h("span", { class: "ers-queue-menu-title" }, String(item.title || "播放列表")),
              h("span", { class: "ers-queue-menu-count" }, `${queueCountOf(item)} 首`),
            ],
          );
        };
        const options = [];
        if (activeItem) options.push(renderOption(activeItem));
        const rest = list.filter((item) => item !== activeItem);
        if (rest.length > 0) {
          options.push(h("div", { class: "ers-queue-menu-caption" }, "最近播放"));
          for (const item of rest) options.push(renderOption(item));
        }
        return h(
          "div",
          {
            key: queueMenuKey.value,
            ref: queueMenuEl,
            class: classNames("ers-queue-menu", queueMenuClosing.value && "is-closing"),
            role: "menu",
            "aria-label": "切换播放列表",
            "data-ers-queue-menu": "true",
            onClick: (event) => event.stopPropagation(),
            onKeydown: onQueueMenuKeydown,
          },
          options,
        );
      };

      const renderDetailDialog = () => {
        const song = detailSong.value;
        if (!song) return null;
        const rows = [
          h("div", { class: "ers-detail-row" }, [
            h("span", { class: "ers-detail-label" }, "歌手"),
            h("span", { class: "ers-detail-value" }, songArtist(song)),
          ]),
        ];
        const album = songAlbum(song);
        const seconds = songDuration(song);
        if (album) {
          rows.push(
            h("div", { class: "ers-detail-row" }, [
              h("span", { class: "ers-detail-label" }, "专辑"),
              h("span", { class: "ers-detail-value" }, album),
            ]),
          );
        }
        if (seconds > 0) {
          rows.push(
            h("div", { class: "ers-detail-row" }, [
              h("span", { class: "ers-detail-label" }, "时长"),
              h("span", { class: "ers-detail-value" }, formatTime(seconds)),
            ]),
          );
        }
        return h(
          "div",
          {
            key: detailKey.value,
            class: classNames("ers-detail-backdrop", detailClosing.value && "is-closing"),
            onClick: () => {
              closeDetailDialog();
            },
          },
          [
            h(
              "div",
              {
                ref: detailDialogEl,
                class: classNames("ers-detail-dialog", detailClosing.value && "is-closing"),
                role: "dialog",
                "aria-modal": "true",
                "aria-label": "歌曲详情",
                tabindex: "-1",
                onClick: (event) => event.stopPropagation(),
                onKeydown: onDetailDialogKeydown,
              },
              [
                h("div", { class: "ers-detail-eyebrow" }, "歌曲详情"),
                h("div", { class: "ers-detail-title" }, songTitle(song)),
                ...rows,
                h("div", { class: "ers-detail-actions" }, [
                  h(
                    "button",
                    {
                      type: "button",
                      class: "ers-detail-btn",
                      onClick: async () => {
                        const ok = await copyToClipboard(`${songTitle(song)} - ${songArtist(song)}`);
                        if (ok) ctx.toast?.success?.("已复制歌曲信息");
                      },
                    },
                    "复制信息",
                  ),
                  h(
                    "button",
                    {
                      ref: detailCloseEl,
                      type: "button",
                      class: "ers-detail-btn is-primary",
                      onClick: () => {
                        closeDetailDialog();
                      },
                    },
                    "关闭",
                  ),
                ]),
              ],
            ),
          ],
        );
      };

      return () => {
        const all = renderedItems.value;
        const topSpace = renderStart.value * ROW_HEIGHT;
        const bottomSpace = Math.max(0, (entryCount.value - renderEnd.value) * ROW_HEIGHT);
        const trimmedQuery = searchQuery.value.trim();

        return h(
          "section",
          {
            class: classNames("ers-queue", showLocatePill.value && "has-locate-pill"),
            "aria-label": "当前播放队列",
          },
          [
            h("div", { class: "ers-queue-head" }, [
              h("div", { class: "ers-queue-head-left" }, [
                h(
                  "span",
                  { class: "ers-queue-title", title: queue.value?.title || "播放列表" },
                  queue.value?.title || "播放列表",
                ),
                queues.value.length > 1
                  ? h(
                      "button",
                      {
                        ref: queueSwitchEl,
                        type: "button",
                        class: classNames("ers-queue-switch", queueSwitching.value && "is-loading"),
                        title: queueSwitching.value ? "正在切换播放列表…" : "切换播放列表",
                        "aria-label": queueSwitching.value ? "正在切换播放列表" : "切换播放列表",
                        "aria-haspopup": "menu",
                        "aria-expanded": queueMenuOpen.value ? "true" : "false",
                        "aria-busy": queueSwitching.value ? "true" : "false",
                        disabled: queueSwitching.value,
                        onClick: (event) => {
                          event.stopPropagation();
                          closeContextMenu(true);
                          if (queueMenuOpen.value) closeQueueMenu(true);
                          else queueMenuOpen.value = true;
                        },
                      },
                      [
                        queueSwitching.value
                          ? h("span", { class: "ers-spinner", "aria-hidden": "true" })
                          : renderIcon("expand", 12, 2.2),
                      ],
                    )
                  : null,
                h("span", { class: "ers-queue-count", "data-ers-count": String(count.value) }, countLabel.value),
                queueSwitching.value
                  ? h(
                      "span",
                      {
                        class: "ers-queue-switching",
                        role: "status",
                        "data-ers-switching-queue": queueSwitchingId.value,
                      },
                      "切换中…",
                    )
                  : null,
              ]),
              h("div", { class: "ers-queue-tools" }, [
                h(
                  "button",
                  {
                    type: "button",
                    class: "ers-queue-tool",
                    title: "查看歌词",
                    "aria-label": "查看歌词",
                    "data-ers-action": "show-lyrics",
                    onClick: () => setPanel("lyrics"),
                  },
                  [renderIcon("lyrics", 16, 1.9)],
                ),
                h(
                  "button",
                  {
                    type: "button",
                    class: classNames("ers-queue-tool", searchOpen.value && "is-active"),
                    title: searchOpen.value ? "收起搜索" : "搜索队列",
                    "aria-label": searchOpen.value ? "收起搜索" : "搜索队列",
                    "aria-expanded": searchOpen.value ? "true" : "false",
                    onClick: toggleSearch,
                  },
                  [renderIcon(searchOpen.value ? "close" : "search", 16, 1.9)],
                ),
                h(
                  "button",
                  {
                    type: "button",
                    class: "ers-queue-tool",
                    title: "回到正在播放",
                    "aria-label": "回到正在播放",
                    disabled: rawActiveIndex.value < 0,
                    onClick: locateActive,
                  },
                  [renderIcon("locate", 16, 1.9)],
                ),
              ]),
            ]),
            searchOpen.value
              ? h("div", { class: "ers-search" }, [
                  h("span", { class: "ers-search-icon", "aria-hidden": "true" }, [renderIcon("search", 14, 1.9)]),
                  h("input", {
                    ref: searchInputEl,
                    class: "ers-search-input",
                    type: "text",
                    placeholder: "搜索歌曲或歌手",
                    value: searchQuery.value,
                    "aria-label": "搜索队列歌曲",
                    autocomplete: "off",
                    spellcheck: "false",
                    onInput: (event) => {
                      searchQuery.value = event.target.value;
                    },
                    onKeydown: (event) => {
                      if (event.key === "Escape") {
                        event.preventDefault();
                        event.stopPropagation();
                        toggleSearch();
                        return;
                      }
                      // 避免搜索时按键冒泡触发宿主全局快捷键（如空格播放/暂停）
                      event.stopPropagation();
                      if (event.key === "Enter") event.preventDefault();
                    },
                    onKeyup: (event) => event.stopPropagation(),
                  }),
                  searchQuery.value
                    ? h(
                        "button",
                        {
                          type: "button",
                          class: "ers-search-clear",
                          title: "清空搜索",
                          "aria-label": "清空搜索",
                          onClick: clearSearch,
                        },
                        [renderIcon("close", 13, 2.1)],
                      )
                    : null,
                ])
              : null,
            h(
              "div",
              {
                ref: listEl,
                class: classNames("ers-queue-list", showLocatePill.value && "has-pill"),
                role: "group",
                "aria-label": "当前播放队列",
                onScroll,
              },
              count.value === 0
                ? [
                    h("div", { class: "ers-empty" }, [
                      renderIcon("music", 34, 1.6),
                      h("div", { class: "ers-empty-title" }, "播放列表是空的"),
                      h("div", { class: "ers-empty-desc" }, "播放歌曲后，队列会显示在这里"),
                    ]),
                  ]
                : entryCount.value === 0
                  ? [
                      h("div", { class: "ers-empty ers-empty-search" }, [
                        renderIcon("search", 28, 1.6),
                        h("div", { class: "ers-empty-title" }, `没有找到“${trimmedQuery}”`),
                        h("div", { class: "ers-empty-desc" }, "换个关键词试试，或清空搜索查看全部歌曲"),
                        h(
                          "button",
                          {
                            type: "button",
                            class: "ers-empty-action",
                            onClick: clearSearch,
                          },
                          "清空搜索",
                        ),
                      ]),
                    ]
                  : [
                      topSpace > 0
                        ? h("div", { class: "ers-list-space", style: { height: `${topSpace}px` } })
                        : null,
                      ...all.map((item) => renderRow(item)),
                      bottomSpace > 0
                        ? h("div", { class: "ers-list-space", style: { height: `${bottomSpace}px` } })
                        : null,
                    ],
            ),
            renderContextMenu(),
            renderQueueMenu(),
            renderDetailDialog(),
            showLocatePill.value
              ? h(
                  "button",
                  {
                    type: "button",
                    class: "ers-locate-pill",
                    title: "回到正在播放",
                    "aria-label": "回到正在播放",
                    onClick: locateActive,
                  },
                  [
                    h("span", { class: "ers-locate-dot", "aria-hidden": "true" }),
                    renderIcon("locate", 14, 2),
                    "回到正在播放",
                  ],
                )
              : null,
          ],
        );
      };
    },
  });

  /* ------------------------------------------------------------------ */
  /* 侧栏根组件（展开 / 折叠窄条 / 信息区高度）                            */
  /* ------------------------------------------------------------------ */

  const RightSidebar = defineComponent({
    name: "EchoRightSidebar",
    setup() {
      const rootEl = ref(null);
      const rootHeight = ref(0);
      const rootWidth = ref(0);
      // 歌词视图下收起小歌词后的信息区高度（px），用于高度过渡动画。
      const compactNowHeight = ref(0);
      // 三行小歌词（含翻译 / 罗马音与自身外边距）需要的高度，用于按实际空间判断是否自动隐藏。
      const stripNeedHeight = ref(0);
      const layoutReady = ref(false);
      const railCoverFailed = ref(false);
      const railCoverFallback = ref(false);
      const railTrack = computed(() => readCurrentTrack());
      const railCover = computed(() => getCoverUrl(railTrack.value));
      const railCoverRaw = computed(() => getCoverFallbackUrl(railTrack.value));
      const railCoverSrc = computed(() => (railCoverFallback.value ? railCoverRaw.value : railCover.value));
      const railPlaying = computed(() => Boolean(ctx.player.isPlaying?.value));
      let resizeObserver = null;
      let compactMeasureTimer = 0;
      let sidebarDisposed = false;

      watch(railCover, () => {
        railCoverFailed.value = false;
        railCoverFallback.value = false;
      });

      const measureCompactNowHeight = () => {
        if (sidebarDisposed) return;
        const aside = rootEl.value;
        if (!aside) return;
        const now = aside.querySelector(".ers-now");
        const actions = now?.querySelector(".ers-actions");
        if (!now || !actions) return;
        const wrap = now.querySelector(".ers-strip-wrap");
        let stripBlock = 0;
        if (wrap) {
          const cs = getComputedStyle(wrap);
          // 收起时外层 wrap 的 scrollHeight 为 0，但内层 .ers-lyrics 的 scrollHeight 仍是三行小歌词
          //（含翻译 / 罗马音）的实际高度；间距取样式里的 --ers-strip-gap（收起时 margin 为 0）。
          const stripInner = wrap.querySelector(".ers-lyrics");
          const stripGap = parseFloat(cs.getPropertyValue("--ers-strip-gap")) || 0;
          stripNeedHeight.value = Math.round(
            (stripInner ? stripInner.scrollHeight : wrap.scrollHeight) + stripGap,
          );
          stripBlock =
            wrap.getBoundingClientRect().height +
            (parseFloat(cs.marginTop) || 0) +
            (parseFloat(cs.marginBottom) || 0);
        } else {
          stripNeedHeight.value = 0;
        }
        const height = Math.round(
          actions.getBoundingClientRect().bottom - now.getBoundingClientRect().top - stripBlock,
        );
        if (height > 0) compactNowHeight.value = height;
      };
      measureLyricsCompactHeight = measureCompactNowHeight;

      const scheduleCompactMeasure = (delay = 60) => {
        if (sidebarDisposed) return;
        if (compactMeasureTimer) clearTimeout(compactMeasureTimer);
        compactMeasureTimer = setTimeout(() => {
          compactMeasureTimer = 0;
          measureCompactNowHeight();
        }, delay);
      };

      const measureRoot = () => {
        const el = rootEl.value;
        if (!el || el.clientHeight <= 0) return;
        const nextHeight = el.clientHeight;
        const nextWidth = el.clientWidth;
        const heightChanged = rootHeight.value !== nextHeight;
        const widthChanged = rootWidth.value !== nextWidth;
        rootHeight.value = nextHeight;
        rootWidth.value = nextWidth;
        // 高度变化会改变封面等元素尺寸；宽度变化会改变翻译 / 罗马音换行，二者都要重测三行小歌词。
        if (heightChanged) void nextTick(() => measureCompactNowHeight());
        if (widthChanged) scheduleCompactMeasure();
      };

      onMounted(() => {
        measureRoot();
        if (typeof ResizeObserver !== "undefined" && rootEl.value) {
          resizeObserver = new ResizeObserver(measureRoot);
          resizeObserver.observe(rootEl.value);
        }
        void nextTick(() => {
          measureCompactNowHeight();
          const enable = () => {
            layoutReady.value = true;
          };
          if (typeof requestAnimationFrame === "function") requestAnimationFrame(enable);
          else enable();
        });
      });

      onBeforeUnmount(() => {
        sidebarDisposed = true;
        if (compactMeasureTimer) {
          clearTimeout(compactMeasureTimer);
          compactMeasureTimer = 0;
        }
        measureLyricsCompactHeight = () => {};
        if (resizeObserver) {
          resizeObserver.disconnect();
          resizeObserver = null;
        }
      });

      // 播放列表视图信息区固定为侧栏的一半；歌词视图、关闭小歌词或小歌词被自动隐藏时，
      // 信息区收紧到内容高度（见 compactNowHeight），下方面板随之上浮。
      const baseNowHeight = computed(() => (rootHeight.value > 0 ? Math.round(rootHeight.value * 0.5) : 0));
      const lyricRowHeight = computed(() =>
        Math.max(16, Math.round(Number(settings.lyricsFontSize) * Number(settings.lyricsLineHeight))),
      );
      const hasAnyTranslation = computed(() =>
        lines.value.some((line) => String(line?.translated ?? "").trim().length > 0),
      );
      const hasAnyRomanization = computed(() =>
        lines.value.some((line) => String(line?.romanized ?? "").trim().length > 0),
      );
      const lyricSubCount = computed(
        () =>
          (settings.lyricsTranslation && hasAnyTranslation.value ? 1 : 0) +
          (settings.lyricsRomanization && hasAnyRomanization.value ? 1 : 0),
      );
      const hasVisibleLyricSubs = computed(() => Boolean(settings.lyricsVisible) && lyricSubCount.value > 0);
      const squeezed = computed(() => rootHeight.value > 0 && baseNowHeight.value < 480);
      const tiny = computed(() => rootHeight.value > 0 && baseNowHeight.value < 300);
      // 按实测空间自动隐藏：收起状态的信息区高度 + 三行小歌词实际高度 > 当前 50% 可用高度时隐藏。
      // 这样独立窗口去掉标题条后能在默认尺寸下显示三行小歌词，而空间不足时仍会自动收起并上浮。
      const lyricsAutoHidden = computed(() =>
        shouldAutoHideSmallLyrics(
          baseNowHeight.value,
          compactNowHeight.value,
          stripNeedHeight.value,
        ),
      );
      const compactNow = computed(
        () => viewState.panel === "lyrics" || !settings.lyricsVisible || lyricsAutoHidden.value,
      );
      const nowHeight = computed(() => {
        if (compactNow.value && compactNowHeight.value > 0) return compactNowHeight.value;
        return baseNowHeight.value;
      });
      watch(
        () => [
          settings.lyricsVisible,
          lyricsAutoHidden.value,
          rootHeight.value,
          settings.lyricsFontSize,
          settings.lyricsLineHeight,
          settings.lyricsTranslation,
          settings.lyricsRomanization,
          lyricSubCount.value,
          lines.value,
        ],
        () => {
          void nextTick(() => measureCompactNowHeight());
        },
      );
      const subsCompact = computed(() =>
        shouldUseCompactLyricSubs(baseNowHeight.value, hasVisibleLyricSubs.value),
      );
      const coverSize = computed(() => {
        if (rootHeight.value <= 0) return 132;
        // v2.6.7-beta.4：带翻译 / 罗马音且分栏偏紧（ers-subs-compact）时再收一点封面（0.25 → 0.21，约 102 → 86px），
        // 让 50/50 布局下 compactNowHeight + stripNeedHeight 回到 baseNowHeight 以内，三行小歌词照常显示不再被自动隐藏。
        const factor = squeezed.value ? (subsCompact.value ? 0.21 : 0.25) : 0.27;
        return clamp(Math.round(baseNowHeight.value * factor), 52, 168);
      });
      const themeAccentColor = computed(() => {
        const preset = THEME_ACCENT_PRESETS.find((item) => item.id === settings.themeAccent);
        if (!preset || preset.id === "host") return "";
        if (preset.id === "custom") {
          return /^#[0-9a-f]{6}$/i.test(settings.themeAccentColor) ? settings.themeAccentColor : "#e9997c";
        }
        return preset.color || "";
      });
      const railToggle = (kind) => {
        try {
          const result =
            kind === "prev"
              ? ctx.player.prev?.()
              : kind === "next"
                ? ctx.player.next?.()
                : ctx.player.toggle?.();
          if (result && typeof result.catch === "function") {
            result.catch((error) => console.warn("[echo-right-sidebar] 窄条播放操作失败", error));
          }
          return result;
        } catch (error) {
          console.warn("[echo-right-sidebar] 窄条播放操作失败", error);
          return undefined;
        }
      };

      const collapse = () => {
        if (windowMode) {
          setWindowCollapsed(true);
          return;
        }
        settings.collapsed = true;
      };
      const expand = () => {
        if (windowMode) {
          setWindowCollapsed(false);
          return;
        }
        settings.collapsed = false;
      };
      const detach = () => {
        settings.detached = true;
      };

      return () => {
        const collapsed = windowMode ? Boolean(windowCollapsedRef?.value) : Boolean(settings.collapsed);
        const rootClass = classNames(
          "ers-root",
          collapsed ? "ers-collapsed" : "ers-expanded",
          windowMode && "ers-in-window",
          windowMode && settings.floatMini && "ers-window-mini",
          layoutReady.value && "ers-layout-ready",
          compactNow.value && "is-now-compact",
          squeezed.value && "is-now-squeezed",
          tiny.value && "is-now-tiny",
          subsCompact.value && "ers-subs-compact",
        );
        const rootStyle = {
          "--ers-now-h": `${nowHeight.value}px`,
          "--ers-cover-size": `${coverSize.value}px`,
          "--ers-lyric-size": `${settings.lyricsFontSize}px`,
          "--ers-lyric-row-h": `${lyricRowHeight.value}px`,
          "--ers-lyric-lh": String(Number(settings.lyricsLineHeight) || 2),
          "--ers-lyric-font": lyricFontStack(settings.lyricsFontFamily),
          "--ers-lyric-weight": String(Number(settings.lyricsFontWeight) >= 600 ? 700 : 400),
          "--ers-lyric-align":
            settings.lyricsTextAlign === "left"
              ? "left"
              : settings.lyricsTextAlign === "right"
                ? "right"
                : "center",
          "--ers-lyrics-panel-blur": `${settings.lyricsPanelBlur}px`,
          "--ers-bg-alpha": String(Number(settings.themeBackgroundOpacity) / 100),
        };
        if (themeAccentColor.value) {
          rootStyle["--ers-accent"] = themeAccentColor.value;
          rootStyle["--ers-accent-text"] = themeAccentColor.value;
          rootStyle["--ers-on-accent"] = contrastTextFor(themeAccentColor.value);
        }

        const railNode = h(
              "div",
              {
                class: "ers-rail",
                inert: !collapsed,
                "aria-hidden": collapsed ? undefined : "true",
                "data-ers-rail": "true",
              },
              [
                h(
                  "button",
                  {
                    type: "button",
                    class: "ers-rail-expand",
                    title: windowMode ? "展开独立窗口" : "展开右侧播放栏",
                    "aria-label": windowMode ? "展开独立窗口" : "展开右侧播放栏",
                    "data-ers-action": "expand",
                    onClick: expand,
                  },
                  [
                    renderIcon(
                      windowMode && windowEdgeRef?.value === "left" ? "chevronsRight" : "chevronsLeft",
                      18,
                      2,
                    ),
                  ],
                ),
                h(
                  "button",
                  {
                    type: "button",
                    class: "ers-rail-cover",
                    title: `${railTrack.value ? `${songTitle(railTrack.value)} - ${songArtist(railTrack.value)}` : "暂无播放歌曲"}（点击展开）`,
                    "aria-label": `${railTrack.value ? `${songTitle(railTrack.value)} - ${songArtist(railTrack.value)}` : "暂无播放歌曲"}，点击展开右侧播放栏`,
                    onClick: expand,
                  },
                  [
                    railCoverSrc.value && !railCoverFailed.value
                      ? h("img", {
                          class: "ers-rail-cover-img",
                          src: railCoverSrc.value,
                          alt: "",
                          draggable: false,
                          decoding: "async",
                          onError: () => {
                            if (
                              !railCoverFallback.value &&
                              railCoverRaw.value &&
                              railCoverRaw.value !== railCover.value
                            ) {
                              railCoverFallback.value = true;
                              return;
                            }
                            railCoverFailed.value = true;
                          },
                        })
                      : h("span", { class: "ers-rail-cover-fallback" }, [renderIcon("music", 16, 1.7)]),
                  ],
                ),
                h(
                  "span",
                  {
                    class: classNames("ers-rail-bars", railTrack.value && railPlaying.value && "is-playing"),
                    "aria-hidden": "true",
                  },
                  [h("i"), h("i"), h("i")],
                ),
                h("div", { class: "ers-rail-controls", role: "group", "aria-label": "折叠状态播放控制" }, [
                  h(
                    "button",
                    {
                      type: "button",
                      class: "ers-rail-btn",
                      title: "上一首",
                      "aria-label": "上一首",
                      disabled: !railTrack.value,
                      onClick: () => railToggle("prev"),
                    },
                    [renderIcon("prev", 14, 2.2)],
                  ),
                  h(
                    "button",
                    {
                      type: "button",
                      class: "ers-rail-btn",
                      title: railPlaying.value ? "暂停" : "播放",
                      "aria-label": railPlaying.value ? "暂停" : "播放",
                      disabled: !railTrack.value,
                      onClick: () => railToggle("toggle"),
                    },
                    [renderIcon(railPlaying.value ? "pause" : "play", 15)],
                  ),
                  h(
                    "button",
                    {
                      type: "button",
                      class: "ers-rail-btn",
                      title: "下一首",
                      "aria-label": "下一首",
                      disabled: !railTrack.value,
                      onClick: () => railToggle("next"),
                    },
                    [renderIcon("next", 14, 2.2)],
                  ),
                ]),
                settings.lyricsVisible && activeLineText.value
                  ? h(
                      "div",
                      { class: "ers-rail-lyric", title: activeLineText.value, "data-ers-rail-lyric": "true" },
                      [
                        h(
                          "span",
                          {
                            key: `rail-lyric-${activeIndex.value}-${activeLineText.value}`,
                            class: "ers-rail-lyric-text",
                          },
                          activeLineText.value,
                        ),
                      ],
                    )
                  : null,
              ],
            );
        // 主侧栏始终保留 inert 的窄条节点；独立窗口只在收为窄条时渲染它，展开时不占节点。
        const rail = windowMode && !collapsed ? null : railNode;

        const panel = h(
          "div",
          {
            class: "ers-panel",
            inert: collapsed,
            "aria-hidden": collapsed ? "true" : undefined,
            "data-ers-panel-body": "true",
          },
          [
            windowMode
              ? null
              : h(
                  "button",
                  {
                    type: "button",
                    class: "ers-collapse-btn",
                    title: "收起为窄条",
                    "aria-label": "收起右侧播放栏",
                    "data-ers-action": "collapse",
                    onClick: collapse,
                  },
                  [renderIcon("chevronsRight", 17, 2)],
                ),
            h(NowPlaying, {
              lyricsAutoHidden: lyricsAutoHidden.value,
              lyricsPanelOpen: viewState.panel === "lyrics",
            }),
            viewState.panel === "lyrics"
              ? h(LyricsWindow, { variant: "panel" })
              : h(QueuePanel),
          ],
        );

        return h(
          "aside",
          {
            ref: rootEl,
            class: rootClass,
            style: rootStyle,
            "aria-label": windowMode ? "右侧播放栏（独立窗口）" : collapsed ? "右侧播放栏（已折叠）" : "右侧播放栏",
            "data-echo-right-sidebar": "true",
            "data-ers-collapsed": collapsed ? "true" : "false",
            "data-ers-panel": viewState.panel,
            inert: !windowMode && settings.detached ? true : undefined,
          },
          [h(AmbientBackdrop), panel, rail],
        );
      };
    },
  });

  const dispose = () => {
    lyricsDisposed = true;
    if (jumpTimer) {
      clearTimeout(jumpTimer);
      jumpTimer = 0;
    }
    try {
      if (typeof lyricSubStop === "function") lyricSubStop();
    } catch {
      /* ignore */
    }
    lyricSubStop = null;
    try {
      if (typeof stopTrackWatch === "function") stopTrackWatch();
    } catch {
      /* ignore */
    }
    try {
      if (typeof stopPanelWatch === "function") stopPanelWatch();
    } catch {
      /* ignore */
    }
    try {
      if (typeof stopLyricsVisibleWatch === "function") stopLyricsVisibleWatch();
    } catch {
      /* ignore */
    }
  };

  return { RightSidebar, dispose, viewState, renderIcon };
}

/**
 * 右侧播放栏（EchoMusic 插件）—— 独立窗口入口
 *
 * 通过 manifest 的 contributes.windows 声明，由 ctx.windows.show("right-sidebar-window") 打开。
 * 窗口内没有主窗口的 ctx.player / ctx.playlist / ctx.lyrics，因此用宿主公开的
 * window.electron.miniPlayer / nowPlaying 快照搭一个只读适配器，动作通过
 * nowPlaying 命令与 ctx.storage 消息桥转给主窗口插件。
 */

export async function activateWindow(ctx) {
  const vue = ctx.vue || {};
  const {
    h,
    defineComponent,
    ref,
    reactive,
    computed,
    watch,
    nextTick,
    onMounted,
    onBeforeUnmount,
    createApp,
  } = vue;

  const settings = reactive(normalizePrefs(null));
  const nowTick = ref(Date.now());

  /* ------------------------------------------------------------------ */
  /* 播放快照 -> 与 ctx.player / ctx.playlist / ctx.lyrics 同形的适配器     */
  /* ------------------------------------------------------------------ */

  const state = reactive({
    playback: null,
    lyric: null,
    queue: null,
    queueList: [],
    queueMeta: {},
    activeQueueSnapshot: null,
    appearance: null,
  });

  const playMode = ref("list");
  const volumeOverride = ref(null);
  let volumeOverrideUntil = 0;
  const favoriteOverride = ref(null);
  let favoriteOverrideUntil = 0;

  let lastQueueJson = "";
  let lastLyricSig = "";
  let lastAppearanceJson = "";
  const lyricListeners = new Set();

  const emitLyric = (lyric) => {
    for (const listener of [...lyricListeners]) {
      try {
        listener(lyric);
      } catch {
        /* ignore */
      }
    }
  };

  const applyTheme = (appearance) => {
    if (!appearance || typeof appearance !== "object") return;
    const el = document.documentElement;
    const dark = Boolean(appearance.isDark);
    if (typeof appearance.isDark === "boolean") el.classList.toggle("dark", dark);
    el.style.colorScheme = dark ? "dark" : "light";
    const colors = appearance.colors && typeof appearance.colors === "object" ? appearance.colors : {};
    const accent = String(
      appearance.accentColor || colors["--floating-accent-text"] || (dark ? "#e9997c" : "#de663b"),
    );
    el.style.setProperty("--color-primary", accent);
    el.style.setProperty("--color-primary-text", colors["--floating-accent-text"] || accent);
    el.style.setProperty("--color-on-primary", "#000000");
    el.style.setProperty("--text-main", colors["--floating-text-main"] || (dark ? "#ffffff" : "#000000"));
    el.style.setProperty("--text-secondary", colors["--floating-text-secondary"] || (dark ? "#bcbcbc" : "#5c5c5c"));
    el.style.setProperty("--color-text-main", colors["--floating-text-main"] || (dark ? "#ffffff" : "#000000"));
    el.style.setProperty("--color-text-secondary", colors["--floating-text-secondary"] || (dark ? "#bcbcbc" : "#5c5c5c"));
    el.style.setProperty("--control-hover-bg", dark ? "rgba(255,255,255,0.06)" : "rgba(24,30,48,0.055)");
    el.style.setProperty("--ers-window-bg", dark ? "#0d0c0f" : "#f5f6f9");
    el.style.setProperty("--ers-window-text", colors["--floating-text-main"] || (dark ? "#ffffff" : "#1c1d21"));
    el.style.setProperty(
      "--ers-window-border",
      dark ? "rgba(255,255,255,0.085)" : "rgba(24,30,48,0.09)",
    );
  };

  const isDocumentVisible = () => {
    try {
      return typeof document === "undefined" || document.visibilityState !== "hidden";
    } catch {
      return true;
    }
  };

  // 轻量字符串哈希，替代每 450ms 对整份队列做 JSON.stringify。
  const queueSignature = (queue) => {
    if (!queue) return "";
    let hash = 2166136261;
    const feed = (value) => {
      const text = value === null || value === undefined ? "" : String(value);
      for (let i = 0; i < text.length; i += 1) {
        hash ^= text.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
      }
      hash ^= 31;
      hash = Math.imul(hash, 16777619);
    };
    feed(queue.queueId);
    feed(queue.title);
    feed(queue.currentTrackId);
    const tracks = Array.isArray(queue.tracks) ? queue.tracks : [];
    feed(tracks.length);
    for (const track of tracks) {
      feed(track?.trackId);
      feed(track?.title);
      feed(track?.artist);
      feed(track?.coverUrl);
    }
    return `${tracks.length}:${hash >>> 0}`;
  };

  const applySnapshot = (snap) => {
    if (!snap || typeof snap !== "object") return;
    if (snap.playback) {
      state.playback = snap.playback;
      // 快照已经追上了乐观值就立刻解除锁定，避免按钮多禁用一段时间
      if (favoriteOverride.value !== null && Boolean(snap.playback.isFavorite) === favoriteOverride.value) {
        favoriteOverride.value = null;
      }
      if (volumeOverride.value !== null && Math.round(Number(snap.playback.volume)) === volumeOverride.value) {
        volumeOverride.value = null;
      }
    }
    if (snap.appearance) {
      const appearanceJson = JSON.stringify({
        isDark: snap.appearance.isDark,
        accentColor: snap.appearance.accentColor,
        colors: snap.appearance.colors,
      });
      if (appearanceJson !== lastAppearanceJson || state.appearance === null) {
        lastAppearanceJson = appearanceJson;
        state.appearance = snap.appearance;
        applyTheme(snap.appearance);
      }
    }
    if (snap.lyric) {
      state.lyric = snap.lyric;
      const lyricLines = Array.isArray(snap.lyric.lines) ? snap.lyric.lines : [];
      const sig = [
        snap.lyric.trackId,
        snap.lyric.currentIndex,
        snap.lyric.isLoading,
        snap.lyric.tips,
        lyricLinesSignature(lyricLines),
      ].join("|");
      if (sig !== lastLyricSig) {
        lastLyricSig = sig;
        emitLyric(snap.lyric);
      }
    }
    if (snap.queue) {
      const queueJson = queueSignature(snap.queue);
      if (queueJson !== lastQueueJson) {
        lastQueueJson = queueJson;
        state.queue = snap.queue;
      }
    }
  };

  const currentTrack = computed(() => {
    const pb = state.playback;
    if (!pb || !pb.trackId) return null;
    return {
      id: pb.trackId,
      songId: pb.trackId,
      mixSongId: pb.trackId,
      title: pb.title,
      artist: pb.artist,
      album: pb.album,
      coverUrl: pb.coverUrl,
      duration: pb.duration,
    };
  });

  const currentTrackId = computed(() => {
    const id = state.playback?.trackId;
    return id === null || id === undefined ? "" : String(id);
  });

  const currentTime = computed(() => {
    // 依赖 nowTick，倒计时式的“乐观值”才会按时失效
    const tick = nowTick.value;
    const pb = state.playback;
    if (!pb) return 0;
    const clock = pb.clock;
    let ms = 0;
    if (clock && Number.isFinite(Number(clock.positionMs))) {
      ms = Number(clock.positionMs) || 0;
      if (clock.isAdvancing && clock.isPlaying !== false) {
        ms += Math.max(0, tick - Number(clock.sampledAt || tick)) * (Number(clock.playbackRate) || 1);
      }
    } else {
      ms = (Number(pb.currentTime) || 0) * 1000;
      if (pb.isPlaying) ms += Math.max(0, tick - Number(pb.updatedAt || tick));
    }
    return Math.max(0, ms / 1000);
  });

  const duration = computed(() => {
    const pb = state.playback;
    if (!pb) return 0;
    const fromClock = Number(pb.clock?.durationMs) / 1000;
    if (Number.isFinite(fromClock) && fromClock > 0) return fromClock;
    const value = Number(pb.duration);
    return Number.isFinite(value) && value > 0 ? value : 0;
  });

  const isPlaying = computed(() => Boolean(state.playback?.isPlaying));

  const isLoading = computed(() => {
    const pb = state.playback;
    if (!pb) return false;
    if (pb.isProgressBusy) return true;
    return pb.displayState === "loading" || pb.displayState === "buffering";
  });

  const playbackState = computed(() => String(state.playback?.displayState || ""));

  const volume = computed(() => {
    const tick = nowTick.value;
    void tick;
    if (volumeOverride.value !== null && Date.now() < volumeOverrideUntil) return volumeOverride.value;
    const raw = Number(state.playback?.volume);
    return Number.isFinite(raw) ? clamp(raw, 0, 100) : 60;
  });

  const favoriteValue = computed(() => {
    void nowTick.value;
    if (favoriteOverride.value !== null && Date.now() < favoriteOverrideUntil) return favoriteOverride.value;
    return Boolean(state.playback?.isFavorite);
  });

  const favoriteState = computed(() => {
    // 直接依赖 nowTick：否则 computed 缓存不会因“乐观锁定到期”而刷新
    void nowTick.value;
    return {
      favorite: favoriteValue.value,
      available: true,
      busy: favoriteOverride.value !== null && Date.now() < favoriteOverrideUntil,
    };
  });

  const queueMeta = () => (state.queueMeta && typeof state.queueMeta === "object" ? state.queueMeta : {});

  const queueState = computed(() => {
    // 主窗口通过 storage 桥提供活动队列（含专辑、时长），与主侧栏显示保持一致；
    // 尚未收到桥消息时回退到 miniPlayer 快照里的当前播放来源队列。
    const bridged = state.activeQueueSnapshot;
    if (bridged && Array.isArray(bridged.songs)) {
      return {
        id: String(bridged.id || ""),
        title: String(bridged.title || ""),
        currentTrackId: String(bridged.currentTrackId || ""),
        songs: bridged.songs.map((song) => ({ ...song })),
      };
    }
    const q = state.queue;
    if (!q) return { id: "", title: "", songs: [] };
    const tracks = Array.isArray(q.tracks) ? q.tracks : [];
    const meta = queueMeta();
    return {
      id: String(q.queueId || ""),
      title: String(q.title || ""),
      currentTrackId: String(q.currentTrackId || ""),
      songs: tracks.map((track) => {
        const extra = meta[String(track.trackId)] || null;
        return {
          id: track.trackId,
          songId: track.trackId,
          title: track.title,
          artist: track.artist,
          coverUrl: track.coverUrl,
          album: extra && extra.album ? String(extra.album) : "",
          duration: extra && Number(extra.duration) > 0 ? Number(extra.duration) : 0,
        };
      }),
    };
  });

  const queueListState = computed(() => {
    const list = Array.isArray(state.queueList) ? state.queueList : [];
    return list.map((item) => ({
      id: String(item.id || ""),
      queueId: String(item.id || ""),
      title: String(item.title || "播放列表"),
      songCount: Number(item.count) || 0,
      songs: [],
      active: Boolean(item.active),
    }));
  });

  /* ------------------------------------------------------------------ */
  /* 动作：nowPlaying 命令 / windowMailbox 转给主窗口                      */
  /* 主窗口与插件窗口不在同一个 storage partition，BroadcastChannel 实测   */
  /* 不互通；于是用 ctx.storage 的 windowMailbox 消息队列（主窗口轮询）。  */
  /* 消息 id 用时间戳生成，窗口单独重载后仍大于主窗口已处理过的 id。       */
  /* ------------------------------------------------------------------ */

  let mailboxWrite = Promise.resolve();
  let mailboxCounter = 0;
  const outbox = [];

  const nextMailboxId = () => {
    mailboxCounter += 1;
    return Date.now() * 1000 + (mailboxCounter % 1000);
  };

  const postToMain = (message) => {
    // settings 是 Vue reactive：嵌套的 floatBounds / lyricOffsets 是 Proxy，直接走 IPC 结构化克隆会失败。
    // 统一做一次 JSON 快照，保证写到邮箱里的都是可克隆的纯数据。
    let payload;
    try {
      payload = JSON.parse(JSON.stringify({ from: "window", ...message }));
    } catch {
      payload = { from: "window", ...message };
    }
    // id 放最后，避免消息自带的字段（如 songId）覆盖掉邮箱消息序号
    outbox.push({ ...payload, id: nextMailboxId() });
    if (outbox.length > 80) outbox.splice(0, outbox.length - 80);
    const items = outbox.slice();
    mailboxWrite = mailboxWrite
      .then(() => ctx.storage.set(WINDOW_MAILBOX_KEY, { items, updatedAt: Date.now() }))
      .catch(() => {});
    return true;
  };

  const invokeNow = (command) => {
    try {
      const api = ctx.nowPlaying || window.electron?.nowPlaying;
      if (api && typeof api.invokeCommand === "function") {
        const result = api.invokeCommand(command);
        if (result && typeof result.catch === "function") {
          result.catch((error) => console.warn("[echo-right-sidebar] 独立窗口播放命令失败", error));
        }
        return result;
      }
    } catch (error) {
      console.warn("[echo-right-sidebar] 独立窗口播放命令异常", error);
    }
    return undefined;
  };

  const openLyricsPage = () => {
    postToMain({ type: "command", name: "open-lyrics" });
    try {
      ctx.host?.showOnTop?.("main");
    } catch {
      /* ignore */
    }
  };

  const adapterCtx = {
    player: {
      currentTrack,
      currentTrackId,
      currentTime,
      duration,
      isPlaying,
      isLoading,
      playbackState,
      playMode,
      favoriteState,
      isFavorite: favoriteValue,
      volume,
      toggle: () => invokeNow("togglePlayback"),
      prev: () => invokeNow("previousTrack"),
      next: () => invokeNow("nextTrack"),
      seek: (seconds) => invokeNow({ type: "seek", value: Number(seconds) || 0 }),
      setVolume: (value) => {
        const next = clamp(Math.round(Number(value) || 0), 0, 100);
        volumeOverride.value = next;
        volumeOverrideUntil = Date.now() + 1400;
        return invokeNow({ type: "setVolume", value: next });
      },
      toggleFavorite: () => {
        const next = !favoriteValue.value;
        favoriteOverride.value = next;
        favoriteOverrideUntil = Date.now() + 1600;
        return invokeNow("toggleFavorite");
      },
      setPlayMode: (mode) => {
        if (typeof mode !== "string" || !mode) return undefined;
        playMode.value = mode;
        postToMain({ type: "command", name: "setPlayMode", value: mode });
        return undefined;
      },
      playTrack: (songId, options) => {
        postToMain({
          type: "command",
          name: "playTrack",
          songId: String(songId),
          options: options && typeof options === "object" ? { ...options } : { autoPlay: true },
        });
        return undefined;
      },
      toggleLyricView: () => openLyricsPage(),
    },
    playlist: {
      activeQueue: queueState,
      queues: queueListState,
      getQueueSongs: () => queueState.value.songs,
      playNext: (song) => {
        const songId = songIdOf(song);
        if (!songId) return undefined;
        postToMain({
          type: "command",
          name: "queuePlayNext",
          songId,
          queueId: String(queueState.value.id || ""),
        });
        return undefined;
      },
      remove: (songId, queueId) => {
        if (!songId) return undefined;
        postToMain({
          type: "command",
          name: "queueRemove",
          songId: String(songId),
          queueId: String(queueId || queueState.value.id || ""),
        });
        return undefined;
      },
      setActiveQueue: (queueId) => {
        if (!queueId) return undefined;
        postToMain({ type: "command", name: "queueSetActive", queueId: String(queueId) });
        return undefined;
      },
    },
    lyrics: {
      getSnapshot: async () => state.lyric,
      onSnapshot: (callback) => {
        lyricListeners.add(callback);
        return () => lyricListeners.delete(callback);
      },
    },
    toast: {
      danger: () => {},
      warning: () => {},
    },
  };

  /* ------------------------------------------------------------------ */
  /* 首次快照 + 读取 prefs                                               */
  /* ------------------------------------------------------------------ */

  let stopped = false;
  let pollTimer = 0;
let tickTimer = 0;
let settleTimer = 0;
let edgeTimer = 0;
let startupFitTimer = 0;

  try {
    const first = await window.electron.miniPlayer.getSnapshot();
    applySnapshot(first);
  } catch (error) {
    console.warn("[echo-right-sidebar] 独立窗口读取初始播放快照失败", error);
  }

  try {
    const saved = await ctx.storage.get(STORAGE_KEY);
    if (saved && typeof saved === "object") Object.assign(settings, normalizePrefs(saved));
  } catch (error) {
    console.warn("[echo-right-sidebar] 独立窗口读取设置失败", error);
  }

  const toWindowBounds = (value) => {
    if (!value || typeof value !== "object") return null;
    const x = Number(value.x);
    const y = Number(value.y);
    const width = Number(value.width);
    const height = Number(value.height);
    if (![x, y, width, height].every((number) => Number.isFinite(number))) return null;
    return { x: Math.round(x), y: Math.round(y), width: Math.round(width), height: Math.round(height) };
  };
  let currentEdge = normalizeFloatEdge(settings.floatEdge);
  const edgeState = ref(currentEdge);
  const windowCollapsed = ref(Boolean(settings.floatCollapsed) && hasHorizontalEdge(currentEdge));
  // v2.6.4：收窄条 / 展开的缓动过渡进行中（CSS 用它把 rail 贴到窗口固定边，并隐藏 chrome / 缩放抓手）。
  const windowAnimating = ref(false);
  // v2.6.2：贴边窗口是“满工作区高度的侧边栏”，但离开边缘 / 重新打开时要恢复用户原来的未贴边几何。
  // restoreBounds 始终保存未贴边几何（宽度为展开宽度），贴边 / 窄条期间不被满高实际尺寸覆盖。
  const fallbackRestoreBounds = {
    x: 0,
    y: 0,
    width: FLOAT_DEFAULT_WIDTH,
    height: FLOAT_DEFAULT_HEIGHT,
  };
  let restoreBounds = sanitizeFloatBounds(settings.floatBounds) || { ...fallbackRestoreBounds };
  const pluginWindowParams = new URLSearchParams(window.location.search);
  const pluginWindowPluginId = pluginWindowParams.get("pluginId") || "";
  const pluginWindowWindowId = pluginWindowParams.get("windowId") || "";
  // 独立窗口是当前 window 的宿主页面；调整真实窗口宽度需要走宿主 windows.show（带 x/y/宽/高）。
  const resizeDetachedWindow = async (nextBounds) => {
    try {
      const api = window.electron?.plugins?.windows;
      if (!api || typeof api.show !== "function" || !pluginWindowPluginId || !pluginWindowWindowId) return null;
      const result = await api.show(pluginWindowPluginId, pluginWindowWindowId, nextBounds);
      if (result && result.bounds) return toWindowBounds(result.bounds);
      if (result && result.ok === false) return null;
      return toWindowBounds(await ctx.window?.getBounds?.());
    } catch (error) {
      console.warn("[echo-right-sidebar] 调整独立窗口尺寸失败", error);
      return null;
    }
  };
  let lastRemotePrefsJson = JSON.stringify(settings);
  // v2.6.7-beta.5：本窗口最近一次主动改的 panelView（点封面切歌词面板）。桥快照回声有延迟，
  // 期间 applyRemotePrefs 若拿到旧值（panelView 还是 queue）会把 settings.panelView 改回去 → stopPanelWatch
  // 又把 viewState.panel 翻回 queue → 「展开→回缩→再展开」来回抽搐。这里像 floatCollapsed 一样让窗口本地持有。
  let localPanelView = "";
  let localPanelViewAt = 0;
  const LOCAL_PANEL_HOLD_MS = 1500;
  let applyingRemotePrefs = false;
  let pendingRemotePanelView = "";
  let remotePanelRecheckTimer = 0;
  const clearRemotePanelRecheck = () => {
    if (!remotePanelRecheckTimer) return;
    clearTimeout(remotePanelRecheckTimer);
    remotePanelRecheckTimer = 0;
  };
  const scheduleRemotePanelRecheck = () => {
    if (remotePanelRecheckTimer || stopped || !localPanelView || !pendingRemotePanelView) return;
    const wait = Math.max(20, localPanelViewAt + LOCAL_PANEL_HOLD_MS - Date.now() + 20);
    remotePanelRecheckTimer = setTimeout(async () => {
      remotePanelRecheckTimer = 0;
      if (stopped || !localPanelView || !pendingRemotePanelView) return;
      if (Date.now() - localPanelViewAt < LOCAL_PANEL_HOLD_MS) {
        scheduleRemotePanelRecheck();
        return;
      }
      let bridge = null;
      try {
        bridge = await ctx.storage?.get?.(BRIDGE_KEY);
      } catch {
        bridge = null;
      }
      if (stopped || !localPanelView) return;
      const remote = bridge?.prefs
        ? bridge.prefs.panelView === "lyrics"
          ? "lyrics"
          : "queue"
        : pendingRemotePanelView;
      if (remote === localPanelView) {
        localPanelView = "";
        pendingRemotePanelView = "";
        return;
      }
      const remoteAt = Number(bridge?.updatedAt) || 0;
      if (remoteAt && remoteAt < localPanelViewAt) return;
      localPanelView = "";
      pendingRemotePanelView = "";
      if (settings.panelView !== remote) {
        applyingRemotePrefs = true;
        try {
          settings.panelView = remote;
        } finally {
          applyingRemotePrefs = false;
        }
        lastRemotePrefsJson = JSON.stringify(settings);
      }
    }, wait);
  };
  let edgeEnforced = false;

  /* ---- 停靠握手：发请求 → 主窗口恢复侧栏并写回 prefs.detached=false → 窗口收到确认后才隐藏 ---- */
  const dockPending = ref(false);
  let docking = false;
  let dockAttempts = 0;
  let dockRetryTimer = 0;
  const DOCK_RETRY_MS = 500;
  const DOCK_MAX_ATTEMPTS = 30;

  const finishDock = () => {
    if (dockRetryTimer) {
      clearTimeout(dockRetryTimer);
      dockRetryTimer = 0;
    }
    docking = false;
    dockAttempts = 0;
    dockPending.value = false;
    try {
      ctx.window?.hide?.();
    } catch {
      /* ignore */
    }
  };

  const requestDock = () => {
    postToMain({ type: "dock" });
    if (dockAttempts === 0) {
      // 让主窗口回到前台（被最小化 / 遮挡时也能看到恢复后的侧栏）；旧版宿主没有该 API 时忽略。
      try {
        const result = ctx.host?.showOnTop?.("main");
        if (result && typeof result.catch === "function") result.catch(() => {});
      } catch {
        /* ignore */
      }
    }
    dockAttempts += 1;
    if (dockRetryTimer) clearTimeout(dockRetryTimer);
    dockRetryTimer = setTimeout(() => {
      dockRetryTimer = 0;
      if (stopped || !docking) return;
      if (dockAttempts >= DOCK_MAX_ATTEMPTS) {
        // 重试用尽：恢复按钮但保持窗口可见，避免“两边都消失”。
        docking = false;
        dockPending.value = false;
        try {
          ctx.toast?.warning?.("停靠请求未得到主窗口响应，请重试");
        } catch {
          /* ignore */
        }
        return;
      }
      requestDock();
    }, DOCK_RETRY_MS);
  };

  const dock = () => {
    if (docking || stopped) return;
    dockAttempts = 0;
    docking = true;
    dockPending.value = true;
    requestDock();
  };

  const applyWindowVisuals = () => {
    const el = document.documentElement;
    const opacity = clamp(Number(settings.floatOpacity) || 100, 40, 100) / 100;
    const radius = clamp(Number(settings.floatRadius) || 0, 0, 24);
    el.style.setProperty("--ers-window-opacity", String(opacity));
    el.style.setProperty("--ers-window-radius", `${radius}px`);
  };
  applyWindowVisuals();

  /* ------------------------------------------------------------------ */
  /* 共享 UI                                                             */
  /* ------------------------------------------------------------------ */

  const ui = createSidebarUI({
    ctx: adapterCtx,
    settings,
    vue,
    openLyricsPage,
    windowMode: true,
    windowCollapsed,
    windowEdge: edgeState,
    windowDockPending: dockPending,
    dockWindow: () => dock(),
    setWindowCollapsed: (next) => {
      void applyWindowCollapsed(Boolean(next));
    },
  });
  const renderIcon = ui.renderIcon;

  /* ------------------------------------------------------------------ */
  /* 主题由快照驱动；prefs / playMode 由主窗口广播                          */
  /* ------------------------------------------------------------------ */

  let collapseSyncedFromRemote = false;
  const applyRemotePrefs = (prefs, bridgeMeta = null) => {
    if (!prefs || typeof prefs !== "object") return;
    const merged = normalizePrefs(prefs);
    if (!collapseSyncedFromRemote) {
      collapseSyncedFromRemote = true;
      const remoteEdge = normalizeFloatEdge(merged.floatEdge);
      const remoteRestore = sanitizeFloatBounds(merged.floatBounds);
      if (remoteRestore) restoreBounds = remoteRestore;
      windowCollapsed.value = Boolean(merged.floatCollapsed) && hasHorizontalEdge(remoteEdge);
      if (startupFitTimer) {
        clearTimeout(startupFitTimer);
        startupFitTimer = 0;
      }
      // 首次拿到主窗口的权威 prefs 后再做工作区适配，避免窄条 / 展开状态与真实窗口宽度短暂错位。
      setTimeout(() => {
        if (!stopped) void fitWindowToWorkArea();
      }, 0);
    }
    // 窄条状态由独立窗口持有并上报主窗口；忽略桥上还没更新的旧值，避免收起/展开来回翻转。
    merged.floatCollapsed = windowCollapsed.value;
    // 只有本地操作才建立 panelView 持有；远程快照由 applyingRemotePrefs 标记，不能反向污染本地状态。
    if (localPanelView) {
      if (merged.panelView === localPanelView) {
        localPanelView = "";
        pendingRemotePanelView = "";
        clearRemotePanelRecheck();
      } else if (Date.now() - localPanelViewAt < LOCAL_PANEL_HOLD_MS) {
        const remoteAt = Number(bridgeMeta?.updatedAt) || Date.now();
        if (remoteAt >= localPanelViewAt) {
          pendingRemotePanelView = merged.panelView;
          scheduleRemotePanelRecheck();
        }
        merged.panelView = localPanelView;
      } else {
        localPanelView = "";
        pendingRemotePanelView = "";
        clearRemotePanelRecheck();
      }
    } else {
      pendingRemotePanelView = "";
      clearRemotePanelRecheck();
    }
    applyingRemotePrefs = true;
    try {
      Object.assign(settings, merged);
    } finally {
      applyingRemotePrefs = false;
    }
    lastRemotePrefsJson = JSON.stringify(settings);
    applyWindowVisuals();
    // v2.6.7-beta.1：拖动接管期间（pointerdown → 松手结算），currentEdge / edgeState 由拖动逻辑自己维护，
    // 不要被桥里还没更新的 floatEdge 覆盖（否则会被判成贴边 / 未贴边错位）。
    if (!dragEdgeOwned) {
      currentEdge = normalizeFloatEdge(settings.floatEdge);
      edgeState.value = currentEdge;
    }
    if (!edgeEnforced) {
      edgeEnforced = true;
      if (edgeTimer) clearTimeout(edgeTimer);
      edgeTimer = setTimeout(() => {
        edgeTimer = 0;
        void enforceSavedEdge();
      }, 120);
    }
  };

  let lastBridgeSeq = 0;
  let lastBridgeUpdatedAt = 0;
  let lastQueueSnapSeq = 0;
  let bridgeBusy = false;

  async function pollBridge() {
    if (stopped || bridgeBusy) return;
    bridgeBusy = true;
    try {
      const bridge = await ctx.storage.get(BRIDGE_KEY);
      const bridgeSeq = Number(bridge?.seq) || 0;
      const bridgeUpdatedAt = Number(bridge?.updatedAt) || 0;
      // 主窗口插件重载后桥序号会重新从 1 开始，单看 seq 会漏掉新快照；updatedAt 一并比较。
      const bridgeChanged =
        Boolean(bridge) &&
        (bridgeSeq !== lastBridgeSeq || bridgeUpdatedAt !== lastBridgeUpdatedAt);
      if (!stopped && bridge && bridgeChanged) {
        lastBridgeSeq = bridgeSeq;
        lastBridgeUpdatedAt = bridgeUpdatedAt;
        if (bridge.prefs) applyRemotePrefs(bridge.prefs, bridge);
        if (typeof bridge.playMode === "string" && bridge.playMode) playMode.value = bridge.playMode;
        if (Array.isArray(bridge.queueList)) state.queueList = bridge.queueList;
        if (bridge.queueMeta && typeof bridge.queueMeta === "object") state.queueMeta = bridge.queueMeta;
      }
      // 主窗口只在 writeBridge() 里写 windowQueueSnapshot，并同步递增桥序号；
      // 桥序号没变时队列快照也不可能变，不必每轮都多读一次 storage。
      if (!stopped && (bridgeChanged || !bridge)) {
        const queueSnap = await ctx.storage.get(WINDOW_QUEUE_KEY);
        if (
          queueSnap &&
          Array.isArray(queueSnap.songs) &&
          Number(queueSnap.seq) !== lastQueueSnapSeq
        ) {
          lastQueueSnapSeq = Number(queueSnap.seq) || 0;
          state.activeQueueSnapshot = queueSnap;
        }
      }
      // 停靠握手确认：主窗口收到 dock 后强制写回的桥快照里 prefs.detached 为 false。
      if (docking && bridge && bridge.prefs && bridge.prefs.detached === false) {
        finishDock();
      }
    } catch {
      /* ignore */
    }
    bridgeBusy = false;
  }

  const stopSettingsWatch = watch(
    settings,
    () => {
      const current = JSON.stringify(settings);
      if (current === lastRemotePrefsJson) return;
      lastRemotePrefsJson = current;
      postToMain({ type: "prefs", prefs: { ...settings } });
    },
    { deep: true },
  );

  // 只记录本地主动改的 panelView；applyRemotePrefs 合并远程快照时必须同步屏蔽这个 watcher。
  const stopPanelViewWatch = watch(
    () => settings.panelView,
    (value, oldValue) => {
      if (value === oldValue || applyingRemotePrefs) return;
      localPanelView = value === "lyrics" ? "lyrics" : "queue";
      localPanelViewAt = Date.now();
      pendingRemotePanelView = "";
      clearRemotePanelRecheck();
    },
    { flush: "sync" },
  );

  /* ------------------------------------------------------------------ */
  /* 窗口拖动后的边缘吸附、尺寸变化后的贴边固定、位置持久化                 */
  /* ------------------------------------------------------------------ */

  let lastObserved = null;
  let lastCommitted = null;
  let transitionPreview = null;
  let dragSessionSeq = 0;
  const rememberPreview = (bounds) => {
    if (!bounds) return;
    transitionPreview = {
      x: Math.round(Number(bounds.x) || 0),
      y: Math.round(Number(bounds.y) || 0),
      width: Math.round(Number(bounds.width) || 0),
      height: Math.round(Number(bounds.height) || 0),
      at: Date.now(),
    };
  };
  const clearPreview = () => {
    transitionPreview = null;
  };

  const getScreenArea = () => {
    const screen = window.screen;
    const left = Number.isFinite(Number(screen?.availLeft)) ? Number(screen.availLeft) : 0;
    const top = Number.isFinite(Number(screen?.availTop)) ? Number(screen.availTop) : 0;
    return {
      left,
      top,
      width: Number(screen?.availWidth) || window.innerWidth || 1280,
      height: Number(screen?.availHeight) || window.innerHeight || 820,
    };
  };

  const sameBounds = (a, b) =>
    Boolean(a && b && a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height);

  // Windows 在 125% 缩放下会把 setBounds 的宽高取整；某些值（如 270）请求后返回 271，
  // 若直接把实际值回写会继续漂到 272。这里按目标误差反向修正请求值（例如 270 改请求 269），
  // 找到能精确命中目标宽高的请求；找不到时返回误差最小的实际 bounds，绝不向单侧累积漂移。
  const resizeUntilStable = async (target, side = "") => {
    const area = getScreenArea();
    const targetWidth = Math.round(Number(target.width) || 0);
    const targetHeight = Math.round(Number(target.height) || 0);
    let request = {
      ...target,
      width: targetWidth,
      height: targetHeight,
    };
    let actual = null;
    let best = null;
    let bestScore = Number.POSITIVE_INFINITY;
    for (let attempt = 0; attempt < 8; attempt += 1) {
      if (side === "left") request = { ...request, x: area.left };
      else if (side === "right") request = { ...request, x: area.left + area.width - targetWidth };
      const result = await resizeDetachedWindow(request);
      actual = result || toWindowBounds(await ctx.window?.getBounds?.());
      if (!actual) break;
      const score = Math.abs(actual.width - targetWidth) + Math.abs(actual.height - targetHeight);
      if (score < bestScore) {
        best = { ...actual };
        bestScore = score;
      }
      if (score === 0) return actual;
      const nextRequest = { ...request };
      if (actual.width !== targetWidth) {
        nextRequest.width = Math.max(4, request.width + Math.sign(targetWidth - actual.width));
      }
      if (actual.height !== targetHeight) {
        nextRequest.height = Math.max(4, request.height + Math.sign(targetHeight - actual.height));
      }
      if (nextRequest.width === request.width && nextRequest.height === request.height) break;
      request = nextRequest;
    }
    return best || actual;
  };

  const splitEdge = (edge) => String(edge || "").split(/[+,\s]+/).filter(Boolean);

  // v2.6.3：几何决策抽到 sidebar-ui.js 的纯函数（tests/window-geometry.test.mjs 直接覆盖），
  // 这里只保留读取当前窗口状态的薄包装；window.js 负责执行 move / 过渡动画 / 广播。
  const restoreWidthValue = () => floatRestoreWidth(restoreBounds);
  const persistBoundsFor = (bounds, edge) =>
    persistFloatBounds({ bounds, edge, restoreBounds, area: getScreenArea() });

  const broadcastBounds = (bounds, edge) => {
    const persisted = persistBoundsFor(bounds, edge);
    postToMain({
      type: "bounds",
      bounds: { x: persisted.x, y: persisted.y, width: persisted.width, height: persisted.height },
      edge,
    });
  };

  async function enforceSavedEdge() {
    if (stopped || pointerInteraction) return;
    await fitWindowToWorkArea();
  }

  const snapHint = ref("");
  let snapHintTimer = 0;

  const showSnapHint = (edge) => {
    if (!edge) return;
    const labels = { left: "左", right: "右" };
    const text = splitEdge(normalizeFloatEdge(edge))
      .map((part) => labels[part] || part)
      .join("·");
    snapHint.value = `已吸附到屏幕${text}边缘`;
    if (snapHintTimer) clearTimeout(snapHintTimer);
    snapHintTimer = setTimeout(() => {
      snapHintTimer = 0;
      snapHint.value = "";
    }, 1600);
  };

  /* ---- 贴边吸入动画：把真实窗口位置用缓出插值滑到贴边位置（约 200ms） ---- */
  let snapAnimating = false;
  let snapAnimTimer = 0;
  let snapAnimRaf = 0;
  let snapStartedAt = 0;
  let snapAnimToken = 0;
  let snapAnimResolve = null;
  const prefersReducedMotion = () => {
    try {
      return Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);
    } catch {
      return false;
    }
  };
  const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
  const cancelSnapAnimation = () => {
    if (!snapAnimating && !snapAnimTimer && !snapAnimRaf) return;
    snapAnimToken += 1;
    snapAnimating = false;
    if (snapAnimTimer) {
      clearTimeout(snapAnimTimer);
      snapAnimTimer = 0;
    }
    if (snapAnimRaf) {
      try {
        cancelAnimationFrame(snapAnimRaf);
      } catch {
        /* ignore */
      }
      snapAnimRaf = 0;
    }
    const finish = snapAnimResolve;
    snapAnimResolve = null;
    if (finish) {
      try {
        finish();
      } catch {
        /* ignore */
      }
    }
  };
  // 贴边 / 离开边缘的吸入动画：同时缓动 x、y、宽度、高度。
  // v2.6.7-beta.3：改用 requestAnimationFrame + 不 await 每帧的 move —— 原先 setTimeout(16) + 每帧 await 一次
  // IPC 往返，实际帧间隔 ~25-30ms（掉帧）。现在按 performance.now() 算进度，每帧只发 move 不等回包；
  // live（可选）每帧返回最新目标 x/y，拖离过渡时用它让窗口位置实时跟指针。
  // 窗口被遮挡 / 最小化时 rAF 可能被暂停：另加 duration + 120ms 的兜底定时器到点收尾，不会卡在“进行中”。
  const animateWindowBounds = (from, to, duration, token, live) =>
    new Promise((resolve) => {
      if (stopped || token !== snapAnimToken) {
        resolve();
        return;
      }
      snapAnimResolve = resolve;
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        if (snapAnimTimer) {
          clearTimeout(snapAnimTimer);
          snapAnimTimer = 0;
        }
        if (snapAnimRaf) {
          try {
            cancelAnimationFrame(snapAnimRaf);
          } catch {
            /* ignore */
          }
          snapAnimRaf = 0;
        }
        if (snapAnimResolve === resolve) snapAnimResolve = null;
        resolve();
      };
      const clock = () => (typeof performance !== "undefined" && performance.now ? performance.now() : Date.now());
      const startedAt = clock();
      const frame = () => {
        snapAnimRaf = 0;
        if (stopped || token !== snapAnimToken) {
          finish();
          return;
        }
        const now = clock();
        const t = clamp((now - startedAt) / duration, 0, 1);
        const eased = easeOutCubic(t);
        let tx = to.x;
        let ty = to.y;
        let liveHit = false;
        let liveAnchor = "";
        if (typeof live === "function") {
          try {
            const l = live();
            if (l && Number.isFinite(Number(l.x)) && Number.isFinite(Number(l.y))) {
              tx = Number(l.x);
              ty = Number(l.y);
              liveAnchor = l.anchor === "left" || l.anchor === "right" ? l.anchor : "";
              liveHit = true;
            }
          } catch {
            /* ignore */
          }
        }
        const width = t >= 1 ? Math.round(to.width) : Math.round(from.width + (to.width - from.width) * eased);
        const height = t >= 1 ? Math.round(to.height) : Math.round(from.height + (to.height - from.height) * eased);
        // v2.6.7-beta.5：拖离过渡「锚定贴边侧边缘 1:1 跟指针」——右贴边离开时右缘 = live.x + 浮动宽（= 屏幕右缘 + dx），
        // x = 右缘 − 当前过渡宽（宽 260→浮动宽 缓动，不再让右缘在越界瞬间跳 66px）；左贴边 x = live.x；y = live.y。
        // 进入吸附（live 为空）时 x / y 仍和宽 / 高一起缓动。
        let x;
        let y;
        if (liveHit) {
          y = Math.round(ty);
          x = liveAnchor === "right" ? Math.round(tx + to.width - width) : Math.round(tx);
        } else {
          x = Math.round(from.x + (tx - from.x) * eased);
          y = Math.round(from.y + (ty - from.y) * eased);
        }
        rememberPreview({ x, y, width, height });
        try {
          // 不 await：每帧不等 IPC 回包，帧率交给 rAF；显式带宽高避免 125% 缩放下用上一帧舍入值回写。
          void ctx.window?.move?.({ x, y, width, height });
        } catch {
          /* ignore */
        }
        if (t < 1 && !stopped) {
          snapAnimRaf = requestAnimationFrame(frame);
        } else {
          finish();
        }
      };
      snapAnimRaf = requestAnimationFrame(frame);
      snapAnimTimer = setTimeout(finish, duration + 120);
    });

  // 一次完整的“吸入 / 退出侧边栏”过渡：先缓动到目标，再迭代到系统取整后的稳定尺寸。
  // 返回最终实际 bounds；被新的拖拽 / 缩放打断时返回 null。
  const runSnapTransition = async (from, target, edge) => {
    const side = hasHorizontalEdge(edge) ? edge : "";
    if (prefersReducedMotion()) {
      const stable = await resizeUntilStable(target, side);
      const actual = stable || toWindowBounds(await ctx.window?.getBounds?.());
      if (actual) clearPreview();
      return actual;
    }
    const token = ++snapAnimToken;
    snapAnimating = true;
    snapStartedAt = Date.now();
    try {
      await animateWindowBounds(from, target, 260, token);
      if (token !== snapAnimToken) return null;
      const stable = await resizeUntilStable(target, side);
      if (token !== snapAnimToken) return null;
      const actual = stable || toWindowBounds(await ctx.window?.getBounds?.());
      if (actual) clearPreview();
      return actual;
    } finally {
      if (token === snapAnimToken) snapAnimating = false;
    }
  };

  // v2.6.4：收窄条 / 展开的缓动包装。动画期间置位 windowAnimating（CSS 用）；
  // 递增序号保证被后来的展开 / 收窄打断时，旧过渡的 finally 不会把新过渡的标记清掉。
  let collapseAnimSeq = 0;
  const runCollapseTransition = async (from, target, edge) => {
    const seq = (collapseAnimSeq += 1);
    windowAnimating.value = true;
    try {
      return await runSnapTransition(from, target, edge);
    } finally {
      if (seq === collapseAnimSeq) windowAnimating.value = false;
    }
  };

  /* ---- 指针交互状态：拖动 / 缩放进行中不做位置结算，避免与宿主拖拽互相覆盖 ---- */
  let pointerInteraction = 0; // 0 无，1 拖动，2 缩放
  let interactionPointerId = null;
  let afterInteractionTimer = 0;
  let fittingToWorkArea = false;
  let boundsBusy = false;
  let snapshotBusy = false;
  // v2.6.7-beta.1：窗口拖动全部由插件自己驱动（不走宿主 drag.bind）——宿主拖动会话把窗口尺寸锁在按下时的
  // origin 并全程沿用：贴边（满高 816）拖离时像硬板，未贴边靠近边缘也只能松手后才吸附。
  // 现在拖动中实时判定吸附区：靠近 / 拖离都在当帧切换；贴边宽度取设置里的「侧栏宽度」。
  let winDrag = null;
  // 接管期间（pointerdown → 松手结算广播完）为 true：currentEdge / edgeState 由拖动逻辑维护，
  // 不让 applyRemotePrefs 用桥里还没更新的 floatEdge 覆盖回来。
  let dragEdgeOwned = false;
  const DRAG_BLOCK_SELECTOR = [
    "button",
    "a[href]",
    "input",
    "select",
    "textarea",
    "label",
    "[role='button']",
    "[role='slider']",
    "[role='menu']",
    "[role='menuitem']",
    "[role='menuitemradio']",
    "[role='dialog']",
    "[role='listbox']",
    "[role='option']",
    "[role='tab']",
    "[role='switch']",
    "[role='checkbox']",
    "[role='radio']",
    "[contenteditable='true']",
    "[data-ers-window-no-drag]",
    ".ers-ctx-menu",
    ".ers-queue-menu",
    ".ers-volume-popover",
    ".ers-queue-list",
    ".ers-lyrics-viewport--panel",
  ].join(",");
  const isDragBlockedTarget = (target) =>
    Boolean(target && typeof target.closest === "function" && target.closest(DRAG_BLOCK_SELECTOR));
  function clearInteractionListeners() {
    document.removeEventListener("pointerup", onInteractionPointerEnd, true);
    document.removeEventListener("pointercancel", onInteractionPointerEnd, true);
    window.removeEventListener("blur", onInteractionPointerEnd);
  }
  function onInteractionPointerEnd(event) {
    if (
      event &&
      event.pointerId !== undefined &&
      interactionPointerId !== null &&
      event.pointerId !== interactionPointerId
    ) {
      return;
    }
    const had = pointerInteraction;
    const finishedSession = winDrag;
    const wasWinDrag = Boolean(finishedSession);
    const dragMoved = wasWinDrag ? Boolean(finishedSession.moved) : false;
    endWindowDrag();
    pointerInteraction = 0;
    interactionPointerId = null;
    clearInteractionListeners();
    if (wasWinDrag) {
      // v2.6.7-beta.1：拖动由插件自己接管（没有宿主拖动会话要收尾），松手立即收尾并广播，不等 260ms。
      if (dragMoved && had && !stopped) void finishWindowDrag(finishedSession);
      else {
        dragEdgeOwned = false;
        clearPreview();
      }
      return;
    }
    if (!had || stopped) return;
    if (afterInteractionTimer) clearTimeout(afterInteractionTimer);
    afterInteractionTimer = setTimeout(async () => {
      // 结算进行中也保持非 0，避免 450ms 轮询在 currentEdge 更新前用旧贴边把窗口拉回去。
      afterInteractionTimer = -1;
      try {
        if (stopped || pointerInteraction || snapAnimating || windowCollapsed.value) return;
        await settleBounds();
      } finally {
        afterInteractionTimer = 0;
      }
    }, 260);
  }
  function beginPointerInteraction(kind, event) {
    if (stopped || windowCollapsed.value) return;
    if (event && event.button !== 0) return;
    cancelSnapAnimation();
    if (settleTimer) {
      clearTimeout(settleTimer);
      settleTimer = 0;
    }
    if (afterInteractionTimer) {
      clearTimeout(afterInteractionTimer);
      afterInteractionTimer = 0;
    }
    pointerInteraction = kind;
    interactionPointerId = event?.pointerId ?? null;
    document.addEventListener("pointerup", onInteractionPointerEnd, true);
    document.addEventListener("pointercancel", onInteractionPointerEnd, true);
    window.addEventListener("blur", onInteractionPointerEnd);
  }

  /* ---- v2.6.7-beta.1：窗口拖动由插件接管（不走宿主 drag.bind）---- */
  const freeHeightValue = (area) =>
    Math.min(roundTo4(restoreBounds.height), Math.max(FLOAT_MIN_HEIGHT, Math.floor(area.height / 4) * 4));

  // 贴边时宽度统一用设置里的「侧栏宽度」（260–440）；未贴边时窗口大小自由。
  const snapWidthValue = () => snapWidthForSettings(settings.width);

  function endWindowDrag() {
    if (!winDrag) return;
    window.removeEventListener("pointermove", onWindowDragMove, true);
    winDrag = null;
  }

  const finishWindowDrag = async (session = null) => {
    const token = session?.token ?? dragSessionSeq;
    try {
      // v2.6.7-beta.2：吸附 / 拖离的过渡可能还在跑，先等它收尾（最多 ~0.7s）再读实际 bounds
      for (let i = 0; i < 44 && snapAnimating; i += 1) {
        if (dragSessionSeq !== token) return;
        await new Promise((resolve) => setTimeout(resolve, 16));
      }
      if (dragSessionSeq !== token) return;
      const actual = toWindowBounds(await ctx.window?.getBounds?.()) || lastCommitted;
      if (dragSessionSeq !== token) return;
      if (actual) {
        lastObserved = { ...actual };
        lastCommitted = { ...actual };
        clearPreview();
        broadcastBounds(actual, normalizeFloatEdge(currentEdge));
      }
    } catch {
      /* ignore */
    } finally {
      if (dragSessionSeq === token) dragEdgeOwned = false;
    }
  };

  // v2.6.7-beta.2：吸附 / 拖离 / 换边的几何变化播 260ms easeOutCubic 过渡（x / y / width / height 同时插值），
  // 与 v2.6.2 贴边吸入同一手感；过渡中再次跨阈值会取消当前过渡并从中途的实际 bounds 接续。
  const runDragTransition = async (to, edge) => {
    const dragSession = winDrag;
    cancelSnapAnimation();
    const token = ++snapAnimToken;
    snapAnimating = true;
    snapStartedAt = Date.now();
    if (dragSession) dragSession.transitioning = true;
    try {
      const from = toWindowBounds(await ctx.window?.getBounds?.());
      // 拖离（自由目标）时 live 每帧给出最新候选 x/y → 过渡期间位置实时跟指针；进入吸附时目标固定。
      const live = hasHorizontalEdge(edge)
        ? null
        : () =>
            dragSession && dragSession.liveTarget
              ? { ...dragSession.liveTarget, anchor: dragSession.leaveFrom }
              : null;
      if (from && !sameBounds(from, to)) await animateWindowBounds(from, to, 260, token, live);
      if (token !== snapAnimToken) return;
      if (hasHorizontalEdge(edge)) {
        // 贴边目标（满高 / 贴边宽度）迭代到宿主取整后的稳定值
        await resizeUntilStable(to, edge);
      } else {
        // 自由尺寸不迭代：125% 缩放下对自由宽高的迭代会越取整越大（296 → 298 → 301 → 305），只做一次收尾 move
        const lt = dragSession && dragSession.liveTarget ? dragSession.liveTarget : null;
        await ctx.window?.move?.(lt ? { ...to, x: lt.x, y: lt.y } : to);
      }
      if (token !== snapAnimToken) return;
      const actual = toWindowBounds(await ctx.window?.getBounds?.());
      if (token !== snapAnimToken) return;
      if (actual) {
        lastObserved = { ...actual };
        lastCommitted = { ...actual };
        clearPreview();
      }
    } finally {
      if (token === snapAnimToken) {
        snapAnimating = false;
        if (winDrag === dragSession) winDrag.transitioning = false;
      }
    }
  };

  function onWindowDragMove(event) {
    if (!winDrag) return;
    if (
      event.pointerId !== undefined &&
      winDrag.pointerId !== null &&
      event.pointerId !== winDrag.pointerId
    ) {
      return;
    }
    const sx = Number(event.screenX);
    const sy = Number(event.screenY);
    if (!Number.isFinite(sx) || !Number.isFinite(sy)) return;
    const dx = sx - winDrag.startX;
    const dy = sy - winDrag.startY;
    const area = getScreenArea();
    const fw = restoreWidthValue();
    const fh = freeHeightValue(area);
    // 自由窗口的候选位置：贴边起步时以「贴边那一侧对齐」的位置为基准，未贴边时就是拖动起点。
    const cx = winDrag.baseX + dx;
    const cy = clamp(winDrag.startBounds.y + dy, area.top, Math.max(area.top, area.top + area.height - fh));
    const snap = computeFloatSnap({ x: cx, y: cy, width: fw, height: fh }, area);
    winDrag.moved = true;
    const wantEdge = snap.edge;
    if (wantEdge === winDrag.side) {
      // 状态没变：贴边时保持不动；自由时跟手
      if (!wantEdge) {
        if (winDrag.transitioning) {
          // v2.6.7-beta.3：拖离过渡进行中 → 把最新候选位置写进 liveTarget，过渡每帧用它，位置立刻跟指针
          winDrag.liveTarget = { x: cx, y: cy };
        } else {
          restoreBounds = { ...restoreBounds, x: cx, y: cy, width: fw, height: fh };
          rememberPreview({ x: cx, y: cy, width: fw, height: fh });
          void ctx.window?.move?.({ x: cx, y: cy, width: fw, height: fh });
        }
      }
      return;
    }
    // 状态切换：进入吸附 / 拖离 / 换边 —— 立即改状态，并播 260ms 过渡（x / y / 宽 / 高 一起动）
    const leaveFrom = winDrag.side; // 离开前的贴边侧：拖离过渡用它当锚定边
    winDrag.side = wantEdge;
    currentEdge = wantEdge;
    edgeState.value = wantEdge;
    if (wantEdge) {
      restoreBounds = {
        ...restoreBounds,
        x: wantEdge === "left" ? area.left : area.left + area.width - fw,
        y: cy,
        width: fw,
        height: fh,
      };
      winDrag.liveTarget = null;
      winDrag.leaveFrom = "";
      showSnapHint(wantEdge);
    } else {
      // 拖离：liveTarget 从越界这一刻的候选位置起步，之后每次 pointermove 更新；记下离开时的贴边侧作锚定边
      winDrag.leaveFrom = leaveFrom;
      winDrag.liveTarget = { x: cx, y: cy };
      restoreBounds = { ...restoreBounds, x: cx, y: cy, width: fw, height: fh };
    }
    const target = wantEdge
      ? snappedFloatTarget(wantEdge, snapWidthValue(), area)
      : { x: cx, y: cy, width: fw, height: fh };
    void runDragTransition(target, wantEdge);
  }

  // 窗口拖动接管：返回 true 表示这次 pointerdown 由插件处理（调用方要阻止它继续冒泡到宿主 drag.bind）。
  function beginWindowDrag(event) {
    if (windowCollapsed.value) return false;
    const recentPreview =
      transitionPreview && Date.now() - transitionPreview.at < 1000
        ? {
            x: transitionPreview.x,
            y: transitionPreview.y,
            width: transitionPreview.width,
            height: transitionPreview.height,
          }
        : null;
    const start = recentPreview || (lastCommitted ? { ...lastCommitted } : null);
    if (!start) return false;
    const sx = Number(event?.screenX);
    const sy = Number(event?.screenY);
    if (!Number.isFinite(sx) || !Number.isFinite(sy)) return false;
    const rawSide = normalizeFloatEdge(edgeState.value);
    const side = hasHorizontalEdge(rawSide) ? rawSide : "";
    const area = getScreenArea();
    const fw = restoreWidthValue();
    winDrag = {
      token: ++dragSessionSeq,
      pointerId: event?.pointerId ?? null,
      startX: sx,
      startY: sy,
      startBounds: start,
      side,
      // 贴边起步：以窗口贴边对齐时的「未贴边宽度」左界为基准（离开时左右缘对齐屏幕边）；未贴边起步：起点 x
      baseX: side === "left" ? area.left : side === "right" ? area.left + area.width - fw : start.x,
      moved: false,
      transitioning: false,
      liveTarget: null,
      leaveFrom: "",
    };
    dragEdgeOwned = true;
    window.addEventListener("pointermove", onWindowDragMove, true);
    try {
      if (event?.target?.setPointerCapture && event.pointerId !== undefined) {
        event.target.setPointerCapture(event.pointerId);
      }
    } catch {
      /* ignore */
    }
    return true;
  }

  async function settleBounds() {
    if (stopped || snapAnimating || pointerInteraction || windowCollapsed.value) return;
    try {
      let bounds = toWindowBounds(await ctx.window.getBounds());
      if (!bounds) return;
      // 展开状态的最小宽度仍为 260px（manifest 为窄条把最小宽度降到 48）。
      if (bounds.width < FLOAT_MIN_WIDTH) {
        const areaForMin = getScreenArea();
        const sideForMin = normalizeFloatEdge(currentEdge);
        const fixedWidth = FLOAT_MIN_WIDTH;
        const fixedX =
          sideForMin === "right" ? areaForMin.left + areaForMin.width - fixedWidth : bounds.x;
        const fixed = await resizeDetachedWindow({
          x: fixedX,
          y: bounds.y,
          width: fixedWidth,
          height: bounds.height,
        });
        if (fixed) bounds = fixed;
      }
      lastObserved = { ...bounds };
      const area = getScreenArea();
      const previousEdge = normalizeFloatEdge(currentEdge);
      // 决策部分（是否 resize、吸到哪条边、是否走吸入动画、恢复几何如何推进）都在纯函数 planFloatSettle 里。
      const plan = planFloatSettle({
        bounds,
        area,
        previousEdge,
        restoreBounds,
        previous: lastCommitted,
      });
      const edge = plan.edge;
      let target = plan.target;
      const transition = plan.transition;
      restoreBounds = plan.restoreBounds;
      // v2.6.7-beta.1：贴边时宽度统一用设置里的「侧栏宽度」，不再用窗口自己的宽度
      if (hasHorizontalEdge(edge)) target = snappedFloatTarget(edge, snapWidthValue(), area);

      currentEdge = edge;
      edgeState.value = edge;
      if (edge && edge !== previousEdge) showSnapHint(edge);

      const changed = !sameBounds(bounds, target);
      let actual = bounds;
      if (changed) {
        if (transition) {
          const transitioned = await runSnapTransition(bounds, target, edge);
          if (!transitioned) return; // 被新的拖拽 / 缩放打断
          actual = transitioned;
        } else {
          try {
            await ctx.window.move({
              x: target.x,
              y: target.y,
              width: roundTo4(target.width),
              height: roundTo4(target.height),
            });
          } catch {
            /* ignore */
          }
          if (pointerInteraction || windowCollapsed.value) return;
          actual = toWindowBounds(await ctx.window.getBounds()) || target;
        }
      }

      // 未贴边的最终实际尺寸作为下一次贴边的恢复几何；贴边时保持贴边前记录的未贴边几何。
      restoreBounds = applyFloatSettleActual(restoreBounds, edge, actual);
      lastObserved = { ...actual };
      lastCommitted = { ...actual };
      clearPreview();
      broadcastBounds(actual, edge);
    } catch {
      /* ignore */
    }
  }

  async function pollBounds() {
    // 兜底：极端情况下（IPC 挂起等）动画标志卡住超过 2.5s 时自动解除，恢复位置轮询。
    if (snapAnimating && Date.now() - snapStartedAt > 2500) snapAnimating = false;
    if (
      boundsBusy ||
      stopped ||
      snapAnimating ||
      pointerInteraction ||
      afterInteractionTimer ||
      !ctx.window?.getBounds
    ) {
      return;
    }
    boundsBusy = true;
    try {
      const bounds = await ctx.window.getBounds();
      if (!bounds || stopped) return;
      const area = getScreenArea();
      const side = normalizeFloatEdge(edgeState.value);
      const snappedSide = hasHorizontalEdge(side) ? side : "";
      const widthForSnap = windowCollapsed.value ? FLOAT_COLLAPSED_WIDTH : snapWidthValue();
      // 轮询兜底“打开 / 恢复 / 重新显示 / 停靠后再分离”场景：
      // 贴边状态必须正好是满工作区侧边栏（x 贴边、y 工作区顶、高度满工作区、宽度为展开宽度或窄条 48）；
      // 未贴边时窗口不得超出工作区（v2.6.2 之前收回超高窗口的逻辑保留）。
      // 拖动 / 缩放进行中已在上方直接返回，不会与用户操作打架。
      const needsSnapLayout = floatNeedsSnapLayout(bounds, area, snappedSide, widthForSnap);
      const needsFit =
        needsSnapLayout ||
        (!snappedSide && floatNeedsWorkAreaFit(bounds, area, windowCollapsed.value));
      if (needsFit && !fittingToWorkArea) {
        lastObserved = { ...bounds };
        await fitWindowToWorkArea();
        return;
      }
      if (windowCollapsed.value) {
        lastObserved = { ...bounds };
        return;
      }
      if (lastObserved && sameBounds(bounds, lastObserved)) return;
      lastObserved = { ...bounds };
      if (settleTimer) clearTimeout(settleTimer);
      settleTimer = setTimeout(() => {
        settleTimer = 0;
        if (pointerInteraction || snapAnimating || windowCollapsed.value) return;
        void settleBounds();
      }, 320);
    } catch {
      /* ignore */
    } finally {
      boundsBusy = false;
    }
  }

  /* ---- 独立窗口收窄条：只在贴住左 / 右边缘时可用；窄条是真实 48px 宽的窗口 ---- */
  async function applyWindowCollapsed(next) {
    if (stopped) return;
    const side = normalizeFloatEdge(edgeState.value);
    if (next) {
      if (!hasHorizontalEdge(side) || windowCollapsed.value) return;
      const before = toWindowBounds(await ctx.window?.getBounds?.());
      if (!before) return;
      cancelSnapAnimation();
      if (settleTimer) {
        clearTimeout(settleTimer);
        settleTimer = 0;
      }
      if (afterInteractionTimer) {
        clearTimeout(afterInteractionTimer);
        afterInteractionTimer = 0;
      }
      windowCollapsed.value = true;
      settings.floatCollapsed = true;
      // 窄条状态由窗口持有：显式上报，避免桥上旧 prefs 的“已同步”判断把这次变化吞掉。
      postToMain({ type: "prefs", prefs: { ...settings, floatCollapsed: true } });
      const area = getScreenArea();
      // 窄条同样保持满工作区高度的侧边栏形态。
      const target = snappedFloatTarget(side, FLOAT_COLLAPSED_WIDTH, area);
      // v2.6.4：收窄条不再一步跳到 48px，和贴边一样用 260ms easeOutCubic 同时缓动 x 与宽度。
      const after = await runCollapseTransition(before, target, side);
      if (!after) return; // 被新的展开 / 拖拽打断
      lastObserved = { ...after };
      lastCommitted = { ...after };
      clearPreview();
      return;
    }
    if (!windowCollapsed.value) return;
    const area = getScreenArea();
    // 展开回到贴边宽度 = 设置里的「侧栏宽度」
    const width = snapWidthValue();
    const target = snappedFloatTarget(side, width, area);
    const before = toWindowBounds(await ctx.window?.getBounds?.());
    cancelSnapAnimation();
    if (settleTimer) {
      clearTimeout(settleTimer);
      settleTimer = 0;
    }
    if (afterInteractionTimer) {
      clearTimeout(afterInteractionTimer);
      afterInteractionTimer = 0;
    }
    // v2.6.4：先切回展开 UI（面板随 CSS 淡入），再让真实窗口用同样的缓动加宽到展开宽度。
    windowCollapsed.value = false;
    settings.floatCollapsed = false;
    postToMain({ type: "prefs", prefs: { ...settings, floatCollapsed: false } });
    const after = before ? await runCollapseTransition(before, target, side) : null;
    const actual = after || toWindowBounds(await ctx.window?.getBounds?.());
    if (actual) {
      lastObserved = { ...actual };
      lastCommitted = { ...actual };
      clearPreview();
      broadcastBounds(actual, normalizeFloatEdge(currentEdge));
    } else if (!stopped) {
      if (afterInteractionTimer) clearTimeout(afterInteractionTimer);
      afterInteractionTimer = setTimeout(() => {
        afterInteractionTimer = 0;
        if (!stopped && !windowCollapsed.value) void settleBounds();
      }, 200);
    }
  }

  /* ---- 启动 / 恢复时把超出当前工作区的高度收回工作区，避免窗口天生上下顶满 ---- */
  async function fitWindowToWorkArea() {
    if (
      !canRunWindowWorkAreaFit({
        stopped,
        pointerInteraction,
        afterInteractionTimer,
        fittingToWorkArea,
        snapAnimating,
      })
    ) {
      return;
    }
    fittingToWorkArea = true;
    try {
      const before = toWindowBounds(await ctx.window?.getBounds?.());
      if (!before) return;
      const area = getScreenArea();
      const side = normalizeFloatEdge(edgeState.value);
      const snappedSide = hasHorizontalEdge(side) ? side : "";

      if (snappedSide) {
        const width = windowCollapsed.value ? FLOAT_COLLAPSED_WIDTH : snapWidthValue();
        const target = snappedFloatTarget(side, width, area);
        const needs =
          Math.abs(before.x - target.x) > 1 ||
          Math.abs(before.y - target.y) > 1 ||
          Math.abs(before.width - target.width) > 1 ||
          Math.abs(before.height - target.height) > 1;
        if (!needs) {
          lastObserved = { ...before };
          lastCommitted = { ...before };
          clearPreview();
          return;
        }
        const after = await resizeUntilStable(target, side);
        const actual = after || toWindowBounds(await ctx.window?.getBounds?.()) || before;
        lastObserved = { ...actual };
        lastCommitted = { ...actual };
        clearPreview();
        broadcastBounds(actual, snappedSide);
        return;
      }

      // 未贴边：把超出工作区的尺寸收回工作区，并刷新未贴边恢复几何（纯几何部分见 clampFloatWindowToArea）。
      const wasCollapsed = windowCollapsed.value;
      if (wasCollapsed) {
        // 兜底：窄条状态没有贴边时按展开宽度 / 恢复高度处理（正常不会到这里）。
        windowCollapsed.value = false;
        settings.floatCollapsed = false;
        postToMain({ type: "prefs", prefs: { ...settings, floatCollapsed: false } });
      }
      const fitted = clampFloatWindowToArea({
        bounds: before,
        area,
        collapsed: wasCollapsed,
        expandedWidth: restoreWidthValue(),
      });
      const next = fitted.next;
      const changed = fitted.changed;
      if (!changed) {
        restoreBounds = { ...restoreBounds, x: before.x, y: before.y };
        lastObserved = { ...before };
        lastCommitted = { ...before };
        clearPreview();
        return;
      }
      const after = await resizeUntilStable(next);
      const actual = after || toWindowBounds(await ctx.window?.getBounds?.()) || next;
      restoreBounds = {
        x: actual.x,
        y: actual.y,
        width: roundTo4(actual.width),
        height: roundTo4(actual.height),
      };
      lastObserved = { ...actual };
      lastCommitted = { ...actual };
      clearPreview();
      broadcastBounds(actual, "");
    } finally {
      fittingToWorkArea = false;
    }
  }

  async function refreshSnapshot() {
    if (stopped || snapshotBusy) return;
    snapshotBusy = true;
    try {
      const snap = await window.electron.miniPlayer.getSnapshot();
      if (!stopped) applySnapshot(snap);
    } catch (error) {
      console.warn("[echo-right-sidebar] 独立窗口读取播放快照失败", error);
    } finally {
      snapshotBusy = false;
    }
  }

  tickTimer = setInterval(() => {
    const now = Date.now();
    if (!isDocumentVisible()) return;
    // 乐观值到期后及时清掉，避免暂停时定时器还在空转。
    if (volumeOverride.value !== null && now >= volumeOverrideUntil) volumeOverride.value = null;
    if (favoriteOverride.value !== null && now >= favoriteOverrideUntil) favoriteOverride.value = null;
    const optimistic = volumeOverride.value !== null || favoriteOverride.value !== null;
    const pb = state.playback;
    const advancing = Boolean(pb && (pb.isPlaying || pb.clock?.isAdvancing));
    if (!advancing && !optimistic) return;
    nowTick.value = now;
  }, 250);
  pollTimer = setInterval(() => {
    if (!isDocumentVisible()) return;
    void refreshSnapshot();
    void pollBounds();
    void pollBridge();
  }, 450);
  const onVisibilityChange = () => {
    if (stopped || !isDocumentVisible()) return;
    void refreshSnapshot();
    void fitWindowToWorkArea();
    void pollBounds();
    void pollBridge();
  };
  try {
    document.addEventListener("visibilitychange", onVisibilityChange);
  } catch {
    /* ignore */
  }
  void pollBridge();

  /* ---- 扩大拖动热区：在整块窗口内容上监听 pointerdown，交互元素一律不触发拖动 ---- */
  const onWindowPointerDownCapture = (event) => {
    if (event.button !== 0) return;
    if (windowCollapsed.value) return;
    const target = event.target instanceof Element ? event.target : null;
    if (!target || !target.closest(".ers-window-frame")) return;
    let kind = 0;
    if (target.closest(".ers-window-resize-grip")) kind = 2;
    else if (target.closest(".ers-window-drag-region")) kind = 1;
    else if (target.closest(".ers-window-body") && !isDragBlockedTarget(target)) kind = 1;
    if (!kind) return;
    // v2.6.7-beta.1：贴边时宽度统一取设置里的侧栏宽度，不再用缩放手柄改宽（手柄也在 CSS 里隐藏了）
    if (kind === 2 && hasHorizontalEdge(normalizeFloatEdge(edgeState.value))) {
      event.stopPropagation();
      return;
    }
    beginPointerInteraction(kind, event);
    // v2.6.7-beta.1：窗口拖动（kind===1）全部由插件接管（见 beginWindowDrag）——阻止 pointerdown 继续走到
    // 宿主 drag.bind，否则宿主拖动会话会按按下时的尺寸移动窗口（贴边时就是一整块满高硬板）。
    if (kind === 1 && beginWindowDrag(event)) event.stopPropagation();
  };

  /* ------------------------------------------------------------------ */
  /* 窗口外壳：拖动条 + 停靠按钮 + 缩放手柄                                 */
  /* ------------------------------------------------------------------ */

  const App = defineComponent({
    name: "EchoRightSidebarWindow",
    setup() {
      const dragRegionEl = ref(null);
      const bodyEl = ref(null);
      const resizeGripEl = ref(null);
      let dragCleanup = null;
      let bodyDragCleanup = null;
      let bodyGuard = null;
      let resizeCleanup = null;

      // 监听器注册顺序很重要：guard 必须先于 drag.bind 注册，才能在冒泡阶段拦住交互元素的 pointerdown。
      const onBodyPointerDownGuard = (event) => {
        if (event.button !== 0) return;
        const target = event.target instanceof Element ? event.target : null;
        if (!target) return;
        if (windowCollapsed.value || isDragBlockedTarget(target)) {
          event.stopImmediatePropagation();
        }
      };

      onMounted(() => {
        try {
          document.addEventListener("pointerdown", onWindowPointerDownCapture, true);
        } catch {
          /* ignore */
        }
        try {
          const body = bodyEl.value;
          if (body && ctx.window?.drag?.bind) {
            body.addEventListener("pointerdown", onBodyPointerDownGuard, false);
            bodyGuard = body;
            bodyDragCleanup = ctx.window.drag.bind(body);
          }
        } catch (error) {
          console.warn("[echo-right-sidebar] 独立窗口内容区拖动初始化失败", error);
        }
        try {
          if (dragRegionEl.value && ctx.window?.drag?.bind) {
            dragCleanup = ctx.window.drag.bind(dragRegionEl.value);
          }
        } catch (error) {
          console.warn("[echo-right-sidebar] 独立窗口拖动初始化失败", error);
        }
        try {
          if (resizeGripEl.value && ctx.window?.resize?.bind) {
            resizeCleanup = ctx.window.resize.bind(resizeGripEl.value, "se");
          }
        } catch (error) {
          console.warn("[echo-right-sidebar] 独立窗口缩放初始化失败", error);
        }
      });

      onBeforeUnmount(() => {
        try {
          document.removeEventListener("pointerdown", onWindowPointerDownCapture, true);
        } catch {
          /* ignore */
        }
        try {
          if (bodyGuard) bodyGuard.removeEventListener("pointerdown", onBodyPointerDownGuard, false);
        } catch {
          /* ignore */
        }
        try {
          if (typeof bodyDragCleanup === "function") bodyDragCleanup();
        } catch {
          /* ignore */
        }
        try {
          if (typeof dragCleanup === "function") dragCleanup();
        } catch {
          /* ignore */
        }
        try {
          if (typeof resizeCleanup === "function") resizeCleanup();
        } catch {
          /* ignore */
        }
        dragCleanup = null;
        bodyDragCleanup = null;
        bodyGuard = null;
        resizeCleanup = null;
      });

      return () => {
        const side = normalizeFloatEdge(edgeState.value);
        const edgeParts = splitEdge(side);
        return h(
          "div",
          {
            class: [
              "ers-window-frame",
              edgeParts.includes("left") && "is-snapped-left",
              edgeParts.includes("right") && "is-snapped-right",
              windowCollapsed.value && "is-collapsed-window",
              windowAnimating.value && "is-window-animating",
              settings.floatMini && "is-window-mini",
            ],
          },
          [
          h("div", { class: "ers-window-panel" }, [
            h("div", { class: "ers-window-chrome" }, [
              h(
                "div",
                {
                  ref: dragRegionEl,
                  class: "ers-window-drag-region",
                  title: "按住这里拖动窗口",
                  "data-ers-window-drag": "true",
                },
              ),
              side
                ? h(
                    "button",
                    {
                      type: "button",
                      class: "ers-window-dock ers-window-collapse",
                      title: "收为窄条",
                      "aria-label": "收为窄条",
                      "data-ers-action": "collapse-window",
                      disabled: dockPending.value || windowCollapsed.value,
                      onClick: () => {
                        void applyWindowCollapsed(true);
                      },
                    },
                    [renderIcon("railCollapse", 15, 2)],
                  )
                : null,
              // v2.6.5：停靠按钮已放在快捷操作行第 5 位（与「分离为独立窗口」同位），右上角不再重复放一个。
              // 只有迷你模式会隐藏 .ers-actions（快捷操作行），这时才在右上角显示这颗停靠小按钮。
              settings.floatMini
                ? h(
                    "button",
                    {
                      type: "button",
                      class: ["ers-window-dock", dockPending.value && "is-busy"],
                      title: dockPending.value ? "正在停靠…" : "停靠回主界面右侧",
                      "aria-label": "停靠回主界面右侧",
                      "aria-busy": dockPending.value ? "true" : undefined,
                      "data-ers-action": "dock",
                      disabled: dockPending.value,
                      onClick: dock,
                    },
                    [renderIcon("dockRight", 15, 2)],
                  )
                : null,
            ]),
            h("div", { class: "ers-window-body", ref: bodyEl }, [h(ui.RightSidebar)]),
          ]),
          snapHint.value
            ? h("div", { class: "ers-window-snap-hint", role: "status" }, snapHint.value)
            : null,
          h("div", {
            ref: resizeGripEl,
            class: "ers-window-resize-grip",
            title: "拖动调整窗口大小",
            "aria-hidden": "true",
          }),
        ]);
      };
    },
  });

  const app = createApp(App);
  app.mount(ctx.container);

  try {
    const bounds = await ctx.window?.getBounds?.();
    if (bounds && !stopped) {
      lastObserved = { ...bounds };
      lastCommitted = { ...bounds };
    }
  } catch {
    /* ignore */
  }

  postToMain({ type: "ready" });
  // 兜底：若桥迟迟没有到，也把超出工作区的窗口收回工作区。
  if (startupFitTimer) clearTimeout(startupFitTimer);
  startupFitTimer = setTimeout(() => {
    startupFitTimer = 0;
    if (!stopped) void fitWindowToWorkArea();
  }, 1000);

  /* ------------------------------------------------------------------ */
  /* 清理                                                                */
  /* ------------------------------------------------------------------ */

  const cleanup = () => {
    if (stopped) return;
    stopped = true;
    endWindowDrag();
    clearPreview();
    clearRemotePanelRecheck();
    clearInterval(pollTimer);
    clearInterval(tickTimer);
    clearTimeout(settleTimer);
    clearTimeout(edgeTimer);
    clearTimeout(startupFitTimer);
    startupFitTimer = 0;
    clearTimeout(snapHintTimer);
    clearTimeout(dockRetryTimer);
    if (afterInteractionTimer) {
      clearTimeout(afterInteractionTimer);
      afterInteractionTimer = 0;
    }
    try {
      clearInteractionListeners();
    } catch {
      /* ignore */
    }
    clearTimeout(snapAnimTimer);
    snapAnimTimer = 0;
    try {
      document.removeEventListener("visibilitychange", onVisibilityChange);
    } catch {
      /* ignore */
    }
    try {
      stopSettingsWatch?.();
    } catch {
      /* ignore */
    }
    try {
      stopPanelViewWatch?.();
    } catch {
      /* ignore */
    }
    try {
      ui.dispose();
    } catch {
      /* ignore */
    }
    try {
      app.unmount();
    } catch {
      /* ignore */
    }
  };

  ctx.dispose(cleanup);
}
