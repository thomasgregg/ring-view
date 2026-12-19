import { expect, test } from "@playwright/test";
import { mdiDoorClosed, mdiDoorOpen } from "@mdi/js";
import type { ConfigFormSchema, HomeAssistant, RingViewConfig } from "../../src/types";

test.beforeEach(async ({ page }) => {
  await page.goto("/demo/");
});

test("uses a privacy-safe synthetic image in the card picker", async ({ page }) => {
  await expect(page.locator("ring-view")).toBeAttached();
  await page.evaluate(() => {
    const demoCard = document.querySelector("ring-view") as HTMLElement & {
      hass: unknown;
    };
    const picker = document.createElement("hui-card-picker");
    const card = document.createElement("ring-view");
    card.setConfig({
      recording_entity: "camera.latest_recording",
      live_entity: "camera.live_view",
    });
    card.hass = demoCard.hass as HomeAssistant;
    picker.append(card);
    demoCard.replaceWith(picker);
  });

  const image = page.locator("hui-card-picker ring-view img");
  await expect(image).toBeVisible();
  await expect(image).toHaveAttribute("src", /^(data:image\/webp|\/demo\/camera-preview\.webp)/);
  await expect(image).not.toHaveAttribute("src", /camera-preview\.svg/);
  await expect(page.locator("hui-card-picker ring-view .mode-indicator")).toHaveCount(0);
});

test("uses only camera stills in editor tabs and fullscreen and recovers after an outage", async ({ page }) => {
  await page.goto("/demo/?editor=1&dashboard_controls=1&name=1&aspect=auto&snapshot_button=1");
  const card = page.locator("hui-dialog-edit-card ring-view");
  const image = card.locator(".preview > img");
  const liveStill = /camera-preview\.svg\?camera=camera\.live_view&width=/;
  await expect(image).toHaveAttribute("src", liveStill);
  await expect(card.getByRole("tab", { name: "Live" })).toHaveAttribute("aria-selected", "true");
  await expect(card.locator(".snapshot-camera")).toBeVisible();
  await card.getByRole("tab", { name: "Last recording" }).click();
  await expect(card.locator(".snapshot-camera")).toHaveCount(0);
  await expect(image).toHaveAttribute("src", /camera=camera\.latest_recording/);
  await card.getByRole("tab", { name: "Live" }).click();
  await expect(image).toHaveAttribute("src", liveStill);
  await card.locator(".expand").click();
  const poster = card.locator("dialog img.poster");
  await expect(poster).toHaveAttribute("src", liveStill);
  await page.evaluate(() => window.demoSetEntityState("camera.live_view", "unavailable"));
  await expect(poster).toHaveAttribute("src", /^(data:image\/webp|\/demo\/camera-preview\.webp)/);
  await page.evaluate(() => window.demoSetEntityState("camera.live_view", "idle"));
  await expect(poster).toHaveAttribute("src", liveStill);
  await expect(card.locator("video, ha-camera-stream, ring-view-dialog")).toHaveCount(0);
  expect(await page.evaluate(() => window.demoActiveStreams ?? 0)).toBe(0);
});

