#!/usr/bin/env python3
"""Zero-dependency headless Firefox automated unit + E2E test runner for FFColor."""

import functools
import http.server
import json
import os
import shutil
import socket
import subprocess
import sys
import tempfile
import threading
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
GECKODRIVER_BINARY = shutil.which("geckodriver") or "/snap/bin/geckodriver"


def resolve_firefox_binary() -> str | None:
    snap_bin = Path("/snap/firefox/current/usr/lib/firefox/firefox")
    if "/snap/" in GECKODRIVER_BINARY and snap_bin.exists():
        return str(snap_bin)
    env_bin = os.environ.get("FIREFOX_BINARY")
    if env_bin and Path(env_bin).exists():
        return env_bin
    sys_bin = shutil.which("firefox")
    if sys_bin and not Path(sys_bin).is_symlink():
        # Avoid wrapper shell scripts; let geckodriver auto-detect if needed
        with open(sys_bin, "rb") as f:
            if f.read(4) == b"\x7fELF":
                return sys_bin
    return None


FIREFOX_BINARY = resolve_firefox_binary()


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format, *args):  # noqa: A002
        pass


def find_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


class WebDriverClient:
    def __init__(self, base_url: str, session_id: str) -> None:
        self.base_url = base_url.rstrip("/")
        self.session_id = session_id

    @classmethod
    def request(cls, base_url: str, method: str, path: str, body: dict | None = None) -> dict:
        data = json.dumps(body).encode("utf-8") if body is not None else None
        req = urllib.request.Request(
            f"{base_url}{path}",
            data=data,
            method=method,
            headers={"Content-Type": "application/json"} if data is not None else {},
        )
        try:
            with urllib.request.urlopen(req, timeout=30) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            err_body = exc.read().decode("utf-8", errors="replace")
            raise RuntimeError(f"WebDriver HTTP {exc.code} on {method} {path}: {err_body}") from exc

    @classmethod
    def create_session(cls, base_url: str) -> "WebDriverClient":
        ff_opts: dict = {"args": ["-headless", "-width=1280", "-height=900"]}
        if FIREFOX_BINARY:
            ff_opts["binary"] = FIREFOX_BINARY
        caps = {
            "capabilities": {
                "alwaysMatch": {
                    "browserName": "firefox",
                    "moz:firefoxOptions": ff_opts,
                }
            }
        }
        res = cls.request(base_url, "POST", "/session", caps)
        session_id = res["value"]["sessionId"]
        return cls(base_url, session_id)

    def delete(self) -> None:
        try:
            self.request(self.base_url, "DELETE", f"/session/{self.session_id}")
        except Exception:
            pass

    def install_addon(self, path: Path) -> str:
        res = self.request(
            self.base_url,
            "POST",
            f"/session/{self.session_id}/moz/addon/install",
            {"path": str(path), "temporary": True},
        )
        return res["value"]

    def get(self, url: str) -> None:
        self.request(self.base_url, "POST", f"/session/{self.session_id}/url", {"url": url})

    def execute(self, script: str, args: list | None = None):
        res = self.request(
            self.base_url,
            "POST",
            f"/session/{self.session_id}/execute/sync",
            {"script": script, "args": args or []},
        )
        return res.get("value")

    def click_element(self, elem_ref: dict) -> None:
        elem_id = elem_ref["element-6066-11e4-a52e-4f735466cecf"]
        self.request(
            self.base_url,
            "POST",
            f"/session/{self.session_id}/element/{elem_id}/click",
            {},
        )

    def send_keys_to_element(self, elem_ref: dict, text: str) -> None:
        elem_id = elem_ref["element-6066-11e4-a52e-4f735466cecf"]
        self.request(
            self.base_url,
            "POST",
            f"/session/{self.session_id}/element/{elem_id}/value",
            {"text": text},
        )

    def clear_element(self, elem_ref: dict) -> None:
        elem_id = elem_ref["element-6066-11e4-a52e-4f735466cecf"]
        self.request(
            self.base_url,
            "POST",
            f"/session/{self.session_id}/element/{elem_id}/clear",
            {},
        )

    def pointer_click_at(self, x: int, y: int) -> None:
        self.request(
            self.base_url,
            "POST",
            f"/session/{self.session_id}/actions",
            {
                "actions": [
                    {
                        "type": "pointer",
                        "id": "mouse",
                        "parameters": {"pointerType": "mouse"},
                        "actions": [
                            {"type": "pointerMove", "duration": 0, "x": x, "y": y, "origin": "viewport"},
                            {"type": "pointerDown", "button": 0},
                            {"type": "pointerUp", "button": 0},
                        ],
                    }
                ]
            },
        )

    def press_key(self, key: str) -> None:
        self.request(
            self.base_url,
            "POST",
            f"/session/{self.session_id}/actions",
            {
                "actions": [
                    {
                        "type": "key",
                        "id": "keyboard",
                        "actions": [
                            {"type": "keyDown", "value": key},
                            {"type": "keyUp", "value": key},
                        ],
                    }
                ]
            },
        )

    def type_keys(self, text: str) -> None:
        key_actions = []
        for ch in text:
            key_actions.append({"type": "keyDown", "value": ch})
            key_actions.append({"type": "keyUp", "value": ch})
        self.request(
            self.base_url,
            "POST",
            f"/session/{self.session_id}/actions",
            {
                "actions": [
                    {
                        "type": "key",
                        "id": "keyboard",
                        "actions": key_actions,
                    }
                ]
            },
        )

    def press_ctrl_v(self) -> None:
        self.request(
            self.base_url,
            "POST",
            f"/session/{self.session_id}/actions",
            {
                "actions": [
                    {
                        "type": "key",
                        "id": "keyboard",
                        "actions": [
                            {"type": "keyDown", "value": "\uE009"},
                            {"type": "keyDown", "value": "v"},
                            {"type": "keyUp", "value": "v"},
                            {"type": "keyUp", "value": "\uE009"},
                        ],
                    }
                ]
            },
        )

    def switch_to_frame(self, frame_elem_ref: dict | None) -> None:
        self.request(
            self.base_url,
            "POST",
            f"/session/{self.session_id}/frame",
            {"id": frame_elem_ref},
        )

    def wait_until(self, predicate, timeout: float = 6.0, msg: str = "Condition timed out"):
        deadline = time.time() + timeout
        last_err = None
        while time.time() < deadline:
            try:
                val = predicate()
                if val:
                    return val
            except Exception as exc:
                last_err = exc
            time.sleep(0.08)
        raise AssertionError(f"{msg}" + (f" (last error: {last_err})" if last_err else ""))


