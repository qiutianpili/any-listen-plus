// Folia "now playing" view for Any Listen. Mirrors Folia's own OBS web source (ObsWebSourceApp):
// VisualizerRenderer fed by an external player, theme from cover colours, rAF lyric clock — plus a
// small transport/chrome layer and Folia's own per-mode / background settings panels.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useMotionValue, useMotionValueEvent, type MotionValue } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { useShallow } from 'zustand/react/shallow';
import { Heart, ChevronDown, Pause, Play, Settings2, SkipBack, SkipForward, Volume2, VolumeX, X, RotateCcw } from 'lucide-react';
import VisualizerRenderer from '../folia-src/components/visualizer/VisualizerRenderer';
import { VISUALIZER_REGISTRY, getVisualizerModeLabel, getVisualizerRegistryEntry } from '../folia-src/components/visualizer/registry';
import { VISUALIZER_BACKGROUND_REGISTRY, getVisualizerBackgroundModeLabel, getVisualizerBackgroundRegistryEntry, DEFAULT_VISUALIZER_BACKGROUND_MODE } from '../folia-src/components/visualizer/backgrounds/registry';
import type { VisualizerBackgroundActions } from '../folia-src/components/visualizer/backgrounds/definition';
import VisualizerPresetGroup from '../folia-src/components/visualizer/VisualizerPresetGroup';
import { useVisualizerBackgroundConfig } from '../folia-src/components/visualizer/useVisualizerBackgroundConfig';
import { useVisualizerTunings } from '../folia-src/components/visualizer/useVisualizerTunings';
import { colorWithAlpha } from '../folia-src/components/visualizer/colorMix';
import { buildVisualizerTheme } from '../folia-src/components/app/presentation/buildVisualizerTheme';
import { buildBuiltinDualTheme } from '../folia-src/hooks/themeControllerState';
import { extractColors } from '../folia-src/utils/colorExtractor';
import { parseAwlrc, parseLRC } from '../folia-src/utils/lyrics/parserCore';
import { NO_LYRIC_LINES } from '../folia-src/utils/lyrics/noLyricLines';
import { useVisualizerSettingsStore } from '../folia-src/stores/useVisualizerSettingsStore';
import { useVisualizerAssetStore } from '../folia-src/stores/useVisualizerAssetStore';
import { useThemeSettingsStore } from '../folia-src/stores/useThemeSettingsStore';
import { useTypographySettingsStore } from '../folia-src/stores/useTypographySettingsStore';
import type { DualTheme, Line, Theme, VisualizerMode } from '../folia-src/types';
import { PlayerBottomBarLayoutContext } from '../folia-src/components/floating-player/PlayerBottomBarLayoutContext';
import { playerBottomBarLiveOffset } from '../folia-src/stores/motionSignals';
import type { AlApi, AlSnapshot } from './api';
import { PlayModeButton, QueuePanel, QueueIcon } from './Queue';
import { useRandomVisualizerMode, useRandomPoolStore, setRandomEnabled, pickModeByHand, ALL_MODES, normalizeRandomVisualizerModes } from './random';
import { setPhoneProbe, isModeAllowedHere, effectiveVisualizerMode } from './vis729/device';
import { DEFAULT_VISUALIZER_MODE } from '../folia-src/types/visualizerModes';
import { useSubtitleLayoutStore } from './vis729/subtitleLayout';

const EMPTY_SPECTRUM = new Uint8Array(0);
const SubtitleRowsPanel = React.lazy(() => import('./vis729/SubtitleRowsPanel'));
/** read by main.debug() for tests: lyric line count / active line / clock */
export const debugState = { lines: 0, idx: -1, t: 0, text: '', renders: 0, stalls: 0, fallback: '' };
// three.js / pixi modes: loaded as separate chunks on demand, flagged in the picker
const GPU_MODES = new Set<string>(['diorama', 'sonnet', 'tempera', 'lumiere', 'pendolo', 'hanabi', 'machi', 'nebbia', 'metaphor']);

const findLatestActiveLineIndex = (lines: Line[], time: number) => {
    for (let index = lines.length - 1; index >= 0; index -= 1) {
        const line = lines[index];
        if (!line || time < line.startTime) continue;
        if (time <= (line.renderHints?.renderEndTime ?? line.endTime)) return index;
    }
    return -1;
};

