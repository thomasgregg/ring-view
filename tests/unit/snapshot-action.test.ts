import { recordingMediaFolder } from "../../src/utilities/snapshot";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "../../src/ring-view-dialog";
import { normalizeConfig } from "../../src/config";
import type { HassEntity, HomeAssistant } from "../../src/types";

const camera = (entity_id: string, state = "idle"): HassEntity => ({
  entity_id,
  state,
  attributes: {
    friendly_name: entity_id,
    entity_picture: "/image.jpg",
    supported_features: entity_id === "camera.live" ? 2 : 0,
  },
});

async function mount({
  mode = "live",
  inline = false,
  start = "live",
  snapshotState = "idle",
  liveState = "idle",
  mqttSnapshot = false,
  callService = vi.fn(async () => undefined),
}: {
  mode?: "live" | "last_recording";
  inline?: boolean;
  start?: "on_demand" | "live" | "last_recording";
  snapshotState?: string;
  liveState?: string;
  mqttSnapshot?: boolean;
  callService?: ReturnType<typeof vi.fn>;
} = {}) {
  const snapshot = {
    ...camera("camera.snapshot", snapshotState),
    attributes: {
      ...camera("camera.snapshot", snapshotState).attributes,
      ...(mqttSnapshot ? { timestamp: 1_789_208_130 } : {}),
    },
  };
  const hass: HomeAssistant = {
    config: { time_zone: "UTC" },
    states: {
      "camera.recording": camera("camera.recording"),
      "camera.live": camera("camera.live", liveState),
      "camera.snapshot": snapshot,
      ...(mqttSnapshot
        ? { "button.renamed_refresh": camera("button.renamed_refresh") }
        : {}),
    },
    entities: mqttSnapshot
      ? {
          "camera.snapshot": {
            entity_id: "camera.snapshot",
            platform: "mqtt",
            device_id: "front-door",
            unique_id: "083a8804c4c5_snapshot",
          },
          "button.renamed_refresh": {
            entity_id: "button.renamed_refresh",
            platform: "mqtt",
            device_id: "front-door",
            unique_id: "083a8804c4c5_take_snapshot",
            original_name: "Take Snapshot",
          },
        }
      : undefined,
    hassUrl: (path = "") => path,
    callWS: async () => ({}) as never,
    callService,
  };
  const dialog = document.createElement("ring-view-dialog");
  dialog.hass = hass;
  document.body.append(dialog);
  const config = normalizeConfig({ dashboard_controls: true, dashboard_tap_action: "play",
    recording_entity: "camera.recording",
    live_entity: "camera.live",
    snapshot_entity: "camera.snapshot",
    name: "Entrance",
    show_snapshot_button: true,
    snapshot_directory: "/media/ring-view",
  });
  if (inline) {
    dialog.showInline({ config, mode, start });
  } else {
    dialog.showDialog({ config, mode });
  }
  await dialog.updateComplete;
  return { callService, dialog, hass };
}