def assert_eq(actual, expected, label: str) -> None:
    if actual != expected:
        raise AssertionError(f"{label}: expected {expected!r}, got {actual!r}")


def run_unit_tests(driver: WebDriverClient, base_http: str) -> None:
    print("-> Running ColorMath unit tests in Firefox...")
    driver.get(f"{base_http}/tests/unit_tests.html")
    results = driver.wait_until(
        lambda: driver.execute("return window.__UNIT_TEST_RESULTS__ || null;"),
        msg="Unit test results did not populate",
    )
    print(f"   Unit tests: {results['passed']}/{results['total']} passed, {results['failed']} failed")
    if results["failed"] != 0:
        for f in results["failures"]:
            print(f"   {f}")
        raise AssertionError("Unit tests failed")


def set_clipboard_via_click(driver: WebDriverClient, text: str) -> None:
    btn = driver.execute(
        """
        let ta = document.getElementById('__test_clip_ta');
        let btn = document.getElementById('__test_clip_btn');
        if (!ta) {
          ta = document.createElement('textarea');
          ta.id = '__test_clip_ta';
          ta.style.cssText = 'position:fixed;left:0;top:0;width:10px;height:10px;opacity:0.01;';
          btn = document.createElement('button');
          btn.id = '__test_clip_btn';
          btn.type = 'button';
          btn.textContent = 'Copy';
          btn.style.cssText = 'position:fixed;left:16px;top:0;width:24px;height:16px;opacity:0.01;';
          btn.addEventListener('click', () => {
            ta.select();
            document.execCommand('copy');
          });
          document.body.appendChild(ta);
          document.body.appendChild(btn);
        }
        ta.value = arguments[0];
        return btn;
        """,
        [text],
    )
    driver.click_element(btn)


