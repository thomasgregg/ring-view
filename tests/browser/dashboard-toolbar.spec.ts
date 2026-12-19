import { expect, test, type Page } from "@playwright/test";

async function resizeCard(page: Page, width: number) {
  await page.locator("#card-root").evaluate(async (root, w) => {
    root.style.width = w + "px";
    // Let the toolbar's ResizeObserver and Lit render before measuring.
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  }, width);
}

for (const layout of ["toolbar", "bottom"] as const) {
  test.describe(layout, () => {
    const bottom = layout === "bottom";
    const demo = "/demo/?dashboard=interactive&layout=" + layout + "&name=1&snapshot_button=1";

    test("moves actions into More and aligns both menus with their buttons", async ({ page }) => {
      await page.addInitScript(() => {
        Object.defineProperties(document, {
          pictureInPictureEnabled: { configurable: true, value: true },
          exitPictureInPicture: { configurable: true, value: async () => {} },
        });
        Object.defineProperty(HTMLVideoElement.prototype, "requestPictureInPicture",
          { configurable: true, value: async () => ({}) });
      });
      await page.goto(demo + "&mode=live&live_platform=reolink&dashboard_start=on_demand");
      const card = page.locator("ring-view-dialog[inline]");
      const bar = card.locator(".viewer-header");
      const more = bar.getByRole("button", { name: "More actions" });
      const snapshot = bar.locator(".snapshot-camera");
      const menu = card.getByRole("menu");
      await resizeCard(page, 376);
      await expect(more).toBeVisible();
      await expect(bar.locator(".expand")).toBeVisible();
      await expect(bar.locator(".history, .pip-action, .snapshot-camera")).toHaveCount(0);
      await more.press("ArrowDown");
      await expect(menu.getByRole("menuitem", { name: "Recording history" })).toBeFocused();
      const waiting = menu.getByRole("menuitem", { name: "Picture-in-picture", exact: true });
      await expect(waiting).toBeDisabled();
      await expect(waiting).toHaveText("Picture-in-picture");
      await expect(waiting).toHaveAttribute("title", /available when video is ready/);
      await expect(waiting).toHaveAttribute("aria-description", /available when video is ready/);
      await expect(menu.getByRole("menuitem", { name: "Snapshot options" })).toHaveCount(0);
      await expect(menu.getByRole("menuitem", { name: "Download snapshot" })).toBeVisible();
      await expect(menu.locator(".snapshot-action")).toHaveText("Save snapshot to Home Assistant");
      await page.keyboard.press("ArrowDown");
      await expect(menu.getByRole("menuitem", { name: "Download snapshot" })).toBeFocused();
      for (const width of [376, 460, 560]) {
        await resizeCard(page, width);
        const trigger = width === 376 ? more : snapshot;
        await expect(trigger).toBeVisible();
        await expect(more).toHaveCount(width === 560 ? 0 : 1);
        await expect(bar.locator(".history, .pip-action")).toHaveCount(width === 560 ? 2 : 0);
        if (width !== 376) await trigger.click();
        await expect(menu).toHaveAccessibleName(width === 376 ? "More actions" : "Snapshot options");
        const rect = (await menu.boundingBox())!;
        const anchor = (await trigger.boundingBox())!;
        expect(Math.abs(rect.x + rect.width - anchor.x - anchor.width)).toBeLessThan(1.1);
        if (bottom) expect(rect.y + rect.height).toBeLessThanOrEqual(anchor.y);
        else expect(rect.y).toBeGreaterThanOrEqual(anchor.y + anchor.height);
        await page.keyboard.press("Escape");
        await expect(trigger).toBeFocused();
      }
      await resizeCard(page, 460);
      await more.click();
      await expect(menu.locator(".snapshot-action, .download-action")).toHaveCount(0);
      await menu.getByRole("menuitem", { name: "Recording history" }).click();
      await expect(page.locator("ring-view-history")).toBeVisible();
    });

    for (const editor of [false, true]) {
      test("only the native card paints the toolbar corners in " + (editor ? "the editor" : "the dashboard"), async ({ page }) => {
        await page.goto(demo + (editor ? "&editor=1" : "&theme=dark"));
        const card = page.locator("ring-view ha-card");
        await expect(card).toHaveCSS("background-color", editor ? "rgb(255, 255, 255)" : "rgb(28, 33, 36)");
        await expect(card.locator(".dashboard-toolbar .viewer-header")).toBeVisible();
        for (const selector of ["[data-toolbar]", ".dashboard-toolbar", ".viewer-header"]) {
          const layer = card.locator(selector);
          await expect(layer).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
          await expect(layer).toHaveCSS(bottom ? "border-bottom-width" : "border-top-width", "0px");
          await expect(layer).toHaveCSS("box-shadow", "none");
        }
        if (!editor) await expect(card.locator(".media-frame")).toHaveCSS("background-color", "rgb(0, 0, 0)");
      });
    }

    test("keeps all toolbar actions clear of the picture, long titles and incoming rings", async ({ page }) => {
      await page.goto(demo + "&mode=live&doorbell=1&theme=dark&lang=de&camera_name=Hauseingang%20am%20Gartentor");
      const card = page.locator("ring-view-dialog[inline]");
      const bar = card.locator(".viewer-header");
      await resizeCard(page, 560);
      await expect(card.locator(".body header, .close")).toHaveCount(0);
      await expect(bar.locator(".snapshot-camera")).toBeVisible();
      for (const width of [280, 320, 374, 460, 560]) {
        await resizeCard(page, width);
        const title = (await bar.locator("h2").boundingBox())!;
        expect(title.x - (await bar.boundingBox())!.x).toBeCloseTo(12, 1);
      }
      await page.evaluate(() => window.demoSetEntityState("binary_sensor.front_door_ding", "on"));
      await expect(bar.locator(".ring-indicator")).toBeVisible();
      for (const width of [280, 320, 340, 390, 540, 800]) {
        await resizeCard(page, width);
        const header = (await bar.boundingBox())!;
        const media = (await card.locator(".media-frame").boundingBox())!;
        if (bottom) expect(media.y + media.height).toBeCloseTo(header.y, 0);
        else expect(header.y + header.height).toBeCloseTo(media.y, 0);
        expect(media.height).toBeCloseTo(media.width * 9 / 16, 0);
        const targets = await bar.locator("button, .ring-indicator, h2").evaluateAll(nodes =>
          nodes.map(n => n.getBoundingClientRect()).sort((a, b) => a.left - b.left)
            .map(r => ({ left: r.left, right: r.right, top: r.top, bottom: r.bottom })));
        let last = header.x;
        for (const target of targets) {
          expect(target.left).toBeGreaterThanOrEqual(last - 0.1);
          expect(target.right).toBeLessThanOrEqual(header.x + header.width + 0.1);
          expect(target.top).toBeGreaterThanOrEqual(header.y);
          expect(target.bottom).toBeLessThanOrEqual(header.y + header.height);
          last = target.right;
        }
        const tabs = (await bar.locator(".mode-switch").boundingBox())!;
        expect(tabs.x + tabs.width / 2).toBeCloseTo(header.x + header.width / 2, 0);
      }
    });

    test("supports a fixed three-row grid, then returns to automatic sizing", async ({ page }) => {
      await page.goto(demo);
      await resizeCard(page, 560);
      const card = page.locator("ring-view");
      await card.evaluate((element, position) => {
        const view = element as HTMLElementTagNameMap["ring-view"];
        view.setAttribute("layout", "grid");
        view.style.height = "184px";
        view.setConfig({
          recording_entity: "camera.latest_recording", live_entity: "camera.live_view",
          dashboard_controls: true, dashboard_control_layout: position, grid_options: { rows: 3 },
          opening_view: "live", show_snapshot_button: true,
        });
      }, layout);
      const bar = card.locator(".viewer-header");
      const body = card.locator(".body");
      await expect(card).not.toHaveAttribute("intrinsic-grid-height", "");
      await expect(card.locator(".inline-shell")).toHaveCSS("height", "184px");
      await expect(bar).toHaveCSS("height", "64px");
      await expect(body).toHaveCSS("height", "120px");
      await bar.locator(".snapshot-camera").click();
      const menu = card.getByRole("menu");
      await expect(menu).toBeVisible();
      const rect = (await menu.boundingBox())!;
      const frame = (await body.boundingBox())!;
      expect(rect.y).toBeGreaterThanOrEqual(frame.y);
      expect(rect.y + rect.height).toBeLessThanOrEqual(frame.y + frame.height);
      if (bottom) expect(rect.y + rect.height).toBeCloseTo(frame.y + frame.height - 4, 0);
      await page.keyboard.press("Escape");
      await expect(menu).toBeHidden();
      await card.evaluate((element, position) => {
        const view = element as HTMLElementTagNameMap["ring-view"];
        view.style.height = "";
        view.setConfig({
          recording_entity: "camera.latest_recording", live_entity: "camera.live_view",
          dashboard_controls: true, dashboard_control_layout: position, grid_options: { rows: "auto" },
          aspect_ratio: "4:3",
        });
      }, layout);
      await expect(card).toHaveAttribute("intrinsic-grid-height", "");
      const picture = (await body.boundingBox())!;
      expect(picture.height).toBeCloseTo(picture.width * 3 / 4, 0);
    });

    test("shows the toolbar on the editor still and restores it after fullscreen", async ({ page }) => {
      await page.goto(demo + "&editor=1&aspect=1:1");
      const card = page.locator("hui-dialog-edit-card ring-view");
      const bar = card.locator(".dashboard-toolbar .viewer-header");
      await expect(bar.locator(".expand")).toBeVisible();
      const header = (await bar.boundingBox())!;
      const still = (await card.locator(".preview > img").boundingBox())!;
      if (bottom) expect(still.y + still.height).toBeCloseTo(header.y, 0);
      else expect(still.y).toBeCloseTo(header.y + header.height, 0);
      expect(still.width).toBeCloseTo(still.height, 0);
      await bar.getByRole("tab", { name: "Last recording" }).click();
      await expect(bar.locator(".snapshot-camera")).toHaveCount(0);
      await bar.locator(".expand").click();
      await expect(card.getByRole("dialog").locator(".viewer-header .close")).toBeVisible();
      await expect(card.getByRole("dialog").locator(".viewer-header + .body")).toBeVisible();
      await expect(card.locator("video, ring-view-native-camera-adapter, ring-view-dialog")).toHaveCount(0);
      await card.getByRole("dialog").locator(".close").click();
      await expect(bar.locator(".expand")).toBeFocused();
    });
  });
}

