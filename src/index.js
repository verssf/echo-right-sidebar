/**
 * 右侧播放栏（EchoMusic 插件）—— 主窗口入口
 *
 * 挂在 .main-layout 末尾，作为主布局的右侧弹性列：
 * 主内容区与原有播放栏整体收窄，但不改动原播放栏的任何 DOM 与样式。
 * 播放、歌单、歌词数据全部来自 ctx.player / ctx.playlist / ctx.lyrics 的公开 API。
 */

import {
  STORAGE_KEY,
  DEFAULT_SETTINGS,
  WIDTH_MIN,
  WIDTH_MAX,
  COLLAPSED_WIDTH,
  FLOAT_COLLAPSED_WIDTH,
  WIDTH_PRESETS,
  FLOAT_WINDOW_ID,
  BRIDGE_KEY,
  WINDOW_MAILBOX_KEY,
  WINDOW_QUEUE_KEY,
  FLOAT_DEFAULT_WIDTH,
  FLOAT_DEFAULT_HEIGHT,
  FLOAT_MAX_HEIGHT,
  FLOAT_MIN_HEIGHT,
  clamp,
  classNames,
  normalizePrefs,
  normalizeFloatEdge,
  sanitizeFloatBounds,
  createSidebarUI,
  THEME_ACCENT_PRESETS,
  songAlbum,
  songDuration,
  songTitle,
  songArtist,
  songIdOf,
  rowMatchesId,
  getCoverUrl,
  getCoverFallbackUrl,
  queueBridgeSignature,
  LYRICS_FONT_OPTIONS,
  LYRICS_FONT_WEIGHT_OPTIONS,
  LYRICS_TEXT_ALIGN_OPTIONS,
} from "./sidebar-ui.js";