def get_popover_elem(driver: WebDriverClient, selector: str):
    return driver.execute(
        """
        const host = document.querySelector('ffcolor-popover-host');
        if (!host || !host.shadowRoot) return null;
        return host.shadowRoot.querySelector(arguments[0]);
        """,
        [selector],
    )


def replace_popover_input_and_enter(driver: WebDriverClient, selector: str, text: str) -> None:
    driver.execute(
        """
        const host = document.querySelector('ffcolor-popover-host');
        const el = host && host.shadowRoot ? host.shadowRoot.querySelector(arguments[0]) : null;
        if (!el) throw new Error('Popover input not found: ' + arguments[0]);
        el.focus();
        el.select();
        """,
        [selector],
    )
    driver.type_keys("\uE003" + text + "\uE006")


def get_popover_open(driver: WebDriverClient) -> bool:
    return bool(driver.execute("return Boolean(document.querySelector('ffcolor-popover-host'));"))


def wait_for_popover(driver: WebDriverClient, open_state: bool = True) -> None:
    try:
        driver.wait_until(
            lambda: get_popover_open(driver) is open_state,
            msg=f"Expected popover open={open_state}",
        )
    except AssertionError as exc:
        diag = driver.execute(
            """
            const host = document.querySelector('ffcolor-popover-host');
            if (!host || !host.shadowRoot) return { open: false };
            const hex = host.shadowRoot.querySelector('[data-ffc="hex-input"]');
            const st = host.shadowRoot.querySelector('[data-ffc="status"]');
            return {
              open: true,
              hexVal: hex ? hex.value : null,
              status: st ? st.textContent : null,
              activeTag: host.shadowRoot.activeElement ? host.shadowRoot.activeElement.tagName : null
            };
            """
        )
        raise AssertionError(f"{exc} | diag={diag}") from exc