for (const layout of ["overlay", "toolbar", "bottom", "expanded"]) {
  test("keeps the same visible switcher inside desktop and phone targets in " + layout, async ({ page }) => {
    const inline = layout !== "expanded";
    await page.goto("/demo/?name=1&autoplay=0&mode=last_recording&layout=" + layout
      + (inline ? "&dashboard=interactive&dashboard_start=on_demand" : ""));
    if (inline) await page.locator("#card-root").evaluate(el => { el.style.width = "374px"; });
    else await page.locator("ring-view .preview").click();
    const tabs = page.locator("ring-view-dialog .mode-switch");
    await expect(tabs).toBeVisible();
    for (const width of [1280, 390]) {
      await page.setViewportSize({ width, height: 844 });
      const target = width === 390 ? 48 : 44;
      for (const mode of ["recording", "live"]) {
        const tab = tabs.locator(".mode-button." + mode);
        if (await tab.getAttribute("aria-selected") !== "true") await tab.click();
        await expect(tab).toHaveAttribute("aria-selected", "true");
        const geometry = await tabs.evaluate(el => {
          const box = el.getBoundingClientRect();
          const pill = getComputedStyle(el, "::before");
          const start = box.left + parseFloat(pill.left);
          const top = box.top + parseFloat(pill.top);
          return {
            pill: [parseFloat(pill.width), parseFloat(pill.height)],
            tabs: Array.from(el.querySelectorAll("button"), button => {
              const rect = button.getBoundingClientRect();
              const face = getComputedStyle(button, "::before");
              const icon = button.querySelector(".mode-icon")!.getBoundingClientRect();
              const x = rect.left + parseFloat(face.left);
              const y = rect.top + parseFloat(face.top);
              return {
                target: [rect.width, rect.height],
                circle: [rect.right - parseFloat(face.right) - x, rect.bottom - parseFloat(face.bottom) - y],
                offset: [x - start, y - top],
                iconCenter: [icon.x + icon.width / 2 - x, icon.y + icon.height / 2 - y],
                iconSize: [icon.width, icon.height],
              };
            }),
          };
        });
        expect(geometry.pill).toEqual([84, 42]);
        expect(geometry.tabs).toEqual([20, 17].map((size, index) => ({
          target: [target, target], circle: [36, 36], offset: [3 + 42 * index, 3],
          iconCenter: [18, 18], iconSize: [size, size],
        })));
        await expect(tab).toHaveCSS("outline-style", "none");
        await expect.poll(() => tab.evaluate(el => {
          const face = getComputedStyle(el, "::before");
          return face.backgroundColor !== "rgba(0, 0, 0, 0)"
            && !face.boxShadow.includes("inset") && !face.boxShadow.includes("3px")
            && face.outlineStyle === "none";
        })).toBe(true);
      }
    }
  });

  test("distinguishes keyboard focus from selection in " + layout, async ({ page }) => {
    const inline = layout !== "expanded";
    await page.goto("/demo/?theme=dark&name=1&autoplay=0&mode=last_recording&layout=" + layout
      + (inline ? "&dashboard=interactive&dashboard_start=on_demand" : ""));
    if (!inline) await page.locator("ring-view .preview").click();
    await page.evaluate(() => document.documentElement.style.setProperty("--primary-color", "#7042bb"));
    const tabs = page.locator("ring-view-dialog .mode-switch");
    const recording = tabs.getByRole("tab", { name: "Last recording" });
    const live = tabs.getByRole("tab", { name: "Live" });
    const shadow = () => live.evaluate(el => getComputedStyle(el, "::before").boxShadow);
    const focusColor = layout === "overlay" ? "rgba(255, 255, 255, 0.92)" : "rgb(112, 66, 187)";
    await recording.press("ArrowRight");
    await expect(live).toHaveAttribute("aria-selected", "true");
    await expect(live).toBeFocused();
    await expect.poll(shadow).toContain(focusColor);
    await page.keyboard.press("Tab");
    await expect(live).not.toBeFocused();
    await expect(live).toHaveAttribute("aria-selected", "true");
    await expect.poll(shadow).not.toContain(focusColor);
    await expect.poll(shadow).not.toContain("inset");
  });
}

