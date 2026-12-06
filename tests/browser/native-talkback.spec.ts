import { expect, test, type Page } from "@playwright/test";
import type { RingView } from "../../src/ring-view";

// The HA player double uses the DOM event contract from frontend 20261125.4.
// Permission stays pending until the test completes it, including on WebKit.
async function openNativeLive(page: Page) {
  await page.goto("/demo/?delay=0");
  await page.locator("ring-view").evaluate((element) => {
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
    });
    document.addEventListener("test-native-ready", () => {
      const dialog = document.querySelector("ring-view-dialog")!;
      const adapter = dialog.shadowRoot!.querySelector("ring-view-native-camera-adapter")!;
      const host = adapter.shadowRoot!.querySelector("ha-camera-stream")!;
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
  });
  await page.locator("ring-view .preview").click();
  await expect(page.locator("ring-view-dialog ha-camera-stream")).toHaveCount(1);
  await page.evaluate(() => document.dispatchEvent(new Event("test-native-ready")));
  const button = page.locator("ring-view-dialog .talk-action");
  await expect(button).toBeEnabled();
  return { button, mic: page.locator(".test-microphone") };
}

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
