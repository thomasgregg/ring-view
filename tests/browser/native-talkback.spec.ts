import { expect, test, type Locator, type Page } from "@playwright/test";
import type { RingView } from "../../src/ring-view";

// The HA player double uses the DOM event contract from frontend 20261125.4.
// Permission stays pending until the test completes it, including on WebKit.
async function openNativeLive(page: Page, language = "en", doorAction?: "open" | "unlock", viewer = false,
  client?: "app" | "browser" | "secure-app") {
  await page.goto(`/demo/?delay=0&lang=${language}`);
  if (client) await page.locator("ring-view").evaluate((element, kind) => {
    Object.defineProperty(window, "isSecureContext", { configurable: true, value: kind === "secure-app" });
    if (kind === "browser") return;
    const calls: unknown[] = [];
    Object.assign(window, { appCalls: calls });
    Object.assign((element as RingView).hass!, { auth: { external: {
      config: { webrtc: { hasCameraMicrophoneStream: true } },
      sendMessage(message: unknown) {
        calls.push(message);
        return new Promise(resolve => window.addEventListener("test-connected", event =>
          resolve({ session_id: (event as CustomEvent).detail }), { once: true }));
      },
      fireMessage(message: unknown) { calls.push(message); },
    } } });
  }, client);
  await page.locator("ring-view").evaluate((element, action) => {
    const card = element as RingView;
    const hass = card.hass!;
    const original = hass.callWS.bind(hass);
    // The demo dialog manager and dashboard share this HA instance.
    hass.callWS = <T>(message: Record<string, unknown>) => message.type === "camera/capabilities"
      ? Promise.resolve({ two_way_audio: true, frontend_stream_types: ["web_rtc"] } as T)
      : original<T>(message);
    const stream = customElements.get("ha-camera-stream")!;
    const notify = (el: EventTarget, type: string, detail: object) =>
      el.dispatchEvent(new CustomEvent(type, { detail, bubbles: true, composed: true }));
    Object.defineProperty(stream.prototype, "toggleMicrophone", {
      value: async function(this: HTMLElement) {
        const owner = this.shadowRoot!.querySelector<HTMLElement & {
          toggleMicrophone(): Promise<void>;
        }>(".test-microphone")!;
        await owner.toggleMicrophone();
      },
    });
    card.setConfig({
      recording_entity: "camera.latest_recording", live_entity: "camera.live_view",
      default_mode: "live", two_way_audio: true,
      ...(action ? { door_entity: "lock.front_door", door_action: action } : {}),
    });
    document.addEventListener("test-native-ready", () => {
      const dialog = document.querySelector("ring-view-dialog")!;
      const adapter = dialog.shadowRoot!.querySelector("ring-view-native-camera-adapter")!;
      const surface = adapter.shadowRoot!.querySelector("ha-camera-player")?.shadowRoot ?? adapter.shadowRoot!;
      const host = surface.querySelector("ha-camera-stream")!;
      const mic = Object.assign(document.createElement("span"), {
        microphoneState: "off", starts: 0, stops: 0,
        async toggleMicrophone() {
          if (this.microphoneState === "off") {
            this.starts++;
            this.microphoneState = "connecting";
          } else {
            this.stops++;
            this.microphoneState = "off";
          }
          notify(mic, "microphone-changed", { state: this.microphoneState });
        },
      });
      mic.className = "test-microphone";
      mic.addEventListener("test-grant", () => {
        if (mic.microphoneState !== "connecting") return;
        mic.microphoneState = "on";
        notify(mic, "microphone-changed", { state: "on" });
      });
      host.shadowRoot!.append(mic);
      notify(host, "stream-type-changed", { type: "web_rtc" });
    }, { once: true });
  }, doorAction);
  if (viewer) await page.evaluate(() => {
    class CameraPlayer extends HTMLElement {
      readonly updateComplete = Promise.resolve();
      readonly stream = document.createElement("ha-camera-stream") as HTMLElement & {
        stateObj: unknown; toggleMicrophone(): Promise<void>;
      };
      set stateObj(value: unknown) { this.stream.stateObj = value; }
      connectedCallback() {
        const root = this.attachShadow({ mode: "open" });
        root.innerHTML = `
          <style>
            .player { height: 100%; }
            .overlay { position: absolute; inset: 8px; pointer-events: none; }
            .row { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
            ha-camera-stream-badge { display: block; width: 69px; height: 28px; opacity: 0; transition: opacity 60ms linear; }
            ha-camera-stream-badge.visible { opacity: 1; pointer-events: auto; }
          </style>
          <div class="player"><div class="overlay"><div class="row">
            <ha-camera-stream-badge class="visible"></ha-camera-stream-badge>
            <div class="group"></div>
          </div></div></div>`;
        root.querySelector(".player")!.append(this.stream);
      }
      async toggleMicrophone() { await this.stream.toggleMicrophone(); }
    }
    window.loadCardHelpers = async () => ({
      importMoreInfoControl() {
        window.setTimeout(() => customElements.define("ha-camera-player", CameraPlayer), 100);
      },
    });
  });
  await page.locator("ring-view .preview").click();
  await expect(page.locator("ring-view-dialog ha-camera-stream")).toHaveCount(1);
  await page.evaluate(() => document.dispatchEvent(new Event("test-native-ready")));
  const button = page.locator("ring-view-dialog .talk-action");
  if (client === "browser") await expect(button).toBeDisabled();
  else await expect(button).toBeEnabled();
  return { button, mic: page.locator(".test-microphone") };
}

test("HA camera viewer keeps a single Talk owner across a hold and mode change", async ({ page }) => {
  const { button, mic } = await openNativeLive(page, "en", undefined, true);
  const viewer = page.locator("ring-view-dialog ha-camera-player");
  await expect(viewer).toBeVisible();
  await expect(viewer.locator("ha-camera-stream")).toHaveCount(1);
  await expect(page.locator("ring-view-dialog .pip-action, ring-view-dialog .media-badge")).toHaveCount(0);
  await button.hover();
  await page.mouse.down();
  await mic.dispatchEvent("test-grant");
  await expect(button).toHaveAttribute("aria-pressed", "true");
  await page.mouse.up();
  await expect(mic).toHaveJSProperty("stops", 1);
  await page.getByRole("tab", { name: "Last recording" }).click();
  await expect(viewer).toHaveCount(0);
});