// Synthetic 32 × 24 red clip. Use actual browser canvas/CORS enforcement.
const clip = Buffer.from(
  "GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQJChYECGFOAZwEAAAAAAAJoEU2bdLpNu4tTq4QVSalmU6yBoU27"
  + "i1OrhBZUrmtTrIHYTbuMU6uEElTDZ1OsggElTbuMU6uEHFO7a1OsggJS7AEAAAAAAABZAAAAAAAAAAAAAAAAAAAAAAAA"
  + "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"
  + "AAAVSalmsirXsYMPQkBNgI1MYXZmNjIuMTIuMTAwV0GNTGF2ZjYyLjEyLjEwMESJiECncAAAAAAAFlSua8iuAQAAAAAA"
  + "AD/XgQFzxYhcyin6MS4ARJyBACK1nIN1bmSIgQCGhVZfVlA4g4EBI+ODhDuaygDgkLCBILqBGJqBAlWwhFW5gQESVMNn"
  + "/HNzoGPAgGfImkWjh0VOQ09ERVJEh41MYXZmNjIuMTIuMTAwc3PWY8CLY8WIXMop+jEuAERnyKFFo4dFTkNPREVSRIeU"
  + "TGF2YzYyLjI4LjEwMCBsaWJ2cHhnyKFFo4hEVVJBVElPTkSHkzAwOjAwOjAzLjAwMDAwMDAwMAAfQ7Z1QKbngQCjvoEA"
  + "AIAQAwCdASogABgAAEcIhYWImYSIAgICdaoD+AP6AghZLpBw/v1u8//kb+PnRv/I4//8Sp7jieP//EaAo7CBA+gA8QEA"
  + "BRCsABgMUU+Q25RwQ3sA/u1N3/GmPPwPQDvf/1v5L+38l/cB/MPWoACjr4EH0ADRAQAFEKwAGAAqV/QMALXMAP7tTd/x"
  + "pjz8D0A73/9b+S/t/Jf3AfzD1qAAHFO7a5G7j7OBALeK94EB8YIBpvCBAw==", "base64");
for (const scenario of ["denied", "allowed", "blank first frame"] as const) {
  test("recording toolbar with cross-origin frame export " + scenario, async ({ page }) => {
    const allow = scenario !== "denied";
    if (scenario === "blank first frame") {
      // Simulate a decoder that reports dimensions before it presents any pixels.
      await page.addInitScript(() => {
        const proto = CanvasRenderingContext2D.prototype;
        const draw = proto.drawImage;
        proto.drawImage = function (this: CanvasRenderingContext2D, ...args: Parameters<typeof draw>) {
          if (this.canvas.width === 1 && args[0] instanceof HTMLVideoElement) {
            proto.drawImage = draw;
            document.documentElement.setAttribute("data-blank-frame", "true");
            return;
          }
          Reflect.apply(draw, this, args);
        } as typeof draw;
      });
    }
    const url = "https://media.example.test/clip.webm";
    const requests: string[] = [];
    await page.route(url, route => {
      requests.push(route.request().headers().origin || "ordinary");
      return route.fulfill({ contentType: "video/webm", body: clip,
        headers: { "Access-Control-Allow-Origin": allow ? "*" : "https://denied.example.test" } });
    });
    await page.goto("/demo/?snapshot_button=1");
    await page.locator("ring-view").evaluate((el, video_url) => {
      const card = el as HTMLElementTagNameMap["ring-view"];
      const hass = card.hass!;
      const recording = hass.states["camera.latest_recording"]!;
      recording.attributes.video_url = video_url;
      card.hass = { ...hass, user: { is_admin: true } };
      card.setConfig({ entity: recording.entity_id, recording_entity: recording.entity_id, live_entity: false,
        dashboard_controls: true, dashboard_control_layout: "bottom", dashboard_autoplay: true,
        show_snapshot_button: true, dashboard_recording_muted: true });
    }, url);
    const view = page.locator("ring-view-dialog[inline]");
    const video = view.locator("video.video-fallback");
    await expect(video).toHaveJSProperty("videoWidth", 32);
    await expect.poll(() => video.evaluate(el => (el as HTMLVideoElement).readyState)).toBeGreaterThanOrEqual(2);
    await video.evaluate(el => (el as HTMLVideoElement).pause());
    expect(requests.some(r => r.startsWith("http"))).toBe(true);
    const button = view.locator(".snapshot-camera");
    if (allow) {
      await button.click();
      if (scenario === "blank first frame") {
        await expect(page.locator("html")).toHaveAttribute("data-blank-frame", "true");
      }
      const pixel = await view.locator(".snapshot-preview canvas").evaluate(el =>
        [...(el as HTMLCanvasElement).getContext("2d")!.getImageData(1, 1, 1, 1).data]);
      expect(pixel[0]).toBeGreaterThan(220);
      expect(pixel[1]).toBeLessThan(30);
      await page.keyboard.press("Escape");
    } else {
      await expect(video).not.toHaveAttribute("crossorigin", "anonymous");
      await expect(button).toHaveCount(0);
      expect(requests).toContain("ordinary");
    }
    await expect(video).toHaveJSProperty("paused", true);
  });
}

