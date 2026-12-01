import { afterEach, describe, expect, it } from "vitest";
import "../../src/index";
import { normalizeConfig } from "../../src/config";
import type { HomeAssistant, RingViewConfig } from "../../src/types";
import {
  aspectRatioFromDimensions,
  aspectRatiosMatch,
  mediaAspectRatioEvent,
} from "../../src/utilities/media-aspect-ratio";
import type { RingView } from "../../src/ring-view";
import type { RingViewDialog } from "../../src/ring-view-dialog";

const hass: HomeAssistant = {
  states: {
    "camera.recording": {
      entity_id: "camera.recording",
      state: "idle",
      attributes: {
        entity_picture: "/recording.jpg",
        video_url: "https://example.test/recording.mp4",
      },
    },
    "camera.live": {
      entity_id: "camera.live",
      state: "idle",
      attributes: {
        entity_picture: "/live.jpg",
        supported_features: 2,
      },
    },
  },
  hassUrl: (path = "") => path,
  callWS: async () => ({}) as never,
};

function setImageDimensions(
  image: HTMLImageElement,
  width: number,
  height: number,
): void {
  Object.defineProperties(image, {
    naturalWidth: { configurable: true, value: width },
    naturalHeight: { configurable: true, value: height },
  });
}

function setVideoDimensions(
  video: HTMLVideoElement,
  width: number,
  height: number,
): void {
  Object.defineProperties(video, {
    videoWidth: { configurable: true, value: width },
    videoHeight: { configurable: true, value: height },
  });
}

async function flush(): Promise<void> {
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
}

async function mountInlineCard(config: Partial<RingViewConfig> = {}, cardHass = hass) {
  const card = document.createElement("ring-view") as RingView;
  card.setConfig({
    recording_entity: "camera.recording",
    live_entity: "camera.live",
    dashboard_behavior: "interactive",
    dashboard_start: "live",
    aspect_ratio: "auto",
    ...config,
  });
  card.hass = cardHass;
  document.body.append(card);
  await flush();
  const dialog = card.shadowRoot!.querySelector<RingViewDialog>("ring-view-dialog[inline]")!;
  return { card, root: dialog.shadowRoot! };
}

function cardRatio(card: RingView, selector = ".inline-shell"): string {
  return card.shadowRoot!.querySelector<HTMLElement>(selector)!.style
    .getPropertyValue("--ring-view-aspect-ratio");
}