test("native press, rapid release and second hold update the integrated mic without mounting another player", async ({ page }) => {
  const { button, mic } = await openNativeLive(page);
  await expect(mic).toHaveJSProperty("starts", 0);
  await button.hover();
  await page.mouse.down();
  await expect(button).toHaveAccessibleName("Requesting microphone");
  await page.mouse.up();
  await mic.dispatchEvent("test-grant");
  await expect(mic).toHaveJSProperty("microphoneState", "off");
  await page.mouse.down();
  await mic.dispatchEvent("test-grant");
  await expect(button).toHaveAttribute("aria-pressed", "true");
  await page.mouse.up();
  await expect(button).toHaveAttribute("aria-pressed", "false");
  await expect(mic).toHaveJSProperty("stops", 2);
  await expect(page.locator("ring-view-ring-webrtc-player")).toHaveCount(0);
});

test("native keyboard hold ends on focus loss and stays off after returning to Recording", async ({ page }) => {
  const { button, mic } = await openNativeLive(page);
  await button.focus();
  await page.keyboard.down("Space");
  await mic.dispatchEvent("test-grant");
  await expect(button).toHaveAccessibleName("Release to stop");
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await expect(mic).toHaveJSProperty("microphoneState", "off");
  await page.keyboard.up("Space");
  await page.getByRole("tab", { name: "Last recording" }).click();
  await expect(button).toHaveCount(0);
  await expect(mic).toHaveCount(0);
});

test("tabbing away cancels a pending keyboard hold, and a fresh hold belongs to its starting key", async ({ page }) => {
  const { button, mic } = await openNativeLive(page);
  await button.focus();
  await page.keyboard.down("Space");
  await expect(button).toHaveAccessibleName("Requesting microphone");
  await page.keyboard.press("Tab");
  await expect(button).not.toBeFocused();
  await expect(mic).toHaveJSProperty("microphoneState", "off");
  await page.keyboard.up("Space");
  await mic.dispatchEvent("test-grant");
  await expect(mic).toHaveJSProperty("microphoneState", "off");

  await button.focus();
  await page.keyboard.down("Enter");
  await mic.dispatchEvent("test-grant");
  await page.keyboard.press("Space");
  await expect(button).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.up("Enter");
  await expect(mic).toHaveJSProperty("microphoneState", "off");
  await expect(mic).toHaveJSProperty("stops", 2);
});

async function expectLabel(button: Locator, text: string, instruction: string) {
  await expect(button).toHaveAccessibleName(instruction);
  await expect(button).toHaveAttribute("title", instruction);
  const label = button.locator("span:not(.door-action-copy)").first();
  await expect(label).toHaveText(text);
  await expect(label).toBeVisible();
  const layout = await label.evaluate((node) => {
    const control = node.closest("button")!;
    const icon = control.querySelector("svg")!.getBoundingClientRect();
    const box = control.getBoundingClientRect();
    const left = icon.left - box.left;
    const right = box.right - node.getBoundingClientRect().right;
    const style = getComputedStyle(control);
    const face = getComputedStyle(control, "::before");
    const inset = parseFloat(face.left) + parseFloat(face.borderLeftWidth);
    return {
      clearance: Math.min(left, right) - inset,
      overflow: node.scrollWidth - node.clientWidth,
      imbalance: Math.abs(left - right),
      extraSpace: left + right - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight),
      padding: [style.paddingLeft, style.paddingRight],
    };
  });
  expect(layout.clearance, text).toBeGreaterThanOrEqual(11.9);
  expect(layout.overflow, text).toBeLessThanOrEqual(0);
  expect(layout.imbalance, text).toBeLessThanOrEqual(1);
  expect(layout.padding[0]).toBe(layout.padding[1]);
  expect(Math.abs(layout.extraSpace), text).toBeLessThanOrEqual(1);
  return layout.padding[0];
}

