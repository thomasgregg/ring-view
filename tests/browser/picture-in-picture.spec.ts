import { mdiPictureInPictureBottomRightOutline } from "@mdi/js";
import { expect, test, type Page } from "@playwright/test";

// Browser layout tests use the same video/event contract on both engines,
// independently of OS permissions and availability of a window manager.
async function installVideo(page: Page) {
  await page.locator("ha-camera-stream").evaluate(host => {
    const video = document.createElement("video");
    let active = false;
    Object.defineProperties(document, {
      pictureInPictureEnabled: { configurable: true, value: true },
      exitPictureInPicture: { configurable: true, value: async () => {
        active = false;
        video.dispatchEvent(new Event("leavepictureinpicture"));
      } },
    });
    Object.defineProperty(host.shadowRoot!, "pictureInPictureElement", {
      get: () => active ? video : null,
    });
    Object.defineProperties(video, {
      videoWidth: { value: 640 }, videoHeight: { value: 360 }, readyState: { value: 4 },
      requestPictureInPicture: { value: async () => {
        active = true;
        video.dispatchEvent(new Event("enterpictureinpicture"));
      } },
    });
    host.shadowRoot!.append(video);
  });
  await expect(page.locator(".pip-action")).toBeVisible();
}

const base = "/demo/?mode=live&delay=0&doorbell=1&name=1&camera_name=Long%20front%20entrance%20camera";
const inline = "&dashboard=interactive&dashboard_start=live&dashboard_door=1&door=1";
async function checkGeometry(page: Page, snapshot: boolean) {
  const result = await page.locator(".header.has-pip").evaluate(header => {
    const rect = (selector: string) => header.querySelector(selector)?.getBoundingClientRect();
    const card = header.closest(".dialog")!.getBoundingClientRect();
    const buttons = [".mode-button.recording", ".mode-button.live", ".snapshot-camera", ".pip-action", ".expand, .close"]
      .map(rect).filter((r): r is DOMRect => Boolean(r));
    const visitor = header.parentElement?.querySelector(".visitor-action")?.getBoundingClientRect();
    const title = rect(".header-copy");
    const glyphs = Array.from(header.querySelectorAll(".snapshot-camera, .pip-action, .close"), b => {
      const box = b.getBoundingClientRect();
      const path = b.querySelector("path")!;
      const glyph = path.getBBox();
      const matrix = path.getScreenCTM()!;
      const center = new DOMPoint(glyph.x + glyph.width / 2, glyph.y + glyph.height / 2).matrixTransform(matrix);
      const stroke = parseFloat(getComputedStyle(path).strokeWidth);
      return {
        close: b.matches(".close"),
        dx: Math.abs(center.x - box.x - box.width / 2),
        dy: Math.abs(center.y - box.y - box.height / 2),
        width: glyph.width * matrix.a + (b.matches(".close") ? stroke : 0),
      };
    });
    return {
      glyphs,
      within: buttons.every(r => r.left >= card.left && r.right <= card.right && r.top >= card.top
        && r.bottom <= (visitor?.top ?? card.bottom)),
      aligned: buttons.every(r => r.y === buttons[0]!.y && r.width === r.height && r.width === buttons[0]!.width),
      sizes: buttons.map(b => b.width),
      gaps: buttons.slice(1).map((b, i) => b.left - buttons[i]!.right),
      titleClear: !title?.width || title.right <= buttons[0]!.left,
      pip: rect(".pip-action")!.left,
    };
  });
  expect(result.sizes).toHaveLength(snapshot ? 5 : 4);
  expect(result.within, JSON.stringify(result)).toBe(true);
  expect(result.aligned, JSON.stringify(result)).toBe(true);
  expect(result.titleClear).toBe(true);
  expect(result.gaps.every(g => g >= 0)).toBe(true);
  const inset = (result.sizes[0]! - 42) / 2;
  for (const gap of result.gaps.slice(snapshot ? -2 : -1)) {
    expect(gap + 2 * inset).toBeCloseTo(8, 0);
  }
  for (const glyph of result.glyphs) {
    expect(glyph.dx).toBeLessThanOrEqual(0.51);
    expect(glyph.dy).toBeLessThanOrEqual(0.51);
    if (glyph.close) {
      expect(glyph.width).toBeCloseTo(16, 1);
      continue;
    }
    expect(glyph.width).toBeGreaterThanOrEqual(18.3);
    expect(glyph.width).toBeLessThanOrEqual(20.5);
  }
  expect(result.sizes[0]).toBeGreaterThanOrEqual(44);
  return result.pip;
}