export function activate(ctx) {
  const { h, defineComponent, reactive, ref, computed, watch } = ctx.vue;

  /* ------------------------------------------------------------------ */
  /* 设置：v2.1.0 的 width / rotateCover / collapsed 全部保留             */
  /* ------------------------------------------------------------------ */

  const settings = reactive(normalizePrefs(null));
  let saveTimer = 0;
  let disposed = false;

  const snapshotSettings = () => ({
    ...settings,
    floatBounds: settings.floatBounds ? { ...settings.floatBounds } : null,
    lyricOffsets: { ...(settings.lyricOffsets || {}) },
  });

  const clampWidth = (value) => {
    const number = Number(value);
    if (!Number.isFinite(number)) return DEFAULT_SETTINGS.width;
    return clamp(Math.round(number / 2) * 2, WIDTH_MIN, WIDTH_MAX);
  };

  function scheduleSave() {
    if (disposed) return;
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      saveTimer = 0;
      try {
        Promise.resolve(ctx.storage.set(STORAGE_KEY, snapshotSettings())).catch((error) =>
          console.warn("[echo-right-sidebar] 保存设置失败", error),
        );
        writeBridge();
      } catch (error) {
        console.warn("[echo-right-sidebar] 保存设置失败", error);
      }
    }, 180);
  }

  function startMailboxTimer() {
    if (mailboxTimer || disposed) return;
    mailboxTimer = setInterval(() => {
      void drainWindowMailbox();
    }, 280);
  }

  function stopMailboxTimer() {
    if (!mailboxTimer) return;
    clearInterval(mailboxTimer);
    mailboxTimer = 0;
  }

  // 独立窗口存在性检查：只在分离状态下运行，停靠时不需要空转的 2 秒定时器。
  function startWindowWatch() {
    if (windowWatchTimer || disposed) return;
    windowWatchTimer = setInterval(async () => {
      if (disposed || quitting || !settings.detached) return;
      if (Date.now() - lastShownAt < 2500) return;
      try {
        if (!ctx.windows || typeof ctx.windows.getBounds !== "function") return;
        const result = await ctx.windows.getBounds(FLOAT_WINDOW_ID);
        if ((!result || result.ok === false) && !disposed && !quitting && settings.detached) {
          settings.detached = false;
          scheduleSave();
        }
      } catch {
        /* ignore */
      }
    }, 2000);
  }

  function stopWindowWatch() {
    if (!windowWatchTimer) return;
    clearInterval(windowWatchTimer);
    windowWatchTimer = 0;
  }

  async function loadSettings() {
    try {
      // 每次插件激活都清空上一轮遗留的窗口消息，避免旧消息被重复处理
      await ctx.storage.set(WINDOW_MAILBOX_KEY, { items: [], resetAt: Date.now() });
      const saved = await ctx.storage.get(STORAGE_KEY);
      Object.assign(settings, normalizePrefs(saved));
    } catch (error) {
      console.warn("[echo-right-sidebar] 读取设置失败", error);
    }
    if (disposed) return;
    // 只有独立窗口存在时才需要轮询消息邮箱与写桥快照；停靠状态保持零轮询。
    if (settings.detached) {
      startMailboxTimer();
      startWindowWatch();
      writeBridge();
    }
  }

  void loadSettings();

  function readCurrentTrack() {
    return ctx.player.currentTrack?.value ?? null;
  }

  function openLyricsPage() {
    if (!readCurrentTrack()) return;
    try {
      const result = ctx.player.toggleLyricView?.(true);
      if (result && typeof result.catch === "function") {
        result.catch((error) => console.warn("[echo-right-sidebar] 打开歌词页失败", error));
      }
    } catch (error) {
      console.warn("[echo-right-sidebar] 打开歌词页失败", error);
    }
  }

  /* ------------------------------------------------------------------ */
  /* 与独立窗口同步：主窗口写 windowBridge 快照，独立窗口写 windowMailbox  */
  /* 消息队列，双方轮询 ctx.storage。                                     */
  /* （实测主窗口与插件窗口属于不同 storage partition，BroadcastChannel  */
  /*  不会跨窗口送达，所以这里用插件自己的 ctx.storage 作为公开的消息桥。） */
  /* ------------------------------------------------------------------ */

  let bridgeSeq = 0;
  let lastMailboxId = 0;
  let mailboxBusy = false;
  let mailboxTimer = 0;
  let windowWatchTimer = 0;
  let bridgeQueueSig = "";
  let bridgeQueueList = [];
  let bridgeQueueMeta = {};

  function refreshBridgeQueue() {
    try {
      const queues = ctx.playlist.queues?.value;
      const list = Array.isArray(queues) ? queues : [];
      const active = ctx.playlist.activeQueue?.value;
      // 签名覆盖队列标题、活动项以及每首歌的标题 / 歌手 / 专辑 / 封面 / 时长，
      // 重命名播放列表或歌曲元数据变化时也会刷新独立窗口的桥数据。
      const sig = queueBridgeSignature(list, active?.id ?? active?.queueId);
      if (sig === bridgeQueueSig) return;
      bridgeQueueSig = sig;
      bridgeQueueList = list.map((q) => ({
        id: String(q.id ?? q.queueId ?? ""),
        title: String(q.title || "播放列表"),
        count: Number(q.songCount ?? q.songs?.length ?? 0) || 0,
        active: String(q.id ?? q.queueId ?? "") === String(active?.id ?? ""),
      }));
      // 窗口的播放快照只带 cover / 标题等基础字段；把各播放队列里已知的专辑与时长
      // 也放进 storage 桥，悬停详情才能在主窗口和独立窗口保持一致。
      const meta = {};
      for (const queue of list) {
        for (const song of queue.songs ?? []) {
          const id = songIdOf(song);
          if (!id) continue;
          meta[id] = { album: songAlbum(song), duration: songDuration(song) };
        }
      }
      bridgeQueueMeta = meta;
    } catch {
      /* ignore */
    }
  }

  let lastWindowQueueSig = "";

  function writeWindowQueueSnapshot() {
    try {
      const q = ctx.playlist.activeQueue?.value;
      if (!q) return;
      const songs = Array.isArray(q.songs) ? q.songs : [];
      const rows = songs.map((song) => ({
        id: songIdOf(song),
        songId: songIdOf(song),
        title: songTitle(song),
        artist: songArtist(song),
        coverUrl: getCoverUrl(song),
        coverFallbackUrl: getCoverFallbackUrl(song),
        album: songAlbum(song),
        duration: songDuration(song),
      }));
      // 签名覆盖标题、封面、专辑、时长，避免只换元数据时独立窗口不刷新。
      const sig = [
        q.id,
        q.title,
        q.currentTrackId,
        rows
          .map((row) =>
            [
              row.id,
              row.title,
              row.artist,
              row.coverUrl,
              row.coverFallbackUrl,
              row.album,
              row.duration,
            ].join("\u0001"),
          )
          .join("\u0002"),
      ].join("\u0003");
      if (sig === lastWindowQueueSig) return;
      lastWindowQueueSig = sig;
      const result = ctx.storage.set(WINDOW_QUEUE_KEY, {
        seq: Date.now(),
        id: String(q.id ?? ""),
        title: String(q.title ?? ""),
        currentTrackId: String(q.currentTrackId ?? ""),
        songs: rows,
      });
      if (result && typeof result.catch === "function") result.catch(() => {});
    } catch {
      /* ignore */
    }
  }

  function writeBridge(force = false) {
    if (disposed || (!settings.detached && !force)) return;
    bridgeSeq += 1;
    refreshBridgeQueue();
    writeWindowQueueSnapshot();
    try {
      const result = ctx.storage.set(BRIDGE_KEY, {
        seq: bridgeSeq,
        updatedAt: Date.now(),
        playMode: String(ctx.player.playMode?.value || "list"),
        prefs: snapshotSettings(),
        queueList: bridgeQueueList,
        queueMeta: bridgeQueueMeta,
      });
      if (result && typeof result.catch === "function") result.catch(() => {});
    } catch {
      /* ignore */
    }
  }

  function handleWindowMessage(data) {
    if (!data || data.from !== "window") return;
    if (data.type === "ready" || data.type === "request-prefs") {
      writeBridge();
      return;
    }
    if (data.type === "dock") {
      settings.detached = false;
      // 停靠握手：主窗口已恢复侧栏，这里强制写一份最终桥快照（prefs.detached = false）
      // 作为确认；独立窗口收到后才隐藏自己。
      writeBridge(true);
      return;
    }
    if (data.type === "prefs" && data.prefs && typeof data.prefs === "object") {
      const merged = normalizePrefs({ ...snapshotSettings(), ...data.prefs });
      const keys = [
        "width",
        "rotateCover",
        "collapsed",
        "queueCover",
        "lyricsVisible",
        "lyricJumpMode",
        "lyricsTranslation",
        "lyricsRomanization",
        "lyricsFontSize",
        "lyricsLineHeight",
        "lyricsFontFamily",
        "lyricsFontWeight",
        "lyricsTextAlign",
        "lyricOffsets",
        "lyricsPanelBlur",
        "coverBackdropBlur",
        "panelView",
        "themeAccent",
        "themeAccentColor",
        "themeBackgroundOpacity",
        "floatAlwaysOnTop",
        "floatOpacity",
        "floatRadius",
        "floatMini",
        "floatCollapsed",
      ];
      for (const key of keys) {
        if (settings[key] !== merged[key]) settings[key] = merged[key];
      }
      return;
    }
    if (data.type === "bounds") {
      const bounds = sanitizeFloatBounds(data.bounds);
      if (!bounds) return;
      settings.floatBounds = bounds;
      if (typeof data.edge === "string") settings.floatEdge = normalizeFloatEdge(data.edge);
      scheduleSave();
      return;
    }
    if (data.type !== "command") return;
    try {
      if (data.name === "playTrack" && typeof data.songId === "string" && data.songId) {
        const result = ctx.player.playTrack?.(data.songId, { ...(data.options || {}), autoPlay: true });
        if (result && typeof result.catch === "function") {
          result.catch((error) => console.warn("[echo-right-sidebar] 独立窗口切歌失败", error));
        }
      } else if (data.name === "setPlayMode" && typeof data.value === "string") {
        const result = ctx.player.setPlayMode?.(data.value);
        if (result && typeof result.catch === "function") {
          result.catch((error) => console.warn("[echo-right-sidebar] 独立窗口切换播放模式失败", error));
        }
      } else if (data.name === "queuePlayNext" && data.songId) {
        let songs = [];
        try {
          songs = Array.isArray(ctx.playlist.getQueueSongs?.(data.queueId)) ? ctx.playlist.getQueueSongs(data.queueId) : [];
        } catch {
          songs = [];
        }
        const song = songs.find((item) => rowMatchesId(item, String(data.songId)));
        if (song) {
          const result = ctx.playlist.playNext?.(song);
          if (result && typeof result.catch === "function") {
            result.catch((error) => console.warn("[echo-right-sidebar] 独立窗口下一首播放失败", error));
          }
        }
      } else if (data.name === "queueRemove" && data.songId) {
        const result = ctx.playlist.remove?.(String(data.songId), data.queueId ? String(data.queueId) : undefined);
        if (result && typeof result.catch === "function") {
          result.catch((error) => console.warn("[echo-right-sidebar] 独立窗口移出队列失败", error));
        }
      } else if (data.name === "queueSetActive" && data.queueId) {
        const targetId = String(data.queueId);
        void (async () => {
          try {
            await ctx.playlist.store?.ensurePlaybackQueueSongsLoaded?.(targetId);
          } catch (error) {
            console.warn("[echo-right-sidebar] 独立窗口加载播放列表失败", error);
          }
          try {
            const result = ctx.playlist.setActiveQueue?.(targetId);
            if (result && typeof result.catch === "function") {
              result.catch((error) => console.warn("[echo-right-sidebar] 独立窗口切换播放列表失败", error));
            }
          } catch (error) {
            console.warn("[echo-right-sidebar] 独立窗口切换播放列表失败", error);
          }
        })();
      } else if (data.name === "open-lyrics") {
        openLyricsPage();
      }
    } catch (error) {
      console.warn("[echo-right-sidebar] 独立窗口命令失败", error);
    }
  }

  async function drainWindowMailbox() {
    if (disposed || mailboxBusy || !settings.detached) return;
    mailboxBusy = true;
    try {
      const mailbox = await ctx.storage.get(WINDOW_MAILBOX_KEY);
      const items = mailbox && Array.isArray(mailbox.items) ? mailbox.items : [];
      const fresh = items
        .filter((item) => item && Number.isFinite(Number(item.id)) && Number(item.id) > lastMailboxId)
        .sort((a, b) => Number(a.id) - Number(b.id));
      for (const item of fresh) {
        lastMailboxId = Math.max(lastMailboxId, Number(item.id));
        try {
          handleWindowMessage(item);
        } catch (error) {
          console.warn("[echo-right-sidebar] 处理独立窗口消息失败", error);
        }
      }
    } catch {
      /* ignore */
    }
    mailboxBusy = false;
  }

  // 主窗口被遮挡或最小化时浏览器会暂停/节流后台定时器；恢复可见或重新获得焦点时
  // 立即处理一次消息邮箱，避免独立窗口的停靠等请求被拖延。
  const onMainWindowActive = () => {
    if (disposed || !settings.detached) return;
    try {
      if (document.visibilityState === "hidden") return;
    } catch {
      /* ignore */
    }
    void drainWindowMailbox();
  };
  try {
    document.addEventListener("visibilitychange", onMainWindowActive);
    window.addEventListener("focus", onMainWindowActive);
  } catch {
    /* ignore */
  }

  /* ------------------------------------------------------------------ */
  /* 独立窗口：EchoMusic 公开的 ctx.windows API                           */
  /* ------------------------------------------------------------------ */

  let syncingWindow = false;
  let syncAgain = false;
  let lastShownAt = 0;
  let quitting = false;

  const onBeforeUnload = () => {
    quitting = true;
  };
  window.addEventListener("beforeunload", onBeforeUnload);

  function defaultFloatBounds() {
    const width = FLOAT_DEFAULT_WIDTH;
    const availWidth = Number(window.screen?.availWidth) || window.innerWidth || 1280;
    const availHeight = Number(window.screen?.availHeight) || window.innerHeight || 820;
    const availLeft = Number.isFinite(Number(window.screen?.availLeft)) ? Number(window.screen.availLeft) : 0;
    const availTop = Number.isFinite(Number(window.screen?.availTop)) ? Number(window.screen.availTop) : 0;
    const height = Math.min(FLOAT_DEFAULT_HEIGHT, Math.max(420, availHeight - 80));
    const outerWidth = Number(window.outerWidth) || window.innerWidth || 1280;
    const screenX = Number(window.screenX) || 0;
    const screenY = Number(window.screenY) || 0;
    const left = screenX + outerWidth - width - 24;
    return sanitizeFloatBounds({
      x: clamp(left, availLeft + 8, Math.max(availLeft + 8, availLeft + availWidth - width - 8)),
      y: clamp(screenY + 64, availTop + 8, Math.max(availTop + 8, availTop + availHeight - height - 8)),
      width,
      height,
    });
  }

  const rawFloatBounds = (value) => {
    if (!value || typeof value !== "object") return null;
    const x = Number(value.x);
    const y = Number(value.y);
    const width = Number(value.width);
    const height = Number(value.height);
    if (![x, y, width, height].every((number) => Number.isFinite(number))) return null;
    return { x: Math.round(x), y: Math.round(y), width: Math.round(width), height: Math.round(height) };
  };

  async function showFloatWindow() {
    if (!ctx.windows || typeof ctx.windows.show !== "function") {
      throw new Error("当前 EchoMusic 版本不支持独立窗口（ctx.windows.show 不存在）");
    }
    const saved = sanitizeFloatBounds(settings.floatBounds) || defaultFloatBounds();
    const edge = normalizeFloatEdge(settings.floatEdge);
    const snappedSide = edge === "left" || edge === "right";
    const collapsed = Boolean(settings.floatCollapsed) && snappedSide;
    const width = collapsed ? FLOAT_COLLAPSED_WIDTH : saved.width;
    const x = collapsed
      ? edge === "left"
        ? saved.x
        : saved.x + saved.width - width
      : saved.x;
    let y = saved.y;
    let height = saved.height;
    if (snappedSide) {
      // 贴边是“满工作区高度的侧边栏”：先用主窗口所在屏幕的工作区高度打开，窗口加载后再按自身所在屏幕校正。
      // x 继续使用已保存的贴边位置，避免把多显示器上的窗口搬回主显示器。
      const mainScreen = window.screen;
      const availTop = Number.isFinite(Number(mainScreen?.availTop)) ? Number(mainScreen.availTop) : 0;
      const availHeight = Number(mainScreen?.availHeight) || 0;
      if (availHeight > 0) {
        y = availTop;
        height = clamp(availHeight, FLOAT_MIN_HEIGHT, FLOAT_MAX_HEIGHT);
      }
    }
    const bounds = { ...saved, x, y, width, height };
    const options = {
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height,
      alwaysOnTop: Boolean(settings.floatAlwaysOnTop),
      allowOutsideWorkArea: false,
    };
    let result = await ctx.windows.show(FLOAT_WINDOW_ID, options);
    if (result && result.ok === false) throw new Error(result.error || "打开独立窗口失败");
    // 实测 Windows 上新建这个透明无边框窗口时，首次 getBounds 会比请求宽度大 8px；
    // 对已存在的窗口再 show 一次走 setBounds，可精确回到保存的尺寸，避免每次重启“长胖”。
    const actual = rawFloatBounds(result && result.bounds);
    if (
      actual &&
      (Math.abs(actual.width - bounds.width) > 1 ||
        Math.abs(actual.height - bounds.height) > 1 ||
        Math.abs(actual.x - bounds.x) > 1 ||
        Math.abs(actual.y - bounds.y) > 1)
    ) {
      const again = await ctx.windows.show(FLOAT_WINDOW_ID, options);
      if (again && again.ok !== false) result = again;
      else result = await ctx.windows.getBounds?.(FLOAT_WINDOW_ID) ?? result;
    }
    lastShownAt = Date.now();
    const settledRaw = rawFloatBounds(result && result.bounds) || actual;
    if (settledRaw) {
      if (snappedSide) {
        // 贴边时真实窗口是满高侧边栏；floatBounds 始终保留未贴边恢复几何（展开宽度 / 未贴边 y 与高度）。
        // 不能把满高写回，否则离开边缘或重启后回不到用户原来的窗口大小。
        settings.floatBounds = { ...saved };
      } else {
        const settled = sanitizeFloatBounds(settledRaw);
        if (settled) settings.floatBounds = settled;
      }
      scheduleSave();
    }
  }

  async function syncDetachedWindow() {
    if (syncingWindow) {
      syncAgain = true;
      return;
    }
    syncingWindow = true;
    try {
      do {
        syncAgain = false;
        if (settings.detached) {
          try {
            await showFloatWindow();
          } catch (error) {
            console.warn("[echo-right-sidebar] 打开独立窗口失败", error);
            ctx.toast?.warning?.("打开独立窗口失败，已恢复停靠");
            settings.detached = false;
          }
        } else {
          try {
            if (ctx.windows && typeof ctx.windows.hide === "function") {
              await ctx.windows.hide(FLOAT_WINDOW_ID);
            }
          } catch (error) {
            console.warn("[echo-right-sidebar] 隐藏独立窗口失败", error);
          }
        }
      } while (syncAgain && !disposed);
    } finally {
      syncingWindow = false;
    }
  }

  const stopDetachedWatch = watch(
    () => settings.detached,
    (value) => {
      if (value) {
        startMailboxTimer();
        startWindowWatch();
        writeBridge();
      } else {
        stopMailboxTimer();
        stopWindowWatch();
      }
      void syncDetachedWindow();
    },
  );

  const stopTopWatch = watch(
    () => settings.floatAlwaysOnTop,
    (value) => {
      if (!settings.detached || !ctx.windows || typeof ctx.windows.show !== "function") return;
      try {
        const result = ctx.windows.show(FLOAT_WINDOW_ID, { alwaysOnTop: Boolean(value) });
        if (result && typeof result.catch === "function") {
          result.catch((error) => console.warn("[echo-right-sidebar] 更新窗口置顶失败", error));
        }
      } catch (error) {
        console.warn("[echo-right-sidebar] 更新窗口置顶失败", error);
      }
    },
  );

  /* ------------------------------------------------------------------ */
  /* 全部设置统一保存 + 同步给独立窗口                                     */
  /* ------------------------------------------------------------------ */

  const stopSettingsWatch = watch(
    settings,
    () => {
      scheduleSave();
    },
    { deep: true },
  );

  const stopPlayerWatch = watch(
    () => ctx.player.playMode?.value,
    () => writeBridge(),
  );

  const stopQueueBridgeWatch = watch(
    // 停靠状态没有独立窗口，不收集队列依赖：避免每次队列变动都深度遍历整份歌单。
    () => (settings.detached ? [ctx.playlist?.activeQueue?.value, ctx.playlist?.queues?.value] : null),
    () => writeBridge(),
    { deep: true },
  );

  /* ------------------------------------------------------------------ */
  /* 共享侧栏 UI（主窗口侧栏与独立窗口共用）                               */
  /* ------------------------------------------------------------------ */

  const ui = createSidebarUI({
    ctx,
    settings,
    vue: ctx.vue,
    openLyricsPage,
    windowMode: false,
  });

  /* ------------------------------------------------------------------ */
  /* 设置面板                                                            */
  /* ------------------------------------------------------------------ */

  const SettingsPanel = defineComponent({
    name: "EchoRightSidebarSettings",
    setup() {
      const searchQuery = ref("");
      const collapsedGroups = reactive({
        layout: false,
        display: false,
        lyrics: false,
        window: false,
      });

      const setWidth = (value) => {
        settings.width = clampWidth(value);
      };
      const rangePercent = computed(() =>
        clamp((settings.width - WIDTH_MIN) / (WIDTH_MAX - WIDTH_MIN), 0, 1) * 100,
      );
      const setNumber = (key, value, min, max) => {
        const number = Number(value);
        if (!Number.isFinite(number)) return;
        settings[key] = clamp(Math.round(number * 100) / 100, min, max);
      };
      const resetUndo = ref(null);
      const resetNotice = ref(false);
      const cloneSettings = (source) => ({
        ...source,
        floatBounds: source.floatBounds ? { ...source.floatBounds } : null,
        lyricOffsets: { ...(source.lyricOffsets || {}) },
      });
      const resetDefaults = () => {
        resetUndo.value = {
          settings: cloneSettings(settings),
          searchQuery: searchQuery.value,
        };
        // 保留独立窗口的分离状态、位置和贴边，避免“恢复默认设置”把窗口直接关掉。
        const detached = settings.detached;
        const floatBounds = settings.floatBounds ? { ...settings.floatBounds } : null;
        const floatEdge = settings.floatEdge;
        const floatCollapsed = Boolean(settings.floatCollapsed);
        const defaults = normalizePrefs(null);
        defaults.detached = detached;
        defaults.floatBounds = floatBounds;
        defaults.floatEdge = floatEdge;
        defaults.floatCollapsed = floatCollapsed;
        Object.assign(settings, defaults);
        searchQuery.value = "";
        resetNotice.value = true;
      };
      const undoReset = () => {
        const previous = resetUndo.value;
        if (!previous) return;
        Object.assign(settings, normalizePrefs(previous.settings));
        searchQuery.value = previous.searchQuery || "";
        resetUndo.value = null;
        resetNotice.value = false;
      };

      const toggleRow = (label, description, key) => ({
        text: `${label} ${description} ${key}`,
        node: h("div", { class: "ers-setting-row", "data-ers-setting-row": key }, [
          h("div", { class: "ers-setting-copy" }, [
            h("span", { class: "ers-setting-title" }, label),
            h("span", { class: "ers-setting-desc" }, description),
          ]),
          h(
            "button",
            {
              type: "button",
              class: classNames("ers-switch", settings[key] && "is-checked"),
              role: "switch",
              "aria-checked": settings[key] ? "true" : "false",
              "aria-label": label,
              "data-ers-setting": key,
              onClick: () => {
                settings[key] = !settings[key];
              },
            },
            [h("span", { class: "ers-switch-thumb", "aria-hidden": "true" })],
          ),
        ]),
      });

      const rangeRow = (label, description, key, min, max, step, format) => {
        const number = Number(settings[key]);
        const percent = max > min ? clamp((number - min) / (max - min), 0, 1) * 100 : 0;
        return {
          text: `${label} ${description} ${key}`,
          node: h("div", { class: "ers-setting-block", "data-ers-setting-row": key }, [
            h("div", { class: "ers-setting-copy" }, [
              h("div", { class: "ers-setting-title-row" }, [
                h("span", { class: "ers-setting-title" }, label),
                h("span", { class: "ers-setting-value" }, format ? format(number) : String(number)),
              ]),
              h("span", { class: "ers-setting-desc" }, description),
            ]),
            h("div", { class: "ers-setting-range" }, [
              h("span", { class: "ers-range-bound" }, String(min)),
              h("input", {
                class: "ers-range",
                type: "range",
                min,
                max,
                step,
                value: number,
                style: { "--ers-range-pct": `${percent.toFixed(2)}%` },
                "aria-label": label,
                "data-ers-setting": key,
                onInput: (event) => setNumber(key, event.target.value, min, max),
                onChange: (event) => setNumber(key, event.target.value, min, max),
              }),
              h("span", { class: "ers-range-bound" }, String(max)),
            ]),
          ]),
        };
      };

      const jumpOption = (value, label) => {
        const active = settings.lyricJumpMode === value;
        return h(
          "button",
          {
            type: "button",
            class: classNames("ers-preset", active && "is-active"),
            "aria-pressed": active ? "true" : "false",
            "data-ers-setting": "lyricJumpMode",
            "data-value": value,
            onClick: () => {
              settings.lyricJumpMode = value;
            },
          },
          [h("span", { class: "ers-preset-label" }, label)],
        );
      };

      const presetChoice = ({ label, description, key, options, current, onPick }) => ({
        text: `${label} ${description} ${key}`,
        node: h("div", { class: "ers-setting-block", "data-ers-setting-row": key }, [
          h("div", { class: "ers-setting-copy" }, [
            h("span", { class: "ers-setting-title" }, label),
            h("span", { class: "ers-setting-desc" }, description),
          ]),
          h(
            "div",
            { class: "ers-presets", role: "group", "aria-label": label },
            options.map((option) =>
              h(
                "button",
                {
                  key: `${key}-${String(option.value)}`,
                  type: "button",
                  class: classNames("ers-preset", current === option.value && "is-active"),
                  "aria-pressed": current === option.value ? "true" : "false",
                  "data-ers-setting": key,
                  "data-value": String(option.value),
                  onClick: () => onPick(option.value),
                },
                [h("span", { class: "ers-preset-label" }, option.label)],
              ),
            ),
          ),
        ]),
      });

      const accentOption = (preset) => {
        const active = settings.themeAccent === preset.id;
        const swatch = preset.id === "custom" ? settings.themeAccentColor : preset.color;
        return h(
          "button",
          {
            key: `accent-${preset.id}`,
            type: "button",
            class: classNames("ers-preset", "ers-accent-preset", active && "is-active"),
            "aria-pressed": active ? "true" : "false",
            "data-ers-setting": "themeAccent",
            "data-value": preset.id,
            onClick: () => {
              settings.themeAccent = preset.id;
            },
          },
          [
            swatch
              ? h("span", { class: "ers-accent-dot", style: { background: swatch }, "aria-hidden": "true" })
              : renderAccentHostDot(),
            h("span", { class: "ers-preset-label" }, preset.label),
          ],
        );
      };

      const renderAccentHostDot = () =>
        h("span", { class: "ers-accent-dot ers-accent-dot-host", "aria-hidden": "true" });

      const buildGroups = () => {
        const layoutItems = [];

        layoutItems.push({
          text: "侧栏宽度 宽度 width 拖动滑块 260 440 实时生效",
          node: h("div", { class: "ers-setting-block", "data-ers-setting-row": "width" }, [
            h("div", { class: "ers-setting-copy" }, [
              h("div", { class: "ers-setting-title-row" }, [
                h("span", { class: "ers-setting-title" }, "侧栏宽度"),
                h("span", { class: "ers-setting-value" }, `${settings.width}px`),
              ]),
              h(
                "span",
                { class: "ers-setting-desc" },
                `拖动滑块调整右侧播放栏宽度（${WIDTH_MIN}–${WIDTH_MAX}px），修改后立即生效`,
              ),
            ]),
            h("div", { class: "ers-setting-range" }, [
              h("span", { class: "ers-range-bound" }, String(WIDTH_MIN)),
              h("input", {
                class: "ers-range",
                type: "range",
                min: WIDTH_MIN,
                max: WIDTH_MAX,
                step: 2,
                value: settings.width,
                style: { "--ers-range-pct": `${rangePercent.value.toFixed(2)}%` },
                "aria-label": "侧栏宽度",
                "data-ers-setting": "width",
                onInput: (event) => setWidth(event.target.value),
                onChange: (event) => setWidth(event.target.value),
              }),
              h("span", { class: "ers-range-bound" }, String(WIDTH_MAX)),
            ]),
            h(
              "div",
              { class: "ers-presets", role: "group", "aria-label": "栏宽快捷档位" },
              WIDTH_PRESETS.map((preset) => {
                const active = settings.width === preset.value;
                return h(
                  "button",
                  {
                    key: `preset-${preset.value}`,
                    type: "button",
                    class: classNames("ers-preset", active && "is-active"),
                    "aria-pressed": active ? "true" : "false",
                    "data-ers-preset": String(preset.value),
                    onClick: () => setWidth(preset.value),
                  },
                  [
                    h("span", { class: "ers-preset-label" }, preset.label),
                    h("span", { class: "ers-preset-px" }, `${preset.value}px`),
                  ],
                );
              }),
            ),
          ]),
        });

        const displayItems = [
          toggleRow("显示歌词", "关闭后隐藏三行歌词条、折叠窄条竖排歌词和下方歌词面板", "lyricsVisible"),
          toggleRow("播放列表显示专辑封面", "关闭后队列行退化为序号 + 文字，更加紧凑", "queueCover"),
          toggleRow("播放时旋转封面", "封面像唱片一样缓慢旋转，暂停时停在当前角度", "rotateCover"),
          toggleRow(
            "折叠为窄条",
            "收起后在右侧保留一条 46px 窄边（带竖排当前歌词），展开时恢复上面设置的宽度",
            "collapsed",
          ),
          {
            text: "主题 强调色 主题色 accent 自定义颜色 背景透明度 themeAccent themeBackgroundOpacity",
            node: h("div", { class: "ers-setting-block", "data-ers-setting-row": "themeAccent" }, [
              h("div", { class: "ers-setting-copy" }, [
                h("span", { class: "ers-setting-title" }, "强调色"),
                h(
                  "span",
                  { class: "ers-setting-desc" },
                  "默认跟随 EchoMusic 的深浅色与主题色；也可以选预设颜色或自定义强调色",
                ),
              ]),
              h(
                "div",
                { class: "ers-presets ers-presets-wrap", role: "group", "aria-label": "强调色预设" },
                THEME_ACCENT_PRESETS.map((preset) => accentOption(preset)),
              ),
              h("div", { class: "ers-color-row" }, [
                h("span", { class: "ers-color-label" }, "自定义颜色"),
                h("input", {
                  class: "ers-color-input",
                  type: "color",
                  value: /^#[0-9a-f]{6}$/i.test(settings.themeAccentColor) ? settings.themeAccentColor : "#e9997c",
                  "aria-label": "自定义强调色",
                  "data-ers-setting": "themeAccentColor",
                  onInput: (event) => {
                    settings.themeAccentColor = event.target.value;
                    settings.themeAccent = "custom";
                  },
                }),
                h("span", { class: "ers-color-value" }, String(settings.themeAccentColor).toUpperCase()),
              ]),
            ]),
          },
          rangeRow(
            "背景透明度",
            "降低后侧栏与背景封面会透出一点后方界面，40%–100%",
            "themeBackgroundOpacity",
            40,
            100,
            1,
            (value) => `${value}%`,
          ),
        ];

        const lyricsItems = [
          toggleRow("显示歌词翻译", "在有 translated 数据时，当前句下方和完整歌词面板里显示翻译", "lyricsTranslation"),
          toggleRow("显示歌词罗马音", "在有 romanized 数据时，显示罗马音 / 拼音标注", "lyricsRomanization"),
          rangeRow(
            "歌词字号",
            "调整歌词文字大小，11–20px，默认 13px；三行小歌词与歌词面板共用",
            "lyricsFontSize",
            11,
            20,
            1,
            (value) => `${value}px`,
          ),
          rangeRow(
            "歌词行高",
            "歌词文字的行高倍数，1.2–2.4，默认 2；过大会占用更多高度并更早隐藏歌词",
            "lyricsLineHeight",
            1.2,
            2.4,
            0.05,
            (value) => value.toFixed(2),
          ),
          {
            text: "歌词字体 字体选择 跟随主题 无衬线 衬线 楷体 等宽 lyricsFontFamily",
            node: h("div", { class: "ers-setting-block", "data-ers-setting-row": "lyricsFontFamily" }, [
              h("div", { class: "ers-setting-copy" }, [
                h("span", { class: "ers-setting-title" }, "歌词字体"),
                h(
                  "span",
                  { class: "ers-setting-desc" },
                  "选择歌词字体：跟随主题，或指定无衬线、衬线、楷体、等宽；三行小歌词与完整歌词面板共用",
                ),
              ]),
              h("div", { class: "ers-select-wrap" }, [
                h(
                  "select",
                  {
                    class: "ers-select",
                    "aria-label": "歌词字体",
                    "data-ers-setting": "lyricsFontFamily",
                    value: settings.lyricsFontFamily,
                    onChange: (event) => {
                      settings.lyricsFontFamily = event.target.value;
                    },
                  },
                  LYRICS_FONT_OPTIONS.map((option) =>
                    h(
                      "option",
                      {
                        key: option.id,
                        value: option.id,
                        selected: settings.lyricsFontFamily === option.id,
                      },
                      option.label,
                    ),
                  ),
                ),
              ]),
            ]),
          },
          presetChoice({
            label: "歌词字重",
            description: "调整歌词文字粗细：常规或加粗；当前句与其它歌词保持一致字重",
            key: "lyricsFontWeight",
            options: LYRICS_FONT_WEIGHT_OPTIONS,
            current: settings.lyricsFontWeight,
            onPick: (value) => {
              settings.lyricsFontWeight = value;
            },
          }),
          presetChoice({
            label: "歌词对齐",
            description: "歌词在面板和三行小歌词中的对齐方式：居中、左对齐或右对齐",
            key: "lyricsTextAlign",
            options: LYRICS_TEXT_ALIGN_OPTIONS,
            current: settings.lyricsTextAlign,
            onPick: (value) => {
              settings.lyricsTextAlign = value;
            },
          }),
          {
            text: "歌词偏移校准 每首歌独立 按歌曲记忆 默认隐藏 悬停显示 lyricOffsets -0.5s -0.1s 归零 +0.1s +0.5s",
            node: h("div", { class: "ers-setting-block", "data-ers-setting-row": "lyricOffsets" }, [
              h("div", { class: "ers-setting-copy" }, [
                h("span", { class: "ers-setting-title" }, "每首歌歌词偏移校准"),
                h(
                  "span",
                  { class: "ers-setting-desc" },
                  "在完整歌词面板顶部按歌曲微调歌词偏移（±0.5s / ±0.1s / 归零），正值让歌词延后、负值让歌词提前；工具条默认隐藏，光标移到该区域或键盘聚焦时显示；换歌自动恢复各自偏移，并同时作用于当前高亮和点击跳转",
                ),
              ]),
            ]),
          },
          rangeRow(
            "歌词面板毛玻璃",
            "完整歌词面板的 backdrop blur 强度，0–24px；面板背景始终透明",
            "lyricsPanelBlur",
            0,
            24,
            1,
            (value) => `${value}px`,
          ),
          toggleRow("显示背景封面模糊", "关闭后去掉正在播放大封面形成的模糊氛围背景，保留主题色底色", "coverBackdropBlur"),
          {
            text: "歌词跳转方式 完整歌词面板 单击 双击 lyricJumpMode",
            node: h("div", { class: "ers-setting-block", "data-ers-setting-row": "lyricJumpMode" }, [
              h("div", { class: "ers-setting-copy" }, [
                h("span", { class: "ers-setting-title" }, "歌词跳转方式"),
                h(
                  "span",
                  { class: "ers-setting-desc" },
                  "完整歌词面板中单击或双击歌词行会跳到该句对应的播放位置；三行小歌词和封面一样，点击只展开 / 收起下方歌词面板，不跳句",
                ),
              ]),
              h(
                "div",
                { class: "ers-presets", role: "group", "aria-label": "歌词跳转方式" },
                [jumpOption("single", "单击跳转"), jumpOption("double", "双击跳转")],
              ),
            ]),
          },
        ];

        const windowItems = [
          toggleRow(
            "分离为独立窗口",
            "主界面回收侧栏宽度；窗口可拖动（标题 / 空白区域均可）、左右贴边后成为满工作区高度的侧边栏并可收为窄条、可缩放并可停靠回右侧",
            "detached",
          ),
          toggleRow("独立窗口置顶", "让独立窗口始终显示在其它窗口上方（只影响独立窗口，不影响主窗口）", "floatAlwaysOnTop"),
          rangeRow(
            "窗口透明度",
            "控制独立窗口面板背景的透明程度，40%–100%，默认 100%",
            "floatOpacity",
            40,
            100,
            1,
            (value) => `${value}%`,
          ),
          rangeRow(
            "窗口圆角",
            "独立窗口面板四角圆角，0–24px，默认 18px",
            "floatRadius",
            0,
            24,
            1,
            (value) => `${value}px`,
          ),
          toggleRow(
            "迷你模式",
            "独立窗口只显示正在播放信息（封面、歌名、进度与播放控制），隐藏队列和快捷操作",
            "floatMini",
          ),
        ];

        return [
          { id: "layout", title: "布局", items: layoutItems },
          { id: "display", title: "显示", items: displayItems },
          { id: "lyrics", title: "歌词", items: lyricsItems },
          { id: "window", title: "窗口", items: windowItems },
        ];
      };

      return () => {
        const query = searchQuery.value.trim().toLowerCase();
        const groups = buildGroups()
          .map((group) => ({
            ...group,
            items: query
              ? group.items.filter((item) => String(item.text || "").toLowerCase().includes(query))
              : group.items,
          }))
          .filter((group) => group.items.length > 0);

        return h("div", { class: "ers-settings" }, [
          h("div", { class: "ers-settings-search" }, [
            h("input", {
              class: "ers-settings-search-input",
              type: "search",
              placeholder: "搜索设置（如：歌词、翻译、窗口、音量）",
              value: searchQuery.value,
              "aria-label": "搜索插件设置",
              autocomplete: "off",
              spellcheck: "false",
              onInput: (event) => {
                searchQuery.value = event.target.value;
              },
              onKeydown: (event) => event.stopPropagation(),
              onKeyup: (event) => event.stopPropagation(),
            }),
            query
              ? h(
                  "button",
                  {
                    type: "button",
                    class: "ers-settings-search-clear",
                    "aria-label": "清空设置搜索",
                    title: "清空搜索",
                    onClick: () => {
                      searchQuery.value = "";
                    },
                  },
                  "清空",
                )
              : null,
          ]),
          ...groups.map((group) => {
            const collapsed = !query && Boolean(collapsedGroups[group.id]);
            return h(
              "section",
              {
                key: group.id,
                class: classNames("ers-settings-group", collapsed && "is-collapsed"),
                "data-ers-group": group.id,
              },
              [
                h(
                  "button",
                  {
                    type: "button",
                    class: "ers-settings-group-head",
                    "aria-expanded": collapsed ? "false" : "true",
                    "aria-controls": `ers-settings-group-${group.id}`,
                    onClick: () => {
                      collapsedGroups[group.id] = !collapsedGroups[group.id];
                    },
                  },
                  [
                    h("span", { class: "ers-settings-group-chevron", "aria-hidden": "true" }, "▾"),
                    h("span", { class: "ers-settings-group-title" }, group.title),
                    h("span", { class: "ers-settings-group-count" }, String(group.items.length)),
                  ],
                ),
                h(
                  "div",
                  {
                    class: classNames("ers-settings-group-collapse", collapsed && "is-collapsed"),
                    "aria-hidden": collapsed ? "true" : undefined,
                    inert: collapsed,
                  },
                  [
                    h(
                      "div",
                      { class: "ers-settings-group-body", id: `ers-settings-group-${group.id}` },
                      group.items.map((item) => item.node),
                    ),
                  ],
                ),
              ],
            );
          }),
          groups.length === 0
            ? h("div", { class: "ers-settings-empty" }, `没有找到“${searchQuery.value.trim()}”相关设置`)
            : null,
          h("div", { class: "ers-setting-footer" }, [
            h(
              "button",
              {
                type: "button",
                class: "ers-reset-btn",
                title:
                  "恢复外观与播放默认设置（288px、旋转开启、不折叠、显示歌词与封面、单击跳转、歌词面板默认透明；保留独立窗口状态与位置）",
                onClick: resetDefaults,
              },
              "恢复默认设置",
            ),
            resetNotice.value
              ? h("div", { class: "ers-reset-notice", role: "status" }, [
                  h("span", { class: "ers-reset-notice-text" }, "已恢复默认设置"),
                  h("span", { class: "ers-reset-notice-sep", "aria-hidden": "true" }, "·"),
                  h(
                    "button",
                    {
                      type: "button",
                      class: "ers-reset-undo",
                      onClick: undoReset,
                    },
                    "撤销",
                  ),
                ])
              : null,
          ]),
          h(
            "p",
            { class: "ers-setting-hint" },
            "外观会自动跟随 EchoMusic 的深浅色主题与主题色，所有设置会自动保存，无需重启。",
          ),
        ]);
      };
    },
  });

  const settingsRegistration = ctx.ui.settings.define({
    id: "echo-right-sidebar",
    title: "右侧播放栏",
      description: "调整侧栏宽度、显示元素、歌词交互与独立窗口",
    component: SettingsPanel,
  });

  /* ------------------------------------------------------------------ */
  /* 挂载到主布局右侧                                                    */
  /* ------------------------------------------------------------------ */

  let disposeLayoutCleanup = null;
  const stopObserve = ctx.dom.observe(".main-layout", (layout) => {
    const applyWidth = () => {
      const width = settings.detached ? 0 : settings.collapsed ? COLLAPSED_WIDTH : settings.width;
      layout.style.setProperty("--echo-right-sidebar-width", `${width}px`);
    };
    applyWidth();
    const stopWidthWatch = watch(() => [settings.width, settings.collapsed, settings.detached], applyWidth);
    const disposeMount = ctx.ui.mount(layout, ui.RightSidebar, {
      id: "right-sidebar",
      position: "append",
    });

    const cleanup = () => {
      stopWidthWatch?.();
      try {
        if (typeof disposeMount === "function") disposeMount();
      } catch (error) {
        console.warn("[echo-right-sidebar] 卸载侧栏失败", error);
      }
      layout.style.removeProperty("--echo-right-sidebar-width");
    };
    disposeLayoutCleanup = cleanup;
    return () => {
      if (disposeLayoutCleanup === cleanup) disposeLayoutCleanup = null;
      cleanup();
    };
  });

  /* ------------------------------------------------------------------ */
  /* 清理                                                                */
  /* ------------------------------------------------------------------ */

  const safeDispose = (fn) => {
    try {
      if (typeof fn === "function") fn();
      else if (fn && typeof fn.dispose === "function") fn.dispose();
      else if (fn && typeof fn.unregister === "function") fn.unregister();
    } catch {
      /* ignore */
    }
  };

  ctx.dispose(() => {
    disposed = true;
    if (saveTimer) clearTimeout(saveTimer);
    stopWindowWatch();
    stopMailboxTimer();
    window.removeEventListener("beforeunload", onBeforeUnload);
    try {
      document.removeEventListener("visibilitychange", onMainWindowActive);
      window.removeEventListener("focus", onMainWindowActive);
    } catch {
      /* ignore */
    }
    safeDispose(stopDetachedWatch);
    safeDispose(stopTopWatch);
    safeDispose(stopSettingsWatch);
    safeDispose(stopPlayerWatch);
    safeDispose(stopQueueBridgeWatch);
    safeDispose(stopObserve);
    if (disposeLayoutCleanup) {
      const cleanup = disposeLayoutCleanup;
      disposeLayoutCleanup = null;
      try {
        cleanup();
      } catch {
        /* ignore */
      }
    }
    safeDispose(settingsRegistration);
    try {
      ui.dispose();
    } catch {
      /* ignore */
    }
    try {
      if (ctx.windows && typeof ctx.windows.close === "function") {
        const result = ctx.windows.close(FLOAT_WINDOW_ID);
        if (result && typeof result.catch === "function") result.catch(() => {});
      }
    } catch {
      /* ignore */
    }
  });
}