for (const [language, talk, open, unlock, requesting, release] of [
  ["en-US", ["Talk", "Hold to talk"], ["Open", "Hold to open"], ["Unlock", "Hold to unlock"], "Requesting microphone", "Release to stop"],
  ["de-DE", ["Sprechen", "Zum Sprechen halten"], ["Öffnen", "Zum Öffnen halten"], ["Entriegeln", "Zum Entriegeln halten"], "Mikrofon wird angefordert", "Zum Beenden loslassen"],
  ["fr-CA", ["Parler", "Maintenir pour parler"], ["Ouvrir", "Maintenir pour ouvrir"], ["Déverrouiller", "Maintenir pour déverrouiller"], "Demande d’accès au micro", "Relâcher pour arrêter"],
] as const) {
  for (const action of ["open", "unlock"] as const) {
    test(`${language} Talk and ${action} fit with full hold instructions`, async ({ page }) => {
      const { button } = await openNativeLive(page, language, action);
      const door = page.locator("ring-view-dialog .door-action");
      const [verb, instruction] = action === "open" ? open : unlock;
      for (const width of [371, 320, 768]) {
        await page.setViewportSize({ width, height: 844 });
        const padding = await expectLabel(button, talk[0], talk[1]);
        expect(await expectLabel(door, verb, instruction)).toBe(padding);
      }
    });
  }

  test(`${language} keeps both controls steady through microphone permission and transmission`, async ({ page }) => {
    await page.setViewportSize({ width: 371, height: 844 });
    const { button, mic } = await openNativeLive(page, language, "unlock");
    const door = page.locator("ring-view-dialog .door-action");
    const bounds = () => Promise.all([button.boundingBox(), door.boundingBox()]);
    const padding = await expectLabel(button, talk[0], talk[1]);
    const icon = button.locator("svg path");
    const muted = await icon.getAttribute("d");
    await button.focus();
    const idle = await bounds();
    await page.keyboard.down("Space");
    await expect(mic).toHaveJSProperty("microphoneState", "connecting");
    expect(await expectLabel(button, talk[0], requesting)).toBe(padding);
    await expect(button).toHaveAttribute("aria-pressed", "false");
    expect(await icon.getAttribute("d")).toBe(muted);
    expect(await bounds()).toEqual(idle);
    await mic.dispatchEvent("test-grant");
    await expect(button).toHaveAttribute("aria-pressed", "true");
    expect(await expectLabel(button, talk[0], release)).toBe(padding);
    expect(await icon.getAttribute("d")).not.toBe(muted);
    expect(await bounds()).toEqual(idle);
    await page.keyboard.up("Space");
    expect(await expectLabel(button, talk[0], talk[1])).toBe(padding);
    expect(await icon.getAttribute("d")).toBe(muted);
    expect(await bounds()).toEqual(idle);
  });

  for (const action of ["open", "unlock"] as const) {
    test(`${language} keeps Talk and ${action} in place as Live connects`, async ({ page }) => {
      await page.goto(`/demo/?lang=${language}&dashboard=interactive&dashboard_start=live&two_way_audio=1&door=1&dashboard_door=1&door_action=${action}`);
      const card = page.locator("ring-view");
      await page.locator("#card-root").evaluate(el => {
        el.style.height = "300px";
      });
      const button = card.locator(".talk-action");
      const door = card.locator(".door-action");
      const [verb, instruction] = action === "open" ? open : unlock;
      const bounds = () => Promise.all([button.boundingBox(), door.boundingBox()]);
      await expect(card.locator(".media-badge[data-status='connecting']")).toBeVisible();
      await expect(button).toHaveText(talk[0]);
      await expect(door).toHaveText(verb);
      for (const control of [button, door]) {
        await expect(control).toBeDisabled();
        const title = await control.getAttribute("title");
        expect(title).toBeTruthy();
        await expect(control).toHaveAccessibleName(title!);
        for (const part of ["svg", "span:not(.door-action-copy)"]) {
          await expect(control.locator(part)).toHaveCSS("color", "rgba(255, 255, 255, 0.4)");
        }
      }
      const loading = await bounds();
      const player = card.locator("ring-view-ring-webrtc-player");
      await player.dispatchEvent("ring-webrtc-ready");
      await expect(card.locator(".loading-state, .spinner")).toHaveCount(0);
      await expect(card.locator(".media-badge[data-status='live']")).toBeVisible();
      await expect(door).toBeEnabled();
      await expect(button).toBeDisabled();
      expect(await bounds()).toEqual(loading);
      const setSpeaking = (talking: boolean) => player.evaluate((element, active) => {
        element.dispatchEvent(new CustomEvent("ring-talkback-state", {
          detail: { ready: true, requesting: false, talking: active },
        }));
      }, talking);
      await setSpeaking(false);
      for (const control of [button, door]) {
        await expect(control).toBeEnabled();
        await expect(control.locator("svg")).toHaveCSS("color", "rgb(255, 255, 255)");
      }
      await expectLabel(button, talk[0], talk[1]);
      await expectLabel(door, verb, instruction);
      expect(await bounds()).toEqual(loading);
      await setSpeaking(true);
      await expect(button).toHaveAttribute("aria-pressed", "true");
      await expect(button).toHaveAccessibleName(release);
      await expect(card.locator(".dashboard-status")).toHaveCount(0);
      expect(await bounds()).toEqual(loading);
      await setSpeaking(false);
      await expect(button).toHaveAttribute("aria-pressed", "false");
      await expect(card.locator(".dashboard-status")).toHaveCount(0);
    });
  }

  test(`${language} inline actions fit down to the icon-only breakpoint`, async ({ page }) => {
    await page.goto(`/demo/?lang=${language}&dashboard=interactive&dashboard_start=live&two_way_audio=1&door=1&dashboard_door=1`);
    const card = page.locator("ring-view");
    const player = card.locator("ring-view-ring-webrtc-player");
    // Simulate the ready player so both buttons render their actual action text.
    await player.evaluate((element) => {
      element.dispatchEvent(new CustomEvent("ring-webrtc-ready"));
      element.dispatchEvent(new CustomEvent("ring-talkback-state", {
        detail: { ready: true, requesting: false, talking: false },
      }));
    });
    const button = card.locator(".talk-action");
    const door = card.locator(".door-action");
    for (const width of [371, 344, 343, 334, 333, 320, 319]) {
      await page.locator("#card-root").evaluate((el, w) => {
        el.style.width = `${w}px`;
        el.style.height = "280px";
      }, width);
      if (width === 319) {
        await expect(button.locator("span")).toBeHidden();
        await expect(door.locator(".door-action-copy")).toBeHidden();
        await expect(button).toHaveAccessibleName(talk[1]);
        await expect(door).toHaveAccessibleName(unlock[1]);
      } else {
        const padding = await expectLabel(button, talk[0], talk[1]);
        expect(await expectLabel(door, unlock[0], unlock[1])).toBe(padding);
      }
    }
  });
}

