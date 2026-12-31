/**
 * 右侧播放栏（EchoMusic 插件）—— 独立窗口入口
 *
 * 通过 manifest 的 contributes.windows 声明，由 ctx.windows.show("right-sidebar-window") 打开。
 * 窗口内没有主窗口的 ctx.player / ctx.playlist / ctx.lyrics，因此用宿主公开的
 * window.electron.miniPlayer / nowPlaying 快照搭一个只读适配器，动作通过
 * nowPlaying 命令与 ctx.storage 消息桥转给主窗口插件。
 */

import {
  STORAGE_KEY,
  BRIDGE_KEY,
  WINDOW_MAILBOX_KEY,
  WINDOW_QUEUE_KEY,
  normalizePrefs,
  normalizeFloatEdge,
  sanitizeFloatBounds,
  FLOAT_COLLAPSED_WIDTH,
  FLOAT_MIN_WIDTH,
  FLOAT_DEFAULT_WIDTH,
  FLOAT_DEFAULT_HEIGHT,
  clamp,
  songIdOf,
  createSidebarUI,
  roundTo4,
  hasHorizontalEdge,
  snappedFloatTarget,
  floatRestoreWidth,
  snapWidthForSettings,
  persistFloatBounds,
  planFloatSettle,
  applyFloatSettleActual,
  floatNeedsSnapLayout,
  floatNeedsWorkAreaFit,
  canRunWindowWorkAreaFit,
  clampFloatWindowToArea,
  computeFloatSnap,
  FLOAT_MIN_HEIGHT,
  FLOAT_MAX_WIDTH,
  lyricLinesSignature,
} from "./sidebar-ui.js";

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
