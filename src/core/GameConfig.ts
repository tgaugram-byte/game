import * as pc from 'playcanvas';

export type QualityLevel = 'low' | 'medium' | 'high' | 'ultra';

/** docs/PERFORMANCE.md section 3. */
export const QUALITY: Record<QualityLevel, { pixelRatio: number; anisotropy: number; flashShadowRes: number; flashShadowType: number; moonShadows: boolean; antialias: boolean }> = {
    low: { pixelRatio: 0.6, anisotropy: 1, flashShadowRes: 512, flashShadowType: pc.SHADOW_PCF1_32F, moonShadows: false, antialias: false },
    medium: { pixelRatio: 0.85, anisotropy: 4, flashShadowRes: 1024, flashShadowType: pc.SHADOW_PCF3_32F, moonShadows: false, antialias: true },
    high: { pixelRatio: 1.0, anisotropy: 4, flashShadowRes: 2048, flashShadowType: pc.SHADOW_PCF5_32F, moonShadows: true, antialias: true },
    ultra: { pixelRatio: 1.0, anisotropy: 8, flashShadowRes: 2048, flashShadowType: pc.SHADOW_PCF5_32F, moonShadows: true, antialias: true }
};

export type TouchMode = 'auto' | 'on' | 'off';
export type BtnLayout = Record<string, { x: number; y: number }>;
export interface Settings {
    quality: QualityLevel; sensitivity: number; bob: number; volume: number; renderer: 'webgl2' | 'webgpu'; debug: boolean;
    /** Phone controls: auto = when the device has a touch screen. */
    touch: TouchMode;
    /** Size and opacity of the on-screen buttons. */
    btnScale: number; btnOpacity: number;
    /** Custom positions of on-screen controls, as fractions of the screen (centre point). Empty = default layout. */
    layout: BtnLayout;
}

const KEY = 'tlr.settings.v1';
export const isTouch = () => matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;

export function loadSettings(): Settings {
    const def: Settings = { quality: isTouch() ? 'medium' : 'high', sensitivity: 1, bob: 1, volume: 0.9, renderer: 'webgl2', debug: false, touch: 'auto', btnScale: 1, btnOpacity: 0.9, layout: {} };
    try {
        const s = JSON.parse(localStorage.getItem(KEY) ?? '{}');
        const url = new URLSearchParams(location.search);
        const merged = { ...def, ...s } as Settings;
        if (url.get('q')) merged.quality = url.get('q') as QualityLevel;
        if (url.has('debug')) merged.debug = true;
        if (url.has('touch')) merged.touch = 'on';
        if (!merged.layout || typeof merged.layout !== 'object') merged.layout = {};
        if (url.get('renderer') === 'webgpu') merged.renderer = 'webgpu';
        return merged;
    } catch { return def; }
}
export function saveSettings(s: Settings) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage unavailable */ } }