test("browse HA events, play a clip, and restore the camera", async ({ page }) => {
  await page.route("**/history.webm", route => route.fulfill({ contentType: "video/webm", body: clip }));
  await page.goto("/demo/?mode=live&delay=0&live_platform=unifiprotect&snapshot_button=1&name=1&lang=de");
  await page.locator("ring-view").evaluate(el => {
    const hass = (el as HTMLElementTagNameMap["ring-view"]).hass!;
    const original = hass.callWS.bind(hass);
    const root = "media-source://unifiprotect";
    hass.callWS = async message => {
      if (message.type === "media_source/browse_media") {
        if (message.media_content_id !== root) await new Promise<void>(resolve =>
          el.addEventListener("load-folder", () => resolve(), { once: true }));
        return { children: message.media_content_id === root
          ? [{ media_content_id: root + "/gate", title: "Gate", can_expand: true }]
          : Array.from({ length: 28 }, (_, i) => ({
            title: "Clip " + i, can_play: true, media_class: "video", media_content_id: root + "/event/" + i,
          })) } as never;
      }
      if (message.type === "media_source/resolve_media") {
        el.setAttribute("data-clip", String(message.media_content_id));
        if (el.hasAttribute("deny-clip")) throw new Error("Cannot start stream");
        return { url: "/history.webm", mime_type: "video/webm" } as never;
      }
      return original(message) as never;
    };
  });
  await page.locator(".preview").click();
  const viewer = page.locator("ring-view-dialog:not([inline])");
  await expect(viewer.locator("ha-camera-stream")).toHaveCount(1);
  await viewer.locator(".history").click();
  await expect(viewer.locator("ha-camera-stream, .door-action, .talk-action")).toHaveCount(0);
  const library = viewer.locator("ring-view-history");
  await expect(library.locator(".item")).toBeVisible();
  const surface = viewer.locator(".history-dialog");
  const bounds = await surface.boundingBox();
  await library.locator(".item").click();
  await expect(library.locator("[aria-busy=true]")).toBeVisible();
  expect(await surface.boundingBox()).toEqual(bounds);
  await page.locator("ring-view").evaluate(el => el.dispatchEvent(new Event("load-folder")));
  await expect(library.locator(".item")).toHaveCount(24);
  expect(await surface.boundingBox()).toEqual(bounds);
  await library.locator("input").fill("no matches");
  await expect(library.locator(".item")).toHaveCount(0);
  expect(await surface.boundingBox()).toEqual(bounds);
  await library.locator("input").fill("");
  await library.locator(".show-more").getByRole("button", { name: "Mehr anzeigen" }).click();
  await expect(library.locator(".item")).toHaveCount(28);
  await expect(library.locator(".item").nth(24)).toBeFocused();
  await library.locator("input").fill("clip 26");
  await page.locator("ring-view").evaluate(el => el.setAttribute("deny-clip", ""));
  await library.locator(".item").click();
  const failure = library.locator(".playback-error");
  await expect(failure.getByRole("alert")).toHaveText("Aufnahme nicht verfügbar");
  await expect(failure.locator(".state-title")).toHaveCSS("min-height", "28px");
  expect(await failure.locator(".state-title").evaluate(el => getComputedStyle(el, "::before").backgroundColor))
    .toBe("rgb(255, 98, 89)");
  await expect(library.locator(".clip-status, ha-spinner")).toHaveCount(0);
  const playerBounds = await surface.boundingBox();
  await expect(library.locator(".mode-switch, .viewer-actions, .options")).toHaveCount(0);
  await page.locator("ring-view").evaluate(el => el.removeAttribute("deny-clip"));
  const retry = failure.getByRole("button", { name: "Erneut versuchen" });
  await expect(retry.locator("svg")).toBeVisible();
  await retry.press("Enter");
  await expect(failure).toHaveCount(0);
  expect(await surface.boundingBox()).toEqual(playerBounds);
  const video = viewer.locator("video.video-fallback");
  await expect(video).toHaveJSProperty("videoWidth", 32);
  await expect(video).toBeVisible();
  await expect(viewer.getByRole("dialog")).toHaveCount(1);
  await expect(library.locator("[slot=title]")).toHaveText("Clip 26");
  // A translated frame can still pass toBeVisible() while the dialog clips half the video.
  const initialViewport = page.viewportSize()!;
  for (const [width, height] of [[390, 844], [600, 514], [601, 514], [844, 390], [320, 568]] as const) {
    await page.setViewportSize({ width, height });
    const header = (await library.locator("ha-dialog-header").boundingBox())!;
    const dialog = (await surface.boundingBox())!;
    const frame = (await video.boundingBox())!;
    expect(frame.y).toBeCloseTo(header.y + header.height, 0);
    expect(Math.abs(frame.y + frame.height - dialog.y - dialog.height)).toBeLessThan(2);
    expect(frame.height).toBeGreaterThan(0);
    await expect(video).toHaveCSS("object-fit", "contain");
  }
  await page.setViewportSize(initialViewport);
  await expect(library.locator(".exit")).toBeVisible();
  await expect(viewer.locator(".viewer-header, .mode-switch, .history, .pip-action, .snapshot-camera, .visitor-controls")).toHaveCount(0);
  await expect(page.locator("ring-view")).toHaveAttribute("data-clip", "media-source://unifiprotect/event/26");
  await library.locator(".back").press("Escape");
  await expect(library.locator("input")).toHaveValue("clip 26");
  await expect(library.locator(".item")).toHaveCount(1);
  await expect(video).toHaveCount(0);
  // An HA dialog normally consumes Escape before it bubbles out of the viewer.
  await library.locator(".back").evaluate(button =>
    button.addEventListener("keydown", event => event.stopPropagation(), { once: true }));
  await library.locator(".back").press("Escape");
  await expect(library.locator(".item")).toContainText("Gate");
  await library.locator(".back").click();
  await expect(viewer.locator("ha-camera-stream")).toHaveCount(1);
  await expect(library).toHaveCount(0);
});

