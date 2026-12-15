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
  await expect(page.locator("ring-view-dialog .media-badge")).toHaveText("Connexion…");
});

test("French door and audio controls have distinct accessible labels", async ({ page }) => {
  await page.goto("/demo/?lang=fr-CH&mode=live&two_way_audio=1&door=1&door_action=open");
  await page.locator("ring-view .preview").click();
  const dock = page.locator(".visitor-action-dock");
  await expect(dock.getByRole("button", { name: /Ouverture de la porte disponible/ })).toBeDisabled();
  await expect(dock.getByRole("button", { name: "Connexion…" })).toBeDisabled();
});
