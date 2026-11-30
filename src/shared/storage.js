(function (root) {
  'use strict';

  const FFColor = (root.FFColor = root.FFColor || {});
  const ColorMath = FFColor.ColorMath;

  const MAX_RECENT_COLORS = 16;

  const DEFAULT_FAVORITES_PALETTE = {
    id: 'default-favorites',
    name: 'Favorites',
    colors: [
      '#ef4444',
      '#f97316',
      '#eab308',
      '#22c55e',
      '#3b82f6',
      '#8b5cf6',
      '#ec4899',
      '#111827'
    ]
  };

  const DEFAULTS = Object.freeze({
    settings: Object.freeze({
      enabled: true,
      theme: 'auto',
      defaultFormat: 'rgb',
      uppercaseHex: false,
      liveUpdate: true,
      bypassModifier: 'alt'
    }),
    disabledHosts: Object.freeze([]),
    recentColors: Object.freeze([]),
    palettes: Object.freeze([DEFAULT_FAVORITES_PALETTE]),
    activePaletteId: 'default-favorites'
  });

  function cloneDefaults() {
    return {
      settings: { ...DEFAULTS.settings },
      disabledHosts: [],
      recentColors: [],
      palettes: [
        {
          id: DEFAULT_FAVORITES_PALETTE.id,
          name: DEFAULT_FAVORITES_PALETTE.name,
          colors: [...DEFAULT_FAVORITES_PALETTE.colors]
        }
      ],
      activePaletteId: DEFAULT_FAVORITES_PALETTE.id
    };
  }

  function hasExtensionStorage() {
    return (
      typeof browser !== 'undefined' &&
      browser &&
      browser.storage &&
      browser.storage.local
    );
  }

  let memoryFallbackState = cloneDefaults();

  function normalizeHex(hex) {
    if (!ColorMath) return null;
    const rgb = ColorMath.hexToRgb(hex);
    return rgb ? ColorMath.rgbToHex(rgb.r, rgb.g, rgb.b) : null;
  }

  function normalizeColorList(list, limit) {
    if (!Array.isArray(list)) return [];
    const seen = new Set();
    const out = [];
    for (const item of list) {
      const hex = normalizeHex(item);
      if (hex && !seen.has(hex)) {
        seen.add(hex);
        out.push(hex);
        if (limit && out.length >= limit) break;
      }
    }
    return out;
  }

  function normalizeState(raw) {
    const source = raw && typeof raw === 'object' ? raw : {};
    const rawSettings =
      source.settings && typeof source.settings === 'object' ? source.settings : {};

    const settings = {
      enabled:
        typeof rawSettings.enabled === 'boolean'
          ? rawSettings.enabled
          : DEFAULTS.settings.enabled,
      theme: ['auto', 'light', 'dark'].includes(rawSettings.theme)
        ? rawSettings.theme
        : DEFAULTS.settings.theme,
      defaultFormat: ['rgb', 'hsl'].includes(rawSettings.defaultFormat)
        ? rawSettings.defaultFormat
        : DEFAULTS.settings.defaultFormat,
      uppercaseHex:
        typeof rawSettings.uppercaseHex === 'boolean'
          ? rawSettings.uppercaseHex
          : DEFAULTS.settings.uppercaseHex,
      liveUpdate:
        typeof rawSettings.liveUpdate === 'boolean'
          ? rawSettings.liveUpdate
          : DEFAULTS.settings.liveUpdate,
      bypassModifier: ['alt', 'shift'].includes(rawSettings.bypassModifier)
        ? rawSettings.bypassModifier
        : DEFAULTS.settings.bypassModifier
    };

    const hostSet = new Set();
    if (Array.isArray(source.disabledHosts)) {
      for (const h of source.disabledHosts) {
        if (typeof h === 'string') {
          const clean = h.trim().toLowerCase();
          if (clean) hostSet.add(clean);
        }
      }
    }

    const recentColors = normalizeColorList(source.recentColors, MAX_RECENT_COLORS);

    let palettes;
    if (Array.isArray(source.palettes)) {
      const idSeen = new Set();
      palettes = [];
      for (const p of source.palettes) {
        if (!p || typeof p !== 'object') continue;
        const id = typeof p.id === 'string' && p.id.trim() ? p.id.trim() : null;
        if (!id || idSeen.has(id)) continue;
        idSeen.add(id);
        const name =
          typeof p.name === 'string' && p.name.trim() ? p.name.trim() : 'Palette';
        palettes.push({
          id,
          name,
          colors: normalizeColorList(p.colors)
        });
      }
    } else {
      palettes = cloneDefaults().palettes;
    }

    let activePaletteId =
      typeof source.activePaletteId === 'string' ? source.activePaletteId : '';
    if (!palettes.some((p) => p.id === activePaletteId)) {
      activePaletteId = palettes[0] ? palettes[0].id : '';
    }

    return {
      settings,
      disabledHosts: Array.from(hostSet),
      recentColors,
      palettes,
      activePaletteId
    };
  }

  async function readRaw() {
    if (!hasExtensionStorage()) {
      return memoryFallbackState;
    }
    return browser.storage.local.get(null);
  }

  async function writePatch(patch) {
    if (!hasExtensionStorage()) {
      memoryFallbackState = normalizeState({ ...memoryFallbackState, ...patch });
      return memoryFallbackState;
    }
    await browser.storage.local.set(patch);
    return getAll();
  }

  async function getAll() {
    const raw = await readRaw();
    return normalizeState(raw);
  }

  async function ensureDefaults() {
    if (!hasExtensionStorage()) {
      memoryFallbackState = normalizeState(memoryFallbackState);
      return memoryFallbackState;
    }
    const existing = await browser.storage.local.get(null);
    const defaults = cloneDefaults();
    const toWrite = {};
    let needsWrite = false;
    for (const key of Object.keys(defaults)) {
      if (existing[key] === undefined) {
        toWrite[key] = defaults[key];
        needsWrite = true;
      }
    }
    if (needsWrite) {
      await browser.storage.local.set(toWrite);
    }
    return normalizeState({ ...existing, ...toWrite });
  }

  async function updateSettings(patch) {
    const state = await getAll();
    const nextSettings = { ...state.settings, ...(patch || {}) };
    return writePatch({ settings: normalizeState({ settings: nextSettings }).settings });
  }

  function isHostDisabled(state, host) {
    if (!state || !Array.isArray(state.disabledHosts) || !host) return false;
    const clean = String(host).trim().toLowerCase();
    return state.disabledHosts.includes(clean);
  }

  async function toggleHostDisabled(host) {
    const clean = String(host || '').trim().toLowerCase();
    if (!clean) return getAll();
    const state = await getAll();
    const exists = state.disabledHosts.includes(clean);
    const nextHosts = exists
      ? state.disabledHosts.filter((h) => h !== clean)
      : [...state.disabledHosts, clean];
    return writePatch({ disabledHosts: nextHosts });
  }

  async function removeDisabledHost(host) {
    const clean = String(host || '').trim().toLowerCase();
    const state = await getAll();
    const nextHosts = state.disabledHosts.filter((h) => h !== clean);
    return writePatch({ disabledHosts: nextHosts });
  }

  async function addRecentColor(hex) {
    const norm = normalizeHex(hex);
    if (!norm) return getAll();
    const state = await getAll();
    const next = [norm, ...state.recentColors.filter((c) => c !== norm)].slice(
      0,
      MAX_RECENT_COLORS
    );
    return writePatch({ recentColors: next });
  }

  async function clearRecentColors() {
    return writePatch({ recentColors: [] });
  }

  async function createPalette(name) {
    const cleanName = String(name || '').trim() || 'New Palette';
    const state = await getAll();
    const id = `palette-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const nextPalettes = [...state.palettes, { id, name: cleanName, colors: [] }];
    return writePatch({ palettes: nextPalettes, activePaletteId: id });
  }

  async function renamePalette(id, name) {
    const cleanName = String(name || '').trim();
    if (!cleanName) return getAll();
    const state = await getAll();
    const nextPalettes = state.palettes.map((p) =>
      p.id === id ? { ...p, name: cleanName } : p
    );
    return writePatch({ palettes: nextPalettes });
  }

  async function deletePalette(id) {
    const state = await getAll();
    const nextPalettes = state.palettes.filter((p) => p.id !== id);
    const nextActive =
      state.activePaletteId === id
        ? nextPalettes[0]
          ? nextPalettes[0].id
          : ''
        : state.activePaletteId;
    return writePatch({ palettes: nextPalettes, activePaletteId: nextActive });
  }

  async function addColorToPalette(id, hex) {
    const norm = normalizeHex(hex);
    if (!norm) return getAll();
    const state = await getAll();
    let targetId = id;
    let palettes = state.palettes;

    if (!palettes.some((p) => p.id === targetId)) {
      if (palettes.length === 0) {
        palettes = [
          { id: 'default-favorites', name: 'Favorites', colors: [] }
        ];
      }
      targetId = palettes[0].id;
    }

    const nextPalettes = palettes.map((p) => {
      if (p.id !== targetId) return p;
      if (p.colors.includes(norm)) return p;
      return { ...p, colors: [...p.colors, norm] };
    });

    return writePatch({ palettes: nextPalettes, activePaletteId: targetId });
  }

  async function removeColorFromPalette(id, hex) {
    const norm = normalizeHex(hex);
    if (!norm) return getAll();
    const state = await getAll();
    const nextPalettes = state.palettes.map((p) => {
      if (p.id !== id) return p;
      return { ...p, colors: p.colors.filter((c) => c !== norm) };
    });
    return writePatch({ palettes: nextPalettes });
  }

  async function setActivePalette(id) {
    const state = await getAll();
    if (!state.palettes.some((p) => p.id === id)) return state;
    return writePatch({ activePaletteId: id });
  }

  function subscribe(listener) {
    if (
      typeof browser === 'undefined' ||
      !browser ||
      !browser.storage ||
      !browser.storage.onChanged
    ) {
      return () => {};
    }
    const handler = (_changes, areaName) => {
      if (areaName !== 'local') return;
      getAll().then(listener).catch(() => {});
    };
    browser.storage.onChanged.addListener(handler);
    return () => {
      browser.storage.onChanged.removeListener(handler);
    };
  }

  FFColor.Storage = Object.freeze({
    DEFAULTS,
    MAX_RECENT_COLORS,
    normalizeState,
    getAll,
    ensureDefaults,
    updateSettings,
    isHostDisabled,
    toggleHostDisabled,
    removeDisabledHost,
    addRecentColor,
    clearRecentColors,
    createPalette,
    renamePalette,
    deletePalette,
    addColorToPalette,
    removeColorFromPalette,
    setActivePalette,
    subscribe
  });
})(typeof globalThis !== 'undefined' ? globalThis : window);