describe("snapshot action", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-09-12T14:30:22.381Z"));
  });

  afterEach(() => {
    document.body.replaceChildren();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("anchors to the wrapped Snapshot row and fits a short overlay beside it", async () => {
    const { dialog } = await mount({ inline: true });
    const root = dialog.shadowRoot!;
    const body = root.querySelector<HTMLElement>(".body")!;
    const trigger = root.querySelector<HTMLButtonElement>(".snapshot-camera")!;
    const menu = root.querySelector<HTMLElement>("#viewer-menu")!;
    let height = 280;
    Object.defineProperties(body, { clientWidth: { value: 374 }, clientHeight: { get: () => height } });
    Object.defineProperties(menu, { scrollHeight: { value: 149 }, offsetWidth: { value: 230 } });
    // The editor can scale the entire preview, including its containing block.
    vi.spyOn(body, "getBoundingClientRect").mockImplementation(() => new DOMRect(80, 90, 187, height / 2));
    vi.spyOn(trigger, "getBoundingClientRect").mockReturnValue(new DOMRect(215, 117.5, 24, 24));
    trigger.click();
    await dialog.updateComplete;
    expect(menu.style.getPropertyValue("--menu-top")).toBe("107px");
    expect(menu.hasAttribute("data-beside")).toBe(false);
    height = 160;
    dialog.requestUpdate();
    await dialog.updateComplete;
    expect(menu.hasAttribute("data-beside")).toBe(true);
    expect(menu.style.getPropertyValue("--menu-right")).toBe("108px");
    height = 280;
    dialog.requestUpdate();
    await dialog.updateComplete;
    expect(menu.style.getPropertyValue("--menu-right")).toBe("56px");
    vi.mocked(trigger.getBoundingClientRect).mockReturnValue(new DOMRect(155, 117.5, 24, 24));
    dialog.requestUpdate();
    await dialog.updateComplete;
    expect(menu.style.getPropertyValue("--menu-right")).toBe("138px");
    expect(menu.hasAttribute("data-beside")).toBe(false);
  });

  it("captures with the configured snapshot camera and generated filename", async () => {
    const { callService, dialog } = await mount();
    const trigger = dialog.shadowRoot!.querySelector<HTMLButtonElement>(".more")!;
    expect(dialog.shadowRoot!.querySelector("#viewer-menu")?.hasAttribute("hidden")).toBe(true);
    trigger.click();
    await dialog.updateComplete;
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    const messages: string[] = [];
    dialog.addEventListener("hass-notification", (event) => {
      messages.push((event as CustomEvent<{ message: string }>).detail.message);
    });

    const button = dialog.shadowRoot?.querySelector<HTMLButtonElement>(
      ".snapshot-action",
    );
    expect(button?.getAttribute("aria-label")).toBe("Save to Home Assistant");
    button?.click();
    await Promise.resolve();
    await dialog.updateComplete;

    expect(callService).toHaveBeenCalledTimes(1);
    expect(callService).toHaveBeenCalledWith(
      "camera",
      "snapshot",
      {
        filename:
          "/media/ring-view/entrance_2026-09-12_14-30-22-381.jpg",
      },
      { entity_id: "camera.snapshot" },
    );
    expect(messages).toEqual([]);
    expect(
      dialog.shadowRoot?.querySelector(".snapshot-action")?.getAttribute(
        "aria-label",
      ),
    ).toBe("Snapshot saved");
    expect(dialog.shadowRoot?.querySelector(".snapshot-feedback")).toBeNull();

    await vi.advanceTimersByTimeAsync(2_000);
    expect(
      dialog.shadowRoot?.querySelector(".snapshot-action")?.getAttribute(
        "aria-label",
      ),
    ).toBe("Save to Home Assistant");
    expect(dialog.shadowRoot?.querySelector(".snapshot-feedback")).toBeNull();
  });

  it("requests and observes a fresh Ring-MQTT image before saving it", async () => {
    const { callService, dialog, hass } = await mount({ mqttSnapshot: true });
    dialog.shadowRoot?.querySelector<HTMLButtonElement>(".snapshot-action")?.click();
    await Promise.resolve();

    expect(callService).toHaveBeenCalledTimes(1);
    expect(callService).toHaveBeenNthCalledWith(
      1,
      "button",
      "press",
      {},
      { entity_id: "button.renamed_refresh" },
    );

    dialog.hass = {
      ...hass,
      states: {
        ...hass.states,
        "camera.snapshot": {
          ...hass.states["camera.snapshot"]!,
          attributes: {
            ...hass.states["camera.snapshot"]!.attributes,
            timestamp: 1_789_208_132,
          },
        },
      },
    };
    await dialog.updateComplete;
    await vi.advanceTimersByTimeAsync(0);

    expect(callService).toHaveBeenCalledTimes(2);
    expect(callService).toHaveBeenNthCalledWith(
      2,
      "camera",
      "snapshot",
      {
        filename:
          "/media/ring-view/entrance_2026-09-12_14-30-22-381.jpg",
      },
      { entity_id: "camera.snapshot" },
    );
  });

  it("ignores an older timestamp during a snapshot refresh", async () => {
    const { callService, dialog, hass } = await mount({ mqttSnapshot: true });
    dialog.shadowRoot?.querySelector<HTMLButtonElement>(".snapshot-action")?.click();
    await Promise.resolve();
    hass.states["camera.snapshot"]!.attributes.timestamp = 1_789_208_129;
    dialog.hass = { ...hass };
    await vi.advanceTimersByTimeAsync(1);
    expect(callService).toHaveBeenCalledTimes(1);
  });

  it("does not save a stale Ring-MQTT image when refresh times out", async () => {
    const { callService, dialog } = await mount({ mqttSnapshot: true });
    dialog.shadowRoot?.querySelector<HTMLButtonElement>(".snapshot-action")?.click();
    await Promise.resolve();
    await vi.advanceTimersByTimeAsync(15_000);
    await dialog.updateComplete;

    expect(callService).toHaveBeenCalledTimes(1);
    expect(callService.mock.calls[0]?.slice(0, 2)).toEqual(["button", "press"]);
    expect(
      dialog.shadowRoot?.querySelector(".status-note[data-source=snapshot] span")
        ?.textContent?.trim(),
    ).toBe("The snapshot request timed out.");
  });

  it("does not claim success when the Ring-MQTT refresh control is missing", async () => {
    const { callService, dialog, hass } = await mount({ mqttSnapshot: true });
    delete hass.states["button.renamed_refresh"];
    dialog.hass = hass;
    await dialog.updateComplete;
    dialog.shadowRoot?.querySelector<HTMLButtonElement>(".snapshot-action")?.click();
    await Promise.resolve();
    await dialog.updateComplete;

    expect(callService).not.toHaveBeenCalled();
    expect(
      dialog.shadowRoot?.querySelector(".status-note[data-source=snapshot] span")
        ?.textContent?.trim(),
    ).toBe("The Ring-MQTT snapshot refresh control is unavailable.");
  });

  it("cancels an in-flight Ring-MQTT refresh when the viewer closes", async () => {
    const { callService, dialog } = await mount({ mqttSnapshot: true });
    dialog.shadowRoot?.querySelector<HTMLButtonElement>(".snapshot-action")?.click();
    await Promise.resolve();
    dialog.close();
    await Promise.resolve();
    await vi.advanceTimersByTimeAsync(15_000);

    expect(callService).toHaveBeenCalledTimes(1);
    expect(callService.mock.calls[0]?.slice(0, 2)).toEqual(["button", "press"]);
  });

  it("falls back to the Live camera when the snapshot camera is unavailable", async () => {
    const { callService, dialog } = await mount({
      snapshotState: "unavailable",
    });
    dialog.shadowRoot?.querySelector<HTMLButtonElement>(".snapshot-action")?.click();
    await Promise.resolve();
    expect(callService).toHaveBeenCalledTimes(1);
    expect(callService.mock.calls[0]?.[3]).toEqual({ entity_id: "camera.live" });
  });

  it("disables the action when neither camera is available", async () => {
    const { dialog } = await mount({
      snapshotState: "unavailable",
      liveState: "unknown",
    });
    const button = dialog.shadowRoot?.querySelector<HTMLButtonElement>(
      ".snapshot-action",
    );
    expect(button?.disabled).toBe(true);
    expect(button?.getAttribute("aria-label")).toBe(
      "Snapshot camera unavailable.",
    );
  });

  it("shows one localized failure and does not retry another camera", async () => {
    const callService = vi.fn(async () => {
      throw new Error("Cannot write image to file");
    });
    const { dialog } = await mount({ callService });
    const messages: string[] = [];
    dialog.addEventListener("hass-notification", (event) => {
      messages.push((event as CustomEvent<{ message: string }>).detail.message);
    });
    dialog.shadowRoot?.querySelector<HTMLButtonElement>(".snapshot-action")?.click();
    await Promise.resolve();
    await dialog.updateComplete;

    expect(callService).toHaveBeenCalledTimes(1);
    expect(messages).toEqual([]);
    expect(
      dialog.shadowRoot?.querySelector(".snapshot-action")?.getAttribute(
        "aria-label",
      ),
    ).toBe("Home Assistant cannot write to the snapshot folder.");
    expect(
      dialog.shadowRoot?.querySelector(".status-note[data-source=snapshot] span")
        ?.textContent?.trim(),
    ).toBe("Home Assistant cannot write to the snapshot folder.");
    await vi.advanceTimersByTimeAsync(3001);
    expect(dialog.shadowRoot?.querySelector(".status-note[data-source=snapshot]")).toBeNull();
  });

  it("prevents a second request while the first is pending", async () => {
    let resolveService: (() => void) | undefined;
    const callService = vi.fn(
      () => new Promise<void>((resolve) => {
        resolveService = resolve;
      }),
    );
    const { dialog } = await mount({ callService });
    const button = dialog.shadowRoot?.querySelector<HTMLButtonElement>(
      ".snapshot-action",
    );
    button?.click();
    button?.click();
    await dialog.updateComplete;
    expect(callService).toHaveBeenCalledTimes(1);
    expect(
      dialog.shadowRoot?.querySelector<HTMLButtonElement>(".snapshot-action")
        ?.disabled,
    ).toBe(true);
    resolveService?.();
    await Promise.resolve();
  });

  it.each([true, false])("removes the open Live menu when switching to recording (inline %s)", async (inline) => {
    const { dialog, callService } = await mount({ inline });
    const root = dialog.shadowRoot!;
    root.querySelector<HTMLButtonElement>(".snapshot-camera")!.click();
    await dialog.updateComplete;
    expect(root.querySelector("#viewer-menu")?.hasAttribute("hidden")).toBe(false);
    root.querySelector<HTMLButtonElement>("#ring-view-tab-recording")!.click();
    await dialog.updateComplete;
    expect(root.querySelector(".snapshot-camera, #viewer-menu, .menu-dismiss")).toBeNull();
    root.querySelector<HTMLButtonElement>("#ring-view-tab-live")!.click();
    await dialog.updateComplete;
    expect(root.querySelector(".snapshot-camera")?.getAttribute("aria-expanded")).toBe("false");
    expect(callService).not.toHaveBeenCalled();
  });

  it("only offers snapshots after switching from on-demand recording to Live", async () => {
    const idle = await mount({ inline: true, mode: "last_recording", start: "on_demand" });
    const recordingTab = idle.dialog.shadowRoot?.querySelector(
      "#ring-view-tab-recording",
    );
    const liveTab = idle.dialog.shadowRoot?.querySelector<HTMLButtonElement>(
      "#ring-view-tab-live",
    );
    expect(recordingTab?.getAttribute("aria-selected")).toBe("true");
    expect(liveTab?.getAttribute("aria-selected")).toBe("false");
    expect(recordingTab?.getAttribute("aria-label")).toBe("Last recording");
    expect(liveTab?.getAttribute("aria-label")).toBe("Live");
    expect(idle.dialog.shadowRoot?.querySelector(".snapshot-camera, #viewer-menu")).toBeNull();

    liveTab?.click();
    await idle.dialog.updateComplete;
    expect(liveTab?.getAttribute("aria-selected")).toBe("true");
    expect(idle.dialog.shadowRoot?.querySelector(".snapshot-action")).not.toBeNull();
  });
});