def run_e2e_tests(driver: WebDriverClient, base_http: str) -> None:
    print("-> Loading interactive fixture with FFColor extension installed...")
    driver.get(f"{base_http}/tests/fixture.html")
    driver.wait_until(
        lambda: driver.execute("return document.readyState === 'complete' && Boolean(document.getElementById('basic'));"),
        msg="fixture.html did not finish loading",
    )
    time.sleep(0.25)

    # 1. Click #basic -> custom popover opens and HEX input is focused + selected
    print("-> Testing #basic input interception & HEX focus/selection...")
    basic_el = driver.execute("return document.getElementById('basic');")
    driver.click_element(basic_el)
    wait_for_popover(driver, True)

    hex_state = driver.execute(
        """
        const host = document.querySelector('ffcolor-popover-host');
        const hex = host.shadowRoot.querySelector('[data-ffc="hex-input"]');
        return {
          value: hex.value,
          isFocused: host.shadowRoot.activeElement === hex,
          selectedLen: hex.selectionEnd - hex.selectionStart
        };
        """
    )
    assert_eq(hex_state["value"], "#ff0000", "Initial HEX value")
    assert_eq(hex_state["isFocused"], True, "HEX input auto-focused")
    assert_eq(hex_state["selectedLen"], 7, "HEX input auto-selected")

    # 2. Type 3-digit hex '#0f8' and press Enter -> expands to #00ff88 and fires input + change
    print("-> Testing HEX typing + Enter commit...")
    replace_popover_input_and_enter(driver, '[data-ffc="hex-input"]', "#0f8")
    wait_for_popover(driver, False)

    basic_after = driver.execute(
        """
        return {
          val: document.getElementById('basic').value,
          ic: Number(document.getElementById('basic-input-count').textContent),
          cc: Number(document.getElementById('basic-change-count').textContent)
        };
        """
    )
    assert_eq(basic_after["val"], "#00ff88", "#basic updated from #0f8")
    assert basic_after["ic"] >= 1, "Expected input event to fire"
    assert_eq(basic_after["cc"], 1, "Expected 1 change event on commit")

    # 3. Smart paste via real Ctrl+V and 1-click Paste button: named, rgb(), hsl(), 8-digit hex
    print("-> Testing smart paste (named, rgb(), hsl(), 8-digit hex)...")
    paste_cases = [
        ("rebeccapurple", "#663399", False, "ctrl_v"),
        ("rgb(10, 200, 120)", "#0ac878", False, "button"),
        ("hsl(240, 100%, 50%)", "#0000ff", False, "ctrl_v"),
        ("#ff573380", "#ff5733", True, "button"),
    ]
    for pasted, expected_hex, expect_alpha_warn, method in paste_cases:
        set_clipboard_via_click(driver, pasted)
        driver.click_element(basic_el)
        wait_for_popover(driver, True)
        if method == "ctrl_v":
            driver.press_ctrl_v()
        else:
            paste_btn = get_popover_elem(driver, '[data-ffc="paste-btn"]')
            driver.click_element(paste_btn)

        driver.wait_until(
            lambda exp=expected_hex: driver.execute("return document.getElementById('basic').value === arguments[0];", [exp]),
            msg=f"Smart paste ({method}) '{pasted}' did not update #basic to {expected_hex}",
        )
        res = driver.execute(
            """
            const host = document.querySelector('ffcolor-popover-host');
            const hex = host.shadowRoot.querySelector('[data-ffc="hex-input"]');
            const status = host.shadowRoot.querySelector('[data-ffc="status"]');
            return {
              hexVal: hex.value,
              inputVal: document.getElementById('basic').value,
              statusText: status ? status.textContent : ''
            };
            """
        )
        assert_eq(res["hexVal"], expected_hex, f"Paste '{pasted}' hex input")
        assert_eq(res["inputVal"], expected_hex, f"Paste '{pasted}' synced <input>")
        if expect_alpha_warn:
            assert "alpha" in res["statusText"].lower(), f"Expected alpha notice, got {res['statusText']!r}"
        driver.press_key("\uE00C")
        wait_for_popover(driver, False)

    # Re-open for Copy/Paste button + RGB/HSL/Palette checks
    driver.click_element(basic_el)
    wait_for_popover(driver, True)

    # 4. Copy & Paste buttons inside popover
    print("-> Testing 1-click Copy and Paste buttons...")
    copy_btn = get_popover_elem(driver, '[data-ffc="copy-btn"]')
    driver.click_element(copy_btn)
    driver.wait_until(
        lambda: driver.execute(
            """
            const host = document.querySelector('ffcolor-popover-host');
            const btn = host.shadowRoot.querySelector('[data-ffc="copy-btn"]');
            const st = host.shadowRoot.querySelector('[data-ffc="status"]');
            return (btn && btn.classList.contains('is-copied')) || (st && st.textContent.includes('Copied'));
            """
        ),
        msg="Copy button did not indicate copy success",
    )

    # Change color to #111111 via RGB inputs, then click Paste button to restore #ff5733 from clipboard
    driver.execute(
        """
        const host = document.querySelector('ffcolor-popover-host');
        const r = host.shadowRoot.querySelector('[data-ffc="rgb-r"]');
        const g = host.shadowRoot.querySelector('[data-ffc="rgb-g"]');
        const b = host.shadowRoot.querySelector('[data-ffc="rgb-b"]');
        r.value = '17'; r.dispatchEvent(new Event('input', { bubbles: true }));
        g.value = '17'; g.dispatchEvent(new Event('input', { bubbles: true }));
        b.value = '17'; b.dispatchEvent(new Event('input', { bubbles: true }));
        """
    )
    assert_eq(driver.execute("return document.getElementById('basic').value;"), "#111111", "RGB fields sync to #111111")

    paste_btn = get_popover_elem(driver, '[data-ffc="paste-btn"]')
    driver.click_element(paste_btn)
    driver.wait_until(
        lambda: driver.execute("return document.getElementById('basic').value === '#ff5733';"),
        msg="1-click Paste button did not restore copied #ff5733 from clipboard",
    )

    # 5. HSL inputs sync
    print("-> Testing HSL numeric inputs...")
    hsl_tab = get_popover_elem(driver, '[data-ffc="mode-hsl"]')
    driver.click_element(hsl_tab)
    driver.execute(
        """
        const host = document.querySelector('ffcolor-popover-host');
        const h = host.shadowRoot.querySelector('[data-ffc="hsl-h"]');
        const s = host.shadowRoot.querySelector('[data-ffc="hsl-s"]');
        const l = host.shadowRoot.querySelector('[data-ffc="hsl-l"]');
        h.value = '120'; h.dispatchEvent(new Event('input', { bubbles: true }));
        s.value = '100'; s.dispatchEvent(new Event('input', { bubbles: true }));
        l.value = '50'; l.dispatchEvent(new Event('input', { bubbles: true }));
        """
    )
    assert_eq(driver.execute("return document.getElementById('basic').value;"), "#00ff00", "HSL(120,100,50) syncs to #00ff00")

    # 6. Recent colors + Palettes persistence
    print("-> Testing Palettes + Recent colors persistence...")
    pal_tab = get_popover_elem(driver, '[data-ffc="tab-palettes"]')
    driver.click_element(pal_tab)
    pal_new = get_popover_elem(driver, '[data-ffc="palette-new-btn"]')
    driver.click_element(pal_new)
    replace_popover_input_and_enter(driver, '[data-ffc="palette-new-input"]', "Test Brand")
    driver.wait_until(
        lambda: driver.execute(
            """
            const host = document.querySelector('ffcolor-popover-host');
            const sel = host.shadowRoot.querySelector('[data-ffc="palette-select"]');
            return sel && Array.from(sel.options).some(o => o.textContent.includes('Test Brand'));
            """
        ),
        msg="New palette 'Test Brand' not created",
    )
    pal_add = get_popover_elem(driver, '[data-ffc="palette-add-btn"]')
    driver.click_element(pal_add)
    driver.wait_until(
        lambda: driver.execute(
            """
            const host = document.querySelector('ffcolor-popover-host');
            return Boolean(host.shadowRoot.querySelector('.ffc-swatch[data-hex="#00ff00"]'));
            """
        ),
        msg="Saved swatch #00ff00 did not appear in Test Brand palette",
    )

    # Close via Escape -> commits recent color #00ff00
    driver.press_key("\uE00C")
    wait_for_popover(driver, False)

    # 7. <label> trigger
    print("-> Testing <label> trigger...")
    label_el = driver.execute("return document.getElementById('labeled-trigger');")
    driver.click_element(label_el)
    wait_for_popover(driver, True)
    # Verify Recent tab now contains #00ff00 from previous commit
    recent_has_green = driver.execute(
        """
        const host = document.querySelector('ffcolor-popover-host');
        return Boolean(host.shadowRoot.querySelector('.ffc-swatch[data-hex="#00ff00"]'));
        """
    )
    assert_eq(recent_has_green, True, "Recent colors persisted #00ff00")
    driver.press_key("\uE00C")
    wait_for_popover(driver, False)

    # 8. <datalist> Page presets
    print("-> Testing <datalist> page presets...")
    dl_el = driver.execute("return document.getElementById('with-datalist');")
    driver.click_element(dl_el)
    wait_for_popover(driver, True)
    emerald_swatch = get_popover_elem(driver, '.ffc-swatch[data-hex="#10b981"]')
    assert emerald_swatch is not None, "Expected <datalist> swatch #10b981 under Page tab"
    driver.click_element(emerald_swatch)
    assert_eq(driver.execute("return document.getElementById('with-datalist').value;"), "#10b981", "Datalist swatch applied")
    driver.press_key("\uE00C")
    wait_for_popover(driver, False)

    # 9. Dynamic SPA input
    print("-> Testing dynamically inserted SPA input...")
    add_btn = driver.execute("return document.getElementById('add-dynamic-btn');")
    driver.click_element(add_btn)
    dyn_el = driver.execute("return document.getElementById('dynamic-input');")
    driver.click_element(dyn_el)
    wait_for_popover(driver, True)
    driver.press_key("\uE00C")
    wait_for_popover(driver, False)

    # 10. Open Shadow DOM input
    print("-> Testing Open Shadow DOM input...")
    shadow_input = driver.execute("return document.getElementById('shadow-host').shadowRoot.getElementById('shadow-input');")
    driver.click_element(shadow_input)
    wait_for_popover(driver, True)
    replace_popover_input_and_enter(driver, '[data-ffc="hex-input"]', "#224466")
    wait_for_popover(driver, False)
    assert_eq(
        driver.execute("return document.getElementById('shadow-host').shadowRoot.getElementById('shadow-input').value;"),
        "#224466",
        "Shadow DOM input updated",
    )

    # 11. Top-Layer <dialog> modal input
    print("-> Testing Top-Layer <dialog> modal input & click isolation...")
    open_dlg_btn = driver.execute("return document.getElementById('open-dialog-btn');")
    driver.click_element(open_dlg_btn)
    dlg_input = driver.execute("return document.getElementById('dialog-input');")
    driver.click_element(dlg_input)
    wait_for_popover(driver, True)
    # Click inside popover (mode-hsl) and verify <dialog> stays open!
    hsl_btn = get_popover_elem(driver, '[data-ffc="mode-hsl"]')
    driver.click_element(hsl_btn)
    dlg_still_open = driver.execute("return document.getElementById('test-dialog').open;")
    assert_eq(dlg_still_open, True, "Dialog modal stayed open when clicking inside popover")
    driver.press_key("\uE00C")
    wait_for_popover(driver, False)
    close_dlg_btn = driver.execute("return document.getElementById('close-dialog-btn');")
    driver.click_element(close_dlg_btn)

    # 12. React-style value descriptor spy
    print("-> Testing React-style overridden value descriptor compatibility...")
    react_el = driver.execute("return document.getElementById('react-sim');")
    driver.click_element(react_el)
    wait_for_popover(driver, True)
    replace_popover_input_and_enter(driver, '[data-ffc="hex-input"]', "#9911aa")
    wait_for_popover(driver, False)
    react_res = driver.execute(
        """
        return {
          val: document.getElementById('react-sim').value,
          ev: Number(document.getElementById('react-sim-events').textContent)
        };
        """
    )
    assert_eq(react_res["val"], "#9911aa", "React-sim value updated")
    assert react_res["ev"] >= 1, "React-sim input event fired"

    # 13. Disabled / readonly inputs should NOT open popover
    print("-> Testing disabled/readonly inputs are ignored...")
    driver.execute("document.getElementById('disabled-input').click(); document.getElementById('readonly-input').click();")
    assert_eq(get_popover_open(driver), False, "Disabled/readonly inputs did not open popover")

    # 14. Child <iframe> input
    print("-> Testing child <iframe> color input...")
    frame_el = driver.execute("return document.getElementById('child-frame');")
    driver.switch_to_frame(frame_el)
    driver.wait_until(
        lambda: driver.execute("return document.readyState === 'complete' && Boolean(document.getElementById('iframe-input'));"),
        msg="iframe_fixture.html did not finish loading",
    )
    iframe_inp = driver.execute("return document.getElementById('iframe-input');")
    driver.click_element(iframe_inp)
    wait_for_popover(driver, True)
    replace_popover_input_and_enter(driver, '[data-ffc="hex-input"]', "#44aa88")
    wait_for_popover(driver, False)
    assert_eq(driver.execute("return document.getElementById('iframe-input').value;"), "#44aa88", "Iframe input updated")
    driver.switch_to_frame(None)

    # 15. Eyedropper pixel sampling in headless Firefox
    print("-> Testing Eyedropper pixel capture & sampling...")
    driver.execute("window.scrollTo(0, 0);")
    driver.click_element(basic_el)
    wait_for_popover(driver, True)
    ed_btn = get_popover_elem(driver, '[data-ffc="eyedropper-btn"]')
    driver.click_element(ed_btn)
    driver.wait_until(
        lambda: driver.execute("return Boolean(document.querySelector('ffcolor-eyedropper-host'));"),
        msg="Eyedropper overlay did not mount",
    )
    target_coords = driver.execute(
        """
        const r = document.getElementById('eyedropper-target-blue').getBoundingClientRect();
        return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
        """
    )
    driver.pointer_click_at(target_coords["x"], target_coords["y"])
    driver.wait_until(
        lambda: driver.execute("return !document.querySelector('ffcolor-eyedropper-host');"),
        msg="Eyedropper overlay did not close after click",
    )
    driver.wait_until(
        lambda: driver.execute("return document.getElementById('basic').value === '#0044ff';"),
        msg=f"Eyedropper sampled wrong color: got {driver.execute('return document.getElementById(\"basic\").value;')}",
    )
    print("   Eyedropper accurately sampled #0044ff!")
    driver.press_key("\uE00C")
    wait_for_popover(driver, False)


