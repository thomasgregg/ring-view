import { expect, test } from "@playwright/test";

test("French card, activity, viewer and Live connection state", async ({ page }) => {
  await page.goto("/demo/?lang=fr-CA&activity=1&activity_age=305&delay=8000");
  const card = page.getByRole("button", {
    name: /Ouvrir la caméra « Entrance » — Dernier enregistrement/,
  });
  await expect(card).toHaveAttribute("title", "Ouvrir le dernier enregistrement");
  await expect(card).toHaveAccessibleName(/Dernière activité, il y a 5 minutes/);
  await expect(card.locator("ring-view-activity-time svg")).toHaveCount(0);
  await expect(card.locator("ring-view-activity-time span")).toHaveText(/Activité · il y a 5\smin/);
  await card.click();
  await expect(page.getByRole("tab", { name: "Dernier enregistrement" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Fermer la vue de la caméra" })).toBeVisible();
  await page.getByRole("tab", { name: "Direct" }).click();
  await expect(page.locator("ring-view-dialog .toolbar-status")).toHaveText("Connexion…");
});

test("French door and audio controls have distinct accessible labels", async ({ page }) => {
  await page.goto("/demo/?lang=fr-CH&mode=live&two_way_audio=1&door=1&door_action=open");
  await page.locator("ring-view .preview").click();
  const dock = page.locator(".visitor-action-dock");
  await expect(dock.getByRole("button", { name: /Ouverture de la porte disponible/ })).toBeDisabled();
  await expect(dock.getByRole("button", { name: "Connexion…" })).toBeDisabled();
});

for (const kind of ["live", "clip", "still", "event"]) {
  test(`French single-source ${kind} opens and closes without unavailable actions`, async ({ page }) => {
    await page.goto(`/demo/?single=${kind}&lang=fr-FR`);
    const card = page.locator("ring-view .preview");
    if (kind === "event") {
      await expect(card.locator(".placeholder")).toHaveText("Lire le dernier enregistrement");
      await expect(card.locator("img")).toHaveCount(0);
    }
    if (kind !== "still") {
      await expect(card).toHaveAttribute("title", kind === "live"
        ? "Ouvrir la vue en direct" : "Ouvrir le dernier enregistrement");
    }
    await card.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("tab")).toHaveCount(0);
    if (kind !== "live") await expect(dialog.locator(".snapshot-camera")).toHaveCount(0);
    if (kind === "still") await expect(dialog.locator(".media-frame img.poster")).toBeVisible();
    await dialog.getByRole("button", { name: "Fermer la vue de la caméra" }).click();
    await expect(dialog).not.toBeVisible();
    await expect.poll(() => page.evaluate(() => window.demoActiveStreams ?? 0)).toBe(0);
  });
}

for (const [lang, live, clip, close, still] of [
  ["en-US", "Live", "Last recording", "Close camera viewer", "Open image in fullscreen"],
  ["de-DE", "Live", "Letzte Aufnahme", "Kameraansicht schließen", "Bild im Vollbild öffnen"],
  ["fr-CA", "Direct", "Dernier enregistrement", "Fermer la vue de la caméra", "Afficher l’image en plein écran"],
] as const) {
  for (const theme of ["light", "dark"]) {
    test(`Editor and still viewer in ${lang}, ${theme} HA theme`, async ({ page }) => {
      // The HA theme can differ from the operating system preference.
      await page.emulateMedia({ colorScheme: theme === "light" ? "dark" : "light" });
      await page.goto(`/demo/?editor=1&dashboard_controls=1&name=1&aspect=auto&snapshot_button=1&lang=${lang}&theme=${theme}`);
      const card = page.locator("hui-dialog-edit-card ring-view");
      await expect(card.getByRole("tab", { name: live, exact: true })).toBeVisible();
      await card.getByRole("tab", { name: clip, exact: true }).click();
      await card.locator(".expand").click();
      const header = card.locator("dialog .viewer-header");
      await expect(header).toBeVisible();
      await expect(header).toHaveCSS("background-color", theme === "dark" ? "rgb(28, 33, 36)" : "rgb(255, 255, 255)");
      await expect(header.locator(".close")).toHaveCSS("color", theme === "dark" ? "rgb(242, 243, 244)" : "rgb(32, 33, 36)");
      await expect(header.getByRole("tab", { name: clip, exact: true })).toHaveAttribute("aria-selected", "true");
      await header.getByRole("button", { name: close }).click();
      expect(await page.evaluate(() => window.demoActiveStreams ?? 0)).toBe(0);
      await page.goto(`/demo/?single=still&lang=${lang}&theme=${theme}`);
      const preview = page.locator("ring-view .preview");
      await expect(preview).toHaveAttribute("title", still);
      await preview.click();
      await page.getByRole("dialog").getByRole("button", { name: close }).click();
    });
  }
}