for (const [lang, label] of [["en","Enter picture-in-picture"], ["de","Bild-in-Bild starten"],
  ["fr","Activer le mode image dans l’image"]] as const) {
  test("inline PiP geometry and activation in " + lang, async ({ page }) => {
    await page.goto(base + inline + "&snapshot_button=1&lang=" + lang);
    await installVideo(page);
    const pip = page.getByRole("button", { name: label });
    await expect(pip).toHaveAttribute("aria-pressed", "false");
    const trigger = page.locator(".pip-action");
    await pip.focus();
    await page.keyboard.press("Enter");
    await expect(trigger).toHaveAttribute("aria-pressed", "true");
    for (const width of [256, 280, 300, 319, 320, 340, 360, 390, 452, 480, 600, 720]) {
      await page.locator("#card-root").evaluate((root, w) => {
        root.style.width = w + "px";
        root.style.height = "160px";
      }, width);
      const bar = page.locator(".header.has-pip");
      const compact = width < 430;
      await expect(bar.locator(".overflow")).toHaveCount(compact ? 1 : 0);
      const frame = (await bar.boundingBox())!;
      const tabs = (await bar.locator(".mode-switch").boundingBox())!;
      expect(tabs.x + tabs.width / 2).toBeCloseTo(frame.x + frame.width / 2, 0);
      if (compact) {
        const expand = (await bar.locator(".expand").boundingBox())!;
        const menu = (await bar.locator(".overflow").boundingBox())!;
        expect(expand.x).toBeGreaterThanOrEqual(tabs.x + tabs.width - 0.1);
        expect(menu.x).toBeGreaterThanOrEqual(expand.x + expand.width - 0.1);
      } else await checkGeometry(page, true);
    }
    await page.mouse.move(0, 0);
    // HA uses the outline glyph for active PiP and retains the camera surface.
    await expect(trigger.locator("path")).toHaveAttribute("d", mdiPictureInPictureBottomRightOutline);
    expect(await trigger.evaluate(el => getComputedStyle(el, "::before").backgroundColor))
      .toBe("rgba(0, 0, 0, 0.45)");
    const before = await checkGeometry(page, true);
    await page.evaluate(() => window.demoSetEntityState("binary_sensor.front_door_ding", "on"));
    await expect(page.locator(".ring-indicator")).toBeVisible();
    expect(await checkGeometry(page, true)).toEqual(before);
    await page.evaluate(() => document.exitPictureInPicture());
    await expect(pip).toHaveAttribute("aria-pressed", "false");
  });
}