describe("automatic media aspect ratio", () => {
  afterEach(() => document.body.replaceChildren());

  it("rejects missing dimensions and treats small adaptive-stream changes as equal", () => {
    expect(aspectRatioFromDimensions(0, 1080)).toBeUndefined();
    expect(aspectRatioFromDimensions(1920, 0)).toBeUndefined();
    expect(aspectRatioFromDimensions(Number.NaN, 1080)).toBeUndefined();
    expect(aspectRatioFromDimensions(1080, 1080)).toBe(1);
    expect(aspectRatiosMatch(16 / 9, 1921 / 1080)).toBe(true);
    expect(aspectRatiosMatch(16 / 9, 4 / 3)).toBe(false);
  });

  it("sizes a passive card from its loaded poster while explicit shapes win", async () => {
    const card = document.createElement("ring-view") as RingView;
    card.setConfig({
      recording_entity: "camera.recording",
      live_entity: "camera.live",
      aspect_ratio: "auto",
      fit_mode: "contain",
    });
    card.hass = hass;
    document.body.append(card);
    await card.updateComplete;

    const image = card.shadowRoot!.querySelector<HTMLImageElement>(".preview > img")!;
    setImageDimensions(image, 1080, 1080);
    image.dispatchEvent(new Event("load"));
    await card.updateComplete;
    expect(
      card.shadowRoot!.querySelector<HTMLElement>(".preview")!.style
        .getPropertyValue("--ring-view-aspect-ratio"),
    ).toBe("1");

    card.setConfig({
      recording_entity: "camera.recording",
      live_entity: "camera.live",
      aspect_ratio: "4:3",
      fit_mode: "contain",
    });
    await card.updateComplete;
    image.dispatchEvent(new Event("load"));
    await card.updateComplete;
    expect(
      card.shadowRoot!.querySelector<HTMLElement>(".preview")!.style
        .getPropertyValue("--ring-view-aspect-ratio"),
    ).toBe("4 / 3");
  });

  it("does not force a thumbnail height before discovering native shape", async () => {
    const signedHass: HomeAssistant = {
      ...hass,
      callWS: async () => ({
        path: "/api/camera_proxy/camera.recording?authSig=temporary",
      }) as never,
    };
    const card = document.createElement("ring-view") as RingView;
    card.setConfig({
      recording_entity: "camera.recording",
      live_entity: "camera.live",
      aspect_ratio: "auto",
    });
    card.hass = signedHass;
    document.body.append(card);
    await flush();

    const source = card.shadowRoot!.querySelector<HTMLImageElement>(".preview > img")!.src;
    expect(source).toContain("authSig=temporary");
    expect(source).toContain("width=");
    expect(source).not.toContain("height=");
  });

  it("holds the inline card shape through mode changes until the new video reports its shape", async () => {
    const card = document.createElement("ring-view") as RingView;
    card.setConfig({
      recording_entity: "camera.recording",
      live_entity: "camera.live",
      dashboard_behavior: "interactive",
      aspect_ratio: "auto",
    });
    card.hass = hass;
    document.body.append(card);
    await flush();

    const dialog = card.shadowRoot!.querySelector<RingViewDialog>(
      "ring-view-dialog[inline]",
    )!;
    const outerRatio = () =>
      card.shadowRoot!.querySelector<HTMLElement>(".inline-shell")!.style
        .getPropertyValue("--ring-view-aspect-ratio");
    const innerRatio = () =>
      dialog.shadowRoot!.querySelector<HTMLElement>(".dialog")!.style
        .getPropertyValue("--ring-view-aspect-ratio");
    const poster = dialog.shadowRoot!.querySelector<HTMLImageElement>(".poster")!;
    setImageDimensions(poster, 900, 1200);
    poster.dispatchEvent(new Event("load"));
    await flush();
    expect(outerRatio()).toBe("0.75");

    dialog.shadowRoot!.querySelector<HTMLButtonElement>("#ring-view-tab-live")!.click();
    // The old recording poster can finish between the synchronous mode change
    // and Lit replacing its entity identity on the next update.
    setImageDimensions(poster, 1000, 1000);
    poster.dispatchEvent(new Event("load"));
    await flush();
    expect(outerRatio()).toBe("0.75");
    expect(innerRatio()).toBe("0.75");

    const livePoster = dialog.shadowRoot!.querySelector<HTMLImageElement>(".poster")!;
    expect(livePoster.dataset.entityId).toBe("camera.live");
    setImageDimensions(livePoster, 1920, 1080);
    livePoster.dispatchEvent(new Event("load"));
    await flush();
    expect(outerRatio()).toBe("0.75");
    expect(innerRatio()).toBe("0.75");

    const livePlayer = dialog.shadowRoot!.querySelector("ring-view-native-camera-adapter")!;
    livePlayer.dispatchEvent(mediaAspectRatioEvent(0.75));
    await flush();
    expect(outerRatio()).toBe("0.75");
    expect(innerRatio()).toBe("0.75");

    dialog.shadowRoot!.querySelector<HTMLButtonElement>("#ring-view-tab-recording")!.click();
    await flush();
    expect(outerRatio()).toBe("0.75");
    expect(innerRatio()).toBe("0.75");

    const recording = dialog.shadowRoot!.querySelector<HTMLVideoElement>(".video-fallback")!;
    setVideoDimensions(recording, 0, 0);
    recording.dispatchEvent(new Event("loadedmetadata"));
    await flush();
    expect(outerRatio()).toBe("0.75");
    expect(innerRatio()).toBe("0.75");

    setVideoDimensions(recording, 1000, 1000);
    recording.dispatchEvent(new Event("resize"));
    await flush();
    expect(outerRatio()).toBe("1");
    expect(innerRatio()).toBe("1");
  });

  it("preserves the interactive card ratio across passive preview URL changes", async () => {
    const recording = hass.states["camera.recording"]!;
    const tokenHass: HomeAssistant = {
      ...hass,
      states: {
        ...hass.states,
        "camera.recording": {
          ...recording,
          attributes: {
            ...recording.attributes,
            entity_picture: "/api/camera_proxy/camera.recording?token=first",
          },
        },
      },
    };
    const card = document.createElement("ring-view") as RingView;
    card.setConfig({
      recording_entity: "camera.recording",
      live_entity: "camera.live",
      dashboard_behavior: "interactive",
      dashboard_start: "live",
      aspect_ratio: "auto",
    });
    card.hass = tokenHass;
    document.body.append(card);
    await flush();

    const dialog = card.shadowRoot!.querySelector<RingViewDialog>(
      "ring-view-dialog[inline]",
    )!;
    const player = dialog.shadowRoot!.querySelector<HTMLElement>(
      "ring-view-native-camera-adapter",
    )!;
    player.dispatchEvent(mediaAspectRatioEvent(1));
    await flush();

    const outerRatio = () =>
      card.shadowRoot!.querySelector<HTMLElement>(".inline-shell")!.style
        .getPropertyValue("--ring-view-aspect-ratio");
    const innerRatio = () =>
      dialog.shadowRoot!.querySelector<HTMLElement>(".dialog")!.style
        .getPropertyValue("--ring-view-aspect-ratio");
    expect(outerRatio()).toBe("1");
    expect(innerRatio()).toBe("1");

    const rotatedHass: HomeAssistant = {
      ...tokenHass,
      states: {
        ...tokenHass.states,
        "camera.recording": {
          ...tokenHass.states["camera.recording"]!,
          last_updated: "2026-09-17T10:05:00Z",
          attributes: {
            ...tokenHass.states["camera.recording"]!.attributes,
            entity_picture: "/api/camera_proxy/camera.recording?token=second",
          },
        },
      },
    };
    card.hass = rotatedHass;
    await flush();
    expect(innerRatio()).toBe("1");
    expect(outerRatio()).toBe("1");

    card.hass = {
      ...rotatedHass,
      states: {
        ...rotatedHass.states,
        "camera.recording": {
          ...rotatedHass.states["camera.recording"]!,
          attributes: {
            ...rotatedHass.states["camera.recording"]!.attributes,
            entity_picture: "/api/camera_proxy/camera.replacement?token=second",
          },
        },
      },
    };
    await flush();
    expect(innerRatio()).toBe("1");
    expect(outerRatio()).toBe("1");
  });

  it("ignores a previous player during rapid switches that reuse the same entity", async () => {
    const { card, root } = await mountInlineCard({ recording_entity: "camera.live" });
    const oldPlayer = root.querySelector("ring-view-native-camera-adapter")!;
    oldPlayer.dispatchEvent(mediaAspectRatioEvent(1));
    await flush();
    expect(cardRatio(card)).toBe("1");

    root.querySelector<HTMLButtonElement>("#ring-view-tab-recording")!.click();
    root.querySelector<HTMLButtonElement>("#ring-view-tab-live")!.click();
    // Both switches happened, but Lit has not removed the old player yet.
    oldPlayer.dispatchEvent(mediaAspectRatioEvent(0.75));
    await flush();
    expect.soft(cardRatio(card)).toBe("1");

    const player = root.querySelector("ring-view-native-camera-adapter")!;
    expect(player).not.toBe(oldPlayer);
    player.dispatchEvent(mediaAspectRatioEvent(4 / 3));
    await flush();
    expect(Number(cardRatio(card))).toBeCloseTo(4 / 3);
  });

  it("waits for native video even when its dimensions match the preceding still", async () => {
    const { card, root } = await mountInlineCard({}, {
      ...hass,
      states: {
        ...hass.states,
        "camera.recording": {
          ...hass.states["camera.recording"]!,
          attributes: { entity_picture: "/recording.jpg" },
        },
      },
    });
    root.querySelector("ring-view-native-camera-adapter")!
      .dispatchEvent(mediaAspectRatioEvent(1));
    await flush();
    expect(cardRatio(card)).toBe("1");

    root.querySelector<HTMLButtonElement>("#ring-view-tab-recording")!.click();
    await flush();
    const stream = root.querySelector("ring-view-native-camera-adapter")!.shadowRoot!
      .querySelector("ha-camera-stream")!.shadowRoot!;
    const still = document.createElement("img");
    Object.defineProperty(still, "complete", { value: true });
    setImageDimensions(still, 1440, 1080);
    stream.append(still);
    await flush();
    expect.soft(cardRatio(card)).toBe("1");

    const video = document.createElement("video");
    setVideoDimensions(video, 1440, 1080);
    stream.append(video);
    await flush();
    expect(Number(cardRatio(card))).toBeCloseTo(4 / 3);
  });

  it("holds the shape while the new mode is unavailable and through retry", async () => {
    const { card, root } = await mountInlineCard({}, {
      ...hass,
      states: {
        ...hass.states,
        "camera.recording": { ...hass.states["camera.recording"]!, state: "unavailable" },
      },
    });
    root.querySelector("ring-view-native-camera-adapter")!
      .dispatchEvent(mediaAspectRatioEvent(1));
    await flush();
    expect(cardRatio(card)).toBe("1");

    root.querySelector<HTMLButtonElement>("#ring-view-tab-recording")!.click();
    await flush();
    expect(root.querySelector(".unavailable-state")).not.toBeNull();
    expect.soft(cardRatio(card)).toBe("1");

    card.hass = hass;
    await flush();
    root.querySelector<HTMLButtonElement>(".error-state button")!.click();
    await flush();
    expect.soft(cardRatio(card)).toBe("1");

    const recording = root.querySelector<HTMLVideoElement>(".video-fallback")!;
    setVideoDimensions(recording, 1440, 1080);
    recording.dispatchEvent(new Event("loadedmetadata"));
    await flush();
    expect(Number(cardRatio(card))).toBeCloseTo(4 / 3);
  });

  it("keeps the measured shape for appearance edits and clears it when the camera changes", async () => {
    const config: RingViewConfig = {
      recording_entity: "camera.recording",
      live_entity: "camera.live",
      dashboard_behavior: "interactive",
      dashboard_start: "live",
      aspect_ratio: "auto",
      grid_options: { columns: 12, rows: "auto" },
    };
    const { card, root } = await mountInlineCard(config, {
      ...hass,
      states: {
        ...hass.states,
        "camera.replacement": { ...hass.states["camera.live"]!, entity_id: "camera.replacement" },
      },
    });
    root.querySelector("ring-view-native-camera-adapter")!
      .dispatchEvent(mediaAspectRatioEvent(1));
    await flush();
    expect(cardRatio(card)).toBe("1");

    card.setConfig({ ...config, show_name: true });
    await flush();
    expect.soft(cardRatio(card)).toBe("1");

    card.setConfig({ ...config, live_entity: "camera.replacement" });
    await flush();
    expect(cardRatio(card)).toBe("16 / 9");

    card.setConfig({ ...config, live_entity: "camera.replacement", aspect_ratio: "4:3" });
    await flush();
    root.querySelector("ring-view-native-camera-adapter")!
      .dispatchEvent(mediaAspectRatioEvent(1));
    await flush();
    expect(cardRatio(card)).toBe("4 / 3");
  });

  it("keeps the measured shape when entering and leaving dashboard edit preview", async () => {
    const { card, root } = await mountInlineCard({
      grid_options: { columns: 12, rows: "auto" },
    });
    card.layout = "grid";
    const player = root.querySelector("ring-view-native-camera-adapter")!;
    player.dispatchEvent(mediaAspectRatioEvent(1));
    await flush();
    expect(cardRatio(card)).toBe("1");

    card.preview = true;
    await flush();
    expect(card.shadowRoot!.querySelector("ring-view-dialog")).toBeNull();
    expect.soft(cardRatio(card, ".preview")).toBe("1");

    const preview = card.shadowRoot!.querySelector<HTMLImageElement>(".preview > img")!;
    setImageDimensions(preview, 1920, 1080);
    preview.dispatchEvent(new Event("load"));
    await flush();
    expect.soft(cardRatio(card, ".preview")).toBe("1");

    card.preview = false;
    await flush();
    expect(cardRatio(card)).toBe("1");
  });

  it("lets playable media override its poster without a late poster load winning", async () => {
    const dialog = document.createElement("ring-view-dialog") as RingViewDialog;
    dialog.hass = hass;
    document.body.append(dialog);
    dialog.showDialog({
      mode: "last_recording",
      config: normalizeConfig({
        recording_entity: "camera.recording",
        live_entity: "camera.live",
        aspect_ratio: "auto",
      }),
    });
    await dialog.updateComplete;

    const poster = dialog.shadowRoot!.querySelector<HTMLImageElement>(".poster")!;
    setImageDimensions(poster, 1000, 1000);
    poster.dispatchEvent(new Event("load"));
    await dialog.updateComplete;
    expect(
      dialog.shadowRoot!.querySelector<HTMLElement>(".dialog")!.style
        .getPropertyValue("--ring-view-aspect-ratio"),
    ).toBe("1");

    const video = dialog.shadowRoot!.querySelector<HTMLVideoElement>(".video-fallback")!;
    setVideoDimensions(video, 1920, 1080);
    video.dispatchEvent(new Event("loadedmetadata"));
    await dialog.updateComplete;
    const mediaRatio = dialog.shadowRoot!.querySelector<HTMLElement>(".dialog")!.style
      .getPropertyValue("--ring-view-aspect-ratio");
    expect(Number(mediaRatio)).toBeCloseTo(16 / 9);

    setImageDimensions(poster, 800, 600);
    poster.dispatchEvent(new Event("load"));
    await dialog.updateComplete;
    expect(
      Number(
        dialog.shadowRoot!.querySelector<HTMLElement>(".dialog")!.style
          .getPropertyValue("--ring-view-aspect-ratio"),
      ),
    ).toBeCloseTo(16 / 9);
  });
});
