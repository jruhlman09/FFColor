# FFColor — Enhanced Firefox Color Picker

**FFColor** is a zero-build Firefox Manifest V3 extension that replaces Firefox's native `<input type="color">` picker with a modern, theme-aware Shadow DOM color picker built around fast manual input—especially **copying and pasting HEX color codes**.

## Features

- **1-Click HEX Copy & Paste**:
  - Auto-focuses and selects the HEX input when opened (`Click → Ctrl+V → Enter` or `Click → Ctrl+C → Esc`).
  - Dedicated **Paste** and **Copy** buttons next to the HEX field (works across `https://`, `http://`, and `file://` pages).
  - Smart parser accepts 3/4/6/8-digit HEX (with or without `#`), `rgb()` / `rgba()`, `hsl()` / `hsla()`, and all 148 CSS named colors (e.g. `rebeccapurple`, `tomato`).
- **Visual Picker + Manual Formats**:
  - Smooth 2D Saturation/Brightness pad and Hue slider with keyboard navigation (`Arrow` / `Shift+Arrow`).
  - Segmented **RGB** and **HSL** numeric fields with 1-click `Copy rgb()` / `Copy hsl()`.
  - Split **Original / Current** preview swatch (click Original to revert immediately).
- **In-Page Eyedropper**:
  - Full-viewport pixel sampler with an 11×11 zoomed magnifier loupe and `#rrggbb` readout (works across iframes and HiDPI displays).
- **Swatches & Palettes**:
  - **Recent** colors history (up to 16), custom **Palettes** manager, and automatic **Page** presets when `<input type="color" list="...">` references a `<datalist>`.
- **Toolbar Popup & Native Fallback**:
  - Enable/disable globally or per-site, customize theme (`Auto` / `Light` / `Dark`), uppercase HEX, live-update mode, and bypass shortcut (`Alt+Click` or `Shift+Click`, plus an in-popover **System Picker** button).

## Installing in Firefox

- Download `ffcolor-1.0.0.zip` or `ffcolor.xpi` from the [GitHub Releases](https://github.com/jruhlman09/FFColor/releases) page, **or** load directly from source:
  1. Open Firefox and visit `about:debugging#/runtime/this-firefox`.
  2. Click **Load Temporary Add-on…**.
  3. Select `manifest.json` from the repository root (or `dist/ffcolor.xpi` / `dist/ffcolor-1.0.0.zip`).

## Building & Testing

No Node.js or external dependencies are required—everything runs with Python 3 and Firefox.

```bash
# Regenerate PNG icons (16x16, 32x32, 48x48, 96x96, 128x128)
python3 scripts/generate_icons.py

# Build dist/ffcolor-<version>.zip (for AMO upload) and dist/ffcolor.xpi
python3 scripts/package.py

# Run all ColorMath unit tests + headless Firefox E2E tests
python3 tests/run_tests.py
```

For AMO submission copy (short summary, Markdown description, and reviewer notes), see [docs/AMO_LISTING.md](docs/AMO_LISTING.md).