for (const snapshot of [true, false]) {
  test("viewer PiP stays clear of tabs and close, snapshot " + snapshot, async ({ page }) => {
    await page.goto(base + "&snapshot_button=" + Number(snapshot));
    await page.locator(".preview").click();
    await installVideo(page);
    for (const [width, height] of [[280,653],[320,640],[390,844],[452,800],[600,900],
      [601,750],[844,390],[1024,768],[1440,900]] as const) {
      await page.setViewportSize({ width, height });
      const header = page.locator(".viewer-header");
      const pip = header.locator(".pip-action");
      const more = header.locator(".more");
      const compact = width < 320 && snapshot;
      await expect(header.locator("#viewer-menu .pip-action")).toHaveCount(0);
      await expect(header.locator(".overflow")).toHaveCount(compact ? 1 : 0);
      await expect(more).toHaveCount(snapshot && !compact ? 1 : 0);
      const toolbar = (await header.boundingBox())!;
      const tabs = (await header.locator(".mode-switch").boundingBox())!;
      const close = (await header.locator(".close").boundingBox())!;
      const utility = (await (compact ? header.locator(".overflow") : pip).boundingBox())!;
      expect(Math.abs(tabs.x + tabs.width / 2 - toolbar.x - toolbar.width / 2)).toBeLessThanOrEqual(1);
      expect(close.x - toolbar.x).toBeCloseTo(width >= 450 && height >= 500 ? 8 : 4, 1);
      expect(close.width).toBe(48);
      expect(close.y + close.height / 2).toBeCloseTo(tabs.y + tabs.height / 2, 1);
      if (compact) {
        await header.locator(".overflow").click();
        await expect(header.getByRole("menuitem", { name: /picture-in-picture/i })).toBeVisible();
        await expect(header.getByRole("menuitem", { name: "Download snapshot" })).toBeVisible();
        await page.keyboard.press("Escape");
        continue;
      }
      expect(close.x + close.width).toBeLessThanOrEqual(tabs.x - (compact ? 4 : 8));
      expect(utility.x).toBeGreaterThanOrEqual(tabs.x + tabs.width + (compact ? 4 : 8));
      expect(utility.x + utility.width).toBeLessThanOrEqual(toolbar.x + toolbar.width);
      const actions = await header.locator(".viewer-actions > button").evaluateAll(buttons =>
        buttons.map(button => {
          const rect = button.getBoundingClientRect();
          const face = getComputedStyle(button, "::before");
          const icon = button.querySelector("svg")!.getBoundingClientRect();
          return {
            camera: button.classList.contains("snapshot-camera"),
            left: rect.left + parseFloat(face.left),
            right: rect.right - parseFloat(face.right),
            size: rect.height - parseFloat(face.top) - parseFloat(face.bottom),
            target: rect.width,
            icon: [icon.width, icon.height],
          };
        }));
      expect(actions.map(action => action.camera)).toEqual(snapshot ? [true, false] : [false]);
      for (const action of actions) {
        expect(action.size).toBe(42);
        expect(action.target).toBe(width <= 600 ? 48 : 44);
        expect(action.icon).toEqual([22, 22]);
      }
      expect(toolbar.x + toolbar.width - actions.at(-1)!.right).toBeCloseTo(8, 1);
      if (snapshot) {
        const trigger = (await more.boundingBox())!;
        expect(trigger.x).toBeGreaterThanOrEqual(tabs.x + tabs.width + (compact ? 4 : 8));
        expect(actions[1]!.left - actions[0]!.right).toBeCloseTo(8, 1);
        expect(utility.x - trigger.x).toBeCloseTo(50, 1);
      }
      await expect(header.locator("#viewer-menu .snapshot-action")).toHaveCount(snapshot ? 1 : 0);
    }
    const close = page.locator(".close");
    await expect(close).not.toBeFocused();
    expect(await close.evaluate(b => getComputedStyle(b, "::before").boxShadow)).toBe("none");
    await page.keyboard.press("Tab");
    await close.focus();
    await expect.poll(() => close.evaluate(b => getComputedStyle(b, "::before").boxShadow)).not.toBe("none");
    const video = await page.locator("ha-camera-stream video").elementHandle();
    await page.locator(".pip-action").click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.locator(".backdrop")).toHaveCount(0);
    // aria-hidden alone doesn't stop a poster with visibility:visible painting.
    const minimized = page.locator("ring-view-dialog[minimized]");
    await expect(minimized.locator(".poster")).toBeHidden();
    await expect(minimized).toHaveCSS("opacity", "0");
    await expect.poll(() => page.evaluate(() => Boolean(history.state?.dialog))).toBe(false);
    await expect(page).not.toHaveURL(/ring-view-mode=/);
    await page.getByRole("button", { name: "Return to viewer" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(page).toHaveURL(/ring-view-mode=live/);
    expect(await video!.evaluate(v => v.isConnected)).toBe(true);
    await expect(page.locator("ha-camera-stream")).toHaveCount(1);
    await expect(page.locator(".pip-action")).toHaveAttribute("aria-pressed","false");
  });
}

test("keeps the expanded frame stable as Recording and Live report different sizes", async ({page}) => {
  await page.setViewportSize({ width: 1300, height: 900 });
  await page.goto("/demo/?dashboard=interactive&aspect=auto&fit=contain&delay=0");
  await page.locator(".expand").click();
  const viewer = page.getByRole("dialog");
  const report = async (aspectRatio: number) => {
    await viewer.locator("ring-view-native-camera-adapter").evaluate((adapter, ratio) => {
      adapter.dispatchEvent(new CustomEvent("ring-view-media-aspect-ratio", {
        detail: { aspectRatio: ratio, mediaKind: "video" }, bubbles: true, composed: true,
      }));
    }, aspectRatio);
  };
  await report(1);
  await expect(viewer).toHaveCSS("--ring-view-aspect-ratio", "1");
  const square = await viewer.boundingBox();
  const media = viewer.locator(".media-frame");
  const frame = (await media.boundingBox())!;
  const header = (await viewer.locator(".viewer-header").boundingBox())!;
  expect(frame.width).toBeCloseTo(frame.height, 0);
  expect(square!.height - square!.width).toBeCloseTo(header.height, 0);
  expect(frame.y).toBeCloseTo(header.y + header.height, 0);
  for (const mode of ["live", "recording"]) {
    await viewer.locator(".mode-button." + mode).click();
    expect(await viewer.boundingBox()).toEqual(square);
    await report(mode === "live" ? 16 / 9 : 4 / 3);
    expect(await viewer.boundingBox()).toEqual(square);
    expect(await media.boundingBox()).toEqual(frame);
  }
  await viewer.locator(".close").click();
  await page.locator(".expand").click();
  await report(4 / 3);
  await expect.poll(async () => {
    const box = await media.boundingBox();
    return box!.width / box!.height;
  }).toBeCloseTo(4 / 3, 2);
});

async function enableBrowserPip(page: Page) {
  await page.addInitScript(() => {
    Object.defineProperties(document, {
      pictureInPictureEnabled: { configurable: true, value: true },
      exitPictureInPicture: { configurable: true, value: async () => {} },
    });
    Object.defineProperty(HTMLVideoElement.prototype, "requestPictureInPicture", {
      configurable: true, value: async () => {},
    });
  });
}

for (const mode of ["last_recording", "live"]) {
  test("keeps dashboard controls fixed from on-demand " + mode + " through video readiness", async ({ page }) => {
    await enableBrowserPip(page);
    await page.goto("/demo/?dashboard=interactive&dashboard_start=on_demand&snapshot_button=1&delay=60000&name=1&mode=" + mode);
    const pip = page.locator(".pip-action");
    const stream = page.locator("ha-camera-stream");
    const geometry = async () => {
      const positions = [];
      for (const width of [320, 390, 500]) {
        await page.locator("#card-root").evaluate((root, w) => {
          root.style.width = w + "px";
          root.style.height = "320px";
        }, width);
        const boxes = await page.locator(".header-actions button").evaluateAll(buttons =>
          buttons.map(button => {
            const box = button.getBoundingClientRect();
            const card = button.closest(".dialog")!.getBoundingClientRect();
            return [box.x - card.x, box.y - card.y, box.width, box.height];
          }));
        expect(boxes).toHaveLength(mode === "live" ? 3 : 2);
        positions.push(boxes);
      }
      return positions;
    };
    await expect(pip).toBeVisible();
    await expect(pip).toBeDisabled();
    await expect(pip).toHaveAccessibleName("Picture-in-picture available when video is ready");
    await expect(pip).toHaveCSS("color", "rgba(255, 255, 255, 0.38)");
    const before = await geometry();
    await pip.evaluate(button => (button as HTMLButtonElement).click());
    await expect(stream).toHaveCount(0);
    await page.locator(".initial-start-surface").click();
    await expect(stream).toHaveCount(1);
    await expect(pip).toBeDisabled();
    expect(await geometry()).toEqual(before);
    // HA can signal readiness before it attaches the playable video.
    await stream.evaluate(host => host.dispatchEvent(new CustomEvent("load")));
    await expect(pip).toBeDisabled();
    await installVideo(page);
    await expect(pip).toBeEnabled();
    await expect(pip).toHaveAccessibleName("Enter picture-in-picture");
    expect(await geometry()).toEqual(before);
  });
}

test("Live hides only the duplicate Chrome menu entry when HA wraps a video with native controls", async ({page}) => {
  await enableBrowserPip(page);
  await page.goto(base + inline + "&layout=bottom&live_platform=reolink&snapshot_button=1");
  await page.locator("#card-root").evaluate(el => { el.style.width = "376px"; });
  const card = page.locator("ring-view-dialog[inline]");
  await card.locator("ha-camera-stream").evaluate(host => {
    const video = document.createElement("video");
    video.controls = true;
    Object.defineProperties(video, {
      videoWidth: { value: 640 }, videoHeight: { value: 360 }, readyState: { value: 4 },
      requestPictureInPicture: { value: async () => ({}) },
    });
    Object.defineProperties(host, {
      videoElement: { configurable: true, get: () => video },
      requestPictureInPicture: { configurable: true, value: () => video.requestPictureInPicture() },
    });
    host.shadowRoot!.append(video);
    host.dispatchEvent(new CustomEvent("load"));
  });
  const status = card.locator(".toolbar-status[data-status=live]");
  await expect(status).toBeVisible();
  expect(await status.evaluate(el => getComputedStyle(el, "::before").width)).toBe("8px");
  await card.locator(".overflow").click();
  const menu = card.getByRole("menu");
  await expect(menu.getByRole("menuitem", { name: "Recording history" })).toBeVisible();
  await expect(menu.getByRole("menuitem", { name: /picture-in-picture/i }))
    .toHaveCount(test.info().project.name === "desktop" ? 0 : 1);
});

test("keeps all three buttons in place while connecting", async ({page}) => {
  await enableBrowserPip(page);
  await page.goto(base.replace("delay=0", "delay=60000") + "&snapshot_button=1");
  await page.locator(".preview").click();
  const pip = page.locator(".pip-action");
  await expect(pip).toBeVisible();
  await expect(pip).toBeDisabled();
  const positions = () => page.locator(".viewer-header .chrome-action").evaluateAll(buttons =>
    buttons.map(button => {
      const {x, y, width, height} = button.getBoundingClientRect();
      return [x, y, width, height];
    }));
  const before = await positions();
  expect(before).toHaveLength(3);
  await installVideo(page);
  const stream = page.locator("ha-camera-stream");
  // A native load may only be the poster. Wait for HA's explicit ready event.
  await stream.evaluate(host => host.dispatchEvent(new Event("load")));
  await expect(pip).toBeDisabled();
  await stream.evaluate(host => host.dispatchEvent(new CustomEvent("load")));
  await expect(pip).toBeEnabled();
  expect(await positions()).toEqual(before);
});

test("can return to an expanded stream from an interactive card", async ({page}) => {
  await page.goto(base + inline);
  await page.locator(".expand").click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await installVideo(page);
  await page.locator(".pip-action").click();
  await expect.poll(() => page.evaluate(() => Boolean(history.state?.dialog))).toBe(false);
  await page.locator(".picture-return").click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.locator(".picture-return")).toHaveCount(0);
  await expect(page.locator("ha-camera-stream")).toHaveCount(1);
  await page.locator(".close").click();
  await expect(page.locator(".expand")).toBeVisible();
  await expect(page.locator("ha-camera-stream")).toHaveCount(1);
});

