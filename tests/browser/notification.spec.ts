import { expect, test } from "@playwright/test";

for (const mode of ["live", "last_recording"]) {
  for (const mounted of [false, true]) {
    test(`notification opens ${mode} on ${mounted ? "an existing" : "a new"} dashboard`, async ({ page }) => {
      const base = "/demo/?delay=0&lang=en";
      const link = `${base}&ring-view-camera=camera.live_view&ring-view-mode=${mode}#front`;
      if (mounted) {
        await page.goto(base);
        await expect(page.locator("ring-view")).toBeVisible();
        await page.evaluate((url) => {
          history.pushState(null, "", url);
          window.dispatchEvent(new CustomEvent("location-changed"));
        }, link);
      } else {
        await page.goto(link);
      }
      const viewer = page.locator("ring-view-dialog[open]:not([inline])");
      await expect(viewer).toBeVisible();
      const label = mode === "live" ? "Live" : "Last recording";
      await expect(viewer.getByRole("tab", { name: label, exact: true })).toHaveAttribute("aria-selected", "true");
      const url = new URL(page.url());
      expect(url.searchParams.get("ring-view-mode")).toBe(mode);
      expect(url.searchParams.has("ring-view-camera")).toBe(false);
      expect(url.searchParams.get("lang")).toBe("en");
      expect(url.hash).toBe("#front");
      await page.goBack();
      await expect(viewer).not.toBeVisible();
      await expect(page).toHaveURL(base + "#front");
    });
  }
}