const fmt = (sec: number) => {
    if (!Number.isFinite(sec) || sec < 0) sec = 0;
    const m = Math.floor(sec / 60); const s = Math.floor(sec % 60);
    return `${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
};

const sameSnap = (a: AlSnapshot | null, b: AlSnapshot) => !!a && a.id === b.id && a.name === b.name && a.singer === b.singer
    && a.album === b.album && a.pic === b.pic && a.lrc === b.lrc && a.tlrc === b.tlrc && a.rlrc === b.rlrc && a.awlrc === b.awlrc
    && a.playing === b.playing && Math.abs(a.duration - b.duration) < 0.5 && Math.abs(a.volume - b.volume) < 0.005 && a.muted === b.muted && a.rate === b.rate && a.playMode === b.playMode && a.loved === b.loved && (a.chorus ?? null) === (b.chorus ?? null);

const parseLyrics = (s: AlSnapshot | null): Line[] => {
    if (!s) return NO_LYRIC_LINES;
    try {
        if (s.awlrc && s.awlrc.trim()) {
            const d = parseAwlrc(s.awlrc, s.tlrc || '', {}, s.rlrc || '');
            if (d.lines.length) return d.lines;
        }
        if (s.lrc && s.lrc.trim()) {
            const d = parseLRC(s.lrc, s.tlrc || '', {}, s.rlrc || '');
            if (d.lines.length) return d.lines;
        }
    } catch (e) {
        console.warn('[folia] lyric parse failed', e);
    }
    return NO_LYRIC_LINES;
};

const Toggle: React.FC<{ label: string; desc?: string; value: boolean; onChange: (v: boolean) => void; theme: Theme }> = ({ label, desc, value, onChange, theme }) => (
    <button type="button" onClick={() => onChange(!value)} className="flex w-full items-center justify-between gap-3 text-left">
        <span className="min-w-0">
            <span className="block text-sm" style={{ color: theme.primaryColor }}>{label}</span>
            {desc && <span className="block text-xs opacity-60" style={{ color: theme.secondaryColor }}>{desc}</span>}
        </span>
        <span className="relative h-6 w-11 shrink-0 rounded-full transition-colors" style={{ backgroundColor: value ? theme.accentColor : 'rgba(255,255,255,.18)' }}>
            <span className="absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all" style={{ left: value ? 'calc(100% - var(--spacing) * 5.5)' : 'calc(var(--spacing) * 0.5)' }} />
        </span>
    </button>
);

// Progress row owns its own 4 Hz state so the clock never re-renders the whole visualizer tree.
// 2026-11-30 (Folia v0.8 progress chorus marker): a tick at the chorus start, only for a chorus the platform gave (mobile.js __alChorus)
const chorusFrac = (start: number | null | undefined, duration: number): number | null => {
    if (start == null || !(duration > 0)) return null;
    const f = start / duration;
    return Number.isFinite(f) && f > 0.01 && f < 0.99 ? f : null;
};

const ProgressRow: React.FC<{ currentTime: MotionValue<number>; duration: number; api: AlApi; chorus?: number | null }> = ({ currentTime, duration, api, chorus }) => {
    const [pos, setPos] = useState(() => currentTime.get());
    const last = useRef(0);
    // after a seek, hold the bar at the target until the player reports a time near it (no snap back to the old position)
    const hold = useRef<{ v: number; t: number } | null>(null);
    useMotionValueEvent(currentTime, 'change', (v) => {
        const n = performance.now();
        const h = hold.current;
        if (h) { if (Math.abs(v - h.v) < 1.2 || n - h.t > 2500) hold.current = null; else return; }
        if (n - last.current >= 250) { last.current = n; setPos(v); }
    });
    const [scrub, setScrub] = useState<number | null>(null);
    const shownPos = scrub ?? pos;
    const cf = chorusFrac(chorus, duration);
    const commit = (e: React.SyntheticEvent) => {
        const v = Number((e.target as HTMLInputElement).value);
        if (!Number.isFinite(v)) return;
        if (hold.current && Math.abs(hold.current.v - v) < 0.05 && performance.now() - hold.current.t < 300) { setScrub(null); return; } // pointerup + touchend twice
        hold.current = { v, t: performance.now() }; last.current = 0; setPos(v); setScrub(null); api.seek(v);
    };
    return (
        <div className="flex items-center gap-2 text-[11px] tabular-nums opacity-80">
            <span className="w-10 text-right">{fmt(shownPos)}</span>
            <div className="relative flex-1">
            <input type="range" className="fal-range w-full" min={0} max={Math.max(1, duration)} step={0.1} value={Math.min(shownPos, duration || 0)} aria-label="播放进度"
                style={{ ['--p' as string]: `${duration ? Math.min(100, (shownPos / duration) * 100) : 0}%` }}
                onChange={(e) => setScrub(Number(e.target.value))}
                onPointerUp={commit} onKeyUp={commit} onTouchEnd={commit} />
            {cf !== null && <div className="fal-chorus" style={{ left: `calc(6px + (100% - 12px) * ${cf.toFixed(4)})` }} data-chorus-marker="" />}
            </div>
            <span className="w-10">{fmt(duration)}</span>
        </div>
    );
};

export const FoliaAlApp: React.FC<{ api: AlApi }> = ({ api }) => {
    const { t } = useTranslation();
    debugState.renders++;
    const phone = api.isPhone();
    setPhoneProbe(() => api.isPhone());
    const [snap, setSnap] = useState<AlSnapshot | null>(() => { try { return api.snapshot(); } catch { return null; } });
    const snapRef = useRef(snap); snapRef.current = snap;

    // --- AL state polling (cheap object reads, 4x per second) ---
    useEffect(() => {
        const id = window.setInterval(() => {
            if (document.hidden) return;
            try { const s = api.snapshot(); if (!sameSnap(snapRef.current, s)) setSnap(s); } catch { /* ignore */ }
        }, 250);
        return () => window.clearInterval(id);
    }, [api]);

    const lyricKey = snap ? [snap.id, snap.lrc, snap.tlrc, snap.rlrc, snap.awlrc].join('\u0001') : '';
    // eslint-disable-next-line react-hooks/exhaustive-deps
    const lines = useMemo(() => parseLyrics(snap), [lyricKey]);
    const linesRef = useRef(lines); linesRef.current = lines;

    // --- clock: AL's corrected lyric clock, smoothed between audio clock ticks ---
    const currentTime = useMotionValue(0);
    const [currentLineIndex, setCurrentLineIndex] = useState(-1);
    const lineIdxRef = useRef(-1);
    useEffect(() => {
        let raf = 0; let anchorT = 0; let anchorP = 0; let running = true;
        // Folia's word/line state only updates on MotionValue "change" events, and set() with an unchanged
        // value emits none: paused (or still buffering) on open, after a seek while paused, or when a new
        // line mounts while the clock stands still, words would stay in their hidden "waiting" state.
        // So while the clock is static, re-emit it ~3x/s with a 1µs wobble (cheap: listeners just compare).
        let lastBase = NaN; let lastNudge = 0; let flip = false;
        const tick = (now: number) => {
            if (!running) return;
            const s = snapRef.current;
            let raw = 0;
            try { raw = api.time() / 1000; } catch { raw = 0; }
            if (!Number.isFinite(raw)) raw = 0;
            let cur = raw;
            if (s?.playing) {
                const rate = s.rate || 1;
                const pred = anchorT + ((now - anchorP) / 1000) * rate;
                const err = raw - pred;
                if (Math.abs(err) > 0.15 || anchorP === 0) { anchorT = raw; anchorP = now; cur = raw; }
                else { anchorT += err * 0.08; cur = pred + err * 0.08; }
            } else { anchorT = raw; anchorP = now; }
            if (cur !== lastBase) { lastBase = cur; currentTime.set(cur); }
            else if (now - lastNudge > 300) { lastNudge = now; flip = !flip; currentTime.set(cur + (flip ? 1e-6 : 0)); }
            const L = linesRef.current;
            const idx = L.length ? findLatestActiveLineIndex(L, cur) : -1;
            if (idx !== lineIdxRef.current) { lineIdxRef.current = idx; setCurrentLineIndex(idx); debugState.text = idx >= 0 ? (L[idx]?.fullText || '') : ''; }
            debugState.lines = L.length; debugState.idx = idx; debugState.t = Math.round(cur * 1000);
            raf = requestAnimationFrame(tick);
        };
        const start = () => { if (!raf) { anchorP = 0; raf = requestAnimationFrame(tick); } };
        const stop = () => { if (raf) { cancelAnimationFrame(raf); raf = 0; } };
        const vis = () => { if (document.hidden) stop(); else start(); };
        document.addEventListener('visibilitychange', vis);
        start();
        return () => { running = false; stop(); document.removeEventListener('visibilitychange', vis); };
    }, [api, currentTime]);

    // --- Folia stores (persisted under folia:* keys) ---
    const savedVisualizerMode = useVisualizerSettingsStore(s => s.visualizerMode) as VisualizerMode;
    // 町景 / 雾笺 are desktop only: on a phone a saved choice of either shows the default style (the saved value is kept)
    const visualizerMode = effectiveVisualizerMode(savedVisualizerMode, DEFAULT_VISUALIZER_MODE);
    const visualizerOpacity = useVisualizerSettingsStore(s => s.visualizerOpacity);
    const vs = useVisualizerSettingsStore();
    const backgroundConfig = useVisualizerBackgroundConfig();
    const visualizerTunings = useVisualizerTunings();
    const assets = useVisualizerAssetStore(useShallow(s => ({
        cappellaCustomEmojiImages: s.cappellaCustomEmojiImages,
        cappellaCustomAvatarImages: s.cappellaCustomAvatarImages,
        monetPortraitImage: s.monetPortraitImage,
    })));
    const isDaylight = useThemeSettingsStore(s => s.isDaylight);
    const staticMode = useThemeSettingsStore(s => s.staticMode);
    const themeStore = useThemeSettingsStore();
    const typo = useTypographySettingsStore();
    const subtitleOverlayLayout = useSubtitleLayoutStore(s => s.layout);

    // --- theme from cover (same as Folia's OBS source) ---
    const coverUrl = snap?.pic || null;
    const [dual, setDual] = useState<DualTheme>(() => buildBuiltinDualTheme());
    useEffect(() => {
        let cancelled = false;
        if (!coverUrl) { setDual(buildBuiltinDualTheme()); return () => { cancelled = true; }; }
        void extractColors(coverUrl, 5)
            .then(colors => { if (!cancelled) setDual(buildBuiltinDualTheme({ coverColors: colors })); })
            .catch(() => { if (!cancelled) setDual(buildBuiltinDualTheme()); });
        return () => { cancelled = true; };
    }, [coverUrl]);
    const theme: Theme = isDaylight ? dual.light : dual.dark;
    // memoised like Folia's own App: a fresh theme object on every render re-runs theme-keyed work in the
    // visualizers and backgrounds (shader uniforms / sync WebGL renders, lyric layout caches)
    const { visualizerTheme, visualizerSubtitleTheme } = useMemo(() => buildVisualizerTheme({
        appStyle: {},
        theme,
        lyricsFontStyle: typo.lyricsFontStyle ?? theme.fontStyle,
        lyricsFontWeight: typo.lyricsFontWeight,
        lyricsCustomFontFamily: typo.lyricsCustomFont?.family ?? null,
        lyricsFontFallbackFamilies: typo.lyricsFontFallbackFamilies,
        subtitleFontInheritsLyrics: typo.subtitleFontInheritsLyrics,
        subtitleFontStyle: typo.subtitleFontStyle,
        subtitleFontWeight: typo.subtitleFontWeight,
        subtitleFontFamily: typo.subtitleFontFamily,
        subtitleFontFallbackFamilies: typo.subtitleFontFallbackFamilies,
        visualizerMode,
    }), [theme, typo.lyricsFontStyle, typo.lyricsFontWeight, typo.lyricsCustomFont?.family, typo.lyricsFontFallbackFamilies, typo.subtitleFontInheritsLyrics,
        typo.subtitleFontStyle, typo.subtitleFontWeight, typo.subtitleFontFamily, typo.subtitleFontFallbackFamilies, visualizerMode]);

    // audio-reactive signals (2026-10-25): AL's WebAudio analyser via mobile.js api.analyser(), same band maths as
    // Folia's usePlaybackVisualizerBridge; idle "breath" while paused or when no analyser is available
    const audioPower = useMotionValue(0);
    const bass = useMotionValue(0); const lowMid = useMotionValue(0); const mid = useMotionValue(0);
    const vocal = useMotionValue(0); const treble = useMotionValue(0); const spectrum = useMotionValue(EMPTY_SPECTRUM);
    const audioBands = useMemo(() => ({ bass, lowMid, mid, vocal, treble, spectrum }), [bass, lowMid, mid, vocal, treble, spectrum]);
    useEffect(() => {
        let raf = 0; let running = true; let an: AnalyserNode | null = null; let lastTry = 0;
        const proc = (v: number, b: number) => Math.pow(v / 255, b) * 255;
        const tick = (now: number) => {
            if (!running) return;
            const playing = !!snapRef.current?.playing;
            if (playing && !an && now - lastTry > 2000) { lastTry = now; try { an = api.analyser?.() ?? null; } catch { an = null; } }
            if (playing && an && an.context.state === 'running') {
                const d = new Uint8Array(an.frequencyBinCount); an.getByteFrequencyData(d);
                spectrum.set(d);
                const hz = an.context.sampleRate / an.fftSize;
                const e = (lo: number, hi: number) => { const s0 = Math.floor(lo / hz), s1 = Math.min(d.length - 1, Math.floor(hi / hz)); let t = 0; for (let i = s0; i <= s1; i++) t += d[i]; return s1 >= s0 ? t / (s1 - s0 + 1) : 0; };
                const B = e(20, 150), LM = e(150, 400), M = e(400, 1200), V = e(1000, 3500), T = e(3500, 12000);
                audioPower.set(proc((B + LM) / 2, 3)); bass.set(proc(B, 1.8)); lowMid.set(proc(LM, 2)); mid.set(proc(M, 2)); vocal.set(proc(V, 1.5)); treble.set(proc(T, 2));
            } else {
                if (!playing) an = an && an.context.state !== 'closed' ? an : null;
                const br = (Math.sin(Date.now() / 2000) + 1) * 20;
                audioPower.set(br); bass.set(br); lowMid.set(br); mid.set(br); vocal.set(br); treble.set(br);
                if (spectrum.get().length) spectrum.set(EMPTY_SPECTRUM);
            }
            raf = requestAnimationFrame(tick);
        };
        const start = () => { if (!raf) raf = requestAnimationFrame(tick); };
        const stop = () => { if (raf) { cancelAnimationFrame(raf); raf = 0; } };
        const vis = () => { if (document.hidden) stop(); else start(); };
        document.addEventListener('visibilitychange', vis);
        start();
        return () => { running = false; stop(); document.removeEventListener('visibilitychange', vis); };
    }, [api, audioPower, bass, lowMid, mid, vocal, treble, spectrum]);

    // --- chrome visibility ---
    const [chrome, setChrome] = useState(true);
    const [panel, setPanel] = useState(false);
    const [chorusOn, setChorusOn] = useState(() => { try { return localStorage.getItem('al-chorus-mark') !== '0'; } catch { return true; } });
    const setChorus = useCallback((v: boolean) => {
        setChorusOn(v);
        const w = window as unknown as { __alChorus?: { set(v: boolean): void } };
        if (w.__alChorus) w.__alChorus.set(v); else { try { localStorage.setItem('al-chorus-mark', v ? '1' : '0'); } catch { /* private mode */ } }
    }, []);
    const [tab, setTab] = useState<'style' | 'random' | 'bg' | 'show'>('style');
    const [queueOpen, setQueueOpen] = useState(false);
    const [toast, setToast] = useState<string | null>(null);
    const toastTimer = useRef<number | undefined>(undefined);
    const flash = useCallback((m: string) => { setToast(m); window.clearTimeout(toastTimer.current); toastTimer.current = window.setTimeout(() => setToast(null), 1400); }, []);
    const hideTimer = useRef(0);
    const overChrome = useRef(false);
    const poke = useCallback(() => {
        setChrome(true);
        window.clearTimeout(hideTimer.current);
        const arm = () => { hideTimer.current = window.setTimeout(() => { if (overChrome.current) arm(); else setChrome(false); }, phone ? 4500 : 3000); };
        arm();
    }, [phone]);
    const chromeHover = { onPointerEnter: (e: React.PointerEvent) => { if (e.pointerType === 'mouse') overChrome.current = true; }, onPointerLeave: () => { overChrome.current = false; } };
    useEffect(() => { poke(); return () => window.clearTimeout(hideTimer.current); }, [poke]);
    const chromeVisible = chrome || panel || queueOpen || !snap?.playing;

    // keyboard: space = play/pause, esc = close panel / detail
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            const tg = e.target as HTMLElement | null;
            if (tg && /INPUT|TEXTAREA|SELECT/.test(tg.tagName)) return;
            if (e.key === 'Escape') { e.stopPropagation(); if (panel) setPanel(false); else api.close(); }
        };
        window.addEventListener('keydown', onKey, true);
        return () => window.removeEventListener('keydown', onKey, true);
    }, [api, panel]);

    // --- stall watchdog: a 2 Hz heartbeat timer. Timers only run late when the main thread itself is blocked
    // (a slow GPU only lowers the frame rate), so 3 beats >2.5 s late within 30 s in a non-classic mode means
    // this device can't run that mode: fall back to classic and say so. Hidden tabs are ignored (timers throttle).
    // Disable for testing with localStorage 'folia:al-watchdog' = '0'.
    const [notice, setNotice] = useState<string | null>(null);
    const modeRef = useRef(visualizerMode); modeRef.current = visualizerMode;
    useEffect(() => {
        let off = false; try { off = window.localStorage.getItem('folia:al-watchdog') === '0'; } catch { /* ignore */ }
        if (off) return;
        const STEP = 500; let last = performance.now(); let stalls: number[] = []; let lastMode = modeRef.current;
        const reset = () => { last = performance.now(); stalls = []; };
        const id = window.setInterval(() => {
            const now = performance.now(); const late = now - last - STEP; last = now;
            const m = modeRef.current;
            if (m !== lastMode) { lastMode = m; stalls = []; return; }
            if (document.hidden || m === 'classic' || late < 2500) return;
            stalls = stalls.filter(t => now - t < 30000); stalls.push(now); debugState.stalls++;
            if (stalls.length >= 3) {
                stalls = [];
                const label = getVisualizerModeLabel(m as VisualizerMode, t);
                debugState.fallback = m;
                console.warn(`[folia] "${m}" kept blocking the page (3 stalls > 2.5 s in 30 s) — switching to classic`);
                useVisualizerSettingsStore.getState().handleSetVisualizerMode('classic' as VisualizerMode, { notify: false });
                setNotice(`「${label}」在此设备上过于卡顿，已自动切回经典模式`);
            }
        }, STEP);
        const vis = () => reset();
        document.addEventListener('visibilitychange', vis);
        return () => { window.clearInterval(id); document.removeEventListener('visibilitychange', vis); };
    }, [t]);
    useEffect(() => { if (!notice) return; const id = window.setTimeout(() => setNotice(null), 7000); return () => window.clearTimeout(id); }, [notice]);

    const duration = snap?.duration || 0;
    const fg = theme.primaryColor;
    const playing = !!snap?.playing;

    const onLyricLineSeek = useCallback((sec: number) => api.seek(Math.max(0, sec)), [api]);

    // --- settings panel props (Folia's own panels) ---
    // 2026-11-30 22:00 (user): settings cards are clear acrylic (transparent + backdrop blur, .fal-acrylic); the sheet itself is 75% white by day
    const controlCardBg = 'transparent';
    const controlCardRing = `0 0 0 1px ${colorWithAlpha(theme.primaryColor, 0.08)}`;
    const rangeInputClass = [
        'w-full h-1.5 rounded-full appearance-none cursor-pointer',
        '[&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3.5 [&::-webkit-slider-thumb]:h-3.5 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:hover:scale-125 [&::-webkit-slider-thumb]:transition-transform',
        '[&::-moz-range-thumb]:w-3.5 [&::-moz-range-thumb]:h-3.5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:transition-transform',
        isDaylight ? 'bg-black/15 [&::-webkit-slider-thumb]:bg-zinc-700 [&::-moz-range-thumb]:bg-zinc-700' : 'bg-white/10 [&::-webkit-slider-thumb]:bg-white [&::-moz-range-thumb]:bg-white',
    ].join(' ');
    const backgroundActions: VisualizerBackgroundActions = {
        onModeChange: vs.handleSetVisualizerBackgroundMode,
        common: {
            onCoverColorChange: themeStore.handleToggleCoverColorBg,
            onOpacityChange: vs.handleSetBackgroundOpacity,
            onDisableGeometricChange: vs.handleToggleDisableVisualizerGeometricBackground,
            onDisableVignetteChange: vs.handleToggleDisableVisualizerVignette,
        },
        customImage: { onUpload: vs.handleUploadMonetBackgroundImage, onClear: vs.handleClearMonetBackgroundImage },
        monet: { onTuningChange: vs.handleSetMonetBackgroundTuning, onResetTuning: vs.handleResetMonetBackgroundTuning },
        nomand: { onTuningChange: vs.handleSetNomandBackgroundTuning, onResetTuning: vs.handleResetNomandBackgroundTuning },
        latent: { onTuningChange: vs.handleSetLatentBackgroundTuning, onResetTuning: vs.handleResetLatentBackgroundTuning },
        sora: { onTuningChange: vs.handleSetSoraBackgroundTuning, onResetTuning: vs.handleResetSoraBackgroundTuning },
        url: { onAdd: vs.handleAddUrlBackgroundItem, onUpdate: vs.handleUpdateUrlBackgroundItem, onDelete: vs.handleDeleteUrlBackgroundItem, onSelect: vs.handleSetUrlBackgroundSelectedId },
    };
    useRandomVisualizerMode(snap?.id ?? null);
    const randomOn = useVisualizerSettingsStore(s => s.randomVisualizerModePerSong);
    const poolStore = useRandomPoolStore();
    const pool = { modes: normalizeRandomVisualizerModes(poolStore.modes), setModes: poolStore.setModes };
    const [poolTip, setPoolTip] = useState('');
    const entry = getVisualizerRegistryEntry(visualizerMode);
    const bgMode = backgroundConfig.mode ?? DEFAULT_VISUALIZER_BACKGROUND_MODE;
    const bgEntry = getVisualizerBackgroundRegistryEntry(bgMode);
    // 2026-10-19: 默认 also resets the background settings
    const resetMode = () => { try { bgEntry?.resetSettings?.(backgroundActions); } catch { /* ignore */ } return entry.resetSettings?.({
        resetClassicTuning: vs.handleResetClassicTuning, resetPartitaTuning: vs.handleResetPartitaTuning, resetFumeTuning: vs.handleResetFumeTuning,
        resetCladdaghTuning: vs.handleResetCladdaghTuning, resetCappellaTuning: vs.handleResetCappellaTuning, resetTiltTuning: vs.handleResetTiltTuning,
        resetDioramaTuning: vs.handleResetDioramaTuning, resetMonetTuning: vs.handleResetMonetTuning, resetPendoloTuning: vs.handleResetPendoloTuning,
        resetSonnetTuning: vs.handleResetSonnetTuning, resetTemperaTuning: vs.handleResetTemperaTuning, resetLumiereTuning: vs.handleResetLumiereTuning,
    }); };
    const tr = (key: string, fb: string) => { const v = t(key); return !v || v === key ? fb : v; };

    const modeOptions = useMemo(() => VISUALIZER_REGISTRY.filter(e => isModeAllowedHere(e.mode)).map(e => ({
        value: e.mode,
        label: getVisualizerModeLabel(e.mode, t) + (GPU_MODES.has(e.mode) ? ' ·GPU' : ''),
    })), [t, phone]);
    const bgOptions = useMemo(() => VISUALIZER_BACKGROUND_REGISTRY.map(e => ({ value: e.mode, label: getVisualizerBackgroundModeLabel(e.mode, t) })), [t]);

    const stop = (e: React.SyntheticEvent) => e.stopPropagation();
    // Folia's shared subtitle sits "clearance" px above the bottom-bar baseline: put the baseline at our bar's top
    const barRef = useRef<HTMLDivElement>(null);
    useEffect(() => {
        const el = barRef.current; if (!el) return;
        const upd = () => { const h = el.getBoundingClientRect().height; playerBottomBarLiveOffset.set(Math.max(32, Math.round(h + 10 - 80))); };
        upd();
        const ro = new ResizeObserver(upd); ro.observe(el);
        return () => { ro.disconnect(); playerBottomBarLiveOffset.set(32); };
    }, []);
    const [coverOk, setCoverOk] = useState(true);
    useEffect(() => setCoverOk(true), [coverUrl]);
    const hasQueue = useMemo(() => { try { return api.queue() != null; } catch { return false; } }, [api]);
    const hasMode = !!snap?.playMode;
    const [lovedLocal, setLovedLocal] = useState<boolean | null>(null);
    const loveTimer = useRef<number | undefined>(undefined);
    useEffect(() => { setLovedLocal(null); window.clearTimeout(loveTimer.current); }, [snap?.id]);
    useEffect(() => { if (lovedLocal != null && !!snap?.loved === lovedLocal) { setLovedLocal(null); window.clearTimeout(loveTimer.current); } }, [snap?.loved, lovedLocal]);
    const loved = lovedLocal ?? !!snap?.loved;
    const toggleLove = () => {
        if (!snap?.id) return; const v = !loved; setLovedLocal(v); api.setLoved(v); flash(v ? '已添加到「我喜欢」' : '已从「我喜欢」移除');
        window.clearTimeout(loveTimer.current); loveTimer.current = window.setTimeout(() => setLovedLocal(null), 3000);
    };
    const [vol, setVol] = useState<number | null>(null);
    const shownVol = vol ?? (snap?.volume ?? 1);

    return (
        <div
            className="folia-root"
            style={{ backgroundColor: theme.backgroundColor, color: fg, ['--fal-fg' as string]: fg, ['--fal-bg' as string]: theme.backgroundColor }}
            onPointerMove={(e) => { if (e.pointerType === 'mouse') poke(); }}
            onPointerDown={(e) => { if (e.pointerType !== 'mouse') { if (chrome && !panel && !queueOpen && (e.target as HTMLElement).closest?.('.fal-chrome') == null) { setChrome(false); } else poke(); } }}
        >
            {/* own stacking context: modes put z-10/z-20 full-screen layers (Monet's poster) that would otherwise
                sit above our chrome and swallow every tap on close / settings / play */}
            <div className="absolute inset-0" style={{ isolation: 'isolate' }}>
                <PlayerBottomBarLayoutContext.Provider value={true}>
                <VisualizerRenderer
                    mode={visualizerMode as VisualizerMode}
                    visualizerTunings={visualizerTunings}
                    currentTime={currentTime}
                    currentLineIndex={currentLineIndex}
                    lines={lines}
                    theme={visualizerTheme}
                    subtitleTheme={visualizerSubtitleTheme}
                    isDaylight={isDaylight}
                    audioPower={audioPower}
                    audioBands={audioBands}
                    songTitle={snap?.name || null}
                    songArtist={snap?.singer || (snap?.name ? '未知歌手' : null)}
                    songAlbum={snap?.album || null}
                    coverUrl={coverUrl}
                    showText={true}
                    seed={snap?.id || 'folia-al'}
                    paused={!playing}
                    staticMode={staticMode}
                    visualizerOpacity={visualizerOpacity}
                    background={backgroundConfig}
                    lyricsFontScale={typo.lyricsFontScale}
                    subtitleFontScale={typo.subtitleFontScale}
                    subtitleOverlayOpacity={typo.subtitleOverlayOpacity}
                    subtitleOverlayBackground={typo.subtitleOverlayBackground}
                    subtitleUpcomingLyricsBlur={typo.subtitleUpcomingLyricsBlur}
                    showHarmonySubtitle={typo.showHarmonySubtitle}
                    harmonySubtitleBackground={typo.harmonySubtitleBackground}
                    hideTranslationSubtitle={typo.hidePlayerTranslationSubtitle}
                    showSubtitleTranslation={typo.showSubtitleTranslation}
                    subtitleContentMode={typo.subtitleContentMode}
                    {...({ subtitleOverlayLayout } as any)}
                    isPlayerChromeHidden={!chromeVisible}
                    onMonetTuningChange={vs.handleSetMonetTuning}
                    onLyricLineSeek={['monet', 'pendolo'].includes(visualizerMode) ? onLyricLineSeek : undefined}
                    {...assets}
                />
                </PlayerBottomBarLayoutContext.Provider>
            </div>

            {/* top bar */}
            <div className={`fal-chrome fal-top absolute left-0 right-0 top-0 flex items-center justify-between gap-2 px-3 sm:px-5 ${chromeVisible ? '' : 'fal-hidden'}`}
                style={{ paddingTop: 'max(12px, env(safe-area-inset-top))' }} {...chromeHover}>
                <button type="button" className="fal-btn fal-glass h-10 w-10" title="收起详情页" aria-label="收起详情页" onClick={() => api.close()}>
                    <ChevronDown size={22} />
                </button>
                <div className="flex items-center gap-2">
                    <div className="fal-glass flex items-center rounded-full p-1 text-xs" role="group" aria-label="详情页样式">
                        <span className="rounded-full px-3 py-1.5 font-medium" style={{ backgroundColor: colorWithAlpha(fg, 0.18) }}>Folia</span>
                        <button type="button" className="fal-btn px-3 py-1.5 opacity-70 hover:opacity-100" title="切换到 Any Listen 原版详情页" onClick={() => api.toOriginal()}>原版</button>
                    </div>
                    <button type="button" className="fal-btn fal-glass h-10 w-10" title="Folia 设置" aria-label="Folia 设置" onClick={() => setPanel(p => !p)}>
                        <Settings2 size={18} />
                    </button>
                </div>
            </div>

            {/* bottom transport */}
            <div ref={barRef} className={`fal-chrome fal-bottom absolute bottom-0 left-0 right-0 px-3 sm:px-6 ${chromeVisible ? '' : 'fal-hidden'}`}
                style={{ paddingBottom: 'max(14px, env(safe-area-inset-bottom))' }} onPointerDown={stop} {...chromeHover}>
                <div className="fal-glass mx-auto flex max-w-[860px] flex-col gap-1 rounded-[22px] px-4 pb-2 pt-3 sm:px-5">
                    <div className="flex items-center gap-3">
                        {coverUrl && coverOk && <img src={coverUrl} alt="" className="h-10 w-10 shrink-0 rounded-lg object-cover" draggable={false} onError={() => setCoverOk(false)} />}
                        <div className="min-w-0 flex-1">
                            <div className="truncate text-sm font-semibold">{snap?.name || '未在播放'}</div>
                            <div className="truncate text-xs opacity-60">{[snap?.singer || (snap?.name ? '未知歌手' : ''), snap?.album].filter(Boolean).join(' · ')}</div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                            {snap?.loved != null && (
                                <button type="button" className={`fal-btn fal-heart ${phone ? 'h-9 w-9' : 'h-10 w-10'} ${loved ? 'on' : ''}`} title={loved ? '取消喜欢' : '喜欢'} aria-label={loved ? '取消喜欢' : '喜欢'} aria-pressed={loved} onClick={toggleLove}>
                                    <Heart size={phone ? 18 : 19} fill={loved ? '#ff4d6d' : 'none'} color={loved ? '#ff4d6d' : 'currentColor'} />
                                </button>
                            )}
                            {hasMode && <PlayModeButton api={api} mode={snap!.playMode} onNotice={flash} className={phone ? 'h-9 w-9' : 'mr-1 h-10 w-10'} size={phone ? 17 : 18} />}
                            <button type="button" className="fal-btn h-10 w-10" title="上一曲" aria-label="上一曲" onClick={() => api.prev()}><SkipBack size={20} fill="currentColor" /></button>
                            <button type="button" className="fal-btn h-12 w-12" title={playing ? '暂停' : '播放'} aria-label={playing ? '暂停' : '播放'} onClick={() => api.toggle()}
                                style={{ backgroundColor: colorWithAlpha(fg, 0.14) }}>
                                {playing ? <Pause size={22} fill="currentColor" /> : <Play size={22} fill="currentColor" className="translate-x-[1px]" />}
                            </button>
                            <button type="button" className="fal-btn h-10 w-10" title="下一曲" aria-label="下一曲" onClick={() => api.next()}><SkipForward size={20} fill="currentColor" /></button>
                            {hasQueue && <button type="button" className="fal-btn fal-q-in h-9 w-9" title="播放列表" aria-label="播放列表" onClick={() => setQueueOpen(o => !o)}><QueueIcon size={18} /></button>}
                            {!phone && (
                                <div className="ml-2 hidden items-center gap-1 md:flex">
                                    <button type="button" className="fal-btn h-9 w-9" title={snap?.muted ? '取消静音' : '静音'} onClick={() => api.setMute(!snap?.muted)}>
                                        {!snap?.muted && shownVol > 0 ? <Volume2 size={18} /> : <VolumeX size={18} />}
                                    </button>
                                    <input type="range" className="fal-range w-24" min={0} max={1} step={0.01} value={shownVol} aria-label="音量"
                                        style={{ ['--p' as string]: `${shownVol * 100}%` }}
                                        onChange={(e) => { const v = Number(e.target.value); setVol(v); api.setVolume(v); }}
                                        onPointerUp={() => setTimeout(() => setVol(null), 400)} />
                                </div>
                            )}
                        </div>
                    </div>
                    <ProgressRow currentTime={currentTime} duration={duration} api={api} chorus={chorusOn ? snap?.chorus : null} />
                </div>
            </div>

            {/* play queue: corner button (wide screens; narrow screens use the one inside the bar) */}
            {hasQueue && (
                <div className={`fal-chrome fal-q-corner absolute bottom-0 right-0 pb-[max(22px,env(safe-area-inset-bottom))] pr-5 ${chromeVisible ? '' : 'fal-hidden'}`} {...chromeHover}>
                    <button type="button" className="fal-btn fal-glass h-11 w-11" title="播放列表" aria-label="播放列表" aria-expanded={queueOpen}
                        onPointerDown={stop} onClick={() => setQueueOpen(o => !o)}
                        style={queueOpen ? { backgroundColor: colorWithAlpha(fg, 0.22) } : undefined}>
                        <QueueIcon size={19} />
                    </button>
                </div>
            )}
            {hasQueue && <QueuePanel api={api} open={queueOpen} onClose={() => setQueueOpen(false)} theme={theme} fg={fg} isDaylight={isDaylight} phone={phone}
                songId={snap?.id ?? null} mode={snap?.playMode || ''} onNotice={flash} />}

            {toast && (
                <div className="fal-glass pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full px-4 py-2 text-xs" role="status">{toast}</div>
            )}

            {notice && (
                <div className="fal-glass pointer-events-none absolute left-1/2 top-16 max-w-[90%] -translate-x-1/2 rounded-full px-4 py-2 text-center text-xs" role="status"
                    style={{ marginTop: 'env(safe-area-inset-top)' }}>{notice}</div>
            )}

            {/* settings sheet: Folia's own mode / background settings panels */}
            {panel && <div className="absolute inset-0" onPointerDown={(e) => { e.stopPropagation(); setPanel(false); }} style={{ background: 'rgba(0,0,0,.25)' }} />}
            {panel && (
                <div className={`fal-sheet fal-glass absolute flex flex-col overflow-hidden ${phone ? 'bottom-0 left-0 right-0 max-h-[78%] rounded-t-[26px]' : 'bottom-4 right-4 top-4 w-[400px] rounded-[26px]'}`}
                    style={{ backgroundColor: isDaylight ? 'rgba(255,255,255,0.75)' : colorWithAlpha(theme.backgroundColor, 0.86), paddingBottom: phone ? 'env(safe-area-inset-bottom)' : undefined }}
                    onPointerDown={stop} onWheel={stop}>
                    <div className="flex items-center justify-between px-5 pb-2 pt-4">
                        <div className="text-base font-semibold">Folia 视觉设置</div>
                        <button type="button" className="fal-btn h-9 w-9" aria-label="关闭" onClick={() => setPanel(false)}><X size={18} /></button>
                    </div>
                    <div className="fal-tabs flex shrink-0 gap-1 px-4 pb-3" role="tablist">
                        {([['style', '歌词样式'], ['random', '随机'], ['bg', '背景'], ['show', '显示']] as const).map(([k, l]) => (
                            <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
                                className="fal-btn flex-1 rounded-full px-2 py-1.5 text-xs"
                                style={tab === k ? { backgroundColor: colorWithAlpha(fg, 0.2), fontWeight: 600 } : { opacity: 0.7 }}>{l}</button>
                        ))}
                    </div>
                    <div className="fal-sheet-scroll visualizer-overlay-scrollbar flex-1 space-y-4 overflow-y-auto px-4 pb-5">
                        {tab === 'style' && <>
                        {randomOn && <div className="fal-acrylic rounded-[18px] px-4 py-2 text-xs opacity-75" style={{ backgroundColor: controlCardBg, boxShadow: controlCardRing }}>随机样式已开启：每首歌从随机池里换一种。在这里手动选一种样式会关闭随机。</div>}
                        <div className="space-y-4 rounded-[24px] fal-acrylic p-4" style={{ backgroundColor: controlCardBg, boxShadow: controlCardRing }}>
                            <div className="flex items-center justify-between">
                                <div className="text-sm font-medium">{tr('options.visualizerMode', '歌词视觉')}</div>
                                {entry.resetSettings && <button type="button" className="fal-btn gap-1 px-2 py-1 text-xs opacity-70" onClick={resetMode}><RotateCcw size={12} />{tr('ui.default', '默认')}</button>}
                            </div>
                            <VisualizerPresetGroup label="" value={visualizerMode} options={modeOptions}
                                onChange={(m) => pickModeByHand(m as VisualizerMode)} isDaylight={isDaylight} theme={theme} />
                            <div className="text-[11px] opacity-50">标 ·GPU 的模式使用 WebGL（three.js / Pixi），首次切换时单独加载，手机上更耗电。</div>
                        </div>
                        {entry.renderSettingsPanel?.({
                            t, isDaylight, theme, controlCardBg, rangeInputClass,
                            classicTuning: vs.classicTuning, onClassicTuningChange: vs.handleSetClassicTuning,
                            partitaTuning: vs.partitaTuning, onPartitaTuningChange: vs.handleSetPartitaTuning,
                            fumeTuning: vs.fumeTuning, onFumeTuningChange: vs.handleSetFumeTuning,
                            claddaghTuning: vs.claddaghTuning, onCladdaghTuningChange: vs.handleSetCladdaghTuning,
                            cappellaTuning: vs.cappellaTuning, onCappellaTuningChange: vs.handleSetCappellaTuning,
                            cappellaCustomEmojiImages: assets.cappellaCustomEmojiImages,
                            cappellaCustomEmojiCount: assets.cappellaCustomEmojiImages.length,
                            hasCappellaCustomEmojiPack: assets.cappellaCustomEmojiImages.length > 0,
                            onImportCappellaCustomEmojiPack: vs.handleImportCustomCappellaEmojiPack,
                            onClearCappellaCustomEmojiPack: vs.handleClearCustomCappellaEmojiPack,
                            cappellaCustomAvatarImages: assets.cappellaCustomAvatarImages,
                            hasCappellaCustomAvatar: assets.cappellaCustomAvatarImages.length > 0,
                            onImportCappellaCustomAvatar: vs.handleImportCustomCappellaAvatar,
                            onClearCappellaCustomAvatar: vs.handleClearCustomCappellaAvatar,
                            tiltTuning: vs.tiltTuning, onTiltTuningChange: vs.handleSetTiltTuning,
                            dioramaTuning: vs.dioramaTuning, onDioramaTuningChange: vs.handleSetDioramaTuning,
                            monetTuning: vs.monetTuning, onMonetTuningChange: vs.handleSetMonetTuning,
                            monetPortraitImage: assets.monetPortraitImage,
                            onUploadMonetPortraitImage: vs.handleUploadMonetPortraitImage,
                            onClearMonetPortraitImage: vs.handleClearMonetPortraitImage,
                            pendoloTuning: vs.pendoloTuning, onPendoloTuningChange: vs.handleSetPendoloTuning,
                            sonnetTuning: vs.sonnetTuning, onSonnetTuningChange: vs.handleSetSonnetTuning,
                            temperaTuning: vs.temperaTuning, onTemperaTuningChange: vs.handleSetTemperaTuning,
                            lumiereTuning: vs.lumiereTuning, onLumiereTuningChange: vs.handleSetLumiereTuning,
                        })}
                        </>}
                        {tab === 'random' && <>
                        <div className="space-y-4 rounded-[24px] fal-acrylic p-4" style={{ backgroundColor: controlCardBg, boxShadow: controlCardRing }}>
                            <Toggle theme={theme} label="每首歌随机换样式" desc="每首歌从选中的样式里换一种，各样式用自己保存的参数。" value={randomOn} onChange={setRandomEnabled} />
                        </div>
                        <div className="space-y-3 rounded-[24px] fal-acrylic p-4" style={{ backgroundColor: controlCardBg, boxShadow: controlCardRing }}>
                            <div className="flex items-center justify-between gap-2">
                                <div className="text-sm font-medium">随机池</div>
                                <div className="flex items-center gap-2">
                                    <span className="text-xs opacity-60">已选 {pool.modes.length}/{modeOptions.length}</span>
                                    <button type="button" className="fal-btn px-2 py-1 text-xs" disabled={pool.modes.length === modeOptions.length}
                                        style={{ opacity: pool.modes.length === modeOptions.length ? 0.4 : 0.85 }} onClick={() => pool.setModes(ALL_MODES())}>全选</button>
                                </div>
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                                {modeOptions.map(o => {
                                    const on = pool.modes.includes(o.value as VisualizerMode);
                                    const cur = o.value === visualizerMode;
                                    return (
                                        <button key={o.value} type="button" role="checkbox" aria-checked={on}
                                            className="flex items-center gap-2 rounded-[14px] px-3 py-2 text-left text-xs transition-colors"
                                            style={{ backgroundColor: on ? colorWithAlpha(theme.accentColor, 0.28) : 'rgba(255,255,255,.06)', border: `1px solid ${on ? colorWithAlpha(theme.accentColor, 0.6) : 'rgba(255,255,255,.08)'}` }}
                                            onClick={() => {
                                                if (on && pool.modes.length <= 1) { setPoolTip('至少选择一种样式'); window.setTimeout(() => setPoolTip(''), 1600); return; }
                                                pool.setModes(on ? pool.modes.filter(m => m !== o.value) : [...pool.modes, o.value as VisualizerMode]);
                                            }}>
                                            <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-[5px] text-[10px]" style={{ backgroundColor: on ? theme.accentColor : 'transparent', border: on ? 'none' : '1.5px solid rgba(255,255,255,.4)', color: '#fff' }}>{on ? '✓' : ''}</span>
                                            <span className="min-w-0 flex-1 truncate">{o.label}</span>
                                            {cur && <span className="shrink-0 text-[10px] opacity-60">当前</span>}
                                        </button>
                                    );
                                })}
                            </div>
                            {poolTip && <div className="text-xs" style={{ color: theme.accentColor }}>{poolTip}</div>}
                            {randomOn && pool.modes.some(m => m !== visualizerMode) && (
                                <button type="button" className="fal-btn w-full rounded-full py-2 text-xs" style={{ backgroundColor: 'rgba(255,255,255,.08)' }}
                                    onClick={() => { const opts = pool.modes.filter(m => m !== visualizerMode); const n = opts[Math.floor(Math.random() * opts.length)]; if (n) vs.handleSetVisualizerMode(n, { notify: false }); }}>
                                    从随机池里换一种
                                </button>
                            )}
                        </div>
                        </>}
                        {tab === 'bg' && <>
                        <div className="space-y-4 rounded-[24px] fal-acrylic p-4" style={{ backgroundColor: controlCardBg, boxShadow: controlCardRing }}>
                            <div className="text-sm font-medium">{tr('options.visualizerBackgroundMode', '背景')}</div>
                            <VisualizerPresetGroup label="" value={bgMode} options={bgOptions}
                                onChange={(m) => vs.handleSetVisualizerBackgroundMode(m)} isDaylight={isDaylight} theme={theme} />
                        </div>
                        {bgEntry.renderSettingsPanel?.({ config: backgroundConfig, actions: backgroundActions, t, isDaylight, theme, controlCardBg, rangeInputClass })}
                        </>}
                        {tab === 'show' && <>
                        <div className="space-y-4 rounded-[24px] fal-acrylic p-4" style={{ backgroundColor: controlCardBg, boxShadow: controlCardRing }}>
                            <div className="text-sm font-medium">显示</div>
                            <Toggle theme={theme} label="日间配色" value={isDaylight} onChange={(v) => themeStore.setDaylightPreference(v)} />
                            <Toggle theme={theme} label="静态模式" desc="停止歌词动画，最省电" value={staticMode} onChange={themeStore.handleToggleStaticMode} />
                            <Toggle theme={theme} label="进度条副歌标记" desc="歌词来源给出副歌位置时，在进度条上标出副歌起点（网易云、酷狗）" value={chorusOn} onChange={setChorus} />
                            <div className="space-y-1">
                                <div className="flex justify-between text-sm"><span>歌词字号</span><span className="opacity-60">{Math.round((typo.lyricsFontScale || 1) * 100)}%</span></div>
                                <input type="range" className={rangeInputClass} min={0.6} max={1.6} step={0.05} value={typo.lyricsFontScale || 1}
                                    onChange={(e) => typo.handleSetLyricsFontScale(Number(e.target.value))} />
                            </div>
                        </div>
                        <div className="space-y-2 rounded-[24px] fal-acrylic p-4" style={{ backgroundColor: controlCardBg, boxShadow: controlCardRing }}>
                            <div className="text-sm font-medium">底部字幕</div>
                            <React.Suspense fallback={null}><SubtitleRowsPanel t={t} isDaylight={isDaylight} theme={theme} /></React.Suspense>
                        </div>
                        </>}
                        <div className="px-1 text-[11px] leading-relaxed opacity-45">
                            歌词视觉来自 Folia Major v0.7.19 + 上游 v0.7.21 随机歌词样式、字体栈修复 + v0.7.29 花火 / 町景 / 雾笺 / 隐喻（chthollyphile，AGPL-3.0；雾笺笔顺数据来自 AnimCJK，Arphic Public License，见 /__m/folia/licenses/nebbia-strokes/）。町景、雾笺仅在电脑上提供。设置只保存在本浏览器。点右上角「原版」可切回 Any Listen 原版详情页。
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default FoliaAlApp;