for (const expanded of [true, false]) {
  test("real Chromium PiP returns to the same player, expanded " + expanded, async ({page, browserName}) => {
    test.skip(browserName !== "chromium");
    // Cover the native video fallback even on browsers with Document PiP.
    if (!expanded) await page.addInitScript(() => {
      Object.defineProperty(window, "documentPictureInPicture", { value: undefined });
    });
    await page.goto(base + (expanded ? "" : inline));
    if (expanded) await page.locator(".preview").click();
    test.skip(!await page.evaluate(() => document.pictureInPictureEnabled), "Browser lacks system PiP");
    await page.locator("ha-camera-stream").evaluate(async host => {
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d")!;
      setInterval(() => ctx.fillRect(0, 0, canvas.width, canvas.height), 80);
      const video = document.createElement("video");
      video.playsInline = true;
      video.muted = true;
      video.srcObject = canvas.captureStream(10);
      host.shadowRoot!.prepend(video);
      await video.play();
      document.body.style.height = "4000px";
    });
    const button = page.locator(".pip-action");
    await button.click();
    await expect(button).toHaveAttribute("aria-pressed","true");
    const video = await page.locator("ha-camera-stream video").elementHandle();
    await page.evaluate(() => window.scrollTo(0, 2300));
    await expect(page.locator("ring-view")).not.toBeInViewport();
    await expect.poll(() => video!.evaluate(v => v.matches(":picture-in-picture") && v.isConnected)).toBe(true);
    await page.evaluate(() => window.scrollTo(0, 0));
    if (expanded) {
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect.poll(() => page.evaluate(() => Boolean(history.state?.dialog))).toBe(false);
      const card = await page.locator("ring-view").elementHandle();
      await page.locator("ring-view-dialog[minimized]").evaluate(dialog => {
        // HA may deliver a delayed close for the dismissed modal as it navigates.
        (dialog as HTMLElementTagNameMap["ring-view-dialog"]).closeDialog();
        history.pushState({}, "", "/other-dashboard");
        window.dispatchEvent(new CustomEvent("location-changed"));
        document.querySelector("ring-view")!.remove();
      });
      await expect(page.locator("ring-view")).toHaveCount(0);
      await expect(page.locator("ring-view-dialog[minimized] .poster")).toBeHidden();
      expect(await video!.evaluate(v => v.matches(":picture-in-picture") && v.isConnected
        && !(v as HTMLVideoElement).paused)).toBe(true);
      await page.goBack();
      await card!.evaluate(el => document.querySelector("#card-root")!.append(el));
      await expect(page.getByRole("button", { name: "Return to viewer" })).toBeVisible();
      await page.evaluate(() => document.exitPictureInPicture());
      await expect(page.getByRole("dialog")).toBeVisible();
    } else {
      await expect(page.getByRole("region")).toHaveCount(0);
      await page.getByRole("button", { name: "Return to viewer" }).click();
    }
    await expect(button).toHaveAttribute("aria-pressed","false");
    expect(await video!.evaluate(v => v.isConnected)).toBe(true);
  });
}

