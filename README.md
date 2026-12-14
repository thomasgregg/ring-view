# <img src="https://raw.githubusercontent.com/thomasgregg/ring-view/main/docs/images/ring-view-icon.png" alt="" width="48" height="48" align="absmiddle"> Ring View

[![Latest release](https://img.shields.io/github/v/release/thomasgregg/ring-view?display_name=tag&sort=semver)](https://github.com/thomasgregg/ring-view/releases/latest)
[![Validate](https://github.com/thomasgregg/ring-view/actions/workflows/validate.yml/badge.svg)](https://github.com/thomasgregg/ring-view/actions/workflows/validate.yml)
[![Home Assistant Marketplace](https://img.shields.io/badge/Home%20Assistant-Marketplace-41BDF5.svg)](https://www.home-assistant.io/integrations/marketplace/)
[![License: MIT](https://raw.githubusercontent.com/thomasgregg/ring-view/main/docs/images/license-mit.svg)](https://github.com/thomasgregg/ring-view/blob/main/LICENSE)

> **0.16.0-beta.15** keeps the dashboard controls in place from the first preview. On supported browsers, [picture-in-picture](#picture-in-picture) is dimmed until video is ready. On-demand playback still waits for a tap. [Viewer compatibility](docs/compatibility.md#expanded-live-viewer) · [Viewer plan](docs/expanded-viewer-beta.md). Screenshots below show the stable release.

## Your Ring camera. One card. Recording, Live, picture-in-picture (PiP), snapshots, talkback, and door access.

See what happened, check what is happening, save the moment, and answer the door without leaving the same viewer. Ring View brings Ring media together in one Home Assistant dashboard card. It supports Home Assistant's official Ring integration, Ring-MQTT, or a mix of entities from both.

<p align="center">
  <a href="https://github.com/thomasgregg/ring-view/blob/main/docs/images/ring-view-modes-rounded.png">
    <img src="https://raw.githubusercontent.com/thomasgregg/ring-view/main/docs/images/ring-view-modes-rounded.png" alt="Ring View viewer annotated with camera name, last activity, Recording, Live, snapshot, Hold to talk, and Hold to open controls" width="100%">
  </a>
  <br>
  <sub>The current buttons read Talk and Open (or Unlock). Press and hold to talk or to operate the door with the default settings.</sub>
</p>

## Contents

- [What Ring View can do](#what-you-can-do)
- [Choose official Ring, Ring-MQTT, or both](#choose-official-ring-ring-mqtt-or-both)
  - [When to add Ring-MQTT](#when-to-add-ring-mqtt)
- [Install and get started](#get-started)
  - [Configure visually](#configure-visually)
  - [Choose the dashboard card behavior](#choose-how-the-dashboard-card-works)
  - [Use picture-in-picture](#picture-in-picture)
  - [All settings and defaults](docs/configuration.md#configuration-reference)
  - [Save a snapshot](#save-a-snapshot)
  - [Enable native Home Assistant two-way audio](#enable-native-home-assistant-two-way-audio)
  - [Add Talk or door access](#add-talk-or-door-access)
- [Built-in Ring integration and optional patch](#built-in-ring-integration-or-the-temporary-patch)
- [Doorbell notifications](#make-your-doorbell-do-more)
- [Guides and support](#guides-and-support)

## What you can do

- **Go from recording to Live in one tap.** Switch between Recording and Live without resizing the fullscreen viewer.
- **Keep watching while you browse.** Use [picture-in-picture (PiP)](#picture-in-picture) to float Live video or a recording over other dashboards. Select **Return to viewer** on the card to bring the video back.
- **Listen and talk to visitors.** Press and hold **Talk** with Home Assistant’s native two-way audio. **Automatic** prefers it on compatible cameras and can use Ring View’s existing player on official Ring Live cameras. [Enable native two-way audio](#enable-native-home-assistant-two-way-audio)
- **Operate the door while you watch.** Door access adds a configurable Home Assistant lock action, with a safe hold gesture, optional physical-door status, and separate Talk and door controls.
- **Choose a calm or hands-on dashboard.** Keep the lightweight still-image card, or opt into direct Recording, Live, Talk, and door controls for a wall tablet.
- **Show the freshest view.** Optionally combine the latest recording with a Ring-MQTT snapshot camera for the dashboard preview.
- **Save a moment from Live.** Optionally show one snapshot button that saves a timestamped image through Home Assistant, with no custom automation.
- **See how old the recording is.** Automatically show recording age with the enabled official Ring Last recording sensor on Home Assistant 2026.10+. You can instead select an activity timestamp, event, date-and-time helper, or Ring-MQTT Ding/motion source.
- **Know when someone rings.** A temporary doorbell alert works with official Ring event entities and Ring-MQTT Ding binary sensors. Tap it to open Live.
- **Take the doorbell beyond the dashboard.** The included notification blueprint works with official Ring and Ring-MQTT, sends a phone alert, then adds a fresh camera preview when it is ready.
- **Make it yours without YAML.** Choose cameras, opening behavior, layout, and doorbell features in the visual editor.
- **Use it across your home.** Responsive phone, tablet, and desktop layouts; Home Assistant themes; English, French and German; keyboard and screen-reader support.

## Choose official Ring, Ring-MQTT, or both

**Start with Home Assistant’s [official Ring integration](https://www.home-assistant.io/integrations/ring/).**
Choose **Live view** for Live and Talk. For playback, enable the **Last recording**
camera and select it as the recording source. A Ring plan that includes recording
is required for saved clips with either integration.

You can also use [Ring-MQTT](https://github.com/tsightler/ring-mqtt) on its own
or [mix sources](#when-to-add-ring-mqtt) on the same card.

| Feature | Official Ring | Ring-MQTT |
| --- | --- | --- |
| **Live video** | Live view camera | [Set up a camera](docs/compatibility.md#live-video-and-talkback) for the Live RTSP stream. |
| **Two-way audio** | [Automatic](#enable-native-home-assistant-two-way-audio) prefers native Talk with Labs enabled on supported cameras. Ring View’s player provides the fallback. | Incoming audio only over RTSP. Use the official Live view camera for Talk. |
| **Recordings** | Last recording camera, disabled by default | [Event Select](#if-you-use-ring-mqtt-event-select-for-recordings) offers up to five clips per category. Select manually or configure Last activity timestamp for automatic selection. |
| **Recording age** | Separate [Last recording timestamp sensor](#recording-age), disabled by default | Ding and motion timestamps show when activity occurred. |
| **Picture-in-picture** | Live and recordings on [supported players](docs/compatibility.md#picture-in-picture) | Live and recordings on supported players |
| **Doorbell and motion** | Ding and motion events | Ding and motion binary sensors |
| **Dashboard preview** | Still from Last recording or Live view | [Snapshot camera](docs/configuration.md#freshest-snapshot-preview) |
| **Manual snapshots** | Saves a [camera still](#save-a-snapshot), which can differ from the current Live frame. | Requests a fresh image with Take Snapshot and waits for it before saving. |
| **Phone notifications** | A fresh recording adds a preview and **Watch Recording**. | A fresh Ding snapshot adds a preview. **View Live** remains the only Ring View action. |
| **Door access** | Home Assistant lock with optional contact sensor | Home Assistant lock with optional contact sensor |

Use **Ding** for the doorbell alert. The [notification blueprint](docs/notifications.md#setup)
offers **View Live** immediately. You can mix the trigger and preview sources.
The preview camera determines whether **Watch Recording** appears.

[Door access](docs/door-access.md) defaults to **Unlock**. Choose **Open**
only if your lock supports releasing the latch.

### Recording age

With the official Ring integration, open **Settings → Devices & services → Entities**
and enable the **Last recording** timestamp sensor for your camera. This sensor
is disabled by default and requires a supported camera with a Ring subscription.

Ring View automatically finds the enabled sensor on the same device as the
recording camera and shows **Recorded 3 min ago** on the dashboard.
If Ring View cannot identify the sensor, select it under **Card appearance →
Last activity timestamp**. An explicit selection takes precedence. Ding and
motion sources show **Activity · 3 min ago**. The expanded viewer keeps the
history and pulse icons. Hover for the exact time. Ring-MQTT setups can keep using
their existing sources.

The timestamp shows when Ring created the latest recording available for
playback. Processing can finish later. Enabling the sensor does not speed up
delivery or change which clip the camera serves.

The notification blueprint also offers an optional **Last recording timestamp**
source for official Ring. Select the sensor belonging to the preview camera.
It checks the timestamp alongside a changed recording ID during the existing
preview wait. The phone alert and **View Live** action remain immediate, with
no added fixed delay. Leave the field empty for the previous behaviour or a
Ring-MQTT snapshot preview. Reimport the blueprint with **Overwrite** to get
this option.

### When to add Ring-MQTT

If the official integration covers your needs, you can skip Ring-MQTT.
Add it for a specific feature and keep the sources that already work.

- **Dedicated snapshots.** Under **Snapshots → Device snapshot camera**, select
  the Ring-MQTT **Snapshot** camera. For phone previews, choose a **Snapshot
  Mode** that includes **Ding**.
- **Older recordings.** Choose **Event Select** as the recording source and
  **Selected event (manual)** to browse available clips by category.
- **Missed doorbell or motion events.** Use the Ring-MQTT **Ding** sensor for
  the doorbell alert. For activity time, choose a Ding or motion sensor under
  **Card appearance → Last activity timestamp**. This overrides recording age.

For example, you can add just the Snapshot camera and keep the official
**Last recording** and **Live view** cameras. [Compare entity types and setup requirements](docs/compatibility.md#official-ring-and-ring-mqtt-sources).

### 24/7 recording and event playback

Start with the official **Last recording** camera. On older versions of Core,
a recent Live View event with no video can hide a ready recording. Home
Assistant [merged the fix](https://github.com/home-assistant/core/pull/195890)
and [targeted Core 2026.12.3](https://github.com/home-assistant/core/milestone/847).
With the fix, the camera and timestamp sensor both select the newest event
marked ready in the history Ring supplies.

Ring may still omit a clip or its playback link. Check the camera in Home
Assistant first. For manual browsing, Ring-MQTT **Event Select** offers
available event clips by category. Use the Ring app for the continuous timeline.

## Get started

Ring View requires **Home Assistant 2026.7 or newer**. For a new setup, add
the official [Ring integration](https://www.home-assistant.io/integrations/ring/)
and sign in there. Ring View uses your existing Home Assistant entities
without a separate Ring login. [Ring-MQTT is optional](#when-to-add-ring-mqtt).

The card requires both fields, even if you only plan to watch Live.

- **Recording source** — Enable the **Last recording** camera on your Ring
  device. Home Assistant disables it by default. Playing saved Ring videos
  requires a Ring plan that includes recording.
- **Live camera** — Choose **Live view**. You can watch live video without
  a Ring subscription.

[Find your camera entities](docs/configuration.md#choosing-camera-entities) ·
[Other supported sources](docs/compatibility.md#official-ring-and-ring-mqtt-sources)

[![Open Ring View in the Home Assistant Marketplace.](https://my.home-assistant.io/badges/marketplace_repository.svg)](https://my.home-assistant.io/redirect/marketplace_repository/?owner=thomasgregg&repository=ring-view&category=plugin)

Ring View is included in the default Home Assistant Marketplace catalog. On Home Assistant 2026.11 or newer, existing HACS installations migrate to the Marketplace automatically. On earlier supported versions, find Ring View in HACS.

1. Use the button above or search for **Ring View** under **Settings → Marketplace**, then select **Install**.
2. Refresh Home Assistant.
3. Edit your dashboard, select **Add card → Ring View**, and choose a recording source and Live camera.

The Marketplace and HACS register the JavaScript module automatically when dashboard resources are managed in the UI. For manual installation, see the [installation and configuration guide](docs/configuration.md#manual-installation).

The minimal YAML equivalent is:

```yaml
type: custom:ring-view
recording_entity: camera.front_door_last_recording
live_entity: camera.front_door_live_view
```

### Configure visually

YAML is optional. The visual editor lets you select the media sources and configure
dashboard behavior, manual snapshots, Talk, doorbell features, door access and
appearance. The [configuration table](docs/configuration.md#configuration-reference)
matches each YAML option to its editor label, default and available values.

#### If you use Ring-MQTT Event Select for recordings

Event Select is a Home Assistant menu that divides recordings into Ding,
Motion, Person, and on-demand categories. Ring View offers two behaviors:

- **Newest event (automatic)** is the default. Configure **Last activity
  timestamp** with a Ring source that reports an event category. Ring View maps
  that latest category to its slot 1, waits for Ring-MQTT to publish the matching
  event ID and URL, and then starts playback.
- **Selected event (manual)** keeps the Event Select choice. Use it to browse
  older entries such as Ding 3 or Motion 2.

Automatic mode also reselects slot 1 when a second event arrives in the same
category, even though the menu text did not change. While Ring is processing a
new event, the previous URL is not reused. Ring View tries the direct recording
first on every browser, including iPhone and iPad. If the browser rejects that
recording, Ring View requests the matching **(Transcoded)** delivery path.
Ring-MQTT can take several seconds to prepare that URL, during which Ring View
shows the **Loading…** badge.

<p align="center">
  <a href="https://github.com/thomasgregg/ring-view/blob/main/docs/images/configuration-editor.png">
    <img src="https://raw.githubusercontent.com/thomasgregg/ring-view/main/docs/images/configuration-editor.png" alt="Ring View visual configuration editor showing camera selection, Dashboard card, Fullscreen viewer, Snapshots, Doorbell features, Door access, and Card appearance" width="760">
  </a>
  <br>
  <sub>Everything can be configured from the Home Assistant card editor.</sub>
</p>

Tap the card to open the viewer. The history icon selects the latest recording;
the red dot selects Live. Ring View's own controls use consistent dark,
borderless rails over the camera image. The browser or Home Assistant player's
native playback, volume, timeline, and fullscreen controls remain unchanged.

### Choose how the dashboard card works

In the visual editor, open **Dashboard card → Dashboard behavior**:

| Choose | What it does | Good for |
| --- | --- | --- |
| **Open fullscreen viewer** (default) | Shows a still image. Tap it to open the complete viewer. | Phones and everyday dashboards. |
| **Control camera in card** | Adds Recording, Live and optional visitor controls directly to the card. The enlarge button remains at the top right and opens the complete Ring View viewer. | Wall tablets and hands-on dashboards. |

For an interactive card, **No — wait for a tap** is the calmest startup choice.
The selected Recording or Live view remains highlighted while its still image
waits for your tap, but no player is loaded yet. You can instead start the last
recording or Live automatically. The two nearby sound switches independently
choose whether dashboard recordings and dashboard Live start muted. This keeps
the choice visible and predictable instead of letting the card decide from the
device type. In a Sections dashboard, the card requires at least **12 columns**.
New cards use automatic height; an explicitly selected row count, including
three rows, remains fixed.

Common starting points:

- **Everyday dashboard:** open the fullscreen viewer when the card is tapped.
- **Wall tablet:** show controls in the card and wait for a tap before starting media.
- **Entrance monitor:** show controls in the card, start media automatically,
  and leave its matching dashboard sound switch enabled.

[Compare every dashboard option and see complete examples](docs/configuration.md#dashboard-card-behavior)

### Picture-in-picture

1. Start **Live** or **Last recording** on the interactive card or in fullscreen. On a supported dashboard, the PiP button is visible from the first still image and stays dimmed until a compatible video is ready.
2. On the dashboard, look beside or below **Expand**. In expanded native Live, look at the lower right of the video. Expanded recordings and fallback Live use the header or **⋮**. In fullscreen the button can disappear if the player cannot provide a compatible video.
3. Select **Return to viewer** on the camera card to bring the video back. The expanded viewer minimizes while the video floats. Entering picture-in-picture releases the microphone and cancels an unfinished door hold.

**Switching dashboards?** Start in fullscreen to keep the same session when
moving between dashboards in one tab. Interactive Live also keeps its session
when using Home Assistant’s native two-way audio. Other inline WebRTC players
may reconnect when Home Assistant removes the original card. Reloading the
page ends playback.

The button is **on by default**. To hide it for this camera, open **Card
appearance → Show picture-in-picture button** or set `show_pip_button: false`.
This applies to both the interactive card and fullscreen viewer.

[Compatibility and troubleshooting](docs/playback-and-troubleshooting.md#picture-in-picture)

### Save a snapshot

**Download image from recording** saves the moment shown in **Last recording**.
Enable **Snapshots → Show snapshot button**, play the recording, pause at the
moment you want, then open the dashboard camera menu or **⋮** in the expanded
viewer. The option appears only when the browser allows image capture. Some
Ring recordings allow playback only.

**Download snapshot** requests the latest available camera still in either mode.
This image may be older than Live
and is independent of the recording. The expanded viewer offers this download
even when the dashboard camera button is off.

Enable **Snapshots → Show snapshot button** to also save a timestamped JPEG on
Home Assistant. In Live, use the dashboard camera button or **⋮ → Save to Home
Assistant** in the expanded viewer. The default destination is
`/media/ring-view`. Open **Media → My media → ring-view** to see saved images.
A successful save turns the dashboard icon green or shows a confirmation
in the expanded viewer.

Ring View uses the camera selected under **Snapshots → Device snapshot camera**
when available. Otherwise, it asks the Live camera for a still. The official Ring
Live camera may return an older image. With a Ring-MQTT Snapshot camera, Ring
View can request a new image using the device’s **Take Snapshot** button.

[Snapshot source, folder, validation, and privacy details](docs/configuration.md#saving-a-manual-snapshot)

### Enable native Home Assistant two-way audio

Ring View can use Home Assistant’s own two-way audio on a compatible Live camera. For the official Ring integration, you need **Home Assistant 2026.12 or newer** and a device that supports talking in the Ring app.

1. While two-way audio is a Labs preview, open **Settings → System → Labs** in Home Assistant and turn on **Two-way audio**. [Open Labs](https://my.home-assistant.io/redirect/labs/)
2. Edit the Ring View card. Under **Live camera**, select the official Ring **Live view** entity. Expand **Fullscreen viewer**, turn on **Enable two-way audio**, leave **Talkback provider** on **Automatic**, and save.
3. Open or reopen **Live** over HTTPS. Press and hold **Talk** and allow microphone access if prompted. Start speaking when the button lights up and the slash disappears from the microphone. Release to stop. If granting permission interrupted the hold, press again.

**What Automatic does.** Each time Live starts, the card checks the selected camera and the Home Assistant player. If they support native two-way audio over WebRTC, Home Assistant handles the microphone. If that check fails on an official Ring Live camera, including with Labs off or on HA 2026.7–2026.11, the card uses Ring View’s own player. A one-way Ring-MQTT RTSP feed continues with video and incoming audio where available.

**How to verify native audio.** Both providers show the same Talk button. To test native audio specifically, select **Home Assistant** as the provider and reopen Live. Return to **Automatic** afterward if you want fallback. [Provider settings](docs/configuration.md#talkback-provider) · [Home Assistant’s Ring two-way audio guide](https://www.home-assistant.io/integrations/ring/#two-way-audio)

### Add Talk or door access

**Talk**, **Open** and **Unlock** fit their translated labels with matching
padding and a 48-pixel height. While Live connects, the buttons keep their
labels. Each disabled button dims its icon and text together. The **Talk**
label stays in place while you speak. Its tooltip and screen reader
instruction change to **Release to stop**.

The active microphone and door confirmation use your Home Assistant theme’s
primary color. Hold **Open** or **Unlock** until the fill reaches the right
edge (1.6 seconds by default).

For more compact buttons, turn off **Card appearance → Show Talk and door button text**.
Talk and door actions then remain 48-pixel controls with icons, hover labels,
and screen-reader names in both the dashboard card and fullscreen viewer.

To add a door action, open **Door access** and select a lock. Choose **Unlock**
or, for a compatible lock such as Nuki, **Open door** to release the latch. An
optional contact sensor makes the icon show whether the physical door is open
or closed. Door actions are Live-only, fullscreen-only and hold-to-activate by
default.

[Door states and safety options](docs/door-access.md) · [All settings and examples](docs/configuration.md) · [Talkback help](docs/playback-and-troubleshooting.md)

## Built-in Ring integration or the temporary patch?

**Ring View works with Home Assistant's built-in Ring integration.** The separate [Ring WebRTC Backend Patch](https://github.com/thomasgregg/ring-webrtc-backend-patch) is optional; it does not unlock features or provide Ring credentials.

| Setup | What changes |
| --- | --- |
| Built-in Ring integration only | Recording, Live, and supported talkback work through your existing Ring entities. A known backend teardown defect can affect later Live connections after a session closes. |
| Built-in Ring + optional backend patch | The same cameras and features, with a narrowly scoped workaround for that teardown defect on the supported Ring library version. The patch runs alongside Ring; it does not replace it. |

The [upstream fix](https://github.com/python-ring-doorbell/python-ring-doorbell/pull/534) has been merged. Home Assistant Core 2026.12.2 still uses the affected library, so the patch remains an optional workaround. The patch cannot change iPhone autoplay rules or resolve network problems.

[When to use it, upstream tracking, and how to remove it safely](docs/backend-patch.md)

## Make your doorbell do more

The included **Ring View doorbell notification** blueprint connects either an
official Ring Ding event or Ring-MQTT Ding sensor, a preview camera, and the
Companion app:

1. Someone rings → your phone gets an immediate notification.
2. Tap the notification or choose **View Live** → Ring View opens directly in
   its fullscreen Live viewer.
3. The automation waits up to two minutes for a fresh preview. A new official
   recording adds an image and **Watch Recording**. A new Ring-MQTT Ding
   snapshot adds just the image. If neither arrives, the original alert stays in place.

It works even when the dashboard is closed, and the preview does not start
another live session. Select the matching Ring View Live camera and recording
source when creating or updating the blueprint automation.

If iOS can display the expanded camera view but shows an attachment error in
the compact thumbnail, the blueprint can optionally save the fresh frame in
`/config/www` and use your full external Home Assistant HTTPS address. This is
opt-in because files served through `/local` are publicly accessible to anyone
who knows their URL.

[![Import the Ring View doorbell notification blueprint.](https://my.home-assistant.io/badges/blueprint_import.svg)](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https://github.com/thomasgregg/ring-view/blob/main/blueprints/automation/ring_view/doorbell_notification.yaml)

Already using an older version? Import it again and choose **Overwrite**. Your
automation must then be updated with the Ring View Live camera and recording
source used by the card. You can also switch its Ding and preview entities
between official Ring and Ring-MQTT in the normal visual editor. Choose English
or German notification text and optionally name the entrance. Tapping always
opens Live. Each doorbell gets its own alert tag.

Use the same doorbell signal in your own Home Assistant automations for porch
lights, announcements, or presence-aware alerts. Those are ideas for
additional automations—not actions the included blueprint runs automatically.

[Set up notifications and explore automation ideas](docs/notifications.md)

## Guides and support

- [Configuration, visual editor, manual snapshots, layouts, and previews](docs/configuration.md)
- [Door-access design, states, and configuration](docs/door-access.md)
- [Playback, talkback, iPhone rotation, and troubleshooting](docs/playback-and-troubleshooting.md)
- [Optional temporary backend patch](docs/backend-patch.md)
- [Doorbell notifications and automation blueprint](docs/notifications.md)
- [Official Ring realtime-listener analysis (Home Assistant 2026.9.2)](docs/ring-listener-reliability-analysis.md)
- [Security, privacy, and accessibility](docs/privacy-and-accessibility.md)
- [Compatibility](docs/compatibility.md) · [Testing and development](docs/testing.md) · [Rollback](docs/rollback.md) · [Changelog](CHANGELOG.md)

Ring View uses the media sources provided by Home Assistant and includes no telemetry or analytics. Microphone access is requested only when you press **Talk**.

## License

[MIT](LICENSE)