test("uses the newest device snapshot without adding a viewer mode", async ({ page }) => {
  await page.goto("/demo/?preview=newest");
  const preview = page.locator("ring-view img");
  await expect(preview).toHaveAttribute("src", /source=snapshot/);
  await page.evaluate(() =>
    window.demoSetEntityState("camera.device_snapshot", "unavailable"),
  );
  await expect(preview).not.toHaveAttribute("src", /source=snapshot/);
  await page.evaluate(() =>
    window.demoSetEntityState("camera.device_snapshot", "idle"),
  );
  await expect(preview).toHaveAttribute("src", /source=snapshot/);
  await page.getByRole("button", { name: /Open Entrance viewer/ }).click();
  await expect(page.getByRole("tab")).toHaveCount(2);
  await expect(page.getByRole("tab", { name: "Last recording" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
});

test("plays without a toolbar and enlarges on a second tap", async ({ page }) => {
  await page.goto("/demo/?dashboard_controls=0&dashboard_tap_action=play&preview=snapshot");
  const inline = page.locator("ring-view-dialog[inline]");
  await expect(inline.locator(".poster")).toHaveAttribute("data-entity-id", "camera.device_snapshot");
  await expect(inline.getByRole("tab")).toHaveCount(0);
  await expect(inline.locator("ring-view-native-camera-adapter")).toHaveCount(0);
  await inline.locator(".initial-start-surface").click();
  await expect(inline.locator("ring-view-native-camera-adapter")).toHaveCount(1);
  await inline.locator(".expand-surface").click();
  await expect(page.locator("ring-view-dialog:not([inline])").getByRole("tab")).toHaveCount(2);
});

test("keeps the toolbar when the picture opens fullscreen directly", async ({ page }) => {
  await page.goto("/demo/?dashboard_controls=1&dashboard_tap_action=fullscreen");
  const inline = page.locator("ring-view-dialog[inline]");
  await expect(inline.getByRole("tab")).toHaveCount(2);
  await expect(inline.locator("ring-view-native-camera-adapter")).toHaveCount(0);
  await inline.locator(".expand-surface").click();
  await expect(page.locator("ring-view-dialog:not([inline])").getByRole("tab")).toHaveCount(2);
});

test("keeps the detected Live stream when an advanced recording override is selected", async ({ page }) => {
  await expect(page.locator("ring-view")).toBeAttached();
  const result = await page.evaluate(async () => {
    const hass = document.querySelector("ring-view")!.hass!;
    const entities = { ...hass.entities };
    for (const id of ["camera.latest_recording", "camera.live_view"]) {
      entities[id] = { ...entities[id]!, device_id: "demo-ring-device" };
    }
    const cardClass = customElements.get("ring-view") as typeof import("../../src/ring-view").RingView;
    const editor = await cardClass.getConfigElement() as HTMLElementTagNameMap["ring-view-editor"];
    editor.hass = { ...hass, entities };
    editor.setConfig({ entity: "camera.live_view" });
    const changes: RingViewConfig[] = [];
    editor.addEventListener("config-changed", event => changes.push((event as CustomEvent).detail.config));
    document.body.replaceChildren(editor);
    await editor.updateComplete;
    const form = editor.shadowRoot!.querySelector("ha-form") as HTMLElement & {
      schema: ConfigFormSchema[]; data: RingViewConfig;
    };
    const sources = () => form.schema.find(field => field.name === "sources")!;
    const initial = form.data.recording_entity;
    form.dispatchEvent(new CustomEvent("value-changed", {
      detail: { value: { ...form.data, recording_entity: "select.front_door_event_select" } },
    }));
    await editor.updateComplete;
    return {
      initial, current: form.data.live_entity, changes,
      root: form.schema.filter(field => field.type !== "expandable").map(field => field.name),
      nested: sources().schema!.slice(0, 5).map(field => field.name),
    };
  });
  expect(result.initial).toBe("camera.latest_recording");
  expect(result.current).toBe("camera.live_view");
  expect(result.root).toEqual(["_camera"]);
  expect(result.nested).toEqual(["live_entity", "recording_entity", "recording_selection", "snapshot_entity", "last_activity_entity"]);
  expect(result.changes).toHaveLength(1);
  expect(result.changes[0]).toMatchObject({
    recording_entity: "select.front_door_event_select", entity: "camera.live_view",
  });
  expect(result.changes[0]).not.toHaveProperty("live_entity");
});

test("progressively reveals related dashboard preview settings", async ({ page }) => {
  await expect(page.locator("ring-view")).toBeAttached();
  const states = await page.evaluate(async () => {
    type FormSchema = {
      name: string;
      required?: boolean;
      schema?: FormSchema[];
    };
    type Editor = HTMLElement & {
      hass: HomeAssistant;
      setConfig: (config: Record<string, unknown>) => void;
      updateComplete: Promise<unknown>;
    };
    const demoCard = document.querySelector("ring-view") as HTMLElement & {
      hass: HomeAssistant;
    };
    const cardClass = customElements.get("ring-view") as CustomElementConstructor & {
      getConfigElement: () => Promise<Editor>;
    };
    const editor = await cardClass.getConfigElement();
    editor.hass = demoCard.hass;
    editor.setConfig({
      snapshot_entity: "camera.snapshot",
      recording_entity: "camera.latest_recording",
      live_entity: "camera.live_view",
    });
    document.body.replaceChildren(editor);
    await editor.updateComplete;

    const form = editor.shadowRoot?.querySelector("ha-form") as HTMLElement & {
      schema: FormSchema[];
    };
    const visiblePreviewFields = () =>
      form.schema
        .find(field => field.name === "dashboard")!.schema!.map((field) => ({
          name: field.name,
          required: field.required ?? false,
        }));
    const snapshotRequired = () => form.schema
      .find((field) => field.name === "sources")
      ?.schema?.find((field) => field.name === "snapshot_entity")
      ?.required ?? false;
    const current = () => ({
      preview: visiblePreviewFields(),
      snapshotRequired: snapshotRequired(),
    });
    const result = { initial: current() } as Record<
      string,
      ReturnType<typeof current>
    >;

    for (const source of ["snapshot", "newest"]) {
      form.dispatchEvent(
        new CustomEvent("value-changed", {
          detail: {
            value: {
              recording_entity: "camera.latest_recording",
              live_entity: "camera.live_view",
              preview_source: source,
            },
          },
          bubbles: true,
          composed: true,
        }),
      );
      await editor.updateComplete;
      result[source] = current();
    }
    return result;
  });

  expect(states).toEqual({
    initial: {
      preview: [
        { name: "dashboard_controls", required: false },
        { name: "opening_view", required: true },
        { name: "dashboard_autoplay", required: false },
        { name: "dashboard_tap_action", required: true },
        { name: "preview_source", required: true },
      ],
      snapshotRequired: false,
    },
    snapshot: {
      preview: [
        { name: "dashboard_controls", required: false },
        { name: "opening_view", required: true },
        { name: "dashboard_autoplay", required: false },
        { name: "dashboard_tap_action", required: true },
        { name: "preview_source", required: true },
      ],
      snapshotRequired: true,
    },
    newest: {
      preview: [
        { name: "dashboard_controls", required: false },
        { name: "opening_view", required: true },
        { name: "dashboard_autoplay", required: false },
        { name: "dashboard_tap_action", required: true },
        { name: "preview_source", required: true },
      ],
      snapshotRequired: true,
    },
  });
});

test("places recording sound choices beside the playback behavior they control", async ({ page }) => {
  await expect(page.locator("ring-view")).toBeAttached();
  const editorFlow = await page.evaluate(async () => {
    type FormSchema = { name: string; schema?: FormSchema[] };
    type Editor = HTMLElement & {
      hass: HomeAssistant;
      setConfig: (config: Record<string, unknown>) => void;
      updateComplete: Promise<unknown>;
    };
    const demoCard = document.querySelector("ring-view") as HTMLElement & {
      hass: HomeAssistant;
    };
    const cardClass = customElements.get("ring-view") as CustomElementConstructor & {
      getConfigElement: () => Promise<Editor>;
    };
    const editor = await cardClass.getConfigElement();
    editor.hass = demoCard.hass;
    editor.setConfig({
      recording_entity: "camera.latest_recording",
      live_entity: "camera.live_view",
      dashboard_behavior: "interactive",
    });
    document.body.replaceChildren(editor);
    await editor.updateComplete;
    const form = editor.shadowRoot?.querySelector("ha-form") as HTMLElement & {
      schema: FormSchema[];
      computeLabel: (schema: FormSchema) => string;
    };
    const dashboard = form.schema.find(field => field.name === "dashboard")!.schema!;
    const viewer = form.schema.find((field) => field.name === "playback")!.schema!;
    const recording = viewer.find((field) => field.name === "recording_muted")!;
    const live = viewer.find((field) => field.name === "live_muted")!;
    const dashboardRecording = viewer.find(
      (field) => field.name === "dashboard_recording_muted",
    )!;
    const dashboardLive = viewer.find(
      (field) => field.name === "dashboard_live_muted",
    )!;
    return {
      dashboard: dashboard.map((field) => field.name),
      viewer: viewer.map((field) => field.name),
      recordingLabel: form.computeLabel(recording),
      liveLabel: form.computeLabel(live),
      dashboardRecordingLabel: form.computeLabel(dashboardRecording),
      dashboardLiveLabel: form.computeLabel(dashboardLive),
    };
  });

  expect(editorFlow).toEqual({
    dashboard: [
      "dashboard_controls", "dashboard_control_layout", "opening_view", "dashboard_autoplay", "dashboard_tap_action", "preview_source",
    ],
    viewer: [
      "_audio_dashboard", "dashboard_recording_muted", "dashboard_live_muted",
      "_before_fullscreen", "_fullscreen",
      "fullscreen_autoplay_recording",
      "recording_muted",
      "live_muted",
    ],
    recordingLabel: "Mute recordings",
    liveLabel: "Mute Live",
    dashboardRecordingLabel: "Mute recordings",
    dashboardLiveLabel: "Mute Live",
  });
});

test("allows editing the expanded name independently of dashboard visibility", async ({
  page,
}) => {
  await expect(page.locator("ring-view")).toBeAttached();
  const appearance = await page.evaluate(async () => {
    type FormSchema = {
      name: string;
      schema?: FormSchema[];
      selector?: Record<string, unknown>;
    };
    type Editor = HTMLElement & {
      hass: HomeAssistant;
      setConfig: (config: Record<string, unknown>) => void;
      updateComplete: Promise<unknown>;
    };
    const demoCard = document.querySelector("ring-view") as HTMLElement & {
      hass: HomeAssistant;
    };
    const cardClass = customElements.get("ring-view") as CustomElementConstructor & {
      getConfigElement: () => Promise<Editor>;
    };
    const editor = await cardClass.getConfigElement();
    editor.hass = demoCard.hass;
    editor.setConfig({
      recording_entity: "camera.latest_recording",
      live_entity: "camera.live_view",
    });
    document.body.replaceChildren(editor);
    await editor.updateComplete;
    const form = editor.shadowRoot?.querySelector("ha-form") as HTMLElement & {
      schema: FormSchema[];
      computeLabel: (schema: FormSchema) => string;
      computeHelper: (schema: FormSchema) => string;
    };
    const section = form.schema.find((field) => field.name === "card_appearance");
    const activity = form.schema.find(field => field.name === "sources")?.schema?.find(
      (field) => field.name === "last_activity_entity",
    );
    const hiddenNameFields = section?.schema?.map((field) => field.name);
    form.dispatchEvent(
      new CustomEvent("value-changed", {
        detail: {
          value: {
            recording_entity: "camera.latest_recording",
            live_entity: "camera.live_view",
            show_name: true,
          },
        },
        bubbles: true,
        composed: true,
      }),
    );
    await editor.updateComplete;
    const updatedSection = form.schema.find(
      (field) => field.name === "card_appearance",
    );
    return {
      hiddenNameFields,
      visibleNameFields: updatedSection?.schema?.map((field) => field.name),
      selector: activity?.selector,
      label: activity ? form.computeLabel(activity) : undefined,
      helper: activity ? form.computeHelper(activity) : undefined,
    };
  });

  expect(appearance).toEqual({
    hiddenNameFields: [
      "show_name",
      "name",
      "show_pip_button",
      "",
    ],
    visibleNameFields: [
      "show_name",
      "name",
      "show_pip_button",
      "",
    ],
    selector: {
      entity: {
        filter: [
          { domain: "sensor" },
          { domain: "event" },
          { domain: "input_datetime" },
          { domain: "binary_sensor" },
        ],
      },
    },
    label: "Last activity",
    helper: undefined,
  });
});

test("keeps an interactive dashboard idle until the user chooses media", async ({
  page,
}) => {
  await page.goto(
    "/demo/?dashboard=interactive&door=1&dashboard_door=1"
      + "&live_platform=generic&delay=1500",
  );

  await expect(page.getByRole("region", { name: "Camera view" })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("tab", { name: "Last recording" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(page.getByRole("tab", { name: "Live" })).toHaveAttribute(
    "aria-selected",
    "false",
  );
  await expect(page.getByRole("button", { name: "Play last recording" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Play last recording" })).toHaveCSS(
    "background-color",
    "rgba(0, 0, 0, 0)",
  );
  await expect(page.locator("ring-view ring-view-dialog .play-recording")).toHaveCount(0);
  expect(await page.evaluate(() => window.demoActiveStreams ?? 0)).toBe(0);

  const mediaFrame = page.locator("ring-view ring-view-dialog .media-frame");
  const frameBox = await mediaFrame.boundingBox();
  if (!frameBox) throw new Error("Inline media surface was not visible");
  await page.mouse.click(frameBox.x + 18, frameBox.y + frameBox.height - 18);
  await expect.poll(() => page.evaluate(() => window.demoActiveStreams ?? 0)).toBe(1);
  await expect(page.getByRole("tab", { name: "Last recording" })).toHaveAttribute(
    "aria-selected",
    "true",
  );

  await page.getByRole("tab", { name: "Live" }).click();
  const door = page.locator("ring-view ring-view-dialog .door-action");
  await expect(door).toBeAttached();
  await expect(door).toBeDisabled();
  await expect(door).toHaveText("Unlock");
  await expect(door).toHaveAccessibleName("Unlock available after live video connects");
  await expect(page.getByRole("img", { name: "Synthetic demo camera media" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Hold to unlock" })).toBeEnabled();
});

test("offers the two snapshot destinations from the dashboard and expanded camera icons", async ({ page }) => {
  await page.goto(
    "/demo/?dashboard=interactive&snapshot_button=1&live_platform=generic&door=1&dashboard_door=1",
  );

  await expect(page.getByRole("tab", { name: "Last recording" })).toHaveAttribute("aria-selected", "true");
  await expect(page.locator(".snapshot-camera, #viewer-menu")).toHaveCount(0);
  await page.getByRole("tab", { name: "Live" }).click();
  const snapshot = page.getByRole("button", { name: "Snapshot options" });
  await expect(snapshot).toBeVisible();
  await snapshot.click();
  await expect(page.getByRole("menuitem")).toHaveCount(2);
  await expect(page.locator(".snapshot-preview")).toHaveText("Live snapshot");
  await page.getByRole("menuitem", { name: "Save to Home Assistant" }).click();
  await expect(page.locator(".status-note[data-source=snapshot]")).toHaveText("Snapshot saved");
  await expect(page.locator(".status-note[data-source=snapshot][data-tone=error]")).toHaveCount(0);

  await page.locator("ring-view").evaluate((element) => {
    const card = element as HTMLElement & {
      hass?: {
        callService?: (domain: string, service: string) => Promise<void>;
      };
    };
    if (!card.hass) throw new Error("Demo Home Assistant object unavailable");
    card.hass.callService = async (domain, service) => {
      if (domain === "button" && service === "press") {
        window.demoRefreshSnapshot();
        return;
      }
      throw new Error("Cannot write image to file");
    };
  });
  await page.getByRole("button", { name: "Open fullscreen camera viewer" }).click();
  await page.getByRole("button", { name: "Snapshot options" }).click();
  await page.getByRole("menuitem", { name: "Save to Home Assistant" }).click();
  const feedback = page.locator("ring-view-dialog .status-note[data-source=snapshot]");
  const mediaFrame = page.locator("ring-view-dialog .media-frame");
  const visitorDock = page.locator("ring-view-dialog .visitor-action-dock");
  await expect(feedback).toHaveText(
    "Home Assistant cannot write to the snapshot folder.",
  );
  await expect(visitorDock).toBeVisible();
  const [feedbackBox, frameBox, visitorBox] = await Promise.all([
    feedback.boundingBox(),
    mediaFrame.boundingBox(),
    visitorDock.boundingBox(),
  ]);
  if (!feedbackBox || !frameBox || !visitorBox) {
    throw new Error("Snapshot feedback geometry unavailable");
  }
  expect(feedbackBox.x).toBeGreaterThanOrEqual(frameBox.x + 8);
  expect(feedbackBox.x).toBeLessThan(frameBox.x + frameBox.width / 2);
  expect(feedbackBox.y).toBeGreaterThanOrEqual(frameBox.y + 8);
  expect(feedbackBox.y).toBeLessThan(frameBox.y + frameBox.height / 2);
  expect(feedbackBox.y + feedbackBox.height).toBeLessThan(visitorBox.y);

  const calls = await page.evaluate(() => window.demoDoorCalls ?? []);
  expect(calls).toHaveLength(2);
  expect(calls[0]).toMatchObject({
    domain: "button",
    service: "press",
    target: { entity_id: "button.device_take_snapshot" },
  });
  expect(calls[1]).toMatchObject({
    domain: "camera",
    service: "snapshot",
    target: { entity_id: "camera.device_snapshot" },
  });
  expect(calls[1]?.serviceData.filename).toMatch(
    /^\/media\/ring-view\/entrance_\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}-\d{3}\.jpg$/,
  );

  await page.locator("ring-view-dialog").getByRole("tab", { name: "Last recording" }).click();
  const viewer = page.getByRole("dialog");
  await expect(viewer.locator(".snapshot-camera, #viewer-menu")).toHaveCount(0);
});

test("keeps viewer-only door access out of the dashboard", async ({
  page,
}) => {
  await page.goto(
    "/demo/?dashboard=interactive&dashboard_start=live&door=1&live_platform=generic",
  );

  await expect(page.getByRole("img", { name: "Synthetic demo camera media" })).toBeVisible();
  await expect(page.locator("ring-view ring-view-dialog .door-action")).toHaveCount(0);
});

test("shows dashboard-only door controls without carrying them into fullscreen", async ({ page }) => {
  await page.goto("/demo/?dashboard=interactive&dashboard_start=live&door=1&dashboard_door=only&live_platform=generic");
  const inline = page.locator("ring-view ring-view-dialog");
  await expect(inline.locator(".door-action")).toBeVisible();
  await inline.locator(".expand").click();
  const viewer = page.getByRole("dialog");
  await expect(viewer).toBeVisible();
  await expect(viewer.locator(".door-action")).toHaveCount(0);
  expect(await page.evaluate(() => window.demoDoorCalls ?? [])).toEqual([]);
});

test("keeps the inline action dock consistently sized across card widths", async ({
  page,
}) => {
  await page.goto(
    "/demo/?dashboard=interactive&dashboard_start=live&two_way_audio=1&door=1&dashboard_door=1&door_action=open",
  );

  const root = page.locator("#card-root");
  await root.evaluate((element) => {
    (element as HTMLElement).style.height = "280px";
  });
  const dock = page.locator("ring-view ring-view-dialog .visitor-action-dock");
  await expect(dock).toBeVisible();

  const measureAt = async (width: number) => {
    await root.evaluate((element, value) => {
      (element as HTMLElement).style.width = `${value}px`;
    }, width);
    await page.evaluate(() => new Promise(requestAnimationFrame));
    return dock.evaluate((element) => {
      const talkButton = element.querySelector<HTMLElement>(".talk-action")!;
      const doorButton = element.querySelector<HTMLElement>(".door-action")!;
      const label = talkButton.querySelector<HTMLElement>("span");
      const dockBox = element.getBoundingClientRect();
      const doorBox = doorButton.getBoundingClientRect();
      const talkBox = talkButton.getBoundingClientRect();
      const style = getComputedStyle(talkButton);
      const icon = talkButton.querySelector("svg")?.getBoundingClientRect();
      return {
        dockWidth: dockBox.width,
        doorWidth: doorBox.width,
        font: Number.parseFloat(style.fontSize),
        gap: doorBox.x - (talkBox.x + talkBox.width),
        height: talkBox.height,
        icon: icon?.width ?? 0,
        labelDisplay: label ? getComputedStyle(label).display : "missing",
        talkWidth: talkBox.width,
      };
    });
  };

  const narrow = await measureAt(300);
  const compact = await measureAt(360);
  const roomy = await measureAt(720);
  expect(narrow.labelDisplay).toBe("none");
  expect(narrow.talkWidth).toBe(48);
  expect(narrow.doorWidth).toBe(48);
  expect(narrow.dockWidth).toBe(98);
  expect(narrow.gap + 6).toBe(8);
  expect(compact.labelDisplay).not.toBe("none");
  expect(compact.talkWidth).toBeGreaterThan(48);
  expect(compact.doorWidth).toBeGreaterThan(48);
  expect(compact.dockWidth).toBeCloseTo(compact.talkWidth + compact.doorWidth + 2, 0);
  expect(compact.dockWidth).toBeLessThanOrEqual(360);
  expect(compact.gap + 6).toBeCloseTo(8, 0);
  expect(compact.height).toBeGreaterThanOrEqual(44);
  expect(roomy.font).toBe(compact.font);
  expect(roomy.height).toBe(compact.height);
  expect(roomy.icon).toBe(compact.icon);

  const [cardBox, dockBox] = await Promise.all([
    page.locator("ring-view").boundingBox(),
    dock.boundingBox(),
  ]);
  if (!cardBox || !dockBox) throw new Error("Inline dock geometry unavailable");
  expect(dockBox.x).toBeGreaterThanOrEqual(cardBox.x);
  expect(dockBox.x + dockBox.width).toBeLessThanOrEqual(cardBox.x + cardBox.width);
});

test("keeps the badge clear of disabled visitor controls on short and tall cards", async ({
  page,
}) => {
  await page.goto(
    "/demo/?dashboard=interactive&dashboard_start=live&two_way_audio=1&door=1&dashboard_door=1&door_action=open&delay=8000",
  );

  const card = page.locator("ring-view");
  await card.evaluate((element) => {
    element.style.width = "420px";
    element.style.height = "180px";
  });

  const state = card.locator(".media-badge[data-status=connecting]");
  const dock = card.locator(".visitor-action-dock");
  const door = card.locator(".door-action");
  await expect(state).toBeVisible();
  await expect(dock).toBeVisible();
  await expect(door).toBeDisabled();
  await expect(door).toHaveText("Open");
  await expect(door).toHaveAttribute("title", "Open door available after live video connects");

  const [stateBox, cardBox] = await Promise.all([
    state.boundingBox(),
    card.boundingBox(),
  ]);
  if (!stateBox || !cardBox) throw new Error("Inline loading geometry unavailable");
  expect(stateBox.y + stateBox.height).toBeLessThan((await dock.boundingBox())!.y);
  expect(stateBox.y).toBeGreaterThanOrEqual(cardBox.y);
  expect(stateBox.y + stateBox.height).toBeLessThanOrEqual(cardBox.y + cardBox.height);

  await card.evaluate((element) => {
    element.style.height = "280px";
  });
  await expect(dock).toBeVisible();
  const roomyStateBox = await state.boundingBox();
  const dockBox = await dock.boundingBox();
  if (!roomyStateBox || !dockBox) throw new Error("Roomy loading geometry unavailable");
  expect(roomyStateBox.y + roomyStateBox.height).toBeLessThan(dockBox.y);
});

test("stops inline media before expanding and resumes it after fullscreen closes", async ({
  page,
}) => {
  await page.goto(
    "/demo/?dashboard=interactive&dashboard_start=live&live_platform=generic",
  );
  await expect(page.getByRole("img", { name: "Synthetic demo camera media" })).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.demoActiveStreams ?? 0)).toBe(1);

  await page.getByRole("button", { name: "Open fullscreen camera viewer" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.demoActiveStreams ?? 0)).toBe(1);
  expect(await page.evaluate(() => window.demoPeakStreams ?? 0)).toBe(1);

  await page.getByRole("button", { name: "Close camera viewer" }).click();
  await expect(page.getByRole("region", { name: "Camera view" })).toBeVisible();
  await expect(page.getByRole("img", { name: "Synthetic demo camera media" })).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.demoActiveStreams ?? 0)).toBe(1);
  expect(await page.evaluate(() => window.demoPeakStreams ?? 0)).toBe(1);
});

test("restores an interactive card immediately after its dashboard view reconnects", async ({
  page,
}) => {
  await page.goto("/demo/?dashboard=interactive&dashboard_start=recording");
  const inlineViewer = page.locator("ring-view ring-view-dialog[inline]");
  await expect(inlineViewer.getByRole("region", { name: "Camera view" })).toBeVisible();
  await expect(inlineViewer.getByRole("img", { name: "Synthetic demo camera media" })).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.demoActiveStreams ?? 0)).toBe(1);

  await page.evaluate(() => {
    const viewState = window as Window & { detachedRingView?: HTMLElement };
    viewState.detachedRingView = document.querySelector("ring-view") ?? undefined;
    viewState.detachedRingView?.remove();
  });
  await expect.poll(() => page.evaluate(() => window.demoActiveStreams ?? 0)).toBe(0);

  await page.evaluate(() => {
    const viewState = window as Window & { detachedRingView?: HTMLElement };
    const root = document.querySelector("#card-root");
    if (!root || !viewState.detachedRingView) throw new Error("Detached card unavailable");
    root.append(viewState.detachedRingView);
  });

  await expect(inlineViewer.getByRole("region", { name: "Camera view" })).toBeVisible({
    timeout: 1_000,
  });
  await expect(inlineViewer.getByRole("img", { name: "Synthetic demo camera media" })).toBeVisible({
    timeout: 1_000,
  });
  await expect.poll(
    () => page.evaluate(() => window.demoActiveStreams ?? 0),
    { timeout: 1_000 },
  ).toBe(1);
});

test("keeps one Live session when duplicate interactive cards share a camera", async ({
  page,
}) => {
  await page.goto(
    "/demo/?dashboard=interactive&dashboard_start=live&live_platform=generic",
  );
  await expect(page.getByRole("img", { name: "Synthetic demo camera media" })).toBeVisible();

  await page.evaluate(() => {
    const first = document.querySelector("ring-view") as HTMLElement & {
      hass: HomeAssistant;
    };
    const root = document.querySelector<HTMLElement>("#card-root")!;
    root.style.display = "grid";
    root.style.gridTemplateColumns = "repeat(2, minmax(0, 1fr))";
    root.style.gap = "12px";
    const second = document.createElement("ring-view");
    second.setConfig({
      recording_entity: "camera.latest_recording",
      live_entity: "camera.live_view",
      dashboard_behavior: "interactive",
      dashboard_start: "live",
    });
    second.hass = first.hass;
    root.append(second);
  });

  const cards = page.locator("ring-view");
  await expect(cards).toHaveCount(2);
  await expect(cards.nth(1).getByRole("button", { name: "Resume live view" })).toBeVisible();
  expect(await page.evaluate(() => window.demoActiveStreams ?? 0)).toBe(1);
  expect(await page.evaluate(() => window.demoPeakStreams ?? 0)).toBe(1);

  await cards.nth(1).getByRole("button", { name: "Resume live view" }).click();
  await expect(cards.nth(0).getByRole("button", { name: "Resume live view" })).toBeVisible();
  await expect(cards.nth(1).getByRole("img", { name: "Synthetic demo camera media" })).toBeVisible();
  expect(await page.evaluate(() => window.demoActiveStreams ?? 0)).toBe(1);
  expect(await page.evaluate(() => window.demoPeakStreams ?? 0)).toBe(1);
});

test("never connects or exposes actions in the Home Assistant edit preview", async ({
  page,
}) => {
  await expect(page.locator("ring-view")).toBeAttached();
  await page.evaluate(() => {
    const card = document.querySelector("ring-view") as HTMLElement & {
      preview: boolean;
      setConfig: (config: RingViewConfig) => void;
    };
    card.preview = true;
    card.setConfig({
      recording_entity: "camera.latest_recording",
      live_entity: "camera.live_view",
      dashboard_behavior: "interactive",
      dashboard_start: "live",
      two_way_audio: true,
      door_entity: "lock.front_door",
      door_control_location: "dashboard_and_viewer",
    });
  });

  await expect(page.locator("ring-view img")).toBeVisible();
  await expect(page.locator("ring-view ring-view-dialog")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Open Entrance viewer/ })).toHaveCount(0);
  expect(await page.evaluate(() => window.demoActiveStreams ?? 0)).toBe(0);
  expect(await page.evaluate(() => window.demoDoorCalls ?? [])).toHaveLength(0);
});

test("falls back to native live playback without talkback for a generic camera", async ({
  page,
}) => {
  await page.goto(
    "/demo/?mode=live&two_way_audio=1&live_platform=generic",
  );
  await page.getByRole("button", { name: /Open Entrance viewer/ }).click();

  await expect(page.locator("ring-view-native-camera-adapter")).toBeVisible();
  await expect(page.locator("ring-view-ring-webrtc-player")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Hold to talk" })).toHaveCount(0);
  await expect(page.getByRole("img", { name: "Synthetic demo camera media" })).toBeVisible();
});

test("shows a compact loading badge without a spinner while a direct recording is pending", async ({ page }) => {
  await page.route("**/pending-recording.mp4", async () => undefined);
  await page.goto("/demo/?recording_video=pending");
  await page.getByRole("button", { name: /Open Entrance viewer/ }).click();

  const recording = page.locator("video.video-fallback.pending");
  await expect(recording).toBeAttached();
  await expect(recording).toHaveCSS("opacity", "0");
  await expect(page.locator(".spinner, .loading-state")).toHaveCount(0);
  await expect(page.locator(".toolbar-status")).toHaveText("Loading…");
});

test("refreshes a Ring-MQTT Event Select before mounting its recording", async ({ page }) => {
  await page.route("**/pending-recording.mp4?event=*", async () => undefined);
  await page.goto("/demo/?recording_source=mqtt&mqtt_recording=missing");
  await page.getByRole("button", { name: /Open Entrance viewer/ }).click();

  const recording = page.locator("video.video-fallback");
  await expect(recording).toBeAttached();
  await expect(recording).toHaveAttribute("src", /pending-recording\.mp4\?event=/);
  await expect(page.locator("ring-view-native-camera-adapter")).toHaveCount(0);
  await expect(page.locator(".media-frame > img.poster")).toHaveAttribute(
    "src",
    /source=snapshot/,
  );
  await expect.poll(async () => page.evaluate(() =>
    (window.demoDoorCalls ?? []).filter(
      (call) => call.domain === "select" && call.service === "select_option",
    ).length,
  )).toBe(1);
});

test("selects the newest Ring-MQTT event category before playback", async ({
  page,
}) => {
  await page.route("**/pending-recording.mp4?event=*", async () => undefined);
  await page.goto(
    "/demo/?recording_source=mqtt&activity=1&activity_category=on_demand",
  );
  await page.getByRole("button", { name: /Open Entrance viewer/ }).click();

  await expect.poll(async () => page.evaluate(() =>
    (window.demoDoorCalls ?? []).filter(
      (call) => call.domain === "select" && call.service === "select_option",
    ).length
  )).toBe(1);
  const selectedOption = await page.evaluate(() =>
    (window.demoDoorCalls ?? []).find(
      (call) => call.domain === "select" && call.service === "select_option",
    )?.serviceData.option
  );
  expect(selectedOption).toBe("On-demand 1");
  await expect(page.locator("video.video-fallback")).toHaveAttribute(
    "src",
    /pending-recording\.mp4\?event=/,
  );
});

test("tries Ring-MQTT's direct event delivery path first on every browser without changing audio", async ({
  page,
}) => {
  await page.route("**/pending-recording.mp4?event=*", async () => undefined);
  await page.goto("/demo/?recording_source=mqtt");
  await page.getByRole("button", { name: /Open Entrance viewer/ }).click();

  const recording = page.locator("video.video-fallback");
  await expect(recording).toBeAttached();
  const calls = await page.evaluate(() =>
    (window.demoDoorCalls ?? []).filter(
      (call) => call.domain === "select" && call.service === "select_option",
    )
  );
  expect(calls).toHaveLength(0);
  await expect.poll(() => recording.evaluate(
    (element) => (element as HTMLVideoElement).muted,
  )).toBe(false);
});

test("keeps fullscreen and dashboard recording mute preferences independent", async ({ page }) => {
  await page.route("**/pending-recording.mp4", async () => undefined);
  await page.goto("/demo/?recording_video=pending&recording_muted=1");
  await page.getByRole("button", { name: /Open Entrance viewer/ }).click();
  const fullscreenRecording = page.locator("video.video-fallback");
  await expect(fullscreenRecording).toBeAttached();
  expect(await fullscreenRecording.evaluate((element) => {
    const video = element as HTMLVideoElement;
    return {
      muted: video.muted,
      defaultMuted: video.defaultMuted,
      mutedAttribute: video.hasAttribute("muted"),
    };
  })).toEqual({
    muted: true,
    defaultMuted: true,
    mutedAttribute: true,
  });

  await page.goto(
    "/demo/?recording_video=pending&dashboard=interactive&dashboard_start=recording"
      + "&dashboard_recording_muted=0",
  );
  await expect.poll(() => page.locator("ring-view-dialog[inline] video.video-fallback").evaluate(
    (element) => (element as HTMLVideoElement).muted,
  )).toBe(false);

  await page.goto(
    "/demo/?recording_video=pending&dashboard=interactive&dashboard_start=recording",
  );
  await expect.poll(() => page.locator("ring-view-dialog[inline] video.video-fallback").evaluate(
    (element) => (element as HTMLVideoElement).muted,
  )).toBe(true);
});

test("keeps card and viewer geometry identical across provider profiles", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("**/pending-recording.mp4?event=*", async () => undefined);
  const profiles = [
    "/demo/?name=1&activity=1&door=1&door_visibility=all",
    "/demo/?recording_source=mqtt&name=1&activity=1&activity_source=mqtt&door=1&door_visibility=all",
  ];
  const measurements: Array<Record<string, number[]>> = [];

  for (const profile of profiles) {
    await page.goto(profile + "&snapshot_button=1");
    const cardBox = await page.locator("ring-view ha-card").boundingBox();
    await page.getByRole("button", { name: /Open Entrance viewer/ }).click();
    const directRecording = page.locator("video.video-fallback");
    const nativeRecording = page.locator("ring-view-native-camera-adapter");
    await expect(directRecording.or(nativeRecording)).toBeAttached();
    if (await directRecording.count()) {
      await directRecording.evaluate((element) => {
        const video = element as HTMLVideoElement;
        // Match the native image fixture. Metadata is ready but no video track is present.
        Object.defineProperty(video, "readyState", { value: HTMLMediaElement.HAVE_METADATA });
        video.play = () => {
          video.dispatchEvent(new Event("play"));
          return Promise.resolve();
        };
        video.dispatchEvent(new Event("canplay"));
      });
    } else {
      await expect(
        page.getByRole("img", { name: "Synthetic demo camera media" }),
      ).toBeVisible();
    }
    // The central layer no longer signals pending media. Wait for the
    // recording age to replace Loading and the temporary PiP action to leave.
    const viewer = page.locator("ring-view-dialog");
    await expect(viewer.locator(".toolbar-status[data-status], .state-layer")).toHaveCount(0);
    await expect(viewer.locator(".viewer-header ring-view-activity-time")).toBeVisible();
    await expect(viewer.locator(".pip-action")).toHaveCount(0);
    await expect(viewer.locator(".snapshot-camera")).toHaveCount(0);
    await expect(viewer.locator(".chrome-action")).toHaveCount(1);

    const selectors = {
      dialog: "ring-view-dialog .dialog",
      media: "ring-view-dialog .media-frame",
      modes: "ring-view-dialog .mode-switch",
      title: "ring-view-dialog .viewer-heading",
      headerActions: "ring-view-dialog .viewer-actions",
      chromeAction: "ring-view-dialog .chrome-action.close",
      visitor: "ring-view-dialog .visitor-action-dock",
    };
    const boxes: Record<string, number[]> = {
      card: [cardBox!.x, cardBox!.y, cardBox!.width, cardBox!.height],
    };
    const dialogBox = await page.locator(selectors.dialog).boundingBox();
    for (const [name, selector] of Object.entries(selectors)) {
      const box = await page.locator(selector).boundingBox();
      if (!box || !dialogBox) throw new Error(`Missing ${name} geometry`);
      boxes[name] = [
        Math.round((box.x - dialogBox.x) * 10) / 10,
        Math.round((box.y - dialogBox.y) * 10) / 10,
        Math.round(box.width * 10) / 10,
        Math.round(box.height * 10) / 10,
      ];
    }
    measurements.push(boxes);
  }

  expect(measurements[1]).toEqual(measurements[0]);
});

test("keeps direct-recording controls visible while paused or ended", async ({
  page,
}) => {
  await page.route("**/pending-recording.mp4", async () => undefined);
  await page.goto("/demo/?recording_video=pending");
  await page.getByRole("button", { name: /Open Entrance viewer/ }).click();

  const recording = page.locator("video.video-fallback");
  await recording.evaluate((element) => {
    const video = element as HTMLVideoElement;
    video.defaultPlaybackRate = 2;
    video.playbackRate = 2;
    video.dispatchEvent(new Event("ratechange"));
  });
  await expect.poll(() => recording.evaluate((element) => ({
    defaultPlaybackRate: (element as HTMLVideoElement).defaultPlaybackRate,
    playbackRate: (element as HTMLVideoElement).playbackRate,
  }))).toEqual({ defaultPlaybackRate: 1, playbackRate: 1 });
  await recording.evaluate((element) => {
    const video = element as HTMLVideoElement;
    let currentTime = 0;
    Object.defineProperty(video, "currentTime", {
      configurable: true,
      get: () => currentTime,
      set: (value: number) => { currentTime = value; },
    });
    video.play = () => {
      video.dataset.playCount = String(Number(video.dataset.playCount ?? "0") + 1);
      video.dispatchEvent(new Event("play"));
      return Promise.resolve();
    };
    video.pause = () => video.dispatchEvent(new Event("pause"));
    video.dispatchEvent(new Event("canplay"));
  });
  await expect(recording).not.toHaveClass(/pending/);

  await recording.evaluate((element) => (element as HTMLVideoElement).pause());
  await page.waitForTimeout(3_000);
  await expect.poll(
    () => recording.evaluate((element) => (element as HTMLVideoElement).controls),
    { timeout: 5_000 },
  ).toBe(true);
  await expect(recording).not.toHaveClass(/controls-hidden/);

  await recording.evaluate((element) => {
    const video = element as HTMLVideoElement;
    video.currentTime = 24;
    video.dispatchEvent(new Event("ended"));
  });
  await expect.poll(
    () => recording.evaluate((element) => (element as HTMLVideoElement).controls),
    { timeout: 5_000 },
  ).toBe(true);
  await expect(recording).not.toHaveClass(/controls-hidden/);
});

test("renders labelled Talk and door access as independent action pills", async ({ page }) => {
  await page.goto(
    "/demo/?mode=live&two_way_audio=1&door=1&door_action=open",
  );
  await page.getByRole("button", { name: /Open Entrance viewer/ }).click();

  const dock = page.locator(".visitor-action-dock");
  const talk = dock.getByRole("button", { name: "Connecting…" });
  const door = dock.getByRole("button", { name: "Open door available after live video connects" });
  await expect(door).toBeDisabled();
  await expect(dock).toBeVisible();
  await expect(talk).toBeDisabled();
  await expect(door).toBeVisible();
  await expect(dock).toHaveCSS("height", "48px");
  await expect(dock).toHaveCSS("padding-left", "0px");
  await expect(dock).toHaveCSS("padding-right", "0px");
  await expect(dock).toHaveCSS("border-top-width", "0px");
  await expect(dock).toHaveCSS("box-shadow", "none");
  await expect(dock).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(dock).toHaveCSS("pointer-events", "none");
  for (const action of [talk, door]) {
    expect(await action.evaluate(el => getComputedStyle(el, "::before").backgroundColor))
      .toBe("rgba(0, 0, 0, 0.45)");
  }
  await expect(talk).toHaveCSS("pointer-events", "auto");
  await expect(door).toHaveCSS("pointer-events", "auto");
  const divider = dock.locator(".visitor-action-divider");
  await expect(divider).toHaveCount(0);
  await expect(talk).toHaveCSS("border-top-left-radius", "999px");
  await expect(talk).toHaveCSS("border-top-right-radius", "999px");
  await expect(door).toHaveCSS("border-top-left-radius", "999px");
  await expect(door).toHaveCSS("border-top-right-radius", "999px");

  const [talkBox, doorBox] = await Promise.all([
    talk.boundingBox(),
    door.boundingBox(),
  ]);
  if (!talkBox || !doorBox) throw new Error("Action button geometry unavailable");
  expect(talkBox.height).toBe(48);
  expect(doorBox.height).toBe(48);
  await expect(talk).toHaveText("Talk");
  await expect(door).toHaveText("Open");
  expect(talkBox.width).toBeLessThan(doorBox.width);
  for (const control of [talk, door]) {
    await expect(control).toHaveCSS("padding-left", "16px");
    await expect(control).toHaveCSS("padding-right", "16px");
  }
  expect(doorBox.x - (talkBox.x + talkBox.width) + 6).toBeCloseTo(8, 0);

  const dockBox = await dock.boundingBox();
  const viewport = page.viewportSize();
  if (!dockBox || !viewport) throw new Error("Action dock geometry unavailable");
  expect(dockBox.width).toBeCloseTo(talkBox.width + doorBox.width + 2, 0);
  expect(dockBox.x).toBeGreaterThanOrEqual(0);
  expect(dockBox.x + dockBox.width).toBeLessThanOrEqual(viewport.width);
});

test("requires a complete hold before opening the configured door", async ({ page }) => {
  await page.goto("/demo/?mode=live&door=1&door_action=open");
  await page.getByRole("button", { name: /Open Entrance viewer/ }).click();
  const door = page.getByRole("button", { name: "Hold to open" });
  const box = await door.boundingBox();
  if (!box) throw new Error("Door control was not visible");

  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(700);
  await page.mouse.up();
  expect(await page.evaluate(() => window.demoDoorCalls ?? [])).toHaveLength(0);

  await page.mouse.down();
  await page.waitForTimeout(1_650);
  await page.mouse.up();
  await expect.poll(() => page.evaluate(() => window.demoDoorCalls?.length ?? 0)).toBe(1);
  expect(await page.evaluate(() => window.demoDoorCalls?.[0])).toEqual({
    domain: "lock",
    service: "open",
    serviceData: { entity_id: "lock.front_door" },
  });
  await expect(page.getByRole("button", { name: "Open command sent" })).toBeVisible();
});

test("shows door failures in the shared upper-left status area", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(
    "/demo/?mode=live&door=1&door_action=open&door_hold=0&live_platform=generic",
  );
  await page.getByRole("button", { name: /Open Entrance viewer/ }).click();
  const door = page.getByRole("button", { name: "Open door" });
  await expect(door).toBeEnabled();
  await page.locator("ring-view").evaluate((element) => {
    const card = element as HTMLElement & {
      hass?: { callService?: () => Promise<void> };
    };
    if (!card.hass) throw new Error("Demo Home Assistant object unavailable");
    card.hass.callService = async () => {
      throw new Error("service failed");
    };
  });

  await door.click();
  const feedback = page.locator(
    "ring-view-dialog .status-note[data-source=door] span",
  );
  const mediaFrame = page.locator("ring-view-dialog .media-frame");
  const visitorDock = page.locator("ring-view-dialog .visitor-action-dock");
  await expect(feedback).toHaveText("Couldn’t open the door.");
  await expect(feedback.locator("xpath=..")).toHaveAttribute("role", "alert");

  const [feedbackBox, frameBox, visitorBox] = await Promise.all([
    feedback.boundingBox(),
    mediaFrame.boundingBox(),
    visitorDock.boundingBox(),
  ]);
  if (!feedbackBox || !frameBox || !visitorBox) {
    throw new Error("Door feedback geometry unavailable");
  }
  expect(feedbackBox.x).toBeGreaterThanOrEqual(frameBox.x + 8);
  expect(feedbackBox.x).toBeLessThan(frameBox.x + frameBox.width / 2);
  expect(feedbackBox.y).toBeGreaterThanOrEqual(frameBox.y + 8);
  expect(feedbackBox.y).toBeLessThan(frameBox.y + frameBox.height / 2);
  expect(feedbackBox.y + feedbackBox.height).toBeLessThan(visitorBox.y);
});

test("uses the shared centered viewer message for a Ding", async ({ page }) => {
  await page.goto(
    "/demo/?doorbell=1&dashboard=interactive&dashboard_start=recording"
      + "&door=1&door_visibility=all&dashboard_door=1&live_platform=generic",
  );
  await expect(page.locator("ring-view")).toBeAttached();
  await page.evaluate(() =>
    window.demoSetEntityState("binary_sensor.front_door_ding", "on"),
  );

  const alert = page.locator(
    "ring-view-dialog[inline] .doorbell-alert-layer .state-card",
  );
  const mediaFrame = page.locator("ring-view-dialog[inline] .media-frame");
  const visitorDock = page.locator("ring-view-dialog[inline] .visitor-action-dock");
  const openLive = alert.getByRole("button", { name: "Open live view" });
  await expect(alert).not.toContainText("Someone is at the door");
  await expect(openLive).toBeVisible();
  expect(await openLive.evaluate(el => {
    const css = getComputedStyle(el, "::before");
    return [css.backgroundColor, css.borderTopWidth, el.getBoundingClientRect().height - 2 * parseFloat(css.top)];
  })).toEqual(["rgba(0, 0, 0, 0.45)", "0px", 42]);
  await expect(
    page.locator('ring-view-dialog[inline] .ring-indicator[aria-label="Someone is at the door"]'),
  ).toBeVisible();
  await expect(page.locator("ring-view-dialog .dialog-ring-alert")).toHaveCount(0);

  const [alertBox, frameBox, visitorBox] = await Promise.all([
    alert.boundingBox(),
    mediaFrame.boundingBox(),
    visitorDock.boundingBox(),
  ]);
  if (!alertBox || !frameBox || !visitorBox) {
    throw new Error("Doorbell alert geometry unavailable");
  }
  expect(
    Math.abs(
      alertBox.x + alertBox.width / 2
      - (frameBox.x + frameBox.width / 2),
    ),
  ).toBeLessThan(2);
  expect(
    Math.abs(
      alertBox.y + alertBox.height / 2
      - (frameBox.y + frameBox.height / 2),
    ),
  ).toBeLessThan(10);
  if (frameBox.height <= 220) {
    await expect(visitorDock).toBeHidden();
  } else {
    await expect(visitorDock).toBeVisible();
    expect(alertBox.y + alertBox.height).toBeLessThan(visitorBox.y);
  }

  await openLive.click();
  await expect(
    page.locator("ring-view-dialog[inline]").getByRole("tab", { name: "Live" }),
  ).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("ring-view-dialog[inline] .doorbell-alert-layer")).toHaveCount(0);
  await expect(
    page.locator('ring-view-dialog[inline] .ring-indicator[aria-label="Someone is at the door"]'),
  ).toBeVisible();
});

