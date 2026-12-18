# <img src="https://raw.githubusercontent.com/thomasgregg/ring-view/main/docs/images/ring-view-icon.png" alt="" width="48" height="48" align="absmiddle"> Ring View — A camera card for Home Assistant

[![Latest release](https://img.shields.io/github/v/release/thomasgregg/ring-view?display_name=tag&sort=semver)](https://github.com/thomasgregg/ring-view/releases/latest)
[![Validate](https://github.com/thomasgregg/ring-view/actions/workflows/validate.yml/badge.svg)](https://github.com/thomasgregg/ring-view/actions/workflows/validate.yml)
[![Home Assistant Marketplace](https://img.shields.io/badge/Home%20Assistant-Marketplace-41BDF5.svg)](https://www.home-assistant.io/integrations/marketplace/)
[![License: MIT](https://raw.githubusercontent.com/thomasgregg/ring-view/main/docs/images/license-mit.svg)](https://github.com/thomasgregg/ring-view/blob/main/LICENSE)

Live video, recordings, two-way audio, picture-in-picture, zoom, snapshots and door access. Works with Ring, Ring-MQTT and other Home Assistant cameras.

Choose a camera from Reolink, UniFi Protect, ONVIF, Frigate, Ring or any other integration that provides a `camera.*` entity. [Available features](docs/compatibility.md#other-home-assistant-cameras) depend on your camera, integration and browser.

<p align="center">
  <a href="https://raw.githubusercontent.com/thomasgregg/ring-view/46efec42639dcbeb7d107919bfd47952c000c5bf/docs/images/ring-view-overlay.webp">
    <img src="https://raw.githubusercontent.com/thomasgregg/ring-view/46efec42639dcbeb7d107919bfd47952c000c5bf/docs/images/ring-view-overlay.webp" alt="Gate feature overview with Last recording selected and 3 min ago below the name. Labels identify Live, the doorbell alert, Snapshot, Picture-in-picture, Fullscreen, Talk and Open." width="100%">
  </a>
  <br><em>This overview combines both modes. Talk requires Live. Recording snapshots depend on browser access.</em>
</p>

## What’s new since version 0.15.0

| Feature | How to use it |
| --- | --- |
| [Recording history](docs/configuration.md#recording-history) | Browse dates, see available thumbnails and play clips inside Recordings. Back returns to the same list. Use ⋮ in Recordings to switch cameras or Reolink resolution. Pair a Reolink live stream with Frigate clips using a separate history camera. |
| [Automatic camera setup](docs/entities.md) | Choose **Camera** once. Check inferred roles in **Advanced camera settings**. Keep an existing Live and recording pair or override individual sources. |
| [Dashboard layouts](#dashboard-layouts) | Put the controls on the picture or move them to a toolbar above or below it. |
| [Picture-in-picture](#picture-in-picture) | On supported browsers, the button now appears on the dashboard’s still image and activates when video is ready. |
| [Zoom and pan](#zoom-and-pan) | Enlarge a detail in native expanded Live, drag to move around and use the overview to reset. |
| [Playback controls and status](docs/playback-and-troubleshooting.md#reading-the-status-badge) | Check connection status, use native audio and fullscreen controls, and see recording age when available. Native Live hides idle controls and keeps active holds reachable. |
| [Still preview in the editor](#configure-visually) | Check the selected camera, simulate a ring or preview fullscreen without starting playback. |
| [Snapshots](#save-a-snapshot) | Save a Live still or capture a readable recording frame on the dashboard or in the expanded viewer. |
| [Visitor actions](#add-talk-or-door-access) | Use native two-way audio when supported. Live-only door actions require a ready picture and cancel an unfinished hold when video drops. |
| [Doorbell notifications](#make-your-doorbell-do-more) | Open the matching viewer from a phone, including Live-only and recording-only setups. Choose English, German or French in the blueprint. |

**Upgrading from 0.15.0?** You need Home Assistant Core **2026.12.2 or newer**. Existing card YAML and camera assignments remain supported. Updating the card alone leaves your automations in place. Before overwriting the optional notification blueprint, [save your existing inputs and review the migration steps](docs/notifications.md#upgrading-an-existing-automation).

## Contents

- [Everyday uses](#what-you-can-do)
  - [Dashboard layouts](#dashboard-layouts)
  - [Camera controls](#camera-controls)
- [Using Ring and Ring-MQTT](#using-ring-and-ring-mqtt)
  - [When to add Ring-MQTT](#when-to-add-ring-mqtt)
- [Install and get started](#get-started)
  - [Every entity field and how detection works](docs/entities.md)
  - [Configure visually](#configure-visually)
  - [Choose the dashboard card behavior](#choose-how-the-dashboard-card-works)
  - [Use picture-in-picture](#picture-in-picture)
  - [Zoom and pan](#zoom-and-pan)
  - [All settings and defaults](docs/configuration.md#configuration-reference)
  - [Save a snapshot](#save-a-snapshot)
  - [Enable native Home Assistant two-way audio](#enable-native-home-assistant-two-way-audio)
  - [Add Talk or door access](#add-talk-or-door-access)
- [Built-in Ring integration and existing patches](#built-in-ring-integration-and-existing-patches)
- [Doorbell notifications](#make-your-doorbell-do-more)
- [Guides and support](#guides-and-support)

## What you can do

- **At the front door**, an amber bell appears for 12 seconds. With Live available, choose **Open live view** to answer from a recording. Hold **Talk** to speak. A separately configured lock can show the physical door state through a contact sensor.
- **On a wall tablet**, keep a lightweight still or start video when the card becomes visible. Use separate sound settings for in-card playback and the expanded viewer. [Compare setups](docs/configuration.md#dashboard-card-behavior)
- **When checking a delivery**, compare the [recording age](#recording-age) with the latest device snapshot. Choose [Newest image](docs/configuration.md#freshest-snapshot-preview) when both sources supply capture times.
- **On a shared dashboard**, the card follows each user’s Home Assistant language and theme. English, French and German are included, with English as the fallback. See [keyboard, screen reader and privacy details](docs/privacy-and-accessibility.md).

### Dashboard layouts

In **Card behavior**, turn on **Show camera controls** and choose a **Control layout**.

<p align="center">
  <a href="https://raw.githubusercontent.com/thomasgregg/ring-view/8d39894881b637c6a9a942de63a765de0e162891/docs/images/dashboard-layouts.webp">
    <img src="https://raw.githubusercontent.com/thomasgregg/ring-view/8d39894881b637c6a9a942de63a765de0e162891/docs/images/dashboard-layouts.webp" alt="The same gate camera in three equal-height cards. Overlay puts controls on the picture. Top toolbar and Bottom toolbar place them above and below it." width="100%">
  </a>
</p>

| Layout | When to use it |
| --- | --- |
| **Overlay** (default) | Keep the full card available for video. The controls sit on the image and the Live confirmation fades. |
| **Top toolbar** | Keep the top of the picture clear and read the camera name and status above it. |
| **Bottom toolbar** | Keep the controls within reach at the bottom of the card. The snapshot menu opens upward. |

Both dashboard toolbars keep the Live / Last recording switcher centered. On narrow cards, tap **⋮ More actions** next to Expand to find Recording history, direct snapshot actions and Picture-in-picture when available. These actions move back onto the toolbar as space allows.

Both toolbars show the recording age when available or a green **Live** indicator while the stream is ready. The expanded viewer always uses a top toolbar. Talk, door actions and playback controls stay on the video.

The comparison uses equal card heights. With automatic height, a toolbar adds 64 px and preserves the picture size. [See the editor settings and YAML](docs/configuration.md#dashboard-card-behavior).

### Camera controls

- Select the **clock** for **Last recording** or the **red dot** for **Live**. The shaded circle marks the selected mode. The switcher appears when both sources are available. With a supported Reolink, UniFi Protect or Frigate camera, it can find the latest clip in Home Assistant Media. The stacked play icon opens **Recording history**. You can hide it without losing **Last recording**. [Combine live video, recordings and MQTT sensors](docs/configuration.md#combining-camera-sources).
- Use the **camera icon** to [save a snapshot](#save-a-snapshot), the **inset window** for [picture-in-picture](#picture-in-picture) or the **four corners** to expand the viewer.
- Hold **Talk** to speak. If you configure [door access](#add-talk-or-door-access), the default gesture is to hold **Unlock** or **Open**.

Available controls depend on your camera, browser and card settings. [See the annotated Top toolbar layout](https://raw.githubusercontent.com/thomasgregg/ring-view/8d39894881b637c6a9a942de63a765de0e162891/docs/images/ring-view-controls.webp).

## Using Ring and Ring-MQTT

If you use another camera integration, [skip to setup](#get-started).

**For Ring cameras, start with Home Assistant’s [official Ring integration](https://www.home-assistant.io/integrations/ring/).**
Choose **Live view** for Live and Talk. For playback, enable the **Last recording**
camera and select it as the recording source. A Ring plan that includes recording
is required for saved clips with either integration.

You can also use [Ring-MQTT](https://github.com/tsightler/ring-mqtt) on its own
or [mix sources](#when-to-add-ring-mqtt) on the same card.

| Feature | Official Ring | Ring-MQTT |
| --- | --- | --- |
| **Live video** | Live view camera | [Set up a camera](docs/compatibility.md#live-video-and-talkback) for the Live RTSP stream. |
| **Two-way audio** | [Automatic](#enable-native-home-assistant-two-way-audio) prefers native Talk with Labs enabled on supported cameras. Ring View’s player provides the fallback. | Incoming audio only over RTSP. Use the official Live view camera for Talk. |
| **Recordings** | Last recording camera, disabled by default | [Event Select](#if-you-use-ring-mqtt-event-select-for-recordings) offers up to five clips per category. Select manually or use a category-aware **Last activity** source. |
| **Recording age** | Separate [Last recording timestamp sensor](#recording-age), disabled by default | Ding and motion timestamps show when activity occurred. |
| **Picture-in-picture** | Live and recordings on [supported players](docs/compatibility.md#picture-in-picture) | Live and recordings on supported players |
| **[Zoom and pan](#zoom-and-pan)** | Native expanded Live when available | Same requirement for the Home Assistant camera streaming the MQTT feed |
| **Doorbell and motion** | Ding and motion events | Ding and motion binary sensors |
| **Dashboard preview** | Still from Last recording or Live view | [Snapshot camera](docs/configuration.md#freshest-snapshot-preview) |
| **Manual snapshots** | Saves a [camera still](#save-a-snapshot), which can differ from the current Live frame. | Requests a fresh image with Take Snapshot and waits for it before saving. |
| **Phone notifications** | A fresh recording adds a preview and, with a matching recording source, **Watch latest recording**. | A fresh Ding snapshot adds a preview. **View Live** is available if a Live camera is configured. |
| **Door access** | Home Assistant lock with optional contact sensor | Home Assistant lock with optional contact sensor |

Use **Ding** for the doorbell alert. The [notification blueprint](docs/notifications.md#setup)
offers **View Live** automatically for cameras advertising stream support. You can mix the trigger and preview sources.
A snapshot alone cannot enable **Watch latest recording**.

[Door access](docs/door-access.md) defaults to **Unlock**. Choose **Open door**
only if your lock supports releasing the latch.

### Recording age

For Reolink archive clips, Ring View reads the clip start time using the Home Assistant time zone. The camera and Home Assistant should use the same time zone. Frigate events use their start timestamp when available. The toolbar shows the age as plain text. A green dot marks Live.

With the official Ring integration, open **Settings → Devices & services → Entities**
and enable the **Last recording** timestamp sensor for your camera. This sensor
is disabled by default and requires a supported camera with a Ring subscription.

Ring View automatically finds the enabled sensor on the same device as the
recording camera and shows **3 min ago** on the dashboard.
If Ring View cannot identify the sensor, select it under **Advanced camera settings →
Last activity**. An explicit selection takes precedence. Ding and
motion sources show **Activity · 3 min ago**. The expanded viewer keeps the
history and pulse icons. Hover for the exact time. Ring-MQTT setups can keep using
their existing sources.

The timestamp shows when Ring created the latest recording available for
playback. Processing can finish later. Enabling the sensor does not speed up
delivery or change which clip the camera serves.

The notification blueprint also offers an optional **Last recording timestamp**
source for official Ring. Select the sensor belonging to the preview camera.
It checks the recording time during the existing preview wait. A clip already present at the first check needs both a recent camera update and a matching fresh timestamp. The phone alert and **View Live** action remain immediate, with
no added fixed delay. Leave the field empty for the previous behaviour or a
Ring-MQTT snapshot preview. Before overwriting an older blueprint, [save the automation inputs and review the new Camera selection](docs/notifications.md#upgrading-an-existing-automation).

### When to add Ring-MQTT

If the official integration covers your needs, you can skip Ring-MQTT.
Add it for a specific feature and keep the sources that already work.

- **Dedicated snapshots.** Under **Advanced camera settings → Device snapshot**, select
  the Ring-MQTT **Snapshot** camera. For phone previews, choose a **Snapshot
  Mode** that includes **Ding**.
- **Older recordings.** Choose **Event Select** as the recording source and
  **Selected event** to browse available clips by category.
- **Missed doorbell or motion events.** Use the Ring-MQTT **Ding** sensor for
  the doorbell alert. For activity time, choose a Ding or motion sensor under
  **Advanced camera settings → Last activity**. This overrides recording age.

For example, you can add just the Snapshot camera and keep the official
**Last recording** and **Live view** cameras. [Compare entity types and setup requirements](docs/compatibility.md#official-ring-and-ring-mqtt-sources).

### 24/7 recording and event playback

Use the official **Last recording** camera. On Core 2026.12.2, a newer Live
session without a ready clip can leave the camera and its timestamp sensor
on different events. This can affect **Newest image**. The
[Core fix for ready recordings](https://github.com/home-assistant/core/pull/195890)
aligns the camera and sensor on the newest ready event.

Ring may still omit a clip or its playback link. Check the camera in Home
Assistant first. For manual browsing, Ring-MQTT **Event Select** offers
available event clips by category. Use the Ring app for the continuous timeline.

## Get started

Use **Home Assistant Core 2026.12.2 or later**. Start with one camera already available in Home Assistant. Ring View uses its existing credentials. You can set up a live-only, recording-only or still-image card.

For Ring cameras, use the [Ring integration](https://www.home-assistant.io/integrations/ring/) or [Ring-MQTT](#when-to-add-ring-mqtt). **Live view** works without a Ring subscription. To play saved clips with the official Ring integration, enable **Last recording** on the device and use a plan that includes recording.

[Find your camera entities](docs/configuration.md#choosing-camera-entities) ·
[Other supported sources](docs/compatibility.md#other-home-assistant-cameras)

[![Open Ring View in the Home Assistant Marketplace.](https://my.home-assistant.io/badges/marketplace_repository.svg)](https://my.home-assistant.io/redirect/marketplace_repository/?owner=thomasgregg&repository=ring-view&category=plugin)

1. Select **Ring View** under **Settings → Marketplace**. Install the latest stable version, or use the [manual installation guide](docs/configuration.md#manual-installation).
2. Refresh Home Assistant.
3. Edit your dashboard, select **Add card → Ring View**, and choose your camera. Check **Advanced camera settings** if a stream is missing.

The Marketplace and HACS register the JavaScript module automatically when dashboard resources are managed in the UI. For manual installation, see the [installation and configuration guide](docs/configuration.md#manual-installation).

The following example lets Ring View detect the available companion sources.

```yaml
type: custom:ring-view
entity: camera.front_door_live_view
```

### Configure visually

Choose **Camera** and check the channel in the preview. If a source is missing, open **Advanced camera settings** to check the detected entities.

<p align="center">
  <a href="https://raw.githubusercontent.com/thomasgregg/ring-view/8d39894881b637c6a9a942de63a765de0e162891/docs/images/editor-overview.webp">
    <img src="https://raw.githubusercontent.com/thomasgregg/ring-view/8d39894881b637c6a9a942de63a765de0e162891/docs/images/editor-overview.webp" alt="Ring View editor with a camera selector, six settings sections, a still preview and the Simulate doorbell and Preview fullscreen buttons." width="88%">
  </a>
</p>

1. Open **Card behavior** to choose the opening view and [control layout](#dashboard-layouts). [See the Bottom toolbar example](docs/configuration.md#dashboard-card-behavior).
2. Choose **Playback & audio** to set separate sound preferences for **Card** and **Fullscreen**.
3. Try **Simulate doorbell** or **Preview fullscreen**, then save the card and open it to test playback.

The editor refreshes a still from the selected camera, even on the Live tab. It never streams, activates the microphone, saves a snapshot or operates a lock. The card picker uses the porch illustration, which also serves as the editor fallback.

[Entity reference and examples](docs/entities.md) · [Editor labels and YAML defaults](docs/configuration.md#configuration-reference)

#### If you use Ring-MQTT Event Select for recordings

Event Select is a Home Assistant menu that divides recordings into Ding,
Motion, Person, and on-demand categories. Ring View offers two behaviors:

- **Newest event** is the default when an activity source is available. Check **Last activity** for a Ring source that reports an event category. Ring View maps
  that latest category to its slot 1, waits for Ring-MQTT to publish the matching
  event ID and URL, and then starts playback.
- **Selected event** keeps the Event Select choice. New cards use this option when no activity source is available. Use it to browse
  older entries such as Ding 3 or Motion 2.

Automatic mode also reselects slot 1 when a second event arrives in the same
category, even though the menu text did not change. While Ring is processing a
new event, the previous URL is not reused. Ring View tries the direct recording
first on every browser, including iPhone and iPad. If the browser rejects that
recording, Ring View requests the matching **(Transcoded)** delivery path.
Ring-MQTT can take several seconds to prepare that URL, during which Ring View
shows **Loading…**.

### Choose how the dashboard card works

Under **Card behavior**, choose **Opening view** (Last recording, Live or Last used view). **Start video automatically** plays that view when the card becomes visible. **Playback & audio → Fullscreen → Autoplay recordings** is independent. With automatic playback off, choose a **Preview image**. With both sources, the default is a Last recording still that opens fullscreen. To play directly in the card, choose **Tap action → Play in card**. If controls are hidden, a second tap opens fullscreen.

Turn on **Show camera controls** to choose between [Overlay, Top toolbar and Bottom toolbar](#dashboard-layouts). To display a title like the ones shown above, enable **Show camera name** under **Appearance**.

**Playback & audio** has separate sound settings for **Card** and **Fullscreen**. In a Sections dashboard, the card requires at least **12 columns**.
New cards use automatic height; an explicitly selected row count, including
three rows, remains fixed.

Common starting points:

- **Everyday dashboard:** open the fullscreen viewer when the card is tapped.
- **Wall tablet:** show controls in the card and wait for a tap before starting media.
- **Entrance monitor:** show controls in the card, start media automatically,
  and keep **Playback & audio → Card → Mute Live** on for a silent Live monitor.

[Compare every dashboard option and see complete examples](docs/configuration.md#dashboard-card-behavior)

### Picture-in-picture

1. Start **Live** or **Last recording** on the interactive card or in fullscreen. With **Show camera controls** on in a supported browser, the PiP button is visible from the first still image and stays dimmed until a compatible video is ready.
2. On the dashboard, look beside or below **Expand**. In expanded native Live, look at the lower right of the video. Expanded recordings and fallback Live use the header. In fullscreen the button can disappear if the player cannot provide a compatible video.
3. Select **Return to viewer** on the camera card to bring the video back. The expanded viewer minimizes while the video floats. Entering picture-in-picture releases the microphone and cancels an unfinished door hold.

**Switching dashboards?** Start in fullscreen to keep the same session when
moving between dashboards in one tab. Interactive Live also keeps its session
when using Home Assistant’s native two-way audio. Other inline WebRTC players
may reconnect when Home Assistant removes the original card. Reloading the
page ends playback.

The button is **on by default**. To hide it for this camera, turn off **Appearance → Picture-in-picture button** or set `show_pip_button: false`.
This hides the button on both surfaces and also disables native expanded [zoom](#zoom-and-pan).

[Compatibility and troubleshooting](docs/playback-and-troubleshooting.md#picture-in-picture)

### Zoom and pan

Open **Live** in the expanded Ring View viewer. On a compatible Home Assistant player, pinch on a touchscreen or hold **Ctrl** or **⌘** while scrolling over the picture. Double-click to zoom to 2× and double-click again to reset. Drag the enlarged image to pan. The upper-right overview shows which part of the frame you are viewing and offers a reset.

Zoom is local to the picture. The camera stays in place. The card itself, Last recording and fallback Live players do not have this zoom control.

**Missing zoom?** Keep **Appearance → Image fit** set to **Fit** and leave **Picture-in-picture button** on, with **Playback & audio → Fullscreen → Mute Live** off. These are the defaults. Reopen Live after changing settings. [Player requirements and exceptions](docs/compatibility.md#expanded-live-viewer)

### Save a snapshot

Enable **Features → Snapshot** and select **Live** on the interactive dashboard or in the expanded viewer. The camera icon opens a preview of the configured snapshot camera, falling back to the Live camera. The latest still can be older than the stream.

**Download snapshot** saves the image on your device. **Save to Home Assistant** uses the configured folder, normally **Media → My media → ring-view**, using the configured snapshot directory. With a recognized Ring-MQTT snapshot source, both actions request a fresh image before saving.

**Last recording** shows the camera icon when the browser can read the video. Pause on the frame you want and choose **Download snapshot** or **Save to Home Assistant**. Saving to local media requires an administrator account, Media Source and a folder under `/media`. If capture is blocked, the icon stays hidden.

[Snapshot source, folder, validation, and privacy details](docs/configuration.md#saving-a-manual-snapshot)

### Enable native Home Assistant two-way audio

Ring View can use Home Assistant’s own two-way audio on a compatible Live camera. For the official Ring integration, you need a device that supports talking in the Ring app.

1. While two-way audio is a Labs preview, open **Settings → System → Labs** in Home Assistant and turn on **Two-way audio**. [Open Labs](https://my.home-assistant.io/redirect/labs/)
2. Edit the Ring View card. In **Advanced camera settings → Live stream**, check the official Ring **Live view** entity. Expand **Features**, turn on **Talk**, leave **Audio connection** on **Automatic**, and save.
3. Open or reopen **Live** over HTTPS. Press and hold **Talk** and allow microphone access if prompted. Start speaking when the button lights up and the slash disappears from the microphone. Release to stop. If granting permission interrupted the hold, press again.

**What Automatic does.** Each time Live starts, the card checks the selected camera and the Home Assistant player. If they support native two-way audio over WebRTC, Home Assistant handles the microphone. If that check fails on an official Ring Live camera, including with Labs off, the card uses Ring View’s own player. A one-way Ring-MQTT RTSP feed continues with video and incoming audio where available.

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

For more compact buttons, turn off **Appearance → Talk and door button labels**.
Talk and door actions then remain 48-pixel controls with icons, hover labels,
and screen-reader names in both the dashboard card and fullscreen viewer.

To add a door action, open **Door access** and select a lock. Choose **Unlock**
or, for a compatible lock such as Nuki, **Open door** to release the latch. An
optional contact sensor makes the icon show whether the physical door is open
or closed. Door actions default to Live with hold-to-activate in fullscreen and on
dashboards with camera controls enabled. Choose **Fullscreen only** to keep
the door action off the dashboard.

[Door states and safety options](docs/door-access.md) · [All settings and examples](docs/configuration.md) · [Talkback help](docs/playback-and-troubleshooting.md)

## Built-in Ring integration and existing patches

Use the built-in Ring integration. If you already use the temporary Ring
WebRTC Backend Patch, check the Ring library bundled with your Core release
before removing it. The [upstream fix](https://github.com/python-ring-doorbell/python-ring-doorbell/pull/534)
is included in the [0.11.1 library update](https://github.com/home-assistant/core/pull/198014).

[Check the installed version and retire the patch](docs/backend-patch.md)

## Make your doorbell do more

The **Ring View doorbell notification** blueprint connects a doorbell signal and an optional preview camera to the Companion app. It works when the dashboard is closed.

1. A doorbell press sends an immediate notification.
2. Tap it to open fullscreen Live if configured, or the dashboard otherwise.
3. The automation waits up to two minutes for a fresh preview. A verified clip adds **Watch latest recording** when the action is enabled. A new snapshot adds the image. If neither arrives, the original alert stays in place.

If iOS can display the expanded camera view but shows an attachment error in
the compact thumbnail, the blueprint can optionally save the fresh frame in
`/config/www` and use your full external Home Assistant HTTPS address. This is
opt-in because files served through `/local` are publicly accessible to anyone
who knows their URL.

[![Import the Ring View doorbell notification blueprint.](https://my.home-assistant.io/badges/blueprint_import.svg)](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https://github.com/thomasgregg/ring-view/blob/v0.17.0/blueprints/automation/ring_view/doorbell_notification.yaml)

Choose **Camera** once to match the saved card. Pick your doorbell signal, phone, dashboard view and preferred language. An optional preview supplies images. **Advanced settings** lets you override playback actions. [Setup](docs/notifications.md#setup) · [Upgrading an existing automation](docs/notifications.md#upgrading-an-existing-automation)

Use the same doorbell signal in your own Home Assistant automations for porch
lights, announcements, or presence-aware alerts. These require separate automations.

[Set up notifications and explore automation ideas](docs/notifications.md)

## Guides and support

- [All eight entity fields, related Ring sensors and explicit camera pairs](docs/entities.md)
- [Configuration, visual editor, manual snapshots, layouts, and previews](docs/configuration.md)
- [Migration from older cards](docs/configuration.md#migration-from-older-cards)
- [Door-access design, states, and configuration](docs/door-access.md)
- [Playback, talkback, iPhone rotation, and troubleshooting](docs/playback-and-troubleshooting.md)
- [Existing backend patch and removal](docs/backend-patch.md)
- [Doorbell notifications and automation blueprint](docs/notifications.md)
- [Official Ring realtime-listener analysis (Home Assistant 2026.9.2)](docs/ring-listener-reliability-analysis.md)
- [Security, privacy, and accessibility](docs/privacy-and-accessibility.md)
- [Compatibility](docs/compatibility.md) · [Testing and development](docs/testing.md) · [Rollback](docs/rollback.md) · [Changelog](CHANGELOG.md)

Ring View uses the media sources provided by Home Assistant and includes no telemetry or analytics. Microphone access is requested only when you press **Talk**.

## License

[MIT](LICENSE)