for (const layout of ["overlay", "toolbar", "bottom", "still"]) {
  test("opens recording history directly from " + layout, async ({ page }) => {
    const still = layout === "still";
    await page.goto("/demo/?mode=live&live_platform=reolink&snapshot_button=1&name=1&doorbell=1"
      + (still ? "&single=still" : "&dashboard=interactive&layout=" + layout));
    await page.locator("ring-view").evaluate(el => {
      const hass = (el as HTMLElementTagNameMap["ring-view"]).hass!;
      const original = hass.callWS.bind(hass);
      const id = hass.states["camera.live_view"] ? "camera.live_view" : "camera.device_snapshot";
      hass.entities![id]!.device_id = "gate";
      hass.callWS = async message => {
        if (message.type !== "media_source/browse_media") return original(message) as never;
        const root = "media-source://reolink";
        return { children: message.media_content_id === root ? [{
          media_content_id: root + "/CAM|recorder|0", title: "Gate", can_expand: true,
          thumbnail: "/api/camera_proxy/" + id + "?authSig=demo",
        }] : [{ media_content_id: root + "/day", title: "Today", can_expand: true }] } as never;
      };
    });
    if (layout === "toolbar" || layout === "bottom") await resizeCard(page, 560);
    const shortcut = page.locator("ring-view .history");
    await expect(shortcut).toBeVisible();
    if (layout === "overlay" || still) {
      const controls = page.locator("ring-view .icon-button.camera-control");
      await expect(shortcut).toHaveClass(/camera-control/);
      const faces = await controls.evaluateAll(buttons => buttons.map(button => {
        const face = getComputedStyle(button, "::before");
        return [face.borderTopWidth, face.backgroundColor];
      }));
      for (const face of faces) expect(face).toEqual(["0px", "rgba(0, 0, 0, 0.45)"]);
      if (test.info().project.name === "desktop") {
        await page.keyboard.press("Tab");
        await shortcut.focus();
        await expect(shortcut).toBeFocused();
        expect(await shortcut.evaluate(el => getComputedStyle(el, "::before").outlineStyle)).toBe("solid");
      }
    }
    if (!still) {
      await page.evaluate(() => window.demoSetEntityState("binary_sensor.front_door_ding", "on"));
      const bar = page.locator("ring-view-dialog[inline] header");
      await expect(bar.locator(".ring-indicator")).toBeVisible();
      for (const width of [280, 320, 340, 390, 540]) {
        await resizeCard(page, width);
        const box = (await bar.locator(".history, .overflow").boundingBox())!;
        const card = (await page.locator("ring-view").boundingBox())!;
        expect(box.x).toBeGreaterThanOrEqual(card.x - 1);
        expect(box.x + box.width).toBeLessThanOrEqual(card.x + card.width + 1);
        const overlaps = await bar.locator("button:not(.history):not(.overflow), .ring-indicator").evaluateAll((buttons, b) =>
          buttons.filter(button => {
            const r = button.getBoundingClientRect();
            return r.width && r.height && r.left < b.x + b.width - 1 && r.right > b.x + 1
              && r.top < b.y + b.height - 1 && r.bottom > b.y + 1;
          }).map(b => b.className), box);
        expect(overlaps, "collision at " + width).toEqual([]);
      }
    }
    await shortcut.click();
    const library = page.locator("ring-view-history");
    await expect(library.locator(".item .name")).toHaveText("Today");
    await expect(page.locator("ha-camera-stream")).toHaveCount(0);
    await expect(library.locator("[slot=title]")).toHaveText("Recordings");
    await library.locator(".options").click();
    await library.getByText("All cameras", { exact: true }).click();
    await expect(library.locator(".item .name")).toHaveText("Gate");
    await library.locator(".back").click();
    await expect(library.locator(".item .name")).toHaveText("Today");
    if (test.info().project.name === "desktop") {
      const dialog = (await page.locator(".history-dialog").boundingBox())!;
      expect(dialog.width).toBeCloseTo(580, 0);
      expect(dialog.height).toBeCloseTo(Math.min(page.viewportSize()!.height * 0.72, 560) + 2, 0);
    }
    await library.locator(".back").click();
    await expect(page.locator("ring-view-dialog:not([inline]) .dialog")).toHaveCount(0);
    await expect(library).toHaveCount(0);
    await expect(shortcut).toBeVisible();
  });
}

test("editor history icon is inert and uses the same tooltip", async ({ page }) => {
  await page.goto("/demo/?editor=1&dashboard=interactive&layout=toolbar&live_platform=frigate");
  await resizeCard(page, 560);
  const history = page.locator("ring-view-preview-controls .history");
  await expect(history).toHaveAttribute("title", "Recording history");
  await expect(page.locator("ring-view-preview-controls button.history")).toHaveCount(0);
  await expect(page.locator("ring-view-history")).toHaveCount(0);
});