test("inline WebRTC keeps its floating window when HA replaces the dashboard", async ({page, browserName}) => {
  test.skip(browserName !== "chromium");
  await page.goto(base + "&dashboard=interactive&dashboard_start=on_demand");
  await page.locator(".mode-button.live").click();
  const attachStream = async () => {
    await page.locator("ha-camera-stream").evaluate(async host => {
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d")!;
      const video = document.createElement("video");
      const timer = setInterval(() => {
        if (!video.isConnected) return clearInterval(timer);
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }, 50);
      video.muted = true;
      video.srcObject = canvas.captureStream(20);
      host.shadowRoot!.prepend(video);
      await video.play();
    });
  };
  await attachStream();
  await page.locator(".pip-action").click();
  await expect(page.locator(".pip-action")).toHaveAttribute("aria-pressed", "true");
  const playing = () => page.evaluate(() => {
    const api = (window as Window & { documentPictureInPicture?: { window?: Window } }).documentPictureInPicture;
    const video = api?.window?.document.querySelector("video");
    return !!video && !video.paused && video.currentTime > 0;
  });
  await expect.poll(playing).toBe(true);
  const card = await page.locator("ring-view").elementHandle();
  await page.evaluate(() => {
    history.pushState({}, "", "/other-dashboard");
    window.dispatchEvent(new CustomEvent("location-changed"));
    document.querySelector("ring-view")!.remove();
  });
  await expect(page.locator("ring-view")).toHaveCount(0);
  await expect(page.locator("ha-camera-stream")).toHaveCount(1);
  await attachStream();
  await expect.poll(playing).toBe(true);
  expect(await page.evaluate(() => window.demoPeakStreams)).toBe(1);
  await page.goBack();
  await card!.evaluate(el => document.querySelector("#card-root")!.append(el));
  await expect(page.locator(".picture-return")).toBeVisible();
  await expect(page.locator("ha-camera-stream")).toHaveCount(1);
  await page.locator(".picture-return").click();
  await expect.poll(playing).toBe(false);
  await expect(page.locator("body > ring-view-native-camera-adapter")).toHaveCount(0);
  await expect(page.locator("ring-view ha-camera-stream")).toHaveCount(1);
});

