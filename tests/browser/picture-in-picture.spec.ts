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
    const buttons = [".mode-button.recording", ".mode-button.live", ".snapshot-action", ".pip-action", ".expand, .close"]
      .map(rect).filter((r): r is DOMRect => Boolean(r));
    const visitor = header.parentElement?.querySelector(".visitor-action")?.getBoundingClientRect();
    const title = rect(".header-copy");
    return {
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
  expect(result.gaps.at(-1)).toBeCloseTo(8, 0);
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
      await checkGeometry(page, true);
    }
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
      await checkGeometry(page, snapshot);
    }
    await page.locator(".pip-action").click();
    await expect(page.locator(".pip-action")).toHaveAttribute("aria-pressed","true");
    await page.locator(".pip-action").click();
    await expect(page.locator(".pip-action")).toHaveAttribute("aria-pressed","false");
  });
}

test("real Chromium video enters PiP, scrolls away, then returns to the same player", async ({page, browserName}) => {
  test.skip(browserName !== "chromium");
  await page.goto(base + inline);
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
  await button.click();
  await expect(button).toHaveAttribute("aria-pressed","false");
  expect(await video!.evaluate(v => v.isConnected)).toBe(true);
});