for (const hideHistory of [true, false]) {
  test("discovers and plays a Reolink clip on dashboard and fullscreen, history hidden: " + hideHistory, async ({ page }) => {
    await page.route("**/latest.webm", route => route.fulfill({ contentType: "video/webm", body: clip }));
    await page.goto("/demo/?mode=live&live_platform=reolink&delay=0");
    const card = page.locator("ring-view");
    await card.evaluate((el, hidden) => {
      const view = el as HTMLElementTagNameMap["ring-view"];
      const hass = view.hass!, id = "camera.live_view";
      hass.entities![id]!.device_id = "gate";
      hass.entities![id]!.translation_key = "sub";
      hass.config = { ...hass.config, time_zone: "Europe/Berlin" };
      const original = hass.callWS.bind(hass);
      hass.callWS = async message => {
        const root = "media-source://reolink";
        const channel = root + "/CAM|a|1", day = root + "/DAY|a|1|main|2026|12|17";
        if (message.type === "media_source/browse_media") {
          const parent = message.media_content_id;
          return { children: parent === root ? [{ media_content_id: channel, can_expand: true,
            thumbnail: "/api/camera_proxy/" + id }] : parent === channel ? [{ media_content_id: day, can_expand: true }]
            : parent === day ? [{ media_content_id: root + "/FILE|a|1|main|x|20261217120000|20261217120100",
              can_play: true, media_class: "video" }] : [] } as never;
        }
        if (message.type === "media_source/resolve_media") {
          el.setAttribute("data-resolved", "true");
          return { url: "/latest.webm", mime_type: "video/webm" } as never;
        }
        return original(message) as never;
      };
      view.setConfig({ entity: id, dashboard_controls: true, dashboard_control_layout: "toolbar", history_source: hidden ? false : undefined, show_snapshot_button: true,
        dashboard_recording_muted: true, recording_muted: true, fullscreen_autoplay_recording: true });
    }, hideHistory);
    await resizeCard(page, 560);
    const inline = card.locator("ring-view-dialog[inline]");
    await expect(inline.locator(".mode-button.recording")).toBeVisible();
    await expect(inline.locator(".history")).toHaveCount(hideHistory ? 0 : 1);
    await expect(card).not.toHaveAttribute("data-resolved", "true");
    await inline.locator(".mode-button.recording").click();
    const video = inline.locator("video.video-fallback");
    await expect(video).toHaveJSProperty("videoWidth", 32);
    await expect(video).toHaveJSProperty("controls", true);
    const age = inline.locator("ring-view-activity-time");
    await expect(age).toHaveJSProperty("recordingTime", Date.parse("2026-12-17T11:00:00Z"));
    await expect(age.locator("span.recording")).toHaveAttribute("aria-label", /Recorded/);
    expect(await age.locator("span.recording").evaluate(el => getComputedStyle(el, "::before").content)).toBe("none");
    await expect(inline.locator(".snapshot-camera")).toBeVisible();
    if (!hideHistory && test.info().project.name === "desktop") {
      await resizeCard(page, 376);
      await inline.getByRole("button", { name: "More actions" }).click();
      const menu = inline.getByRole("menu");
      await expect(menu.getByRole("menuitem", { name: /picture-in-picture/i })).toHaveCount(0);
      await expect(menu.getByRole("menuitem", { name: "Download snapshot" })).toBeEnabled();
      await expect(menu.locator(".snapshot-action")).toHaveText("Save snapshot to Home Assistant");
      await expect(menu.getByRole("menuitem", { name: "Recording history" })).toBeVisible();
      await page.keyboard.press("Escape");
    }
    await inline.locator(".expand").click();
    const expanded = page.locator("ring-view-dialog:not([inline])");
    await expect(expanded.locator("video.video-fallback")).toHaveJSProperty("videoWidth", 32);
    await expect(expanded.locator(".history")).toHaveCount(hideHistory ? 0 : 1);
    await expect(expanded.locator("ring-view-activity-time")).toHaveJSProperty("recordingTime", Date.parse("2026-12-17T11:00:00Z"));
    expect(await expanded.locator("span.recording").evaluate(el => getComputedStyle(el, "::before").content)).toBe("none");
    await expanded.locator(".mode-button.live").click();
    await expect(expanded.locator("ring-view-activity-time")).toHaveCount(0);
    await expect(expanded.locator("video.video-fallback")).toHaveCount(0);
    await expect(expanded.locator("ring-view-native-camera-adapter")).toHaveCount(1);
  });
}

test("keeps the switch centered, wrapping only secondary actions on a narrow overlay", async ({ page }) => {
  await page.goto("/demo/?dashboard=interactive&layout=overlay&live_platform=reolink&mode=live&snapshot_button=1&name=1&camera_name=Carport%20Fluent");
  const bar = page.locator("ring-view-dialog[inline] .header");
  await expect(bar.locator(".history")).toBeVisible();
  for (const width of [280, 320, 360, 375, 390, 430, 480, 520, 600]) {
    await resizeCard(page, width);
    const layout = await bar.evaluate(el => {
      const pos = (s: string) => {
        const rect = el.querySelector(s)?.getBoundingClientRect();
        return rect ? { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 } : undefined;
      };
      const box = el.getBoundingClientRect();
      const title = el.querySelector("h2")!;
      return { w: box.width, center: box.x + box.width / 2, modes: pos(".mode-switch")!,
        expand: pos(".expand")!, history: pos(".history")!, snapshot: pos(".snapshot-camera")!,
        pip: pos(".pip-action"), titleWidth: title.clientWidth, fullWidth: title.scrollWidth };
    });
    expect(layout.modes.x).toBeCloseTo(layout.center, 0);
    expect(layout.history.y).toBeCloseTo(layout.expand.y, 0);
    if (layout.w >= 375) expect(layout.titleWidth).toBeGreaterThanOrEqual(layout.fullWidth);
    if (layout.w < 430) {
      expect(layout.snapshot.x).toBeCloseTo(layout.pip ? layout.history.x : layout.expand.x, 0);
      expect(layout.snapshot.y).toBeGreaterThan(layout.history.y + 40);
    } else {
      expect(layout.snapshot.y).toBeCloseTo(layout.expand.y, 0);
    }
    if (layout.pip) {
      if (layout.w < 520) {
        expect(layout.pip.x).toBeCloseTo(layout.expand.x, 0);
        expect(layout.pip.y).toBeGreaterThan(layout.expand.y + 40);
      } else expect(layout.pip.y).toBeCloseTo(layout.expand.y, 0);
    }
  }
});

