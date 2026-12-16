import { expect, test } from "@playwright/test";

for (const layout of ["overlay", "toolbar", "bottom", "expanded"]) {
  const inline = layout !== "expanded";
  const overlay = layout === "overlay";
  test(`camera title stays pixel-identical across mode and status changes (${layout})`, async ({ page }) => {
    await page.goto(`/demo/?name=1&activity=1&autoplay=0&delay=60000${inline ? "&dashboard=interactive&layout=" + layout : ""}`);
    if (!inline) await page.locator("ring-view .preview").click();
    const dialog = page.locator(inline ? "ring-view ring-view-dialog[inline]" : "ring-view-dialog[open]");
    await expect(dialog.locator("h2")).toBeVisible();
    // Isolate title pixels from changing camera imagery behind the overlay.
    await dialog.locator("h2").evaluate((element) => { (element as HTMLElement).style.background = "#222"; });
    const age = dialog.locator(overlay ? "ring-view-activity-time[dashboard]" : ".viewer-heading ring-view-activity-time");
    await expect(age).toBeVisible();
    await expect(dialog.locator(".subtitle-slot")).toHaveCount(0);
    const measure = () => dialog.evaluate((element) => {
      const root = element.shadowRoot!;
      const title = root.querySelector("h2")!.getBoundingClientRect();
      const pill = root.querySelector("ring-view-activity-time, .media-badge, .toolbar-status")!.getBoundingClientRect();
      const tabs = root.querySelector(".mode-switch")!.getBoundingClientRect();
      return {
        x: title.x, y: title.y, height: title.height, gap: pill.top - title.bottom,
        left: pill.left, badgeHeight: pill.height, tabsX: tabs.x, tabsY: tabs.y,
      };
    });
    const recording = await measure();
    expect(recording.gap).toBe(0);
    if (overlay) expect(recording.height).toBe(20);
    expect(recording.left).toBe(recording.x);
    expect(recording.badgeHeight).toBe(16);
    const badge = dialog.locator(overlay ? ".media-badge" : ".viewer-heading .toolbar-status");
    const titlePixels = async (target = badge) => {
      // Exclude changing badge content from the isolated title raster check.
      await target.evaluate((element) => { (element as HTMLElement).style.visibility = "hidden"; });
      const pixels = await page.screenshot({ clip: { x: recording.x, y: recording.y, width: 46, height: recording.height }, animations: "disabled" });
      await target.evaluate((element) => { (element as HTMLElement).style.visibility = ""; });
      return pixels;
    };
    const recordingPixels = await titlePixels(age);
    await dialog.getByRole("tab", { name: "Live", exact: true }).click();
    await expect(badge).toHaveText("Connecting…");
    await expect(dialog.locator("ring-view-activity-time, .spinner")).toHaveCount(0);
    const connecting = await measure();
    const connectingPixels = await titlePixels();
    await dialog.evaluate(async (element) => {
      const viewer = element as HTMLElement & { mediaStatus: string; updateComplete: Promise<unknown> };
      viewer.mediaStatus = "ready";
      await viewer.updateComplete;
    });
    await expect(badge).toHaveText("Live");
    const live = await measure();
    const badgeBox = await badge.boundingBox();
    expect(badgeBox!.y).toBeGreaterThanOrEqual(live.y + live.height);
    expect(badgeBox!.height).toBe(overlay ? 28 : 16);
    const livePixels = await titlePixels();
    console.log(JSON.stringify({ inline, recording, connecting, live }));
    if (overlay) {
      const frame = (await dialog.locator(".media-frame").boundingBox())!;
      expect(badgeBox!.x + badgeBox!.width / 2).toBeCloseTo(frame.x + frame.width / 2, 0);
      expect(badgeBox!.y + badgeBox!.height / 2).toBeCloseTo(frame.y + frame.height / 2, 0);
      for (const { x, y, height, tabsX, tabsY } of [connecting, live]) {
        expect({ x, y, height, tabsX, tabsY }).toEqual({
          x: recording.x, y: recording.y, height: recording.height, tabsX: recording.tabsX, tabsY: recording.tabsY,
        });
      }
    } else {
      await expect(dialog.locator(".media-badge, .dashboard-status")).toHaveCount(0);
      expect(connecting).toEqual(recording);
      expect(live).toEqual(recording);
    }
    await expect(badge).toHaveCSS("pointer-events", "none");
    expect(connectingPixels.equals(recordingPixels)).toBe(true);
    expect(livePixels.equals(recordingPixels)).toBe(true);
    if (overlay) {
      await expect(badge).toHaveCount(0);
      await expect(dialog.locator("h2")).toBeVisible();
    }
  });
}
