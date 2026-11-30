# Firefox Add-ons (AMO) Store Listing Copy

Use the copy below when submitting **FFColor** to [addons.mozilla.org](https://addons.mozilla.org/developers/).

---

## Short Summary (230 / 250 characters max)

```text
Replace Firefox's native color picker with a modern, theme-aware picker built for fast manual entry: 1-click HEX copy/paste, RGB & HSL fields, smart CSS color paste, a pixel-magnifier eyedropper, recent colors, and saved palettes.
```

---

## Long Description (AMO Markdown — No HTML Tags)

Copy the Markdown block below directly into the AMO **Description** field:

```markdown
**FFColor** replaces Firefox's default OS color picker on `<input type="color">` elements with an instant, modern picker designed for effortless manual color entry—especially **copying and pasting HEX color codes**.

### Key Features

* **1-Click HEX Copy & Paste**: Opening any color input automatically focuses and selects the HEX field so `Click -> Ctrl+V -> Enter` or `Click -> Ctrl+C -> Esc` takes a fraction of a second. Dedicated **Paste** and **Copy** buttons sit right beside the HEX input.
* **Smart CSS Color Paste**: Paste 3-, 4-, 6-, or 8-digit HEX codes (with or without `#`), `rgb()` / `rgba()`, `hsl()` / `hsla()`, or any of the **148 standard CSS named colors** (such as `rebeccapurple` or `tomato`) and FFColor parses and applies the color automatically.
* **RGB & HSL Manual Inputs**: Switch between **RGB** and **HSL** numeric fields anytime, with 1-click `Copy rgb()` and `Copy hsl()` buttons.
* **Visual Picker & Quick Revert**: Smooth 2D Saturation/Brightness pad, Hue slider with full keyboard arrow navigation, and a split **Original / Current** comparison swatch (click the original half to revert immediately).
* **In-Page Pixel Eyedropper**: Sample any pixel color from the active tab using an 11×11 zoomed magnifier loupe and live `#rrggbb` readout.
* **Recent Colors, Custom Palettes & Page Presets**: Automatically tracks up to 16 recent colors, lets you create and manage custom swatch palettes, and surfaces page-defined `<datalist>` presets when available.
* **Native System Picker Fallback**: Hold `Alt+Click` (or `Shift+Click`, configurable) or click the **System Picker** button inside the popover whenever you want Firefox's built-in OS color dialog.
* **Toolbar Popup & Controls**: Toggle FFColor globally or per-website, switch themes (**Auto**, **Light**, or **Dark**), enable uppercase HEX codes, toggle live-update vs. explicit Apply/Cancel mode, or run the standalone picker and eyedropper from the toolbar.

### Privacy & Permissions

FFColor runs **100% locally** in your browser. It collects no personal or technical data, contains no analytics or telemetry, and makes **zero external network requests**.

* **Access your data for all websites** (`<all_urls>`): Required to intercept `<input type="color">` elements on any page you visit and to sample pixels with the in-page eyedropper.
* **Input data to the clipboard / Get data from the clipboard** (`clipboardWrite` / `clipboardRead`): Used strictly when you click the **Copy** or **Paste** buttons (or use the standalone eyedropper).
* **Store unlimited/local data** (`storage`): Saves your preferences, recent colors, custom palettes, and disabled-site list locally in your Firefox profile.
* **Access active tab** (`activeTab`): Used by the toolbar popup to detect the active website hostname and launch the standalone eyedropper.

Source code and issue tracker: [https://github.com/jruhlman09/FFColor](https://github.com/jruhlman09/FFColor)
```

---

## Suggested AMO Metadata

* **Categories**: `Appearance`, `Web Development`
* **License**: `MIT License`
* **Tags**: `color picker`, `hex`, `eyedropper`, `css`, `web development`
* **Homepage / Support URL**: `https://github.com/jruhlman09/FFColor`
* **Support Email / Issues**: `https://github.com/jruhlman09/FFColor/issues`

---

## Notes for AMO Reviewers

```text
FFColor is a zero-build vanilla JavaScript Manifest V3 extension—there is no bundler, transpiler, minification, or obfuscation; all source files inside the archive are direct, human-readable ES2022 JS/HTML/CSS.

No remote code is loaded or executed, and the extension makes zero network requests (`data_collection_permissions.required: ["none"]`).

Permission justifications:
- <all_urls> (host_permissions + content_scripts): Replaces native <input type="color"> elements across arbitrary websites (including iframes and Shadow DOM) and supports captureVisibleTab for the user-initiated pixel eyedropper.
- clipboardRead / clipboardWrite: Powers the explicit user-triggered "Paste" and "Copy" buttons inside the Shadow DOM picker (including fallback via the secure moz-extension:// background event page on non-HTTPS origins) and copies the sampled color when using the toolbar eyedropper.
- storage: Persists user settings, disabled hostnames, recent colors (max 16), and custom palettes locally via browser.storage.local.
- activeTab: Reads the active tab's hostname in the toolbar popup for the per-site toggle and launches the standalone eyedropper on user click.

All DOM rendering uses document.createElement / textContent / createElementNS inside an isolated Shadow DOM (zero innerHTML, zero eval/Function, zero execCommand).
```