describe("viewer downloads", () => {
  afterEach(() => {
    document.body.replaceChildren();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it.each([401, 403, 500, 200])("rejects denied, failed or non-image responses (%s)", async status => {
    const { dialog, hass, callService } = await mount();
    const fetchWithAuth = vi.fn(async () => new Response("<html>", { status }));
    dialog.hass = { ...hass, fetchWithAuth };
    await dialog.updateComplete;
    const root = dialog.shadowRoot!;
    root.querySelector<HTMLButtonElement>(".more")!.click();
    await dialog.updateComplete;
    root.querySelector<HTMLButtonElement>(".download-action")!.click();
    await vi.waitFor(() => expect(root.querySelector(".status-note")?.textContent)
      .toContain("Could not download"));
    expect(fetchWithAuth).toHaveBeenCalledWith("/api/camera_proxy/camera.snapshot",
      expect.objectContaining({ cache: "no-store" }));
    expect(callService).not.toHaveBeenCalled();
    expect(root.querySelector(".snapshot-action")).not.toBeNull();
    expect(root.querySelector("#viewer-menu")?.hasAttribute("hidden")).toBe(true);
  });

  it("cancels downloads on close and guards against repeated clicks", async () => {
    const { dialog, hass, callService } = await mount();
    let signal: AbortSignal | undefined;
    const fetchWithAuth = vi.fn((_path: string, init?: RequestInit) => new Promise<Response>((_, reject) => {
      signal = init?.signal ?? undefined;
      signal?.addEventListener("abort", () => reject(new Error("cancelled")));
    }));
    dialog.hass = { ...hass, fetchWithAuth };
    await dialog.updateComplete;
    const button = dialog.shadowRoot!.querySelector<HTMLButtonElement>(".download-action")!;
    button.click();
    button.click();
    expect(fetchWithAuth).toHaveBeenCalledOnce();
    dialog.close();
    expect(signal?.aborted).toBe(true);
    await dialog.updateComplete;
    expect(callService).not.toHaveBeenCalled();
    expect(dialog.shadowRoot!.querySelector(".status-note")).toBeNull();
  });
});

describe("recording frames", () => {
  afterEach(() => {
    document.body.replaceChildren();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  async function recording(admin = false) {
    const { dialog, hass, callService } = await mount({ mode: "last_recording" });
    const fetchWithAuth = vi.fn();
    dialog.hass = { ...hass, fetchWithAuth, user: { is_admin: admin } };
    Object.assign(dialog, { mediaStatus: "ready", recordingStarted: true });
    await dialog.updateComplete;
    const root = dialog.shadowRoot!;
    const video = document.createElement("video");
    video.className = "video-fallback";
    Object.defineProperties(video, {
      readyState: { value: 4 }, videoWidth: { value: 640 }, videoHeight: { value: 360 },
      currentTime: { value: 3.125 },
    });
    root.querySelector(".media-frame")!.append(video);
    const drawImage = vi.fn();
    const read = vi.fn(() => ({ data: new Uint8ClampedArray([0, 0, 0, 255]) }));
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage, getImageData: read } as unknown as CanvasRenderingContext2D);
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    dialog.requestUpdate();
    await dialog.updateComplete;
    await dialog.updateComplete;
    expect(read).toHaveBeenCalledOnce();
    root.querySelector<HTMLButtonElement>(".more")!.click();
    await dialog.updateComplete;
    expect(read).toHaveBeenCalledTimes(2);
    drawImage.mockClear();
    const frame = root.querySelector<HTMLButtonElement>(".download-action")!;
    expect(frame.disabled).toBe(false);
    return { dialog, frame, root, drawImage, video, click, fetchWithAuth, callService, read };
  }

  it("restores Snapshot after an initially transparent frame becomes drawable", async () => {
    const { dialog, root, video, read } = await recording();
    read.mockImplementationOnce(() => ({ data: new Uint8ClampedArray(4) }));
    Object.defineProperty(video, "currentSrc", { configurable: true, value: "/latest.webm" });
    video.dispatchEvent(new Event("loadeddata"));
    await dialog.updateComplete;
    expect(root.querySelector(".snapshot-camera")).toBeNull();
    for (const event of ["canplay", "playing", "seeked", "pause"]) video.dispatchEvent(new Event(event));
    await dialog.updateComplete;
    expect(root.querySelector(".snapshot-camera")).not.toBeNull();
    expect(read).toHaveBeenCalledTimes(4);
  });

  it("retries a blank frame once on presentation and cancels stale retries", async () => {
    const { dialog, root, video, read } = await recording();
    const callbacks: VideoFrameRequestCallback[] = [];
    video.requestVideoFrameCallback = vi.fn(callback => callbacks.push(callback));
    const cancel = vi.fn();
    video.cancelVideoFrameCallback = cancel;
    const blank = () => ({ data: new Uint8ClampedArray(4) });
    const load = (url: string) => {
      read.mockImplementationOnce(blank);
      Object.defineProperty(video, "currentSrc", { configurable: true, value: url });
      video.dispatchEvent(new Event("loadeddata"));
    };
    load("/old.webm");
    load("/new.webm");
    expect(cancel).toHaveBeenCalledWith(1);
    callbacks[0]!(0, {} as VideoFrameCallbackMetadata);
    await dialog.updateComplete;
    expect(root.querySelector(".snapshot-camera")).toBeNull();
    callbacks[1]!(0, {} as VideoFrameCallbackMetadata);
    await dialog.updateComplete;
    expect(root.querySelector(".snapshot-camera")).not.toBeNull();
    load("/still-blank.webm");
    read.mockImplementationOnce(blank);
    callbacks[2]!(0, {} as VideoFrameCallbackMetadata);
    await dialog.updateComplete;
    expect(callbacks).toHaveLength(3);
    expect(root.querySelector(".snapshot-camera")).toBeNull();
    video.dispatchEvent(new Event("pause"));
    await dialog.updateComplete;
    expect(root.querySelector(".snapshot-camera")).not.toBeNull();
    load("/leaving.webm");
    dialog.remove();
    expect(cancel).toHaveBeenCalledWith(4);
  });

  it("hides the action on a blocked source and rechecks when it changes", async () => {
    const { dialog, root, video, read, click, fetchWithAuth, callService } = await recording();
    read.mockImplementationOnce(() => { throw new DOMException("Tainted canvas", "SecurityError"); });
    Object.defineProperty(video, "currentSrc", { configurable: true, value: "/opaque" });
    video.dispatchEvent(new Event("loadeddata"));
    await dialog.updateComplete;
    expect(root.querySelector(".more, #viewer-menu, .menu-dismiss")).toBeNull();
    video.dispatchEvent(new Event("canplay"));
    expect(read).toHaveBeenCalledTimes(3);
    Object.defineProperty(video, "currentSrc", { value: "/local" });
    video.dispatchEvent(new Event("canplay"));
    await dialog.updateComplete;
    expect(root.querySelector(".more")).not.toBeNull();
    Object.defineProperty(video, "seeking", { configurable: true, value: true });
    video.dispatchEvent(new Event("seeking"));
    await dialog.updateComplete;
    expect(root.querySelector(".more")).toBeNull();
    Object.defineProperty(video, "seeking", { value: false });
    video.dispatchEvent(new Event("seeked"));
    await dialog.updateComplete;
    expect(root.querySelector(".more")).not.toBeNull();
    expect(click).not.toHaveBeenCalled();
    expect(fetchWithAuth).not.toHaveBeenCalled();
    expect(callService).not.toHaveBeenCalled();
  });

  it("identifies the recording without a duration and explains administrator access", async () => {
    const { root, fetchWithAuth } = await recording();
    expect(root.querySelector(".snapshot-preview")?.textContent?.trim()).toBe("Snapshot from recording");
    expect(root.querySelector(".snapshot-preview canvas")).not.toBeNull();
    expect(root.querySelector(".snapshot-hint")?.textContent).toContain("administrator");
    expect(root.querySelector(".snapshot-action:disabled")).not.toBeNull();
    expect(fetchWithAuth).not.toHaveBeenCalled();
  });

  it("uploads the clicked JPEG to local media without asking the live camera", async () => {
    const { root, fetchWithAuth, callService, click, video, drawImage } = await recording(true);
    fetchWithAuth.mockResolvedValue(new Response(JSON.stringify({media_content_id:"media-source://media_source/local/ring-view/frame.jpg"})));
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation(cb => cb(new Blob(["jpeg"], {type:"image/jpeg"})));
    const save = root.querySelector<HTMLButtonElement>(".snapshot-action")!;
    expect(save.disabled).toBe(false);
    save.click();
    save.click();
    expect(drawImage).toHaveBeenCalledWith(video, 0, 0, 640, 360);
    await vi.waitFor(() => expect(root.querySelector(".status-note")?.textContent).toContain("Snapshot saved"));
    expect(fetchWithAuth).toHaveBeenCalledOnce();
    const [url, init] = fetchWithAuth.mock.calls[0]!;
    expect(url).toBe("/api/media_source/local_source/upload");
    expect(init.method).toBe("POST");
    expect(init.body.get("media_content_id")).toBe("media-source://media_source/local/ring-view");
    expect(init.body.get("file").name).toMatch(/_frame_3125ms\.jpg$/);
    expect(init.body.get("file").type).toBe("image/jpeg");
    expect(click).not.toHaveBeenCalled();
    expect(callService).not.toHaveBeenCalled();
  });

  it("rejects a denied media upload without reverting to a camera still", async () => {
    const { root, fetchWithAuth, callService, click } = await recording(true);
    fetchWithAuth.mockResolvedValue(new Response("", {status:403}));
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation(cb => cb(new Blob(["jpeg"], {type:"image/jpeg"})));
    root.querySelector<HTMLButtonElement>(".snapshot-action")!.click();
    await vi.waitFor(() => expect(root.querySelector(".status-note[data-tone=error]")).not.toBeNull());
    expect(fetchWithAuth).toHaveBeenCalledOnce();
    expect(callService).not.toHaveBeenCalled();
    expect(click).not.toHaveBeenCalled();
  });

  it("does not redirect custom or unsafe folders to local media", () => {
    for (const dir of ["/config/www", "/media-private", "/media/../config", "/media/%2f", "/media/?id"]) {
      expect(recordingMediaFolder(dir)).toBeUndefined();
    }
    expect(recordingMediaFolder("/media/foo/bar/")).toBe("media-source://media_source/local/foo/bar");
  });

  it("does not substitute a current camera still for a blocked recording", async () => {
    const { frame, root, drawImage, video, fetchWithAuth, callService, click, dialog } = await recording();
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation(() => {
      throw new DOMException("Tainted canvas", "SecurityError");
    });
    frame.click();
    await dialog.updateComplete;
    expect(drawImage).toHaveBeenCalledWith(video, 0, 0, 640, 360);
    await vi.waitFor(() => expect(root.querySelector(".status-note")?.textContent).toContain("Could not save this recording image"));
    expect(click).not.toHaveBeenCalled();
    expect(fetchWithAuth).not.toHaveBeenCalled();
    expect(callService).not.toHaveBeenCalled();
  });

  it.each(["close", "switch", "replace", "change URL"])("discards a delayed JPEG on %s and prevents duplicates", async action => {
    const { dialog, frame, root, drawImage, video, click, callService } = await recording();
    let finish!: BlobCallback;
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation(cb => { finish = cb; });
    frame.click();
    frame.click();
    expect(drawImage).toHaveBeenCalledTimes(1);
    if (action === "close") dialog.close();
    if (action === "switch") root.querySelector<HTMLButtonElement>(".mode-button.live")!.click();
    if (action === "replace") video.remove();
    if (action === "change URL") Object.defineProperty(video, "currentSrc", { value: "/next.mp4" });
    await dialog.updateComplete;
    finish(new Blob(["jpeg"], { type: "image/jpeg" }));
    await Promise.resolve();
    expect(click).not.toHaveBeenCalled();
    expect(callService).not.toHaveBeenCalled();
  });
});