test("native WebRTC retains the poster without either central spinner while reconnecting", async ({ page, browserName }) => {
  // Stall a real video request to exercise Chromium's built-in loading arc.
  // The fake HA player uses the layout of frontend 20261125.5.
  let finish!: () => void;
  const stalled = new Promise<void>(resolve => { finish = resolve; });
  await page.route("**/waiting.webm", async route => {
    await stalled;
    await route.abort();
  });
  await page.goto("/demo/");
  await page.evaluate(async () => {
    await customElements.whenDefined("ring-view-native-camera-adapter");
    const adapter = document.createElement("ring-view-native-camera-adapter");
    adapter.stateObj = { entity_id: "camera.test", state: "idle", attributes: {} };
    adapter.style.cssText = "position:fixed;inset:0;width:100%;height:100%;z-index:1000;";
    document.body.append(adapter);
    await adapter.updateComplete;
    const stream = adapter.shadowRoot!.querySelector("ha-camera-stream")!;
    const player = document.createElement("ha-web-rtc-player");
    const root = player.attachShadow({ mode: "open" });
    root.innerHTML = `
      <style>
        :host { position:relative; }
        video { width:100%; height:100%; color-scheme:light; background:#ccc; }
        .reconnecting { position:absolute; inset:0; display:grid; place-items:center; }
        ha-spinner { width:40px; height:40px; border:4px solid white; border-radius:50%; }
      </style>
      <video id="remote-stream" controls muted playsinline autoplay></video>`;
    stream.shadowRoot!.replaceChildren(player);
    const video = root.querySelector("video")!;
    const poster = document.createElement("canvas");
    const ctx = poster.getContext("2d")!;
    ctx.fillStyle = "#ccc";
    ctx.fillRect(0, 0, poster.width, poster.height);
    video.poster = poster.toDataURL();
    video.src = "/waiting.webm";
  });
  const player = page.locator("ha-web-rtc-player");
  const video = player.locator("video");
  const original = await video.elementHandle();
  const pixels = async () => {
    const box = (await video.boundingBox())!;
    const image = await page.screenshot({
      clip: { x: box.x + box.width / 2 - 52, y: box.y + box.height / 2 - 52, width: 104, height: 104 },
      scale: "css",
    });
    return page.evaluate(async png => {
      const img = new Image();
      img.src = "data:image/png;base64," + png;
      await img.decode();
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d")!;
      ctx.drawImage(img, 0, 0);
      const data = ctx.getImageData(0, 0, 104, 104).data;
      let dark = 0, white = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i]! < 120) dark++;
        if (data[i]! > 245) white++;
      }
      return { dark, white };
    }, image.toString("base64"));
  };
  try {
    await expect(video).toBeVisible();
    if (browserName === "chromium") {
      await expect(player.locator("#ring-view-webrtc-reconnect")).toHaveCount(1);
      await expect.poll(async () => (await pixels()).dark, { message: "Chromium loading arc before HA overlay" }).toBeGreaterThan(10);
    }
    await player.evaluate(el => {
      const overlay = document.createElement("div");
      overlay.className = "reconnecting";
      overlay.append(document.createElement("ha-spinner"));
      el.shadowRoot!.querySelector("video")!.after(overlay);
    });
    await expect(player.locator("ha-spinner")).toBeAttached();
    await expect(player.locator("ha-spinner")).toBeHidden();
    await expect(video).toHaveAttribute("poster", /^data:image/);
    await expect(video).toHaveJSProperty("controls", true);
    if (browserName === "chromium") {
      for (let i = 0; i < 3; i++) {
        const sample = await pixels();
        console.log("Reconnect overlay pixel counts", sample);
        expect(sample.white).toBe(0);
        expect(sample.dark).toBe(0);
      }
    } else {
      await expect(player.locator("#ring-view-webrtc-reconnect")).toHaveCount(1);
    }
    await player.locator(".reconnecting").evaluate(el => el.remove());
    await expect(video).toHaveJSProperty("controls", true);
    expect(await video.evaluate((el, before) => el === before, original)).toBe(true);
    if (browserName === "chromium") {
      await expect.poll(async () => (await pixels()).dark, { message: "Chromium loading arc after HA overlay" }).toBeGreaterThan(10);
    }
  } finally {
    finish();
  }
});

test("toolbar Live stays anchored through zoom and reset, wrapping Talking on crowded rows", async ({ page }) => {
  const { button, mic } = await openNativeLive(page, "en", undefined, true);
  const player = page.locator("ha-camera-player .player");
  const live = page.locator(".viewer-heading .toolbar-status");
  await expect(live).toHaveText("Live");
  const frame = (await page.locator(".media-frame").boundingBox())!;
  const controls = player.locator(".group");
  const talking = page.locator(".status-note");
  await button.hover();
  await page.mouse.down();
  await mic.dispatchEvent("test-grant");
  await expect(talking).toHaveText("Talking");
  await expect(talking).toHaveCSS("height", "28px");
  await expect(talking).toHaveCSS("font-size", "12px");
  const anchor = (await live.boundingBox())!;
  const resize = (width: string, height: number) => controls.evaluate((el, size) => {
    el.style.cssText = "flex: none; width:" + size.width + "; height:" + size.height + "px";
  }, { width, height });
  const aligned = async () => {
    expect(await live.boundingBox()).toEqual(anchor);
    await expect.poll(async () => (await talking.boundingBox())!.y).toBeCloseTo(frame.y + 8, 0);
    await expect.poll(async () => (await talking.boundingBox())!.x).toBeCloseTo(frame.x + 8, 0);
  };
  await aligned();
  for (const height of [64, 42]) {
    await resize("114px", height);
    await aligned();
  }
  await resize("calc(100% - 100px)", 64);
  const group = (await controls.boundingBox())!;
  await expect.poll(async () => (await talking.boundingBox())!.y).toBeGreaterThan(group.y + group.height);
  expect(await live.boundingBox()).toEqual(anchor);
  await resize("0px", 0);
  await aligned();
  await page.mouse.up();
});

test("reloading after Stream connection restores Live and Back still closes it", async ({ page }) => {
  await page.goto("/demo/?delay=0&lang=en&mode=live");
  await page.locator("ring-view .preview").click();
  const viewer = page.getByRole("dialog");
  const live = viewer.getByRole("tab", { name: "Live" });
  await expect(live).toHaveAttribute("aria-selected", "true");
  const url = page.url();
  const destination = await page.evaluate(() => {
    // Simulate the native dialog manager replacing the shared history entry.
    const saved = history.state.refreshUrl;
    const info = document.createElement("dialog-camera-stream-info");
    document.body.append(info);
    history.replaceState({ dialog: info.localName }, "");
    history.replaceState({ dialog: "ring-view-dialog" }, "");
    info.dispatchEvent(new CustomEvent("dialog-closed", {
      bubbles: true, composed: true, detail: { dialog: info.localName },
    }));
    info.remove();
    return saved;
  });
  expect(destination).toContain("ring-view-mode=live");
  await expect.poll(() => page.evaluate(() => history.state?.refreshUrl)).toBe(destination);
  await page.reload();
  await expect(live).toHaveAttribute("aria-selected", "true");
  await expect(page).toHaveURL(url);
  await page.goBack();
  await expect(viewer).toHaveCount(0);
  await expect(page).not.toHaveURL(/ring-view-mode/);
});