test("uses an optional contact sensor to turn the action into live door status", async ({
  page,
}) => {
  await page.goto(
    "/demo/?mode=live&door=1&door_action=open&door_contact=1&door_contact_state=on",
  );
  await page.getByRole("button", { name: /Open Entrance viewer/ }).click();

  const door = page.getByRole("button", { name: "Door open" });
  await expect(door).toBeVisible();
  await expect(door).toBeDisabled();
  await expect(door.locator("path")).toHaveAttribute("d", mdiDoorOpen);

  await page.evaluate(() => {
    window.demoSetEntityState("binary_sensor.front_door_contact", "off");
  });
  const closedDoor = page.getByRole("button", { name: "Hold to open" });
  await expect(closedDoor).toBeEnabled();
  await expect(closedDoor.locator("path")).toHaveAttribute("d", mdiDoorClosed);
});

test("configures door visibility and collapses automatically without Talk", async ({ page }) => {
  await page.goto("/demo/?door=1");
  await page.getByRole("button", { name: /Open Entrance viewer/ }).click();
  await expect(page.locator(".door-action")).toHaveCount(0);
  await page.getByRole("tab", { name: "Live" }).click();
  await expect(page.locator(".door-action")).toBeVisible();

  await page.goto(
    "/demo/?door=1&door_visibility=all&two_way_audio=1&live_platform=generic",
  );
  await page.getByRole("button", { name: /Open Entrance viewer/ }).click();
  await expect(page.locator(".door-action")).toBeVisible();
  await expect(page.locator(".talk-action")).toHaveCount(0);
  await expect(page.locator(".visitor-action-divider")).toHaveCount(0);
  await expect(page.locator(".door-action"))
    .toHaveCSS("border-top-left-radius", "999px");
  await expect(page.locator(".door-action"))
    .toHaveCSS("border-top-right-radius", "999px");
});