test("retries a failed HLS archive once at the matching resolution, then offers a separate Retry", async ({ page }) => {
  await page.goto("/demo/?mode=live&live_platform=reolink&delay=0");
  const card = page.locator("ring-view");
  await card.evaluate(el => {
    const view = el as HTMLElementTagNameMap["ring-view"];
    const hass = view.hass!, id = "camera.live_view";
    hass.entities![id]!.device_id = "gate";
    hass.entities![id]!.translation_key = "sub";
    const original = hass.callWS.bind(hass);
    const root = "media-source://reolink", channel = root + "/CAM|a|1";
    const res = (quality: string) => root + "/RES|a|1|" + quality;
    const day = (quality: string) => root + "/DAY|a|1|" + quality + "|2026|12|17";
    const folder = (media_content_id: string, title: string) => ({ media_content_id, title, can_expand: true });
    const attempts: string[] = [];
    hass.callWS = async message => {
      const parent = String(message.media_content_id);
      const quality = parent.includes("|sub") ? "sub" : "main";
      if (message.type === "media_source/browse_media") {
        return { children: parent === root ? [{ ...folder(channel, "Gate"), thumbnail: "/api/camera_proxy/" + id }]
          : parent === channel ? [folder(res("main"), "High resolution"), folder(res("sub"), "Low resolution")]
          : parent === res(quality) ? [folder(day(quality), "Today " + quality)]
          : parent === day(quality) ? [{ media_content_id: root + "/FILE|a|1|" + quality + "|file|20261217120000|20261217120100",
            title: "Video", can_play: true, media_class: "video" }] : [] } as never;
      }
      if (message.type === "media_source/resolve_media") {
        attempts.push(quality);
        el.setAttribute("data-attempts", attempts.join(","));
        return { url: "/event.m3u8", mime_type: "application/vnd.apple.mpegurl" } as never;
      }
      return original(message) as never;
    };
    hass.callService = async (domain, service, data, target) => {
      if (domain === "reolink" && service === "snapshot_past") {
        el.setAttribute("data-saved", JSON.stringify({ data, target }));
      }
      return {} as never;
    };
    customElements.define("ha-hls-player", class extends HTMLElement {
      get videoElement() { return this.shadowRoot!.querySelector("video")!; }
      connectedCallback() {
        const root = this.attachShadow({ mode: "open" });
        root.append(document.createElement("video"));
        Object.defineProperties(this.videoElement, {
          readyState: { value: 3 }, currentTime: { value: 13.2 }, seeking: { value: false },
        });
        queueMicrotask(() => {
          const report = () => this.dispatchEvent(new CustomEvent("streams", { detail: { hasVideo: false, hasAudio: false } }));
          report(); // A playlist without codecs is not an error.
          setTimeout(() => {
            if (attempts.length >= 3) { this.dispatchEvent(new Event("load")); return; }
            root.append(document.createElement("ha-alert"));
            report();
          }, 120);
        });
      }
    });
    view.setConfig({ entity: id, dashboard_controls: true, dashboard_recording_muted: true, show_snapshot_button: true });
  });
  const inline = card.locator("ring-view-dialog[inline]");
  await inline.locator(".mode-button.recording").click();
  await expect(inline.locator("ha-hls-player")).toBeHidden();
  await expect(inline.locator(".error-state .state-title")).toHaveText("Recording unavailable");
  await expect(card).toHaveAttribute("data-attempts", "sub,main");
  await expect(inline.locator("ha-hls-player,ha-alert,.pip-action")).toHaveCount(0);
  await inline.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(inline.locator("ha-hls-player[controls]")).toBeVisible();
  await expect(card).toHaveAttribute("data-attempts", "sub,main,sub");
  await inline.locator(".history").click();
  const library = page.locator("ring-view-history");
  await expect(library.locator(".item")).toHaveAttribute("title", "Today sub");
  await library.locator(".options").click();
  await expect(library.getByText("Low resolution", { exact: true })).toBeVisible();
  await expect(library.locator("[aria-current=true]")).toHaveText("Low resolution");
  await library.getByText("High resolution", { exact: true }).click();
  await expect(library.locator(".item")).toHaveAttribute("title", "Today main");
  await library.locator(".item").click();
  await expect(library.locator(".item .name")).toHaveText("12:00:00");
  await expect(library.locator(".item .meta")).toHaveText("01:00");
  await library.locator(".item").click();
  const expanded = page.locator("ring-view-dialog:not([inline])");
  await expect(expanded.locator("ha-hls-player[controls]")).toBeVisible();
  await expect(expanded.getByRole("tab")).toHaveCount(0);
  await expect(library.locator("[slot=title]")).toContainText("12:00:00");
  await expect(card).toHaveAttribute("data-attempts", /,main$/);
  await library.locator(".options").click();
  await library.getByText("Save snapshot to Home Assistant", { exact: true }).click();
  await expect(card).toHaveAttribute("data-saved", /2026-12-17T12:00:13/);
  await expect(card).toHaveAttribute("data-saved", /camera.live_view/);
  await library.locator(".back").click();
  await expect(library.locator(".item .name")).toHaveText("12:00:00");
  await library.locator(".back").click();
  await expect(library.locator(".item")).toHaveAttribute("title", "Today main");
  await library.locator(".back").click();
  await expect(library).toHaveCount(0);
  await expect(inline.locator(".history")).toBeVisible();
});

test("keeps the snapshot menu inside the overlay and clear of wrapped actions during resize", async ({ page }) => {
  await page.goto("/demo/?dashboard=interactive&layout=overlay&live_platform=reolink&mode=live&snapshot_button=1&name=1&doorbell=1");
  const inline = page.locator("ring-view-dialog[inline]");
  const menu = inline.getByRole("menu");
  const trigger = inline.locator(".snapshot-camera");
  const resize = (width: number, height: number) => page.locator("#card-root").evaluate((root, size) => {
    root.style.width = size.width + "px";
    root.style.height = size.height + "px";
  }, { width, height });
  await resize(376, 282);
  await trigger.click();
  await expect(menu).toBeVisible();
  for (const [width, height] of [[376,282], [376,160], [320,180], [520,300], [460,225], [430,225], [280,145], [376,282]] as const) {
    await resize(width, height);
    await expect.poll(() => menu.evaluate(el => {
      const m = el.getBoundingClientRect();
      const body = el.parentElement!;
      const b = body.getBoundingClientRect();
      const snapshot = body.querySelector(".snapshot-camera")!.getBoundingClientRect();
      const pip = body.querySelector(".pip-action")?.getBoundingClientRect();
      const clear = (a: DOMRect) => m.top >= a.bottom || m.right <= a.left;
      const inside = m.width > 0 && m.height > 0 && m.left >= b.left && m.right <= b.right
        && m.top >= b.top && m.bottom <= b.bottom;
      const fitsBelow = snapshot.bottom + 8 + el.scrollHeight <= b.bottom && m.width + 6 <= snapshot.right - b.left;
      const aligned = Math.abs(m.right - snapshot.right) < 1;
      return inside && clear(snapshot) && (!pip || clear(pip)) && (!fitsBelow || aligned)
        ? "ok" : JSON.stringify({ b, m, snapshot, pip, fitsBelow, aligned, inside });
    }), { message: "Overlay dimensions " + width + "x" + height }).toBe("ok");
  }
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(trigger).toBeFocused();
});