test("native inline PiP keeps the original WebRTC video through navigation and return", async ({page, browserName}) => {
  test.skip(browserName !== "chromium");
  await page.goto(base + "&dashboard=interactive&dashboard_start=on_demand&two_way_audio=1");
  const card = await page.locator("ring-view").elementHandle();
  await card!.evaluate(el => {
    document.body.appendChild(document.createElement("home-assistant")).attachShadow({ mode: "open" });
    Object.defineProperty(customElements.get("ha-camera-stream")!.prototype, "toggleMicrophone", {
      value: async () => {},
    });
    (el as HTMLElementTagNameMap["ring-view"]).hass!.callWS = async () => ({
      frontend_stream_types: ["web_rtc"], two_way_audio: true,
    }) as never;
  });
  await page.locator(".mode-button.live").click();
  const host = page.locator("home-assistant ha-camera-stream");
  await host.evaluate(async el => {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d")!;
    const video = document.createElement("video");
    const interval = setInterval(() => {
      if (!video.isConnected) return clearInterval(interval);
      context.fillRect(0, 0, canvas.width, canvas.height);
    }, 50);
    video.muted = true;
    video.srcObject = canvas.captureStream(20);
    el.shadowRoot!.prepend(video);
    el.dispatchEvent(new CustomEvent("stream-type-changed", { detail: { type: "web_rtc" } }));
    await video.play();
  });
  const source = await host.locator("video").elementHandle();
  // Simulate an HA WebRTC renegotiation. Keep the very same video and
  // dimensions while changing its MediaStream, before the first PiP click.
  const display = page.locator("ring-view ring-view-native-camera-adapter video");
  await expect.poll(() => display.evaluate((sink, original) =>
    (sink as HTMLVideoElement).srcObject === (original as HTMLVideoElement).srcObject, source)).toBe(true);
  await source!.evaluate(async el => {
    const video = el as HTMLVideoElement;
    const previous = video.srcObject as MediaStream;
    video.srcObject = null;
    const replacement = previous.clone();
    video.srcObject = replacement;
    await video.play();
    previous.getTracks().forEach(track => track.stop());
  });
  await expect.poll(() => display.evaluate((sink, original) =>
    (sink as HTMLVideoElement).srcObject === (original as HTMLVideoElement).srcObject
      && (sink as HTMLVideoElement).readyState >= 2, source)).toBe(true);
  await expect(page.locator("ring-view .dashboard-status")).toHaveCount(0);
  await expect(host).toHaveCount(1);
  const pip = page.getByRole("button", { name: "Enter picture-in-picture" });
  const back = page.getByRole("button", { name: "Return to viewer" });
  await pip.click();
  await expect(back).toBeVisible();
  await expect(page.getByRole("tab", { name: "Live" })).toHaveCount(0);
  await back.click();
  await expect(pip).toBeVisible();
  await pip.click();
  await expect(back).toBeVisible();
  const time = await source!.evaluate(v => (v as HTMLVideoElement).currentTime);
  await card!.evaluate(el => {
    history.pushState({}, "", "/other");
    el.remove();
  });
  await expect.poll(() => source!.evaluate((v, t) =>
    v.isConnected && v.matches(":picture-in-picture") && (v as HTMLVideoElement).currentTime > t, time)).toBe(true);
  await page.goBack();
  await card!.evaluate(el => document.querySelector("#card-root")!.append(el));
  await back.click();
  await expect(pip).toBeVisible();
  expect(await source!.evaluate(v => v.isConnected && !v.matches(":picture-in-picture") && !(v as HTMLVideoElement).paused)).toBe(true);
  expect(await page.evaluate(() => window.demoPeakStreams)).toBe(1);
  await page.locator(".mode-button.recording").click();
  await expect(host).toHaveCount(0);
});