test("toolbar retains HA stream details through hover and idle, fullscreen restores the native badge", async ({ page }) => {
  const { button, mic } = await openNativeLive(page, "en", "open", true);
  const player = page.locator("ha-camera-player .player");
  const badge = player.locator("ha-camera-stream-badge");
  const dock = page.locator("ring-view-dialog .visitor-controls");
  const status = page.locator(".viewer-heading button.toolbar-status");
  await expect(status).toHaveText("Live");
  await expect(status).toHaveAccessibleName(/Live.*details/i);
  await badge.evaluate(el => el.addEventListener("click", () => el.setAttribute("data-opened", "")));
  await status.click();
  await expect(badge).toHaveAttribute("data-opened", "");
  await expect(badge).toBeHidden();
  await player.evaluate(el => el.classList.add("fullscreen"));
  await expect(badge).toBeVisible();
  await player.evaluate(el => el.classList.remove("fullscreen"));
  for (const action of [button, dock.locator(".door-action")]) {
    await player.evaluate(el => {
      el.classList.remove("idle");
      el.querySelector("ha-camera-stream-badge")!.classList.add("visible");
    });
    await expect(dock).toHaveCSS("opacity", "1");
    await action.hover();
    await player.evaluate(el => {
      el.classList.add("idle");
      el.querySelector("ha-camera-stream-badge")!.classList.remove("visible");
    });
    await expect(status).toBeVisible();
    await expect(badge).toBeHidden();
    await expect(badge).toHaveCSS("pointer-events", "none");
    await expect(player).toHaveClass(/idle/);
    await page.mouse.move(1, 1);
    await expect(badge).toHaveCSS("opacity", "0");
    await expect(dock).toHaveCSS("opacity", "0");
  }
  await badge.evaluate(el => el.classList.add("visible"));
  await expect(badge).toBeHidden();
  await expect(status).toBeVisible();
  await expect(dock).toHaveCSS("opacity", "0");
  await expect(mic).toHaveJSProperty("starts", 0);
  expect(await page.evaluate(() => window.demoDoorCalls ?? [])).toHaveLength(0);
});

