(function (root) {
  'use strict';

  const FFColor = (root.FFColor = root.FFColor || {});

  FFColor.PICKER_STYLES = `
:host {
  all: initial;
  font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  font-size: 12px;
  line-height: 1.4;
  color-scheme: light dark;
}

.ffc-root,
.ffc-root *,
.ffc-root *::before,
.ffc-root *::after {
  box-sizing: border-box;
  font-family: inherit;
}

.ffc-root {
  --ffc-bg: #ffffff;
  --ffc-surface: #f3f4f6;
  --ffc-surface-hover: #e5e7eb;
  --ffc-input-bg: #ffffff;
  --ffc-border: #d1d5db;
  --ffc-text: #111827;
  --ffc-muted: #6b7280;
  --ffc-accent: #0060df;
  --ffc-accent-hover: #0250bb;
  --ffc-accent-text: #ffffff;
  --ffc-danger: #dc2626;
  --ffc-success: #15803d;
  --ffc-warn: #b45309;
  --ffc-shadow: 0 12px 32px rgba(0, 0, 0, 0.22), 0 2px 8px rgba(0, 0, 0, 0.12);

  width: 280px;
  background: var(--ffc-bg);
  color: var(--ffc-text);
  border: 1px solid var(--ffc-border);
  border-radius: 10px;
  padding: 10px;
  box-shadow: var(--ffc-shadow);
  display: flex;
  flex-direction: column;
  gap: 9px;
  user-select: none;
  outline: none;
}

.ffc-root.ffc-mode-popup {
  width: 100%;
  border: none;
  border-radius: 0;
  box-shadow: none;
  padding: 10px 12px 12px;
}

@media (prefers-color-scheme: dark) {
  .ffc-root:not([data-theme="light"]) {
    --ffc-bg: #23222b;
    --ffc-surface: #2b2a33;
    --ffc-surface-hover: #3a3944;
    --ffc-input-bg: #1c1b22;
    --ffc-border: #4a4956;
    --ffc-text: #f9fafb;
    --ffc-muted: #a1a1aa;
    --ffc-accent: #0a84ff;
    --ffc-accent-hover: #3399ff;
    --ffc-accent-text: #ffffff;
    --ffc-danger: #f87171;
    --ffc-success: #4ade80;
    --ffc-warn: #fbbf24;
    --ffc-shadow: 0 14px 36px rgba(0, 0, 0, 0.55), 0 2px 10px rgba(0, 0, 0, 0.35);
  }
}

.ffc-root[data-theme="dark"] {
  --ffc-bg: #23222b;
  --ffc-surface: #2b2a33;
  --ffc-surface-hover: #3a3944;
  --ffc-input-bg: #1c1b22;
  --ffc-border: #4a4956;
  --ffc-text: #f9fafb;
  --ffc-muted: #a1a1aa;
  --ffc-accent: #0a84ff;
  --ffc-accent-hover: #3399ff;
  --ffc-accent-text: #ffffff;
  --ffc-danger: #f87171;
  --ffc-success: #4ade80;
  --ffc-warn: #fbbf24;
  --ffc-shadow: 0 14px 36px rgba(0, 0, 0, 0.55), 0 2px 10px rgba(0, 0, 0, 0.35);
}

.ffc-root :focus-visible {
  outline: 2px solid var(--ffc-accent);
  outline-offset: 1px;
}

/* 2D Saturation / Value Pad */
.ffc-sv-pad {
  position: relative;
  width: 100%;
  height: 150px;
  border-radius: 6px;
  overflow: hidden;
  cursor: crosshair;
  touch-action: none;
  box-shadow: inset 0 0 0 1px rgba(128, 128, 128, 0.28);
  background-color: #ff0000;
}

.ffc-sv-white {
  position: absolute;
  inset: 0;
  background: linear-gradient(to right, #ffffff, rgba(255, 255, 255, 0));
  pointer-events: none;
}

.ffc-sv-black {
  position: absolute;
  inset: 0;
  background: linear-gradient(to top, #000000, rgba(0, 0, 0, 0));
  pointer-events: none;
}

.ffc-sv-thumb {
  position: absolute;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  transform: translate(-50%, -50%);
  border: 2px solid #ffffff;
  box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.55), inset 0 0 0 1px rgba(0, 0, 0, 0.35);
  pointer-events: none;
}

.ffc-sv-thumb.is-light {
  border-color: #111827;
  box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.75);
}

/* Controls Row: Comparison Swatch + Hue Slider + Tool Buttons */
.ffc-controls-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.ffc-compare {
  display: flex;
  width: 34px;
  height: 26px;
  border-radius: 6px;
  overflow: hidden;
  flex-shrink: 0;
  border: 1px solid var(--ffc-border);
}

.ffc-compare-half {
  flex: 1;
  height: 100%;
  border: none;
  padding: 0;
  margin: 0;
  cursor: pointer;
}

.ffc-compare-current {
  cursor: default;
}

.ffc-hue-wrap {
  flex: 1;
  display: flex;
  align-items: center;
  padding: 4px 0;
}

.ffc-hue-slider {
  position: relative;
  width: 100%;
  height: 12px;
  border-radius: 999px;
  cursor: pointer;
  touch-action: none;
  box-shadow: inset 0 0 0 1px rgba(128, 128, 128, 0.3);
  background: linear-gradient(
    to right,
    #ff0000 0%,
    #ffff00 17%,
    #00ff00 33%,
    #00ffff 50%,
    #0000ff 67%,
    #ff00ff 83%,
    #ff0000 100%
  );
}

.ffc-hue-thumb {
  position: absolute;
  top: 50%;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  transform: translate(-50%, -50%);
  background: #ffffff;
  border: 2px solid #ffffff;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.55), 0 0 0 1px rgba(0, 0, 0, 0.3);
  pointer-events: none;
}

.ffc-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 26px;
  padding: 0;
  border: 1px solid var(--ffc-border);
  border-radius: 6px;
  background: var(--ffc-surface);
  color: var(--ffc-text);
  cursor: pointer;
  flex-shrink: 0;
  transition: background-color 0.12s ease, border-color 0.12s ease;
}

.ffc-icon-btn:hover {
  background: var(--ffc-surface-hover);
}

.ffc-icon-btn svg {
  width: 14px;
  height: 14px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}

/* Primary HEX Copy / Paste Row */
.ffc-hex-section {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.ffc-hex-row {
  display: flex;
  align-items: stretch;
  gap: 5px;
}

.ffc-hex-field-wrap {
  position: relative;
  flex: 1;
  display: flex;
  align-items: center;
}

.ffc-hex-tag {
  position: absolute;
  left: 8px;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.04em;
  color: var(--ffc-muted);
  pointer-events: none;
}

.ffc-hex-input {
  width: 100%;
  height: 30px;
  padding: 0 8px 0 38px;
  border: 1px solid var(--ffc-border);
  border-radius: 6px;
  background: var(--ffc-input-bg);
  color: var(--ffc-text);
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 12.5px;
  font-weight: 600;
  letter-spacing: 0.02em;
  user-select: text;
}

.ffc-hex-input.is-invalid {
  border-color: var(--ffc-danger);
}

.ffc-action-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  height: 30px;
  padding: 0 9px;
  border: 1px solid var(--ffc-border);
  border-radius: 6px;
  background: var(--ffc-surface);
  color: var(--ffc-text);
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 0.12s ease, border-color 0.12s ease, color 0.12s ease;
}

.ffc-action-btn:hover {
  background: var(--ffc-surface-hover);
}

.ffc-action-btn.is-copied {
  border-color: var(--ffc-success);
  color: var(--ffc-success);
}

.ffc-action-btn svg {
  width: 13px;
  height: 13px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.ffc-status {
  min-height: 15px;
  font-size: 11px;
  color: var(--ffc-muted);
  padding: 0 2px;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.ffc-status[data-kind="success"] {
  color: var(--ffc-success);
}

.ffc-status[data-kind="warn"] {
  color: var(--ffc-warn);
}

.ffc-status[data-kind="error"] {
  color: var(--ffc-danger);
}

.ffc-status.is-empty {
  display: none;
}

/* Secondary RGB / HSL Mode Section */
.ffc-secondary-section {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 7px;
  border-radius: 7px;
  background: var(--ffc-surface);
  border: 1px solid var(--ffc-border);
}

.ffc-mode-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.ffc-segmented {
  display: inline-flex;
  background: var(--ffc-input-bg);
  border: 1px solid var(--ffc-border);
  border-radius: 6px;
  padding: 2px;
  gap: 2px;
}

.ffc-seg-btn {
  border: none;
  border-radius: 4px;
  background: transparent;
  color: var(--ffc-muted);
  font-size: 11px;
  font-weight: 600;
  padding: 2px 9px;
  cursor: pointer;
}

.ffc-seg-btn.is-active {
  background: var(--ffc-accent);
  color: var(--ffc-accent-text);
}

.ffc-copy-css-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  border: 1px solid var(--ffc-border);
  border-radius: 5px;
  background: var(--ffc-input-bg);
  color: var(--ffc-text);
  font-size: 11px;
  font-weight: 500;
  padding: 3px 7px;
  cursor: pointer;
}

.ffc-copy-css-btn:hover {
  background: var(--ffc-surface-hover);
}

.ffc-copy-css-btn.is-copied {
  border-color: var(--ffc-success);
  color: var(--ffc-success);
}

.ffc-fields-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 6px;
}

.ffc-num-field {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.ffc-num-label {
  font-size: 10px;
  font-weight: 600;
  color: var(--ffc-muted);
  text-align: center;
}

.ffc-num-input {
  width: 100%;
  height: 26px;
  padding: 0 4px;
  border: 1px solid var(--ffc-border);
  border-radius: 5px;
  background: var(--ffc-input-bg);
  color: var(--ffc-text);
  text-align: center;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 12px;
  user-select: text;
}

/* Swatches Section */
.ffc-swatches-section {
  display: flex;
  flex-direction: column;
  gap: 6px;
  border-top: 1px solid var(--ffc-border);
  padding-top: 8px;
}

.ffc-swatch-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.ffc-tabs {
  display: inline-flex;
  gap: 2px;
}

.ffc-tab-btn {
  border: none;
  border-radius: 5px;
  background: transparent;
  color: var(--ffc-muted);
  font-size: 11px;
  font-weight: 600;
  padding: 3px 7px;
  cursor: pointer;
}

.ffc-tab-btn:hover {
  background: var(--ffc-surface);
  color: var(--ffc-text);
}

.ffc-tab-btn.is-active {
  background: var(--ffc-surface);
  color: var(--ffc-text);
  box-shadow: inset 0 0 0 1px var(--ffc-border);
}

.ffc-mini-btn {
  border: 1px solid var(--ffc-border);
  border-radius: 5px;
  background: var(--ffc-surface);
  color: var(--ffc-text);
  font-size: 11px;
  font-weight: 600;
  padding: 2px 7px;
  cursor: pointer;
  height: 22px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.ffc-mini-btn:hover {
  background: var(--ffc-surface-hover);
}

.ffc-mini-btn.is-primary {
  background: var(--ffc-accent);
  border-color: var(--ffc-accent);
  color: var(--ffc-accent-text);
}

.ffc-palette-bar {
  display: flex;
  align-items: center;
  gap: 4px;
}

.ffc-select {
  flex: 1;
  min-width: 0;
  height: 24px;
  padding: 0 6px;
  border: 1px solid var(--ffc-border);
  border-radius: 5px;
  background: var(--ffc-input-bg);
  color: var(--ffc-text);
  font-size: 11.5px;
}

.ffc-inline-form {
  display: flex;
  align-items: center;
  gap: 4px;
}

.ffc-inline-input {
  flex: 1;
  min-width: 0;
  height: 24px;
  padding: 0 7px;
  border: 1px solid var(--ffc-border);
  border-radius: 5px;
  background: var(--ffc-input-bg);
  color: var(--ffc-text);
  font-size: 11.5px;
  user-select: text;
}

.ffc-swatch-grid {
  display: grid;
  grid-template-columns: repeat(8, 1fr);
  gap: 5px;
}

.ffc-swatch-item {
  position: relative;
  width: 100%;
  aspect-ratio: 1;
}

.ffc-swatch {
  width: 100%;
  height: 100%;
  padding: 0;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  box-shadow: inset 0 0 0 1px rgba(128, 128, 128, 0.35);
  transition: transform 0.1s ease;
}

.ffc-swatch:hover {
  transform: scale(1.08);
}

.ffc-swatch.is-selected {
  box-shadow: 0 0 0 2px var(--ffc-bg), 0 0 0 3.5px var(--ffc-accent);
}

.ffc-swatch-remove {
  position: absolute;
  top: -4px;
  right: -4px;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  border: 1px solid var(--ffc-border);
  background: var(--ffc-bg);
  color: var(--ffc-text);
  font-size: 10px;
  line-height: 1;
  padding: 0;
  display: none;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.ffc-swatch-item:hover .ffc-swatch-remove,
.ffc-swatch-item:focus-within .ffc-swatch-remove {
  display: flex;
}

.ffc-empty-msg {
  font-size: 11px;
  color: var(--ffc-muted);
  padding: 4px 2px;
}

/* Footer (when liveUpdate is disabled) */
.ffc-footer {
  display: flex;
  justify-content: flex-end;
  gap: 6px;
  border-top: 1px solid var(--ffc-border);
  padding-top: 8px;
}

.ffc-footer-btn {
  height: 27px;
  padding: 0 12px;
  border-radius: 6px;
  border: 1px solid var(--ffc-border);
  background: var(--ffc-surface);
  color: var(--ffc-text);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.ffc-footer-btn:hover {
  background: var(--ffc-surface-hover);
}

.ffc-footer-btn.is-primary {
  background: var(--ffc-accent);
  border-color: var(--ffc-accent);
  color: var(--ffc-accent-text);
}

.ffc-footer-btn.is-primary:hover {
  background: var(--ffc-accent-hover);
}

.is-hidden {
  display: none !important;
}
`;
})(typeof globalThis !== 'undefined' ? globalThis : window);