test("opens, switches recording → live → recording, and tears down", async ({ page }) => {
  await expect(page.getByRole("button", { name: /Open Entrance viewer/ })).toBeVisible();
  await page.getByRole("button", { name: /Open Entrance viewer/ }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByRole("tab", { name: "Last recording" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await page.getByRole("tab", { name: "Live" }).click();
  await expect(page.getByRole("tab", { name: "Live" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await page.getByRole("tab", { name: "Last recording" }).click();
  await expect(page.getByRole("tab", { name: "Last recording" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect.poll(() => page.evaluate(() => window.demoPeakStreams)).toBe(1);
  await page.getByRole("button", { name: "Close camera viewer" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect
    .poll(() => page.evaluate(() => window.demoActiveStreams ?? 0))
    .toBe(0);
});

test("supports keyboard opening, tab selection, focus return, and Escape", async ({ page }) => {
  const card = page.getByRole("button", { name: /Open Entrance viewer/ });
  await page.keyboard.press("Tab");
  await card.focus();
  await expect(card).toHaveCSS("outline-color", "rgba(255, 255, 255, 0.92)");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("tab", { name: "Last recording" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "Live" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(card).toBeFocused();
});

test("browser Back closes the viewer and removes the stream", async ({ page }) => {
  await page.getByRole("button", { name: /Open Entrance viewer/ }).click();
  await page.getByRole("tab", { name: "Live" }).click();
  await page.goBack();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect.poll(() => page.evaluate(() => window.demoActiveStreams)).toBe(0);
});

test("shows an immediate unavailable state if the active entity changes", async ({ page }) => {
  await page.getByRole("button", { name: /Open Entrance viewer/ }).click();
  await page.getByRole("tab", { name: "Live" }).click();
  await page.evaluate(() =>
    window.demoSetEntityState("camera.live_view", "unavailable"),
  );
  await expect(
    page.locator(".playback-error [data-status=unavailable]").filter({ hasText: "Unavailable" }),
  ).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.demoActiveStreams)).toBe(0);
});

test("keeps the camera and controls visible after orientation changes", async ({ page }) => {
  const viewports = [
    { width: 320, height: 568 },
    { width: 390, height: 844 },
    { width: 844, height: 390 },
    { width: 768, height: 1024 },
    { width: 1024, height: 768 },
    { width: 1280, height: 800 },
    { width: 1920, height: 1080 },
  ];
  await page.setViewportSize(viewports[1]!);
  await page.getByRole("button", { name: /Open Entrance viewer/ }).click();
  for (const viewport of viewports) {
    await page.setViewportSize(viewport);
    const liveTab = page.getByRole("tab", { name: "Live" });
    const closeButton = page.getByRole("button", { name: "Close camera viewer" });
    const dialog = page.getByRole("dialog");
    const mediaFrame = page.locator(".media-frame");
    const cameraRenderer = page.locator("ring-view-native-camera-adapter");
    await expect(liveTab).toBeVisible();
    await expect(closeButton).toBeVisible();
    await expect(mediaFrame).toBeVisible();
    await expect(cameraRenderer).toBeVisible();
    const liveBox = (await liveTab.boundingBox())!;
    const closeBox = (await closeButton.boundingBox())!;
    expect(liveBox.height).toBeGreaterThanOrEqual(44);
    expect(closeBox.height).toBe(48);
    expect(liveBox.y + liveBox.height / 2).toBeCloseTo(closeBox.y + closeBox.height / 2, 1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      viewport.width,
    );
    const mediaBox = await mediaFrame.boundingBox();
    expect(mediaBox?.width).toBeGreaterThan(viewport.width * 0.55);
    expect(mediaBox?.height).toBeGreaterThan(150);

    if (viewport.width > viewport.height && viewport.height <= 500) {
      const dialogBox = await dialog.boundingBox();
      expect(dialogBox?.width).toBeGreaterThanOrEqual(viewport.width - 2);
      expect(dialogBox?.height).toBeGreaterThanOrEqual(viewport.height - 2);
      const header = (await dialog.locator(".viewer-header").boundingBox())!;
      expect(header.height).toBe(50);
      expect(mediaBox?.height).toBeGreaterThanOrEqual(viewport.height - header.height - 2);
    }
  }
});

test("keeps the global viewer open when a responsive layout removes the card", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: /Open Entrance viewer/ }).click();
  await page.getByRole("tab", { name: "Live" }).click();
  await expect(page.locator("body > ring-view-dialog")).toBeVisible();
  await expect(page.locator("ring-view ring-view-dialog")).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.demoActiveStreams)).toBe(1);

  await page.evaluate(() => document.querySelector("ring-view")?.remove());
  await page.setViewportSize({ width: 844, height: 390 });

  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByRole("tab", { name: "Live" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(page.locator("ring-view-native-camera-adapter")).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.demoActiveStreams)).toBe(1);

  await page.evaluate(() =>
    window.demoSetEntityState("camera.live_view", "unavailable"),
  );
  await expect(
    page.locator(".playback-error [data-status=unavailable]").filter({ hasText: "Unavailable" }),
  ).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.demoActiveStreams)).toBe(0);
  await page.getByRole("button", { name: "Close camera viewer" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
});

test("does not restart the open viewer when a responsive layout recreates the card", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: /Open Entrance viewer/ }).click();
  await page.getByRole("tab", { name: "Live" }).click();
  await expect.poll(() => page.evaluate(() => window.demoActiveStreams)).toBe(1);

  await page.evaluate(() => {
    const current = document.querySelector("ring-view") as HTMLElement & {
      hass: HomeAssistant;
    };
    const replacement = document.createElement("ring-view");
    replacement.setConfig({
      type: "custom:ring-view",
      recording_entity: "camera.latest_recording",
      live_entity: "camera.live_view",
    });
    replacement.hass = current.hass;
    current.replaceWith(replacement);
  });

  // Home Assistant may recreate a card while reflowing the dashboard, but the
  // application-owned dialog and its media session must remain untouched.
  await page.waitForTimeout(100);
  expect(await page.evaluate(() => window.demoActiveStreams)).toBe(1);
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.locator(".toolbar-status[data-status=reconnecting]")).toHaveCount(0);
  await page.getByRole("button", { name: "Close camera viewer" }).click();
  await expect.poll(() => page.evaluate(() => window.demoActiveStreams)).toBe(0);
});

test("does not overlap the previous Ring session when the card is recreated", async ({
  page,
}) => {
  await page.goto("/demo/?mode=live&two_way_audio=1&ring_teardown_race=1");
  await page.getByRole("button", { name: /Open Entrance viewer/ }).click();
  await expect.poll(() => page.evaluate(() => window.demoRingSubscriptions)).toBe(1);
  const player = page.locator("ring-view-ring-webrtc-player");
  const originalPlayer = await player.elementHandle();
  await expect(player).toBeAttached();

  await page.evaluate(() => {
    const current = document.querySelector("ring-view") as HTMLElement & {
      hass: HomeAssistant;
    };
    const replacement = document.createElement("ring-view");
    replacement.setConfig({
      type: "custom:ring-view",
      recording_entity: "camera.latest_recording",
      live_entity: "camera.live_view",
      default_mode: "live",
      two_way_audio: true,
    });
    replacement.hass = current.hass;
    current.replaceWith(replacement);
  });

  // The replacement card must adopt the existing application-owned viewer;
  // opening it again creates a second Ring signaling subscription while the
  // first is still closing and eventually produces the reported error screen.
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.waitForTimeout(6_000);
  await expect(page.locator(".playback-error [role=alert]")).toHaveCount(0);
  expect(await originalPlayer?.evaluate((element) => element.isConnected)).toBe(true);
  await expect(player).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Hold to talk" })).toHaveCount(0);
  expect(await page.evaluate(() => window.demoRingSubscriptions)).toBe(1);
});

test("falls back to Resume if a discarded Ring session prevents automatic recovery", async ({
  page,
}) => {
  await page.goto("/demo/?mode=live&two_way_audio=1&ring_teardown_race=reload");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: /Open Entrance viewer/ }).click();
  await expect.poll(() => page.evaluate(() => window.demoRingSubscriptions)).toBe(1);
  await expect(page).toHaveURL(/ring-view-mode=live/);

  // A Companion frontend reload destroys the old document before restoring the
  // URL-owned dialog. The Ring backend can still be closing that document's
  // signaling session when the restored viewer requests another one.
  await page.setViewportSize({ width: 844, height: 390 });
  await page.reload();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.waitForTimeout(6_000);
  await expect(page.locator(".playback-error [role=alert]")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Resume live view" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Hold to talk" })).toHaveCount(0);
  expect(await page.evaluate(() => window.demoRingSubscriptions ?? 0)).toBe(1);
  await expect(page.locator("ring-view-ring-webrtc-player")).toHaveCount(0);
  await page.getByRole("button", { name: "Resume live view" }).click();
  // This synthetic backend still owns the previous stream. The explicit
  // attempt fails once; it must not enter the old automatic recovery loop.
  await expect(page.locator(".playback-error [role=alert]")).toHaveText("Disconnected");
  await page.waitForTimeout(3_000);
  await expect(page.getByText("Reconnecting live view…", { exact: true })).toHaveCount(0);
  await expect(page.locator("ring-view-ring-webrtc-player")).toHaveCount(0);
  expect(await page.evaluate(() => window.demoRingSubscriptions)).toBe(2);
});