test("native idle hides hit areas, leaves holds intact and cannot trigger the door", async ({ page }) => {
  const { button, mic } = await openNativeLive(page, "en", "open", true);
  const dock = page.locator("ring-view-dialog .visitor-controls");
  const door = dock.locator(".door-action");
  const player = page.locator("ha-camera-player .player");
  const idle = (value: boolean) => player.evaluate((el, hidden) => {
    el.classList.toggle("idle", hidden);
    el.querySelector("ha-camera-stream-badge")!.classList.toggle("visible", !hidden);
  }, value);
  const holdSurface = (action: Locator) => action.evaluate(el => {
    const css = getComputedStyle(el, "::before");
    return { shadow: css.boxShadow, hover: css.backgroundImage.includes("0.1") };
  });
  await page.mouse.move(1, 1);
  await idle(true);
  await expect(dock).toHaveCSS("opacity", "0");
  await expect(button).toHaveCSS("pointer-events", "none");
  await expect(door).toHaveCSS("pointer-events", "none");
  const box = (await door.boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  expect(await page.evaluate(() => window.demoDoorCalls ?? [])).toHaveLength(0);
  await idle(false);
  await expect(dock).toHaveCSS("opacity", "1");
  await button.hover();
  await page.mouse.down();
  expect(await holdSurface(button)).toEqual({ shadow: "none", hover: false });
  await idle(true);
  await page.mouse.move(1, 1);
  await expect(dock).toHaveCSS("opacity", "1");
  await expect(page.locator(".status-note")).toContainText("Requesting microphone");
  await expect(page.locator(".status-note")).toHaveCSS("height", "28px");
  const nativeBadge = player.locator("ha-camera-stream-badge");
  const status = page.locator(".viewer-heading .toolbar-status");
  await expect(status).toHaveText("Live");
  await expect(nativeBadge).toBeHidden();
  await mic.dispatchEvent("test-grant");
  await expect(page.locator(".status-note")).toContainText("Talking");
  const frame = (await page.locator(".media-frame").boundingBox())!;
  const talkingBadge = (await page.locator(".status-note").boundingBox())!;
  expect(talkingBadge.x).toBeCloseTo(frame.x + 8, 0);
  expect(talkingBadge.y).toBeCloseTo(frame.y + 8, 0);
  await nativeBadge.evaluate(el => el.classList.add("visible"));
  await expect(nativeBadge).toBeHidden();
  await expect(status).toBeVisible();
  await nativeBadge.evaluate(el => el.classList.remove("visible"));
  await page.mouse.up();
  await expect(mic).toHaveJSProperty("microphoneState", "off");
  await expect(nativeBadge).toHaveCSS("opacity", "0");
  await expect(dock).toHaveCSS("opacity", "0");
  await idle(false);
  await expect(dock).toHaveCSS("opacity", "1");
  await door.hover();
  await page.mouse.down();
  expect(await holdSurface(door)).toEqual({ shadow: "none", hover: false });
  await idle(true);
  await expect(door).toHaveClass(/holding/);
  await expect(nativeBadge).toBeHidden();
  await expect(status).toBeVisible();
  await expect(dock).toHaveCSS("opacity", "1");
  await page.mouse.up();
  expect(await page.evaluate(() => window.demoDoorCalls ?? [])).toHaveLength(0);
});

test("camera controls share HA's inner hover layer, hit geometry and flash-free press", async ({ page }) => {
  await page.goto("/demo/?dashboard=interactive&dashboard_start=live&two_way_audio=1&door=1&dashboard_door=1&door_action=open&snapshot_button=1");
  const card = page.locator("ring-view");
  await page.locator("#card-root").evaluate(el => {
    el.style.cssText = "width:333px;height:333px;--ha-color-fill-neutral-normal-active:rgb(8, 24, 48)";
  });
  // The 48px button extends 3px below its visible face, which sits 61px above the edge.
  const clearance = async () => {
    const video = (await card.boundingBox())!;
    const actions = (await card.locator(".visitor-action-dock").boundingBox())!;
    return video.y + video.height - actions.y - actions.height;
  };
  expect(await clearance()).toBeCloseTo(58, 0);
  const player = card.locator("ring-view-ring-webrtc-player");
  await player.evaluate(el => {
    el.dispatchEvent(new CustomEvent("ring-webrtc-ready"));
    el.dispatchEvent(new CustomEvent("ring-talkback-state", {
      detail: { ready: true, requesting: false, talking: false },
    }));
  });
  const canHover = await page.evaluate(() => matchMedia("(hover: hover)").matches);
  const surface = (button: Locator) => button.evaluate(el => {
    const css = getComputedStyle(el, "::before");
    return {
      diameter: el.getBoundingClientRect().height - parseFloat(css.top) - parseFloat(css.bottom),
      borderWidth: css.borderTopWidth, fill: css.backgroundColor, transform: css.transform,
      blur: css.backdropFilter || "none",
      highlighted: css.backgroundImage.includes("0.1"), press: css.boxShadow,
    };
  });
  const talk = card.locator(".talk-action");
  const door = card.locator(".door-action");
  await expectLabel(talk, "Talk", "Hold to talk");
  await expectLabel(door, "Open", "Hold to open");
  expect(await clearance()).toBeCloseTo(58, 0);
  for (const button of [talk, door, card.locator(".expand"), card.locator(".snapshot-camera")]) {
    await expect(button).toBeEnabled();
    const before = await button.boundingBox();
    await button.hover();
    // Chromium can deliver the mouse move before the next hover style update.
    await expect.poll(() => surface(button), {
      message: `Hover surface for ${button}`, timeout: 1000, intervals: [16, 32, 50],
    }).toMatchObject({
      diameter: 42, borderWidth: "0px", fill: "rgba(0, 0, 0, 0.45)",
      highlighted: canHover, transform: "none", blur: "none",
    });
    expect(await button.boundingBox()).toEqual(before);
  }
  // Exercise press feedback on a non-actuating control. Release off the target.
  const expand = card.locator(".expand");
  await expand.hover();
  await page.mouse.down();
  try {
    expect(await surface(expand)).toMatchObject({ press: "none", highlighted: false, transform: "none" });
  } finally {
    await page.mouse.move(0, 0);
    await page.mouse.up();
  }
  expect((await surface(expand)).highlighted).toBe(false);
});


test("dashboard identity and painted icons align with native control faces, and a bell never shifts controls", async ({ page }) => {
  for (const mode of ["live", "recording"]) {
    await page.goto("/demo/?dashboard=interactive&dashboard_start=" + mode
      + "&snapshot_button=1&live_platform=generic&doorbell=1&name=1&activity=1&activity_age=125&camera_name=Entrance");
    const card = page.locator("ring-view-dialog[inline]");
    const header = card.locator(".header");
    await expect(header.locator(".media-badge, .status-note")).toHaveCount(0);
    const age = header.locator("ring-view-activity-time");
    await expect(page.getByRole("img", { name: "Synthetic demo camera media" })).toBeVisible();
    if (mode === "live") {
      await expect(age).toHaveCount(0);
      await expect(card.locator(".dashboard-status")).toHaveCount(0);
    } else {
      const expectedAge = await page.evaluate(() =>
        new Intl.RelativeTimeFormat("en", { numeric: "auto", style: "short" }).format(-2, "minute"));
      await expect(age.locator("span")).toHaveText(`Activity · ${expectedAge}`);
      await expect(age.locator("svg")).toHaveCount(0);
      await expect(age).toHaveCSS("font-size", "12px");
      await expect(age).toHaveCSS("line-height", "16px");
      await expect(age).toHaveCSS("font-weight", "500");
    }
    const root = page.locator("#card-root");
    const button = card.locator(".expand");
    await expect(header.locator("h2")).toHaveCSS("font-size", "16px");
    await expect(header.locator("h2")).toHaveCSS("font-weight", "500");
    for (const width of [320, 326, 333, 390, 498, 600]) {
      await root.evaluate((el, w) => { el.style.cssText = "width:" + w + "px;height:340px"; }, width);
      const name = (await card.locator("h2").boundingBox())!;
      const face = (await button.boundingBox())!;
      const tabs = (await header.locator(".mode-switch").boundingBox())!;
      expect(name.height).toBe(20);
      expect(name.y + 18).toBeCloseTo(face.y + face.height / 2, 0);
      expect(name.x + name.width).toBeLessThanOrEqual(tabs.x);
      if (mode === "recording") {
        const time = (await age.boundingBox())!;
        expect(time.x).toBe(name.x);
        expect(time.y).toBe(name.y + name.height);
        expect([16, 32]).toContain(time.height);
        if (width >= 360) expect(time.height).toBe(16);
        const overflow = await age.locator("span").evaluate(el => ({
          x: el.scrollWidth - el.clientWidth, y: el.scrollHeight - el.clientHeight,
        }));
        expect(overflow).toEqual({ x: 0, y: 0 });
        expect(time.x + time.width).toBeLessThanOrEqual(tabs.x);
      }
      // Test the center of the painted path against the painted circle.
      // Checking just the SVG viewport misses an off-center camera glyph.
      const offsets = await header.locator(".snapshot-camera, .expand, .pip-action").evaluateAll(buttons =>
        buttons.map(el => {
          const path = el.querySelector("path")!;
          const bounds = path.getBBox();
          const icon = new DOMPoint(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2)
            .matrixTransform(path.getScreenCTM()!);
          const box = el.getBoundingClientRect();
          const css = getComputedStyle(el, "::before");
          const left = box.left + parseFloat(css.left), top = box.top + parseFloat(css.top);
          const right = box.right - parseFloat(css.right), bottom = box.bottom - parseFloat(css.bottom);
          return { dx: icon.x - (left + right) / 2, dy: icon.y - (top + bottom) / 2,
            diameter: right - left, height: bottom - top, className: el.className };
        }));
      expect(offsets.some(item => item.className.includes("snapshot-camera"))).toBe(mode === "live");
      expect(offsets.some(item => item.className.includes("expand"))).toBe(true);
      for (const item of offsets) {
        expect(Math.abs(item.dx), item.className).toBeLessThanOrEqual(0.51);
        expect(Math.abs(item.dy), item.className).toBeLessThanOrEqual(0.51);
        expect(item.diameter).toBeCloseTo(42, 0);
        expect(item.height).toBeCloseTo(42, 0);
      }
    }
    const switcher = card.locator(".mode-switch");
    const before = await switcher.boundingBox();
    const expand = await button.boundingBox();
    await page.evaluate(() => window.demoSetEntityState("binary_sensor.front_door_ding", "on"));
    const bell = card.locator(".ring-indicator");
    await expect(bell).toBeVisible();
    expect(await switcher.boundingBox()).toEqual(before);
    expect(await button.boundingBox()).toEqual(expand);
    await expect(bell).toHaveAttribute("role", "status");
    await expect(bell).toHaveCSS("color", "rgb(255, 189, 84)");
    await expect(bell).toHaveCSS("background-color", "rgba(0, 0, 0, 0.45)");
    await expect(bell).toHaveCSS("width", "42px");
    await expect(bell.locator("svg")).toHaveCSS("height", "22px");
    await expect(bell).toHaveCSS("pointer-events", "none");
    const bellBounds = (await bell.boundingBox())!;
    for (const control of await header.locator("button").all()) {
      const rect = (await control.boundingBox())!;
      expect(bellBounds.x + bellBounds.width <= rect.x || rect.x + rect.width <= bellBounds.x ||
        bellBounds.y + bellBounds.height <= rect.y || rect.y + rect.height <= bellBounds.y).toBe(true);
    }
  }
});

test("dashboard switch keeps its full touch targets inside a compact header", async ({ page }) => {
  await page.goto("/demo/?dashboard=interactive&dashboard_start=recording&name=1&activity=1&snapshot_button=1");
  const card = page.locator("ring-view-dialog[inline]");
  const header = card.locator(".header");
  await expect(header.locator("h2")).toBeVisible();
  for (const viewport of [1280, 390]) {
    await page.setViewportSize({ width: viewport, height: 844 });
    await page.locator("#card-root").evaluate(el => { el.style.cssText = "width:374px;height:374px"; });
    const target = viewport === 390 ? 48 : 44;
    const geometry = await header.evaluate(el => {
      const frame = el.getBoundingClientRect();
      const modes = el.querySelector(".mode-switch")!;
      const box = modes.getBoundingClientRect();
      const pill = getComputedStyle(modes, "::before");
      const tabs = Array.from(modes.querySelectorAll("button"), button => {
        const rect = button.getBoundingClientRect();
        const face = getComputedStyle(button, "::before");
        const icon = button.querySelector(".mode-icon")!.getBoundingClientRect();
        const x = rect.x + parseFloat(face.left);
        const y = rect.y + parseFloat(face.top);
        return {
          target: [rect.width, rect.height],
          circle: [rect.right - parseFloat(face.right) - x, rect.bottom - parseFloat(face.bottom) - y],
          center: [x + 18 - frame.left, y + 18 - frame.top],
          icon: [icon.x + icon.width / 2 - x, icon.y + icon.height / 2 - y],
        };
      });
      return {
        tabs,
        name: el.querySelector("h2")!.getBoundingClientRect().left - frame.left,
        pill: [parseFloat(pill.width), parseFloat(pill.height), box.top + parseFloat(pill.top) - frame.top],
        fades: ["::before", "::after"].map(part => getComputedStyle(el, part).height),
      };
    });
    expect(geometry.name).toBe(12);
    expect(geometry.fades).toEqual(["67px", "82px"]);
    expect(geometry.pill).toEqual([84, 42, 8]);
    expect(geometry.tabs).toEqual([166, 208].map(x => ({
      target: [target, target], circle: [36, 36], center: [x, 29], icon: [18, 18],
    })));
  }
});

test("dashboard matches HA badge and visible button insets with the name hidden", async ({ page }) => {
  await page.goto("/demo/?dashboard=interactive&dashboard_start=live&live_platform=generic&snapshot_button=1&delay=60000");
  const card = page.locator("ring-view-dialog[inline]");
  const badge = card.locator(".media-badge");
  await expect(badge).toHaveText("Connecting…");
  await expect(badge).toHaveCSS("backdrop-filter", "blur(8px)");
  await expect(badge).toHaveCSS("font-weight", "500");
  const dot = await badge.evaluate(el => {
    const css = getComputedStyle(el, "::before");
    return [css.width, css.height, css.backgroundColor];
  });
  expect(dot).toEqual(["8px", "8px", "rgba(255, 255, 255, 0.8)"]);
  await expect(card.locator("h2")).toHaveCount(0);
  await expect(badge).toHaveCSS("height", "28px");
  await expect(badge).toHaveCSS("font-size", "12px");
  await expect(badge).toHaveCSS("padding-left", "8px");
  await expect(badge).toHaveCSS("gap", "4px");
  await expect(badge).toHaveCSS("border-top-color", "rgba(255, 255, 255, 0.15)");
  await expect(badge).toHaveCSS("background-color", "rgba(0, 0, 0, 0.45)");
  for (const [width, height] of [[320, 320], [374, 374], [480, 140], [640, 360]] as const) {
    await page.locator("#card-root").evaluate((root, box) => {
      root.style.cssText = "width:" + box.width + "px;height:" + box.height + "px";
    }, { width, height });
    const video = (await card.locator(".media-frame").boundingBox())!;
    const pill = (await badge.boundingBox())!;
    const expand = card.locator(".expand");
    const box = (await expand.boundingBox())!;
    const inset = await expand.evaluate(el => parseFloat(getComputedStyle(el, "::before").top));
    expect(pill.x + pill.width / 2).toBeCloseTo(video.x + video.width / 2, 0);
    expect(pill.y + pill.height / 2).toBeCloseTo(video.y + video.height / 2, 0);
    expect(box.y + inset - video.y).toBeCloseTo(8, 0);
    expect(video.x + video.width - box.x - box.width + inset).toBeCloseTo(8, 0);
    expect(box.height - 2 * inset).toBe(42);
    const snapshot = (await card.locator(".snapshot-camera").boundingBox())!;
    const pip = await card.locator(".pip-action").count()
      ? await card.locator(".pip-action").boundingBox() : null;
    if (pip && pip.y > box.y) {
      expect(pip.x).toBeCloseTo(box.x, 0);
      expect(pip.y - box.y).toBeCloseTo(50, 0);
    }
    const rowEnd = pip && pip.y === box.y ? pip : box;
    expect(rowEnd.x - snapshot.x).toBeCloseTo(50, 0);
    if (rowEnd !== box) expect(box.x - rowEnd.x).toBeCloseTo(50, 0);
    const tabs = (await card.locator(".mode-switch").boundingBox())!;
    expect(tabs.x + tabs.width / 2).toBeCloseTo(video.x + video.width / 2, 0);
  }
});

test("passive dashboard uses plain age and centers a doorbell alert", async ({ page }) => {
  await page.goto("/demo/?activity=1&name=1&doorbell=1&activity_age=125");
  const preview = page.locator("ring-view .preview");
  await expect(preview.locator(".media-badge")).toHaveCount(0);
  await expect(preview.locator("ring-view-activity-time")).toHaveCSS("height", "16px");
  await expect(preview.locator(".name")).toHaveCSS("font-size", "16px");
  await page.evaluate(() => window.demoSetEntityState("binary_sensor.front_door_ding", "on"));
  const alert = preview.locator(".ring-alert");
  await expect(alert).toHaveCSS("height", "28px");
  await expect(alert).toHaveCSS("font-size", "12px");
  const card = (await preview.boundingBox())!;
  const box = (await alert.boundingBox())!;
  expect(box.x + box.width / 2).toBeCloseTo(card.x + card.width / 2, 0);
  expect(box.y + box.height / 2).toBeCloseTo(card.y + card.height / 2, 0);
});

test("expanded Talk hides only the native Play flash and preserves a real resume action", async ({ page }) => {
  const { button, mic } = await openNativeLive(page, "en", undefined, true);
  const viewer = page.locator("ha-camera-player");
  await viewer.evaluate(el => {
    const root = el.shadowRoot!;
    const video = document.createElement("video");
    root.querySelector("ha-camera-stream")!.shadowRoot!.append(video);
    const play = document.createElement("ha-icon-button");
    play.className = "control pinned play";
    play.textContent = "Play";
    root.querySelector(".player")!.append(play);
  });
  const video = viewer.locator("video");
  const play = viewer.locator(".control.pinned.play");
  await video.dispatchEvent("emptied");
  await expect(play).toBeVisible();
  await button.focus();
  await page.keyboard.down("Space");
  await expect(mic).toHaveJSProperty("microphoneState", "connecting");
  await expect(play).toBeVisible();
  await video.dispatchEvent("emptied");
  await expect(play).toBeHidden();
  await mic.dispatchEvent("test-grant");
  await page.keyboard.up("Space");
  await expect(mic).toHaveJSProperty("stops", 1);
  await video.dispatchEvent("play");
  await expect(play).toBeVisible();
  await page.keyboard.down("Space");
  await video.dispatchEvent("emptied");
  await expect(play).toBeHidden();
  await video.dispatchEvent("loadeddata");
  await expect(play).toBeVisible({ timeout: 1500 });
  await page.keyboard.up("Space");
  await expect(mic).toHaveJSProperty("stops", 2);
});

const appCalls = (page: Page) => page.evaluate(() => (window as Window & { appCalls?: unknown[] }).appCalls ?? []);
const connectApp = (page: Page, detail: string) => page.evaluate(id => {
  window.dispatchEvent(new CustomEvent("test-connected", { detail: id }));
}, detail);

test("Companion over local HTTP stops late and active sessions, never the browser microphone", async ({ page }) => {
  const { button, mic } = await openNativeLive(page, "en", undefined, true, "app");
  expect(await appCalls(page)).toEqual([]);
  await button.focus();
  await page.keyboard.down("Space");
  await expect(button).toHaveAccessibleName("Requesting microphone");
  await page.keyboard.up("Space");
  await connectApp(page, "late");
  await expect(button).toHaveAttribute("aria-pressed", "false");
  await page.keyboard.down("Space");
  await connectApp(page, "now");
  await expect(button).toHaveAttribute("aria-pressed", "true");
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await page.keyboard.up("Space");
  await expect(button).toHaveAttribute("aria-pressed", "false");
  const start = { type: "webrtc/stream/start", payload: { stream_type: "microphone", entity_id: "camera.live_view" } };
  const stop = (session_id: string) => ({ type: "webrtc/stream/stop", payload: { session_id } });
  expect(await appCalls(page)).toEqual([start, stop("late"), start, stop("now")]);
  await expect(mic).toHaveJSProperty("starts", 0);
});

test("app interruption, stream loss and leaving Live release the correct hold", async ({ page }) => {
  const { button } = await openNativeLive(page, "en", undefined, false, "app");
  const hold = async (id: string) => {
    await button.focus();
    await page.keyboard.down("Space");
    await connectApp(page, id);
    await expect(button).toHaveAttribute("aria-pressed", "true");
  };
  await hold("first");
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("webrtc-stream-stopped",
    { detail: { session_id: "first", code: "interrupted" } })));
  await expect(button).toHaveAttribute("aria-pressed", "false");
  await page.keyboard.up("Space");
  expect(await appCalls(page)).toHaveLength(1);
  await hold("second");
  const stream = page.locator("ring-view-dialog ha-camera-stream");
  const changeStream = (type: string) => stream.evaluate((el, value) =>
    el.dispatchEvent(new CustomEvent("stream-type-changed", { detail: { type: value }, bubbles: true, composed: true })), type);
  await changeStream("hls");
  await expect(button).toBeDisabled();
  await page.keyboard.up("Space");
  expect((await appCalls(page)).at(-1)).toEqual({ type: "webrtc/stream/stop", payload: { session_id: "second" } });
  await changeStream("web_rtc");
  await expect(button).toBeEnabled();
  await hold("third");
  await page.getByRole("tab", { name: "Last recording" }).click();
  await page.keyboard.up("Space");
  expect((await appCalls(page)).at(-1)).toEqual({ type: "webrtc/stream/stop", payload: { session_id: "third" } });
});