test("expanded recording PiP stays in the header, without a snapshot button on compact screens", async ({ page }) => {
  await page.goto("/demo/?delay=0&snapshot_button=1&autoplay=1");
  await page.locator(".preview").click();
  await installVideo(page);
  const dialog = page.getByRole("dialog");
  const header = dialog.locator(".viewer-header");
  const pip = header.locator(".pip-action");
  const more = header.locator(".more");
  await expect(dialog.locator(".media-frame .pip-action")).toHaveCount(0);
  await expect(dialog.locator(".pip-action")).toHaveCount(1);
  await expect(pip).toHaveClass(/chrome-action/);
  await expect(more).toHaveCount(0);
  await page.setViewportSize({ width: 320, height: 640 });
  await expect(header.locator("#viewer-menu, .snapshot-camera")).toHaveCount(0);
  await expect(pip).toBeVisible();
  await pip.click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const marker = page.locator(".preview .picture-badge");
  await expect(marker).toHaveCSS("height", "42px");
  await expect(marker).toHaveCSS("right", "8px");
  await expect(marker).toHaveCSS("top", "8px");
  await page.getByRole("button", { name: "Return to viewer" }).click();
  await expect(dialog.getByRole("tab", { name: "Last recording" })).toHaveAttribute("aria-selected", "true");
  await expect(dialog.locator(".media-frame .pip-action")).toHaveCount(0);
});