def main() -> int:
    if not Path(GECKODRIVER_BINARY).exists():
        print(f"ERROR: geckodriver not found at {GECKODRIVER_BINARY}", file=sys.stderr)
        return 1

    xpi_path = ROOT_DIR / "dist" / "ffcolor.xpi"
    if not xpi_path.exists():
        print("-> Building dist/ffcolor.xpi first...")
        subprocess.run([sys.executable, str(ROOT_DIR / "scripts" / "package.py")], check=True)

    http_port = find_free_port()
    wd_port = find_free_port()

    handler = functools.partial(QuietHandler, directory=str(ROOT_DIR))
    server = http.server.ThreadingHTTPServer(("127.0.0.1", http_port), handler)
    server_thread = threading.Thread(target=server.serve_forever, daemon=True)
    server_thread.start()

    gd_log = tempfile.NamedTemporaryFile(prefix="ffcolor-gd-", suffix=".log", delete=False)
    gd_proc = subprocess.Popen(
        [GECKODRIVER_BINARY, "--port", str(wd_port)],
        stdout=gd_log,
        stderr=subprocess.STDOUT,
    )

    driver = None
    try:
        wd_url = f"http://127.0.0.1:{wd_port}"
        deadline = time.time() + 10.0
        while time.time() < deadline:
            try:
                WebDriverClient.request(wd_url, "GET", "/status")
                break
            except Exception:
                time.sleep(0.1)
        else:
            raise RuntimeError("geckodriver failed to start")

        driver = WebDriverClient.create_session(wd_url)
        base_http = f"http://127.0.0.1:{http_port}"

        run_unit_tests(driver, base_http)

        print(f"-> Installing {xpi_path.name} into headless Firefox...")
        addon_id = driver.install_addon(xpi_path)
        print(f"   Installed addon id: {addon_id}")

        run_e2e_tests(driver, base_http)
        print("\nALL UNIT AND E2E TESTS PASSED!")
        return 0
    except Exception as exc:
        print(f"\nTEST FAILURE: {exc}", file=sys.stderr)
        return 1
    finally:
        if driver:
            driver.delete()
        try:
            WebDriverClient.request(f"http://127.0.0.1:{wd_port}", "GET", "/shutdown")
        except Exception:
            pass
        try:
            gd_proc.terminate()
            gd_proc.wait(timeout=3)
        except (PermissionError, subprocess.TimeoutExpired):
            try:
                gd_proc.kill()
            except Exception:
                pass
        server.shutdown()
        server.server_close()
        gd_log.close()
        try:
            os.unlink(gd_log.name)
        except OSError:
            pass


if __name__ == "__main__":
    sys.exit(main())