test("ordinary HTTP keeps the HTTPS warning", async ({ page }) => {
  const { button, mic } = await openNativeLive(page, "en", undefined, false, "browser");
  await expect(button).toHaveAccessibleName("Microphone access requires HTTPS.");
  await expect(mic).toHaveJSProperty("starts", 0);
});

test("HTTPS still uses the HA player even when the Companion bridge is available", async ({ page }) => {
  const { button, mic } = await openNativeLive(page, "en", undefined, false, "secure-app");
  await button.press("Space");
  await expect(mic).toHaveJSProperty("starts", 1);
  expect(await appCalls(page)).toEqual([]);
});

test("a single native Talk shares the bottom row when clear of HA's controls", async ({ page }) => {
  const { button } = await openNativeLive(page, "de-DE", undefined, true);
  await expect(page.locator(".visitor-controls")).toHaveAttribute("data-native", "");
  for (const width of [320, 360, 390, 540, 375]) {
    await page.setViewportSize({ width, height: 844 });
    const frame = (await page.locator("ring-view-dialog .media-frame").boundingBox())!;
    const b = (await button.boundingBox())!;
    const bottom = frame.y + frame.height - b.y - b.height;
    expect(bottom).toBeCloseTo(frame.width >= 360 ? 5 : 58, 0);
    if (frame.width >= 360) {
      expect(b.x - frame.x).toBeGreaterThanOrEqual(103);
      expect(frame.x + frame.width - b.x - b.width).toBeGreaterThanOrEqual(103);
    }
    await expectLabel(button, "Sprechen", "Zum Sprechen halten");
  }
});