test("restores the open camera viewer after a Companion-style frontend reload", async ({
  page,
}) => {
  await page.goto("/demo/?two_way_audio=1");
  await page.setViewportSize({ width: 430, height: 932 });
  await page.getByRole("button", { name: /Open Entrance viewer/ }).click();
  await page.getByRole("tab", { name: "Live" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.locator("ring-view-ring-webrtc-player")).toBeAttached();
  await expect(page).toHaveURL(/ring-view-mode=live/);

  await page.reload();

  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.locator("ring-view-ring-webrtc-player")).toHaveCount(1);
  await expect(page.getByRole("tab", { name: "Live" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(page.getByRole("button", { name: "Close camera viewer" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Hold to talk" })).toHaveCount(0);
  await expect(page.locator("ring-view-ring-webrtc-player")).toBeVisible();
  await expect
    .poll(() =>
      page
        .locator("ring-view-ring-webrtc-player")
        .evaluate((element) => (element as HTMLElement & { muted: boolean }).muted),
    )
    .toBe(true);

  await page.setViewportSize({ width: 932, height: 430 });
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByRole("tab", { name: "Live" })).toHaveAttribute(
    "aria-selected",
    "true",
  );

  await page.getByRole("button", { name: "Close camera viewer" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page).not.toHaveURL(/ring-view-/);
  await expect(page.locator("ring-view-ring-webrtc-player")).toHaveCount(0);
});

test("does not overlap a failed live session with reconnecting controls", async ({
  page,
}) => {
  await page.goto("/demo/?two_way_audio=1");
  await page.getByRole("button", { name: /Open Entrance viewer/ }).click();
  await page.getByRole("tab", { name: "Live" }).click();
  const player = page.locator("ring-view-ring-webrtc-player");
  await expect(player).toBeVisible();
  await expect.poll(() => player.evaluate((element) =>
    (element as HTMLElement & { muted: boolean }).muted
  )).toBe(false);

  await player.evaluate((element) => {
    element.dispatchEvent(
      new CustomEvent("ring-webrtc-error", {
        detail: { message: "Previous session is still closing" },
        bubbles: true,
        composed: true,
      }),
    );
  });

  await expect(page.locator(".toolbar-status[data-status=reconnecting]")).toBeVisible();
  await expect(page.getByText("Connecting video and incoming audio.")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Hold to talk" })).toHaveCount(0);
  await expect(player).toHaveCount(0);
});

test("keeps hold to talk near the video edge on desktop and mobile", async ({ page }) => {
  await page.evaluate(() => {
    const frame = document.createElement("div");
    frame.id = "talkback-frame";
    Object.assign(frame.style, {
      position: "fixed",
      inset: "0",
      overflow: "hidden",
      background: "black",
    });
    const player = document.createElement(
      "ring-view-ring-webrtc-player",
    ) as unknown as HTMLElement & { statusMessage: string; readyDispatched: boolean; connectionState: string };
    player.statusMessage = "Microphone access requires HTTPS.";
    player.readyDispatched = true;
    player.connectionState = "connected";
    frame.append(player);
    document.body.replaceChildren(frame);
  });
  const viewports = [
    { width: 390, height: 844 },
    { width: 844, height: 390 },
    { width: 1280, height: 800 },
  ];
  for (const viewport of viewports) {
    await page.setViewportSize(viewport);
    const frame = page.locator("#talkback-frame");
    const controls = page.locator("ring-view-ring-webrtc-player .talkback-controls");
    const talkButton = page.locator("ring-view-ring-webrtc-player .talk-button");
    const status = page.locator("ring-view-ring-webrtc-player .session-status");
    await expect(frame).toBeVisible();
    await expect(controls).toBeVisible();
    await expect(status).toBeVisible();
    const frameBox = await frame.boundingBox();
    const controlsBox = await controls.boundingBox();
    expect((frameBox?.y ?? 0) + (frameBox?.height ?? 0) - ((controlsBox?.y ?? 0) + (controlsBox?.height ?? 0))).toBeLessThanOrEqual(24);
    const buttonBox = await talkButton.boundingBox();
    const statusBox = await status.boundingBox();
    expect(Math.abs(
      (statusBox?.x ?? 0) + (statusBox?.width ?? 0) / 2
        - ((frameBox?.x ?? 0) + (frameBox?.width ?? 0) / 2),
    )).toBeLessThanOrEqual(1);
    expect(Math.abs(
      (statusBox?.y ?? 0) + (statusBox?.height ?? 0) / 2
        - ((frameBox?.y ?? 0) + (frameBox?.height ?? 0) / 2),
    )).toBeLessThanOrEqual(1);
    expect((statusBox?.y ?? 0) + (statusBox?.height ?? 0)).toBeLessThanOrEqual(
      (buttonBox?.y ?? 0) - 6,
    );
    expect(statusBox?.x).toBeGreaterThanOrEqual(0);
    expect((statusBox?.x ?? 0) + (statusBox?.width ?? 0)).toBeLessThanOrEqual(
      viewport.width,
    );
  }
});

test("renders native-style header controls without duplicate media actions", async ({ page }) => {
  await page.goto("/demo/?theme=dark");
  const previewIndicator = page.locator("ring-view .mode-indicator");
  await expect(previewIndicator).toHaveCount(0);
  await page.getByRole("button", { name: /Open Entrance viewer/ }).click();
  await expect(page.getByRole("button", { name: "Close camera viewer" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Enter fullscreen" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Mute|Unmute/ })).toHaveCount(0);
  await expect(page.getByRole("tab", { name: "Last recording" })).toHaveAttribute(
    "title",
    "Last recording",
  );
  await expect(page.getByRole("tab", { name: "Last recording" }).locator(".mode-icon-recording")).toBeVisible();
  await expect(page.getByRole("tab", { name: "Live" }).locator(".mode-icon-live")).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCSS("color", "rgb(242, 243, 244)");
});

test("places the optional camera name at the top left in both views", async ({
  page,
}) => {
  const cameraName = "Garden Patio Front Door Camera With A Long Name";
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(
    `/demo/?name=1&camera_name=${encodeURIComponent(cameraName)}`,
  );
  const root = page.locator("#card-root");
  await root.evaluate((element) => {
    element.style.width = "340px";
  });
  const card = page.locator("ring-view .preview");
  const name = page.locator("ring-view .name");
  await expect(name).toHaveText(cameraName);
  const cardBox = await card.boundingBox();
  const nameBox = await name.boundingBox();
  if (!cardBox || !nameBox) throw new Error("Card name geometry unavailable");
  expect((nameBox?.y ?? 0) - (cardBox?.y ?? 0)).toBeLessThan(32);
  expect(nameBox.x + nameBox.width).toBeLessThanOrEqual(
    cardBox.x + cardBox.width - 12,
  );
  await expect(name).toHaveCSS("text-overflow", "ellipsis");

  await card.click();
  const heading = page.getByRole("heading", { name: cameraName });
  const modeSwitch = page.getByRole("tablist", { name: "Camera view" });
  const close = page.getByRole("button", { name: "Close camera viewer" });
  await expect(heading).toBeVisible();
  const [headingBox, modeBox, closeBox] = await Promise.all([
    heading.boundingBox(),
    modeSwitch.boundingBox(),
    close.boundingBox(),
  ]);
  if (!headingBox || !modeBox || !closeBox) {
    throw new Error("Viewer header geometry unavailable");
  }
  expect(headingBox.x + headingBox.width).toBeLessThanOrEqual(modeBox.x - 8);
  expect(headingBox.x - closeBox.x - closeBox.width).toBeCloseTo(4, 1);
  await expect(heading).toHaveCSS("font-size", "20px");
});

test("keeps a long inline camera name clear of header controls at every card width", async ({
  page,
}) => {
  const cameraName = "Garden Patio Front Door Camera With A Long Name";
  await page.goto(
    `/demo/?dashboard=interactive&name=1&camera_name=${encodeURIComponent(cameraName)}`,
  );

  const root = page.locator("#card-root");
  const card = page.locator("ring-view");
  const heading = card.getByRole("heading", { name: cameraName });
  const modeSwitch = card.getByRole("tablist", { name: "Camera view" });
  const expand = card.getByRole("button", {
    name: "Open fullscreen camera viewer",
  });
  await expect(heading).toBeVisible();
  await expect(heading).toHaveCSS("font-size", "16px");
  await expect(heading).toHaveCSS("text-overflow", "ellipsis");

  for (const width of [320, 340, 360, 480, 720]) {
    await root.evaluate((element, value) => {
      element.style.width = `${value}px`;
    }, width);
    await page.evaluate(() => new Promise(requestAnimationFrame));

    const [cardBox, headingBox, modeBox, expandBox] = await Promise.all([
      card.boundingBox(),
      heading.boundingBox(),
      modeSwitch.boundingBox(),
      expand.boundingBox(),
    ]);
    if (!cardBox || !headingBox || !modeBox || !expandBox) {
      throw new Error(`Inline header geometry unavailable at ${width}px`);
    }

    expect(headingBox.x).toBeGreaterThanOrEqual(cardBox.x);
    expect(headingBox.x + headingBox.width).toBeLessThanOrEqual(modeBox.x - 8);
    expect(modeBox.x + modeBox.width).toBeLessThanOrEqual(expandBox.x - 8);
    expect(expandBox.x + expandBox.width).toBeLessThanOrEqual(
      cardBox.x + cardBox.width,
    );

    if (width <= 360) {
      const isTruncated = await heading.evaluate(
        (element) => element.scrollWidth > element.clientWidth,
      );
      expect(isTruncated).toBe(true);
    }
  }
});

test("shows accessible activity time below the name without overlapping controls", async ({
  page,
}) => {
  const cameraName = "Garden Patio Front Door Camera With A Long Name";
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(
    `/demo/?name=1&activity=1&activity_age=125&camera_name=${encodeURIComponent(cameraName)}`,
  );
  const root = page.locator("#card-root");
  await root.evaluate((element) => {
    element.style.width = "340px";
  });
  const preview = page.locator("ring-view .preview");
  const name = page.locator("ring-view .name");
  const activity = page.locator(
    "ring-view > ha-card ring-view-activity-time span",
  );
  await expect(activity).toHaveText(/^\s*Activity · 2 min.*ago/i);
  await expect(activity).toHaveAttribute(
    "aria-label",
    "Last activity, 2 minutes ago",
  );
  await expect(activity).toHaveAttribute("title", /^Last activity: /);
  await expect(preview).toHaveAttribute(
    "aria-label",
    /Last activity, 2 minutes ago/,
  );
  const [previewBox, nameBox, activityBox] = await Promise.all([
    preview.boundingBox(),
    name.boundingBox(),
    page.locator("ring-view > ha-card ring-view-activity-time[dashboard]").boundingBox(),
  ]);
  if (!previewBox || !nameBox || !activityBox) {
    throw new Error("Card activity geometry unavailable");
  }
  expect(activityBox.y - nameBox.y - nameBox.height).toBe(0);
  expect(activityBox.x).toBe(nameBox.x);
  expect(activityBox.x + activityBox.width).toBeLessThanOrEqual(
    previewBox.x + previewBox.width - 12,
  );

  await preview.click();
  const dialog = page.locator("ring-view-dialog[open]:not([inline])");
  const heading = dialog.getByRole("heading", { name: cameraName });
  const dialogActivity = dialog.locator(".viewer-header ring-view-activity-time");
  await expect(dialogActivity).toBeVisible();
  const modeSwitch = dialog.getByRole("tablist", { name: "Camera view" });
  const close = dialog.getByRole("button", { name: "Close camera viewer" });
  const [headingBox, dialogActivityBox, modeBox, closeBox] = await Promise.all([
    heading.boundingBox(),
    dialogActivity.boundingBox(),
    modeSwitch.boundingBox(),
    close.boundingBox(),
  ]);
  if (!headingBox || !dialogActivityBox || !modeBox || !closeBox) {
    throw new Error("Viewer activity geometry unavailable");
  }
  expect(headingBox.y + headingBox.height).toBeLessThanOrEqual(
    dialogActivityBox.y,
  );
  expect(dialogActivityBox.x + dialogActivityBox.width).toBeLessThanOrEqual(
    modeBox.x - 8,
  );
  expect(headingBox.x - closeBox.x - closeBox.width).toBeCloseTo(4, 1);
});

test("uses the top-left activity position when the camera name is hidden", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/demo/?activity=1&activity_age=125");
  const root = page.locator("#card-root");
  const preview = page.locator("ring-view .preview");
  const activity = preview.locator("ring-view-activity-time[dashboard]");
  await expect(page.locator("ring-view .name")).toHaveCount(0);
  await expect(activity.locator("span")).toBeVisible();

  // Match the responsive dashboard toolbar even with the controls hidden.
  // The text starts 3px below the top of the 42px button face.
  for (const [width, left] of [[320, 8], [340, 12]] as const) {
    await root.evaluate((element, value) => {
      element.style.width = value + "px";
    }, width);
    const [previewBox, activityBox] = await Promise.all([
      preview.boundingBox(), activity.boundingBox(),
    ]);
    if (!previewBox || !activityBox) {
      throw new Error("Nameless card activity geometry unavailable");
    }
    expect(activityBox.x - previewBox.x).toBe(left);
    expect(activityBox.y - previewBox.y).toBe(11);
  }

  await preview.click();
  const dialog = page.locator("ring-view-dialog[open]:not([inline])");
  const dialogActivity = dialog.locator(".viewer-header ring-view-activity-time");
  await expect(dialogActivity).toBeVisible();
  const modeSwitch = dialog.getByRole("tablist", { name: "Camera view" });
  await expect(dialog.locator(".viewer-heading h2")).toHaveText("Entrance");
  await expect(dialogActivity).toHaveCSS("font-size", "12px");
  const [dialogBox, dialogActivityBox, modeBox] = await Promise.all([
    dialog.locator(".dialog").boundingBox(),
    dialogActivity.boundingBox(),
    modeSwitch.boundingBox(),
  ]);
  if (!dialogBox || !dialogActivityBox || !modeBox) {
    throw new Error("Nameless viewer activity geometry unavailable");
  }
  expect(dialogActivityBox.x).toBeGreaterThanOrEqual(dialogBox.x + 8);
  expect(dialogActivityBox.x + dialogActivityBox.width).toBeLessThanOrEqual(
    modeBox.x - 8,
  );
});

test("keeps the name, modes and two camera actions aligned after Live connects", async ({
  page,
}) => {
  const cameraName = "Garden Patio Front Door Camera With A Long Name";
  await page.addInitScript(() => Object.defineProperty(document, "pictureInPictureEnabled", { value: false }));
  await page.goto(
    `/demo/?dashboard=interactive&dashboard_start=live&snapshot_button=1&doorbell=1&name=1&activity=1&activity_age=9000&camera_name=${encodeURIComponent(cameraName)}`,
  );
  const root = page.locator("#card-root");
  const card = page.locator("ring-view");
  const heading = card.getByRole("heading", { name: cameraName });
  const modeSwitch = card.getByRole("tablist", { name: "Camera view" });
  const expand = card.getByRole("button", {
    name: "Open fullscreen camera viewer",
  });
  const snapshot = card.getByRole("button", { name: "Snapshot options" });
  // Verify the two-action layout in a browser that blocks PiP.
  await expect(card.getByRole("img", { name: "Synthetic demo camera media" })).toBeVisible();
  await expect(card.locator(".pip-action, .dashboard-status")).toHaveCount(0);
  await expect(card.locator(".header .media-badge, ring-view-activity-time")).toHaveCount(0);

  for (const width of [320, 340, 360, 480, 720]) {
    await root.evaluate((element, value) => {
      element.style.width = `${value}px`;
    }, width);
    await page.evaluate(() => new Promise(requestAnimationFrame));
    const [cardBox, headingBox, modeBox, snapshotBox, expandBox] =
      await Promise.all([
        card.boundingBox(),
        heading.boundingBox(),
        modeSwitch.boundingBox(),
        snapshot.boundingBox(),
        expand.boundingBox(),
      ]);
    if (
      !cardBox
      || !headingBox
      || !modeBox
      || !snapshotBox
      || !expandBox
    ) {
      throw new Error(`Responsive header geometry unavailable at ${width}px`);
    }
    expect(headingBox.x + headingBox.width).toBeLessThanOrEqual(modeBox.x - 8);
    expect(modeBox.x + modeBox.width / 2).toBeCloseTo(cardBox.x + cardBox.width / 2, 0);
    expect(modeBox.x + modeBox.width).toBeLessThanOrEqual(snapshotBox.x - 8);
    expect(
      Math.abs(snapshotBox.x + 42 + 8 - expandBox.x),
    ).toBeLessThanOrEqual(1);
    expect(expandBox.x + expandBox.width).toBeLessThanOrEqual(
      cardBox.x + cardBox.width,
    );
  }

  await root.evaluate((element) => {
    element.style.width = "320px";
  });
  const expandBeforeRing = await expand.boundingBox();
  await page.evaluate(() =>
    window.demoSetEntityState("binary_sensor.front_door_ding", "on"),
  );
  const bell = card.locator(".ring-indicator");
  await expect(bell).toBeVisible();
  const [modeBox, bellBox, snapshotBox, expandBox] = await Promise.all([
    modeSwitch.boundingBox(),
    bell.boundingBox(),
    snapshot.boundingBox(),
    expand.boundingBox(),
  ]);
  if (!expandBeforeRing || !modeBox || !bellBox || !snapshotBox || !expandBox) {
    throw new Error("Ringing responsive geometry unavailable at 320px");
  }
  // No spare top-row slot at 320px. The bell sits below Expand.
  expect(bellBox.x + bellBox.width / 2).toBeCloseTo(expandBox.x + expandBox.width / 2, 0);
  expect(bellBox.y + bellBox.height / 2 - expandBox.y - expandBox.height / 2).toBeCloseTo(50, 0);
  expect(modeBox.x + modeBox.width).toBeLessThanOrEqual(snapshotBox.x - 8);
  expect(Math.abs(snapshotBox.x + 42 + 8 - expandBox.x))
    .toBeLessThanOrEqual(1);
  expect(expandBox.x).toBe(expandBeforeRing.x);
});

test("hides invalid activity values and reacts when the entity becomes valid", async ({
  page,
}) => {
  await page.goto(
    `/demo/?activity=1&activity_value=${encodeURIComponent("not a timestamp")}`,
  );
  const preview = page.locator("ring-view .preview");
  const activity = page.locator(
    "ring-view > ha-card ring-view-activity-time span",
  );
  await expect(activity).toHaveCount(0);
  await expect(preview).not.toHaveAttribute("aria-label", /Last activity/);

  const unixSeconds = String(Math.floor(Date.now() / 1_000) - 125);
  await page.evaluate(
    (value) => window.demoSetEntityState("sensor.front_door_last_activity", value),
    unixSeconds,
  );
  await expect(activity).toHaveText(/2 min.*ago/i);
  await expect(preview).toHaveAttribute("aria-label", /Last activity/);

  await page.evaluate(() =>
    window.demoSetEntityState("sensor.front_door_last_activity", "unavailable"),
  );
  await expect(activity).toHaveCount(0);
  await expect(preview).not.toHaveAttribute("aria-label", /Last activity/);
});

test("localizes activity text without letting a longer format reach the controls", async ({
  page,
}) => {
  await page.goto(
    "/demo/?dashboard=interactive&activity=1&activity_age=9000&lang=de-DE",
  );
  const root = page.locator("#card-root");
  await root.evaluate((element) => {
    element.style.width = "320px";
  });
  const card = page.locator("ring-view");
  const activity = card.locator("ring-view-activity-time span");
  const modes = card.getByRole("tablist", { name: "Kameraansicht" });
  await expect(activity).toHaveText(/^\s*Aktivität · vor 2 Std/i);
  await expect(activity).toHaveAttribute(
    "aria-label",
    "Letzte Aktivität, vor 2 Stunden",
  );
  await expect(activity).toHaveAttribute("title", /^Letzte Aktivität: /);
  const [activityBox, modeBox] = await Promise.all([
    activity.boundingBox(),
    modes.boundingBox(),
  ]);
  if (!activityBox || !modeBox) {
    throw new Error("Localized activity geometry unavailable");
  }
  expect(activityBox.x + activityBox.width).toBeLessThanOrEqual(modeBox.x - 8);
});

test("keeps the native-sized expanded title when the dashboard name is hidden", async ({ page }) => {
  await expect(page.locator("ring-view .name")).toHaveCount(0);
  await page.getByRole("button", { name: /Open Entrance viewer/ }).click();
  const dialog = page.getByRole("dialog", { name: "Entrance" });
  const title = dialog.locator(".viewer-heading h2");
  await expect(title).toBeVisible();
  await expect(title).toHaveCSS("font-size", "20px");
  await expect(title).toHaveCSS("font-weight", "500");
  await dialog.evaluate(el => {
    el.style.setProperty("--ha-font-size-xl", "21px");
    el.style.setProperty("--ha-font-weight-medium", "550");
    el.style.setProperty("--ha-line-height-condensed", "1.25");
  });
  await dialog.getByRole("tab", { name: "Live" }).click();
  await expect(title).toHaveText("Entrance");
  await expect(title).toHaveCSS("font-size", "21px");
  await expect(title).toHaveCSS("font-weight", "550");
  await expect(title).toHaveCSS("line-height", "26.25px");
});

test("supports restored playback and card appearance choices", async ({ page }) => {
  await page.goto("/demo/?autoplay=0&remember=1");
  await page.getByRole("button", { name: /Open Entrance viewer/ }).click();
  const startSurface = page.getByRole("button", { name: "Play last recording" });
  await expect(startSurface).toBeVisible();
  await page.keyboard.press("Tab");
  await startSurface.focus();
  await expect(startSurface).toHaveCSS(
    "outline-color",
    "rgba(255, 255, 255, 0.92)",
  );
  await page.mouse.move(0, 0);
  await expect(startSurface).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(page.locator("ring-view-dialog .play-recording")).toHaveCount(0);
  await expect
    .poll(() => page.evaluate(() => window.demoActiveStreams ?? 0))
    .toBe(0);
  await startSurface.click({ position: { x: 30, y: 30 } });
  await expect.poll(() => page.evaluate(() => window.demoActiveStreams)).toBe(1);
  await page.getByRole("tab", { name: "Live" }).click();
  await page.getByRole("button", { name: "Close camera viewer" }).click();
  await page.getByRole("button", { name: /Open Entrance viewer/ }).click();
  await expect(page.getByRole("tab", { name: "Live" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
});

test("keeps the live image passive without covering native hover controls", async ({
  page,
}) => {
  await page.getByRole("button", { name: /Open Entrance viewer/ }).click();
  await page.getByRole("tab", { name: "Live" }).click();

  const adapter = page.locator("ring-view-native-camera-adapter");
  await expect(adapter).toBeVisible();
  const clickResults = await adapter.evaluate((element) => {
    const nativeAdapter = element as HTMLElement & { passiveSurface?: boolean };
    const stream = nativeAdapter.shadowRoot?.querySelector("ha-camera-stream");
    if (!stream) return null;
    const rect = stream.getBoundingClientRect();
    const dispatchClick = (clientY: number) => {
      const event = new MouseEvent("click", {
        bubbles: true,
        cancelable: true,
        clientY,
        composed: true,
        detail: 1,
      });
      stream.dispatchEvent(event);
      return event.defaultPrevented;
    };
    return {
      passiveSurface: nativeAdapter.passiveSurface,
      surfacePrevented: dispatchClick(rect.top + 10),
      controlsPrevented: dispatchClick(rect.bottom - 10),
    };
  });
  expect(clickResults).toEqual({
    passiveSurface: true,
    surfacePrevented: true,
    controlsPrevented: false,
  });
  await expect(page.locator(".live-surface-guard")).toHaveCount(0);
});

test("shows a stable loading shell on a slow connection", async ({ page }) => {
  await page.goto("/demo/?delay=8000");
  await page.getByRole("button", { name: /Open Entrance viewer/ }).click();
  await page.getByRole("tab", { name: "Live" }).click();
  await expect(page.locator(".toolbar-status")).toHaveText("Connecting…");
  await expect(page.locator(".spinner, .loading-state")).toHaveCount(0);
  const frame = page.locator(".media-frame");
  expect((await frame.boundingBox())?.height).toBeGreaterThan(150);
});

test("automatic shape follows real image dimensions and keeps an explicit loading fallback", async ({
  page,
}) => {
  await page.setViewportSize({ width: 900, height: 900 });
  await page.goto("/demo/?aspect=auto&fit=contain");
  const card = page.locator("ring-view");
  await card.evaluate((element) => element.setAttribute("layout", "grid"));
  await expect(card).toHaveAttribute("intrinsic-grid-height", "");
  const preview = page.locator("ring-view .preview");
  const initial = await preview.boundingBox();
  if (!initial) throw new Error("Preview was not visible");
  expect(initial.width / initial.height).toBeCloseTo(16 / 9, 1);

  // Change the source through HA. The card retains the original element until
  // the new portrait image is decoded.
  await card.evaluate((element) => {
    const view = element as HTMLElement & { hass: HomeAssistant };
    const id = view.shadowRoot!.querySelector<HTMLImageElement>(".preview > img")!.dataset.entityId!;
    const camera = view.hass.states[id]!;
    const portrait = "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='900' height='1200'/>";
    view.hass = { ...view.hass, states: { ...view.hass.states,
      [id]: { ...camera, attributes: { ...camera.attributes, entity_picture: portrait } },
    } };
  });

  await expect.poll(async () => {
    const box = await preview.boundingBox();
    return box ? box.width / box.height : 0;
  }).toBeCloseTo(0.75, 1);

  await preview.click();
  const mediaFrame = page.locator("ring-view-dialog .media-frame");
  await page.locator("ring-view-dialog .poster").evaluate(async (image) => {
    await new Promise<void>((resolve, reject) => {
      image.addEventListener("load", () => resolve(), { once: true });
      image.addEventListener("error", () => reject(new Error("Portrait image failed")), {
        once: true,
      });
      image.setAttribute(
        "src",
        "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='900' height='1200'/>",
      );
    });
  });
  await expect.poll(async () => {
    const box = await mediaFrame.boundingBox();
    return box ? box.width / box.height : 0;
  }).toBeCloseTo(0.75, 1);
  expect((await mediaFrame.boundingBox())?.height).toBeLessThanOrEqual(868);
});

test("keeps the fit-to-content card height during a Live and Recording switch", async ({
  page,
}) => {
  await page.goto("/demo/?dashboard=interactive&dashboard_start=live&aspect=auto");
  const card = page.locator("ring-view");
  await card.evaluate((element) => element.setAttribute("layout", "grid"));
  await expect(card).toHaveAttribute("intrinsic-grid-height", "");

  const shell = card.locator(".inline-shell");
  const stream = card.locator("ring-view-native-camera-adapter ha-camera-stream");
  const reportVideoDimensions = (width: number, height: number) =>
    stream.evaluate((element, dimensions) => {
      const video = document.createElement("video");
      Object.defineProperties(video, {
        videoWidth: { value: dimensions.width },
        videoHeight: { value: dimensions.height },
      });
      element.shadowRoot!.append(video);
    }, { width, height });
  const renderedRatio = () => shell.evaluate((element) => {
    const { width, height } = element.getBoundingClientRect();
    return width / height;
  });

  await reportVideoDimensions(1080, 1080);
  await expect.poll(renderedRatio).toBeCloseTo(1);

  const recording = card.getByRole("tab", { name: "Last recording" });
  await recording.click();
  await expect(recording).toHaveAttribute("aria-selected", "true");
  expect(await renderedRatio()).toBeCloseTo(1);
  await stream.evaluate(async (element) => {
    const image = new Image();
    image.src = "/demo/camera-preview.svg";
    await image.decode();
    element.shadowRoot!.append(image);
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  });
  expect(await renderedRatio()).toBeCloseTo(1);
  await reportVideoDimensions(720, 720);
  await expect.poll(renderedRatio).toBeCloseTo(1);

  await recording.press("ArrowRight");
  await expect(card.getByRole("tab", { name: "Live" })).toHaveAttribute("aria-selected", "true");
  expect(await renderedRatio()).toBeCloseTo(1);
  await reportVideoDimensions(1440, 1080);
  await expect.poll(renderedRatio).toBeCloseTo(4 / 3);
});

test("keeps an automatic interactive shape through passive preview URL changes", async ({
  page,
}) => {
  await page.goto(
    "/demo/?dashboard=interactive&dashboard_start=live&aspect=auto&fit=contain",
  );
  await expect(page.locator("ring-view ring-view-native-camera-adapter")).toBeAttached();
  await page.evaluate(async () => {
    type TestCard = HTMLElement & {
      hass: HomeAssistant;
      updateComplete: Promise<unknown>;
    };
    type TestDialog = HTMLElement & { updateComplete: Promise<unknown> };
    const card = document.querySelector("ring-view") as TestCard;
    const recording = card.hass.states["camera.latest_recording"]!;
    card.hass = {
      ...card.hass,
      states: {
        ...card.hass.states,
        [recording.entity_id]: {
          ...recording,
          attributes: {
            ...recording.attributes,
            entity_picture:
              "/api/camera_proxy/camera.latest_recording?token=first",
          },
        },
      },
    };
    await card.updateComplete;

    const dialog = card.shadowRoot?.querySelector(
      "ring-view-dialog[inline]",
    ) as TestDialog | null;
    await dialog?.updateComplete;
    const player = dialog?.shadowRoot?.querySelector(
      "ring-view-native-camera-adapter",
    );
    if (!player) throw new Error("Inline live player was not mounted");
    player.dispatchEvent(
      new CustomEvent("ring-view-media-aspect-ratio", {
        detail: { aspectRatio: 1 },
        bubbles: true,
        composed: true,
      }),
    );
    await card.updateComplete;
  });

  const shell = page.locator("ring-view .inline-shell");
  const dialog = page.locator("ring-view ring-view-dialog .dialog");
  const ratio = (element: typeof shell) =>
    element.evaluate((node) =>
      (node as HTMLElement).style.getPropertyValue("--ring-view-aspect-ratio")
    );
  await expect.poll(() => ratio(shell)).toBe("1");
  await expect.poll(() => ratio(dialog)).toBe("1");

  await page.evaluate(async () => {
    const card = document.querySelector("ring-view") as HTMLElement & {
      hass: HomeAssistant;
      updateComplete: Promise<unknown>;
    };
    const recording = card.hass.states["camera.latest_recording"]!;
    card.hass = {
      ...card.hass,
      states: {
        ...card.hass.states,
        [recording.entity_id]: {
          ...recording,
          last_updated: "2026-09-17T10:05:00Z",
          attributes: {
            ...recording.attributes,
            entity_picture:
              "/api/camera_proxy/camera.latest_recording?token=second",
          },
        },
      },
    };
    await card.updateComplete;
  });
  await expect.poll(() => ratio(dialog)).toBe("1");
  await expect.poll(() => ratio(shell)).toBe("1");

  await page.evaluate(async () => {
    const card = document.querySelector("ring-view") as HTMLElement & {
      hass: HomeAssistant;
      updateComplete: Promise<unknown>;
    };
    const recording = card.hass.states["camera.latest_recording"]!;
    card.hass = {
      ...card.hass,
      states: {
        ...card.hass.states,
        [recording.entity_id]: {
          ...recording,
          attributes: {
            ...recording.attributes,
            entity_picture:
              "/api/camera_proxy/camera.replacement?token=second",
          },
        },
      },
    };
    await card.updateComplete;
  });
  await expect.poll(() => ratio(dialog)).toBe("1");
  await expect.poll(() => ratio(shell)).toBe("1");
});

test("uses Home Assistant's German locale throughout the card and viewer", async ({
  page,
}) => {
  await page.goto("/demo/?lang=de-DE&delay=8000");
  const card = page.getByRole("button", {
    name: "Kameraansicht „Entrance“ öffnen — Letzte Aufnahme",
  });
  await expect(card).toHaveAttribute("title", "Letzte Aufnahme öffnen");
  await card.click();
  await expect(page.getByRole("tab", { name: "Letzte Aufnahme" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Kameraansicht schließen" }),
  ).toBeVisible();
  await page.getByRole("tab", { name: "Live" }).click();
  await expect(page.locator(".toolbar-status")).toHaveText("Verbinden…");
});

test("automatically shows official recording age in the card and fullscreen viewer", async ({ page }) => {
  await page.locator("ring-view").evaluate((element) => {
    const card = element as HTMLElement & { hass: HomeAssistant; setConfig: (config: RingViewConfig) => void };
    const timestampId = "sensor.renamed_recording_time";
    card.hass = {
      ...card.hass,
      entities: {
        ...card.hass.entities,
        "camera.latest_recording": { entity_id: "camera.latest_recording", platform: "ring", device_id: "door" },
        [timestampId]: { entity_id: timestampId, platform: "ring", device_id: "door", translation_key: "last_recording" },
      },
      states: { ...card.hass.states, [timestampId]: { entity_id: timestampId, state: new Date(Date.now() - 480000).toISOString(), attributes: { device_class: "timestamp" } } },
    };
    card.setConfig({ recording_entity: "camera.latest_recording", live_entity: "camera.live_view", autoplay_recording: false });
  });
  const age = page.locator("ring-view > ha-card ring-view-activity-time span");
  const expectedAge = await page.evaluate(() =>
    new Intl.RelativeTimeFormat("en", { numeric: "auto", style: "short" }).format(-8, "minute"));
  await expect(age).toHaveText(expectedAge);
  await expect(age).toHaveAttribute("aria-label", "Recorded 8 minutes ago");
  await expect(age).toHaveAttribute("title", /^Recorded:/);
  await page.locator("ring-view .preview").click();
  // The demo manager retains its original fixture; supply the updated registry
  // as Home Assistant's application manager would in a real installation.
  await expect(page.locator("ring-view-dialog[open]")).toBeAttached();
  await page.locator("ring-view-dialog[open]").evaluate((element) => {
    (element as HTMLElement & { hass: HomeAssistant }).hass =
      (document.querySelector("ring-view") as HTMLElement & { hass: HomeAssistant }).hass;
  });
  await expect(page.locator("ring-view-dialog ring-view-activity-time span")).toHaveText(expectedAge);
});

test("recording without a frame blocks both destinations, then Live downloads the camera still", async ({ page }) => {
  const requests: string[] = [];
  await page.route("**/api/camera_proxy/**", async route => {
    requests.push(new URL(route.request().url()).pathname);
    await route.fulfill({ contentType: "image/png", body: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64") });
  });
  await page.goto("/demo/?name=1&snapshot_button=1&autoplay=0");
  await page.locator(".preview").click();
  const dialog = page.getByRole("dialog");
  const more = dialog.getByRole("button", { name: "Snapshot options" });
  await expect(dialog.locator(".snapshot-camera, #viewer-menu")).toHaveCount(0);
  const download = dialog.getByRole("menuitem", { name: "Download snapshot", exact: true });
  expect(requests).toEqual([]);
  await dialog.getByRole("tab", { name: "Live" }).click();
  await more.click();
  await expect(dialog.locator(".snapshot-preview")).toHaveText("Live snapshot");
  await expect(download).toBeFocused();
  await expect(dialog.getByRole("menuitem")).toHaveCount(2);
  const started = page.waitForEvent("download");
  await download.click();
  expect((await started).suggestedFilename()).toMatch(/^entrance_.*\.png$/);
  expect(requests).toEqual(["/api/camera_proxy/camera.device_snapshot"]);
  await expect(more).toBeFocused();
  await dialog.getByRole("tab", { name: "Live" }).click();
  await more.focus();
  await page.keyboard.press("ArrowDown");
  await expect(dialog.getByRole("menuitem", { name: "Download snapshot", exact: true })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(dialog.getByRole("menuitem", { name: "Save to Home Assistant" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(more).toBeFocused();
  await expect(dialog.getByRole("menu")).toBeHidden();
  await more.click();
  await dialog.locator(".menu-dismiss").click({ position: { x: 4, y: 120 } });
  await expect(more).toBeFocused();
  expect(await page.evaluate(() => window.demoDoorCalls ?? [])).toMatchObject([{ domain: "button", service: "press" }]);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});

for (const inline of [false, true]) {
  test("downloads a decoded JPEG without resuming paused recording playback " + (inline ? "inline" : "expanded"), async ({ page }) => {
    await page.route("**/pending-recording.mp4", async () => undefined);
    await page.goto("/demo/?snapshot_button=1&recording_video=pending&autoplay=1"
      + (inline ? "&dashboard=interactive&dashboard_start=recording" : ""));
    if (!inline) await page.locator(".preview").click();
    const card = page.locator("ring-view-dialog");
    const video = card.locator("video.video-fallback");
    await video.evaluate(async element => {
      const v = element as HTMLVideoElement;
      const canvas = document.createElement("canvas");
      canvas.width = 160;
      canvas.height = 90;
      const context = canvas.getContext("2d")!;
      v.muted = true;
      v.srcObject = canvas.captureStream(15);
      setInterval(() => context.fillRect(0, 0, 160, 90), 60);
      await v.play();
      v.pause();
    });
    await expect(video).toHaveJSProperty("paused", true);
    const trigger = card.getByRole("button", { name: "Snapshot options" });
    await trigger.click();
    await expect(card.locator(".snapshot-preview")).toHaveText("Snapshot from recording");
    await expect(card.locator(".snapshot-preview canvas")).toHaveCount(1);
    const started = page.waitForEvent("download");
    await card.getByRole("menuitem", { name: "Download snapshot" }).click();
    expect((await started).suggestedFilename()).toMatch(/_frame_\d+ms\.jpg$/);
    await expect(trigger).toBeFocused();
    await expect(video).toHaveJSProperty("paused", true);
    await card.getByRole("tab", { name: "Live" }).click();
    await card.getByRole("button", { name: "Snapshot options" }).click();
    await expect(card.locator(".snapshot-preview")).toHaveText("Live snapshot");
    await expect(card.getByRole("menuitem")).toHaveCount(2);
  });
}

test("keeps the snapshot on URL renewal until the recording ID changes", async ({ page }) => {
  await page.goto("/demo/?preview=newest");
  await expect(page.locator("ring-view img")).toBeVisible();
  const sources = await page.evaluate(async () => {
    const card = document.querySelector("ring-view")!;
    const rec = "camera.latest_recording";
    const snap = "camera.device_snapshot";
    const update = async (id: string, attrs: Record<string, unknown>) => {
      const hass = card.hass!;
      const current = hass.states[id]!;
      card.hass = {
        ...hass,
        states: {
          ...hass.states,
          [id]: { ...current, attributes: { ...current.attributes, ...attrs } },
        },
      };
      await card.updateComplete;
      return card.shadowRoot?.querySelector("img")?.dataset.entityId;
    };
    await update(rec, { recorded_at: undefined, last_video_id: 70, video_url: "/video?signature=1" });
    return [
      await update(snap, { timestamp: Date.now() }),
      await update(rec, { video_url: "/video?signature=2" }),
      await update(rec, { last_video_id: 71 }),
    ];
  });
  expect(sources).toEqual(["camera.device_snapshot", "camera.device_snapshot", "camera.latest_recording"]);
});

test("keeps the timestamp fixed without a dashboard name and the same amber bell in both modes", async ({page}) => {
  await page.goto("/demo/?dashboard=interactive&dashboard_start=recording&activity=1&doorbell=1&snapshot_button=1");
  const card = page.locator("ring-view-dialog[inline]");
  const age = card.locator(".header ring-view-activity-time");
  const bell = card.locator(".ring-indicator");
  await expect(card.locator("h2")).toHaveCount(0);
  await expect(age).toBeVisible();
  const before = await age.boundingBox();
  await page.evaluate(() => window.demoSetEntityState("binary_sensor.front_door_ding", "on"));
  await expect(bell).toHaveCSS("color", "rgb(255, 189, 84)");
  expect(await age.boundingBox()).toEqual(before);
  const position = await bell.boundingBox();
  await card.getByRole("button", {name:"Open live view"}).click();
  await expect(age).toHaveCount(0);
  await expect(card.locator(".doorbell-alert-layer")).toHaveCount(0);
  await expect(card.locator(".snapshot-camera")).toBeVisible();
  // The added Live snapshot button occupies one 50px toolbar slot.
  expect(await bell.boundingBox()).toEqual({ ...position, x: position!.x - 50 });
  await card.locator(".expand").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.locator(".viewer-header .ring-indicator")).toHaveCSS("color", "rgb(255, 189, 84)");
  await expect(dialog.locator(".media-frame .ring-indicator")).toHaveCount(0);
});

for (const kind of ["live", "clip", "still"]) {
  test(`single-source ${kind} opens fullscreen with no extra stream or switcher`, async ({ page }) => {
    await page.goto("/demo/?single=" + kind + "&theme=dark");
    await page.locator("ring-view .preview").click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog.locator(".mode-switch")).toHaveCount(0);
    if (kind === "still") {
      await expect(dialog.locator(".media-frame img.poster")).toBeVisible();
      await expect(dialog.locator("ring-view-native-camera-adapter, .snapshot-camera, .pip-action")).toHaveCount(0);
    } else {
      await expect(dialog.locator("ring-view-native-camera-adapter")).toHaveCount(1);
      await expect(dialog.locator(".snapshot-camera")).toHaveCount(kind === "live" ? 1 : 0);
      if (kind === "live") {
        const bar = (await dialog.locator(".viewer-header").boundingBox())!;
        const actions = (await dialog.locator(".viewer-actions").boundingBox())!;
        expect(actions.x + actions.width).toBeGreaterThan(bar.x + bar.width - 32);
      }
    }
    await dialog.locator(".viewer-heading .close").click();
    await expect.poll(() => page.evaluate(() => window.demoActiveStreams ?? 0)).toBe(0);
  });
}
