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
  clamp,
  songIdOf,
  createSidebarUI,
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
      const lineCount = Array.isArray(snap.lyric.lines) ? snap.lyric.lines.length : 0;
      const sig = [
        snap.lyric.trackId,
        snap.lyric.currentIndex,
        snap.lyric.isLoading,
        snap.lyric.tips,
        lineCount,
        snap.lyric.lines?.[0]?.text || "",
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
    // id 放最后，避免消息自带的字段（如 songId）覆盖掉邮箱消息序号
    outbox.push({ from: "window", ...message, id: nextMailboxId() });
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

  let currentEdge = typeof settings.floatEdge === "string" ? settings.floatEdge : "";
  let lastRemotePrefsJson = JSON.stringify(settings);
  let edgeEnforced = false;

  const applyWindowVisuals = () => {
    const el = document.documentElement;
    const opacity = clamp(Number(settings.floatOpacity) || 100, 40, 100) / 100;
    const radius = clamp(Number(settings.floatRadius) || 0, 0, 24);
    el.style.setProperty("--ers-window-opacity", String(opacity));
    el.style.setProperty("--ers-window-radius", `${radius}px`);
    el.style.setProperty(
      "--ers-window-shadow",
      settings.floatShadow === false
        ? "none"
        : "0 18px 48px rgba(0, 0, 0, 0.45), 0 0 0 1px var(--ers-window-border)",
    );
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
  });
  const renderIcon = ui.renderIcon;

  /* ------------------------------------------------------------------ */
  /* 主题由快照驱动；prefs / playMode 由主窗口广播                          */
  /* ------------------------------------------------------------------ */

  const applyRemotePrefs = (prefs) => {
    if (!prefs || typeof prefs !== "object") return;
    Object.assign(settings, normalizePrefs(prefs));
    lastRemotePrefsJson = JSON.stringify(settings);
    applyWindowVisuals();
    if (typeof settings.floatEdge === "string") currentEdge = settings.floatEdge;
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
  let lastQueueSnapSeq = 0;
  let bridgeBusy = false;

  async function pollBridge() {
    if (stopped || bridgeBusy) return;
    bridgeBusy = true;
    try {
      const bridge = await ctx.storage.get(BRIDGE_KEY);
      const bridgeSeq = Number(bridge?.seq) || 0;
      const bridgeChanged = Boolean(bridge) && bridgeSeq !== lastBridgeSeq;
      if (!stopped && bridge && bridgeChanged) {
        lastBridgeSeq = bridgeSeq;
        if (bridge.prefs) applyRemotePrefs(bridge.prefs);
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

  /* ------------------------------------------------------------------ */
  /* 窗口拖动后的边缘吸附、尺寸变化后的贴边固定、位置持久化                 */
  /* ------------------------------------------------------------------ */

  const SNAP_THRESHOLD = 26;
  let lastObserved = null;
  let lastCommitted = null;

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

  const clampToArea = (bounds, area) => ({
    x: clamp(bounds.x, area.left, Math.max(area.left, area.left + area.width - bounds.width)),
    y: clamp(bounds.y, area.top, Math.max(area.top, area.top + area.height - bounds.height)),
    width: bounds.width,
    height: bounds.height,
  });

  const splitEdge = (edge) => String(edge || "").split(/[+,\s]+/).filter(Boolean);

  const anchorToEdge = (bounds, edge) => {
    const area = getScreenArea();
    const parts = splitEdge(edge);
    let x = bounds.x;
    let y = bounds.y;
    if (parts.includes("left")) x = area.left;
    if (parts.includes("right")) x = area.left + area.width - bounds.width;
    if (parts.includes("top")) y = area.top;
    if (parts.includes("bottom")) y = area.top + area.height - bounds.height;
    return { x, y };
  };

  const computeSnap = (bounds, area) => {
    const parts = [];
    let x = bounds.x;
    let y = bounds.y;
    const dLeft = bounds.x - area.left;
    const dRight = area.left + area.width - (bounds.x + bounds.width);
    const dTop = bounds.y - area.top;
    const dBottom = area.top + area.height - (bounds.y + bounds.height);
    if (dLeft <= SNAP_THRESHOLD && dLeft <= dRight) {
      parts.push("left");
      x = area.left;
    } else if (dRight <= SNAP_THRESHOLD) {
      parts.push("right");
      x = area.left + area.width - bounds.width;
    }
    if (dTop <= SNAP_THRESHOLD && dTop <= dBottom) {
      parts.push("top");
      y = area.top;
    } else if (dBottom <= SNAP_THRESHOLD) {
      parts.push("bottom");
      y = area.top + area.height - bounds.height;
    }
    return { x, y, edge: parts.join("+") };
  };

  const broadcastBounds = (bounds, edge) => {
    postToMain({
      type: "bounds",
      bounds: { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height },
      edge,
    });
  };

  async function enforceSavedEdge() {
    if (stopped) return;
    try {
      if (!currentEdge || !ctx.window?.getBounds) return;
      const bounds = await ctx.window.getBounds();
      if (!bounds) return;
      const anchored = anchorToEdge(bounds, currentEdge);
      const area = getScreenArea();
      const next = clampToArea({ ...bounds, x: anchored.x, y: anchored.y }, area);
      if (next.x !== bounds.x || next.y !== bounds.y) {
        await ctx.window.move({ x: next.x, y: next.y });
      }
      lastObserved = { ...bounds, x: next.x, y: next.y };
      lastCommitted = { ...bounds, x: next.x, y: next.y };
    } catch {
      /* ignore */
    }
  }

  const snapHint = ref("");
  let snapHintTimer = 0;

  const showSnapHint = (edge) => {
    if (!edge) return;
    const labels = { left: "左", right: "右", top: "上", bottom: "下" };
    const text = splitEdge(edge)
      .map((part) => labels[part] || part)
      .join("·");
    snapHint.value = `已吸附到屏幕${text}边缘`;
    if (snapHintTimer) clearTimeout(snapHintTimer);
    snapHintTimer = setTimeout(() => {
      snapHintTimer = 0;
      snapHint.value = "";
    }, 1600);
  };

  async function settleBounds() {
    if (stopped) return;
    try {
      const bounds = await ctx.window.getBounds();
      if (!bounds) return;
      lastObserved = { ...bounds };
      const area = getScreenArea();
      const prev = lastCommitted;
      const dx = prev ? bounds.x - prev.x : 0;
      const dy = prev ? bounds.y - prev.y : 0;
      const dw = prev ? bounds.width - prev.width : 0;
      const dh = prev ? bounds.height - prev.height : 0;
      const sizeDelta = Math.max(Math.abs(dw), Math.abs(dh));
      const moved = Math.abs(dx) > 0 || Math.abs(dy) > 0;
      // 125% 缩放下 Windows 会舍入窗口矩形，移动时宽度可能抖动 1–3px；
      // 只有明显尺寸变化，或位置没变但尺寸变了，才算真正的 resize。
      const resized = sizeDelta > 4 || (!moved && sizeDelta > 0);
      let next = { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height };
      let edge = currentEdge;

      if (resized) {
        // 尺寸变化：原来贴在边缘的窗口继续固定在那条边上
        if (edge) {
          const anchored = anchorToEdge(next, edge);
          next.x = anchored.x;
          next.y = anchored.y;
        }
        next = clampToArea(next, area);
      } else {
        // 移动后：靠近屏幕边缘就吸附并记录贴边状态
        const snapped = computeSnap(next, area);
        next.x = snapped.x;
        next.y = snapped.y;
        edge = snapped.edge;
        next = clampToArea(next, area);
      }

      const movedByUs = next.x !== bounds.x || next.y !== bounds.y;
      const previousEdge = currentEdge;
      currentEdge = edge;
      if (edge && edge !== previousEdge) showSnapHint(edge);
      if (movedByUs) {
        try {
          await ctx.window.move({ x: next.x, y: next.y });
        } catch {
          /* ignore */
        }
        // 重新读实际 bounds：setBounds 在 125% 缩放下可能再舍入 1–2px，
        // 必须把实际值记为 lastObserved/lastCommitted，否则会无限触发 settle。
        try {
          const after = await ctx.window.getBounds();
          if (after) {
            lastObserved = { ...after };
            lastCommitted = { ...after };
            broadcastBounds(after, edge);
            return;
          }
        } catch {
          /* ignore */
        }
      }

      lastCommitted = { ...next };
      lastObserved = { ...next };
      broadcastBounds(next, edge);
    } catch {
      /* ignore */
    }
  }

  async function pollBounds() {
    if (stopped || !ctx.window?.getBounds) return;
    try {
      const bounds = await ctx.window.getBounds();
      if (!bounds || stopped) return;
      if (lastObserved && sameBounds(bounds, lastObserved)) return;
      lastObserved = { ...bounds };
      if (settleTimer) clearTimeout(settleTimer);
      settleTimer = setTimeout(() => {
        settleTimer = 0;
        void settleBounds();
      }, 320);
    } catch {
      /* ignore */
    }
  }

  async function refreshSnapshot() {
    if (stopped) return;
    try {
      const snap = await window.electron.miniPlayer.getSnapshot();
      if (!stopped) applySnapshot(snap);
    } catch (error) {
      console.warn("[echo-right-sidebar] 独立窗口读取播放快照失败", error);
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
    void pollBounds();
    void pollBridge();
  };
  try {
    document.addEventListener("visibilitychange", onVisibilityChange);
  } catch {
    /* ignore */
  }
  void pollBridge();

  /* ------------------------------------------------------------------ */
  /* 窗口外壳：拖动条 + 停靠按钮 + 缩放手柄                                 */
  /* ------------------------------------------------------------------ */

  const App = defineComponent({
    name: "EchoRightSidebarWindow",
    setup() {
      const dragRegionEl = ref(null);
      const resizeGripEl = ref(null);
      let dragCleanup = null;
      let resizeCleanup = null;

      const dock = () => {
        postToMain({ type: "dock" });
        // 兜底：主窗口没有响应时也把窗口藏起来，主窗口的轮询会恢复侧栏
        setTimeout(() => {
          try {
            ctx.window?.hide?.();
          } catch {
            /* ignore */
          }
        }, 360);
      };

      onMounted(() => {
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
        resizeCleanup = null;
      });

      return () =>
        h("div", { class: "ers-window-frame" }, [
          h("div", { class: "ers-window-panel" }, [
            h("div", { class: "ers-window-bar" }, [
              h(
                "div",
                {
                  ref: dragRegionEl,
                  class: "ers-window-drag-region",
                  title: "按住这里拖动窗口",
                  "data-ers-window-drag": "true",
                },
                [
                  h("span", { class: "ers-window-grip", "aria-hidden": "true" }, [
                    h("i"),
                    h("i"),
                    h("i"),
                    h("i"),
                    h("i"),
                    h("i"),
                  ]),
                  h("span", { class: "ers-window-title" }, "右侧播放栏"),
                ],
              ),
              h(
                "button",
                {
                  type: "button",
                  class: "ers-window-dock",
                  title: "停靠回主界面右侧",
                  "aria-label": "停靠回主界面右侧",
                  "data-ers-action": "dock",
                  onClick: dock,
                },
                [renderIcon("chevronsRight", 14, 2), h("span", "停靠")],
              ),
            ]),
            h("div", { class: "ers-window-body" }, [h(ui.RightSidebar)]),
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

  /* ------------------------------------------------------------------ */
  /* 清理                                                                */
  /* ------------------------------------------------------------------ */

  const cleanup = () => {
    if (stopped) return;
    stopped = true;
    clearInterval(pollTimer);
    clearInterval(tickTimer);
    clearTimeout(settleTimer);
    clearTimeout(edgeTimer);
    clearTimeout(snapHintTimer);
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