test("square dashboard keeps the same anchors with all three camera actions", async ({ page }) => {
  await page.goto(base + inline + "&snapshot_button=1&action_labels=0");
  await installVideo(page);
  const card = page.locator("ring-view-dialog[inline]");
  const geometry = () => card.evaluate(el => {
    const rect = (selector: string) => el.shadowRoot!.querySelector(selector)!.getBoundingClientRect();
    const frame = rect(".media-frame"), tabs = rect(".mode-switch"), name = rect("h2");
    const pip = rect(".pip-action"), expand = rect(".expand"), door = rect(".door-action");
    return { center: tabs.left + tabs.width / 2 - frame.left - frame.width / 2,
      x: name.x, y: name.y, pipLeft: pip.x, expandLeft: expand.x, gap: pip.top - expand.bottom,
      clear: pip.bottom <= door.top, doorY: door.y };
  });
  for (const width of [330, 340, 390]) {
    await page.locator("#card-root").evaluate((root,w) => {
      root.style.width = w + "px";
      root.style.height = w + "px";
    }, width);
    const ready = await geometry();
    expect(Math.abs(ready.center)).toBeLessThanOrEqual(1);
    expect(ready.pipLeft).toBe(ready.expandLeft);
    expect(ready.gap).toBeGreaterThan(0);
    expect(ready.clear).toBe(true);
    await card.evaluate(el => el.shadowRoot!.querySelector("ring-view-native-camera-adapter")!
      .dispatchEvent(new CustomEvent("native-video-restarting", { detail: true })));
    await expect(card.locator(".dashboard-status")).toHaveText("Reconnecting…");
    expect(await geometry()).toEqual(ready);
    await card.evaluate(el => el.shadowRoot!.querySelector("ring-view-native-camera-adapter")!
      .dispatchEvent(new CustomEvent("native-video-restarting", { detail: false })));
    await expect(card.locator(".dashboard-status")).toHaveText("Live");
    expect(await geometry()).toEqual(ready);
  }
});

for (const layout of ["overlay", "toolbar", "bottom", "expanded"]) {
  test("editor matches both player actions without activating them in " + layout, async ({ page }) => {
    const expanded = layout === "expanded";
    const url = base + "&snapshot_button=1&lang=de" + (expanded ? "" : inline + "&layout=" + layout);
    const measure = async (preview: boolean) => {
      await page.goto(url + (preview ? "&editor=1" + (expanded ? inline : "") : ""));
      if (layout === "toolbar" || layout === "bottom") {
        await page.locator("#card-root").evaluate(root => { root.style.width = "560px"; });
      }
      const card = page.locator(preview ? "ring-view-preview-controls" : "ring-view-dialog");
      if (expanded) await page.locator(preview ? "ring-view-preview-controls .expand" : "ring-view .preview").click();
      if (preview) {
        if (await card.locator(".mode-button.live").getAttribute("aria-selected") !== "true") {
          await card.locator(".mode-button.live").click();
        }
      } else {
        await installVideo(page);
        await expect(card.locator(".pip-action")).toBeEnabled();
      }
      const result = [];
      const hover = await page.evaluate(() => matchMedia("(hover: hover)").matches);
      for (const selector of [".snapshot-camera", ".pip-action"]) {
        const action = card.locator(selector);
        await expect(action).toBeVisible();
        if (hover) await action.hover();
        result.push(await action.evaluate(async element => {
          // Wait for CSS hover transitions without assuming a fixed animation duration.
          await Promise.all(element.getAnimations({ subtree: true })
            .filter(a => a instanceof CSSTransition).map(a => a.finished.catch(() => {})));
          const face = getComputedStyle(element, "::before");
          const target = element.getBoundingClientRect();
          const svg = element.querySelector("svg")!.getBoundingClientRect();
          return {
            title: element.getAttribute("title"), path: element.querySelector("path")!.getAttribute("d"),
            classes: [...element.classList].sort(), size: [target.width, target.height],
            icon: [svg.width, svg.height, svg.x - target.x, svg.y - target.y],
            surface: [face.backgroundColor, face.backgroundImage, face.border, face.top, face.left],
          };
        }));
        if (preview) {
          await expect(action).toHaveAttribute("aria-hidden", "true");
          await expect(action).toHaveJSProperty("tabIndex", -1);
          await action.click();
          await expect(action).not.toBeFocused();
          await expect(page.locator("#viewer-menu, video, ha-camera-stream, ring-view-dialog")).toHaveCount(0);
        }
      }
      return result;
    };
    const player = await measure(false);
    expect(await measure(true)).toEqual(player);
  });
}