for (const previews of ["unavailable", "mixed"]) {
  test("aligns recording columns with " + previews + " thumbnails", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto("/demo/?mode=live&live_platform=reolink&dashboard=interactive&layout=overlay");
    await page.locator("ring-view").evaluate((el, mixed) => {
      const hass = (el as HTMLElementTagNameMap["ring-view"]).hass!;
      const original = hass.callWS.bind(hass);
      const root = "media-source://reolink";
      const day = root + "/DAY|a|1|sub|2026|12|17";
      hass.callWS = async msg => {
        if (msg.type !== "media_source/browse_media") return original(msg) as never;
        if (msg.media_content_id === root) return { children: [
          { media_content_id: day, can_expand: true, title: "Day" },
        ] } as never;
        return { children: Array.from({ length: 28 }, (_, i) => {
          const mm = String(57 - i).padStart(2, "0");
          return {
            media_content_id: root + "/FILE|a|1|sub|x|2026121700" + mm + "28|20261217010000",
            can_play: true, media_class: "video", title: mm, thumbnail: "/api/thumbnail/" + i,
          };
        }) } as never;
      };
      hass.fetchWithAuth = async path => {
        if (path.endsWith("/1") && mixed) return fetch("/demo/camera-preview.webp");
        if (path.endsWith("/2")) return new Response("broken", { headers: { "Content-Type": "image/jpeg" } });
        return new Response(null, { status: 400 });
      };
    }, previews === "mixed");
    await page.locator("ring-view .history").click();
    const library = page.locator("ring-view-history");
    await expect(library.locator(".item")).toHaveCount(1);
    await expect(library.locator(".columns")).toHaveCount(0);
    await library.locator(".item").click();
    await expect(library.locator(".columns .name")).toHaveText("Start time");
    await expect(library.locator(".columns [slot=end]")).toHaveText("Duration");
    await expect(library.locator(".item")).toHaveCount(24);
    const loaded = library.locator("ring-view-history-thumbnail[loaded]");
    if (previews === "mixed") {
      await expect(loaded).toHaveCount(1);
      await expect(loaded.locator("img")).toBeVisible();
      const bounds = (await loaded.boundingBox())!;
      expect(bounds.width).toBe(56);
      expect(bounds.height).toBeCloseTo(31.5, 0);
      await expect(library.locator(".item").nth(1).locator("svg")).toBeHidden();
    } else {
      await expect(loaded).toHaveCount(0);
    }
    const rows = library.locator(".rows");
    const geometry = await rows.evaluate(el => {
      const edges = el.getBoundingClientRect();
      return Array.from(el.querySelectorAll(".columns, .item"), row => {
        const rect = (selector: string) => row.querySelector(selector)!.getBoundingClientRect();
        return [rect(".graphic").left - edges.left, rect(".name").left - edges.left,
          edges.right - rect("[slot=end]").right, rect(".name").right <= rect("[slot=end]").left];
      });
    });
    for (const row of geometry) expect(row).toEqual([16, previews === "mixed" ? 88 : 56, 16, true]);
    const first = library.locator(".item").first();
    await expect(first).toHaveAccessibleName("Start time 00:57:28, Duration 02:32");
    await expect(first.locator("svg")).toBeVisible();
    const columns = library.locator(".columns");
    const header = await columns.boundingBox();
    const scroll = library.locator(".library");
    await scroll.evaluate(el => { el.scrollTop = el.scrollHeight; });
    await expect(first).not.toBeInViewport();
    await expect(columns).toBeInViewport({ ratio: 1 });
    expect(await columns.boundingBox()).toEqual(header);
    const more = library.locator(".show-more").getByRole("button", { name: "Show more" });
    await more.focus();
    await expect(more).toBeFocused();
    const action = (await more.boundingBox())!;
    const area = await scroll.evaluate(el => {
      const rect = el.getBoundingClientRect();
      return { x: rect.x + el.clientLeft, y: rect.y + el.clientTop, width: el.clientWidth, height: el.clientHeight };
    });
    const last = (await library.locator(".item").last().boundingBox())!;
    expect(action.x + action.width / 2).toBeCloseTo(area.x + area.width / 2, 0);
    expect(action.y - last.y - last.height).toBeGreaterThanOrEqual(8);
    expect(area.y + area.height - action.y - action.height).toBeGreaterThanOrEqual(8);
    await more.press("Enter");
    await expect(library.locator(".item")).toHaveCount(28);
    await expect(library.locator(".item").nth(24)).toBeFocused();
    await expect(library.locator(".show-more")).toHaveCount(0);
    expect(await columns.boundingBox()).toEqual(header);
    await library.locator(".back").click();
    await expect(library.locator(".columns, ring-view-history-thumbnail")).toHaveCount(0);
    await expect(library.locator(".back")).toBeFocused();
  });
}

for (const layout of ["overlay", "toolbar", "bottom"] as const) {
  test(`keeps playback Retry separate from door access on short cards (${layout})`, async ({ page }) => {
    await page.clock.install();
    await page.goto("/demo/?dashboard=interactive&dashboard_start=recording&lang=de&delay=60000&layout=" + layout);
    const card = page.locator("ring-view");
    await card.evaluate((element, position) => {
      const view = element as HTMLElementTagNameMap["ring-view"];
      view.setAttribute("layout", "grid");
      view.style.height = "184px";
      view.setConfig({
        recording_entity: "camera.latest_recording", live_entity: "camera.live_view",
        opening_view: "last_recording", dashboard_autoplay: true, dashboard_controls: true,
        dashboard_control_layout: position, grid_options: { rows: 3 },
        door_entity: "lock.front_door", door_control_visibility: "all_views",
        door_control_location: "dashboard_and_viewer",
      });
    }, layout);
    await resizeCard(page, 320);
    const dialog = card.locator("ring-view-dialog[inline]");
    // Let the configured player mount, then trigger its real 20s timeout
    // before the delayed demo stream reports ready.
    await expect(dialog.locator("ring-view-native-camera-adapter.pending")).toBeAttached();
    await page.clock.fastForward(21_000);
    const error = dialog.locator(".playback-error");
    const retry = error.getByRole("button", { name: "Erneut versuchen" });
    await expect(error.getByRole("alert")).toHaveText("Aufnahme nicht verfügbar");
    await expect(dialog.locator(".toolbar-status, .dashboard-status")).toHaveCount(0);
    await expect(retry.locator("svg")).toHaveCSS("width", "22px");
    await expect(dialog.locator(".door-action")).toBeVisible();
    for (const height of layout === "overlay" ? [184, 140, 320] : [184, 320]) {
      await card.evaluate((el, h) => { (el as HTMLElement).style.height = h + "px"; }, height);
      const frame = (await dialog.locator(".body").boundingBox())!;
      const door = (await dialog.locator(".door-action").boundingBox())!;
      for (const control of [retry, error.getByRole("alert")]) {
        const rect = (await control.boundingBox())!;
        expect(rect.y).toBeGreaterThanOrEqual(frame.y);
        expect(rect.y + rect.height).toBeLessThanOrEqual(frame.y + frame.height + 1);
        expect(rect.x + rect.width <= door.x || rect.y + rect.height <= door.y).toBeTruthy();
      }
      await retry.click({ trial: true });
    }
  });
}
