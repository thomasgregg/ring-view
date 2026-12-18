# <img src="https://raw.githubusercontent.com/thomasgregg/ring-view/main/docs/images/ring-view-icon.png" alt="" width="48" height="48" align="absmiddle"> Ring View — A camera card for Home Assistant

[![Latest release](https://img.shields.io/github/v/release/thomasgregg/ring-view?display_name=tag&sort=semver)](https://github.com/thomasgregg/ring-view/releases/latest)
[![Validate](https://github.com/thomasgregg/ring-view/actions/workflows/validate.yml/badge.svg)](https://github.com/thomasgregg/ring-view/actions/workflows/validate.yml)
[![Home Assistant Marketplace](https://img.shields.io/badge/Home%20Assistant-Marketplace-41BDF5.svg)](https://www.home-assistant.io/integrations/marketplace/)
[![License: MIT](https://raw.githubusercontent.com/thomasgregg/ring-view/main/docs/images/license-mit.svg)](https://github.com/thomasgregg/ring-view/blob/main/LICENSE)

Live video, recordings, two-way audio, picture-in-picture, zoom, snapshots and door access. Works with Ring, Ring-MQTT and other Home Assistant cameras.

[Features](#features-at-a-glance) · [Get started](#get-started) · [Dashboard layouts](#dashboard-layouts) · [Recordings](#recordings) · [Talk and door access](#talk-and-door-access) · [Notifications](#doorbell-notifications) · [Ring and Ring-MQTT](#using-ring-and-ring-mqtt) · [Guides](#guides-and-support)

<p align="center">
  <a href="https://raw.githubusercontent.com/thomasgregg/ring-view/d763d4e504512e5f1ac2bb55e06f17fa94153261/docs/images/ring-view-overlay.webp">
    <picture>
      <source media="(max-width: 700px)" srcset="https://raw.githubusercontent.com/thomasgregg/ring-view/d763d4e504512e5f1ac2bb55e06f17fa94153261/docs/images/ring-view-overlay-mobile.webp">
      <img src="https://raw.githubusercontent.com/thomasgregg/ring-view/d763d4e504512e5f1ac2bb55e06f17fa94153261/docs/images/ring-view-overlay.webp" alt="Gate camera in overlay mode with the recording age, playback switch, camera controls and Talk and Open buttons." width="100%">
    </picture>
  </a>
  <br><em>This 0.18 beta example shows controls from both Live and Last recording.</em>
</p>

## Features at a glance

| Feature | What you can do |
| --- | --- |
| [<img src="https://raw.githubusercontent.com/thomasgregg/ring-view/6fe77630b2d14c1475c373d9de0a693e8fa5b3aa/docs/images/features/history.svg" alt="" width="18" height="18" align="absmiddle"> <img src="https://raw.githubusercontent.com/thomasgregg/ring-view/6fe77630b2d14c1475c373d9de0a693e8fa5b3aa/docs/images/features/live.svg" alt="" width="18" height="18" align="absmiddle">&nbsp;Last recording and Live](#camera-controls) | Switch between the latest clip and the live stream. |
| [<img src="https://raw.githubusercontent.com/thomasgregg/ring-view/6fe77630b2d14c1475c373d9de0a693e8fa5b3aa/docs/images/features/recordings.svg" alt="" width="18" height="18" align="absmiddle">&nbsp;Recording history](#recordings) (beta) | Browse clips by date, play a recording and return to your place in the list. |
| [<img src="https://raw.githubusercontent.com/thomasgregg/ring-view/6fe77630b2d14c1475c373d9de0a693e8fa5b3aa/docs/images/features/snapshot.svg" alt="" width="18" height="18" align="absmiddle">&nbsp;Snapshots](#save-a-snapshot) | Save a Live still to your device or Home Assistant. The beta also supports paused recording frames. |
| [<img src="https://raw.githubusercontent.com/thomasgregg/ring-view/6fe77630b2d14c1475c373d9de0a693e8fa5b3aa/docs/images/features/pip.svg" alt="" width="18" height="18" align="absmiddle">&nbsp;Picture-in-picture](#picture-in-picture) | Keep the video in a floating window while you use another app. |
| [<img src="https://raw.githubusercontent.com/thomasgregg/ring-view/6fe77630b2d14c1475c373d9de0a693e8fa5b3aa/docs/images/features/fullscreen.svg" alt="" width="18" height="18" align="absmiddle">&nbsp;Fullscreen](#camera-controls) | Expand the viewer for a closer look. |
| [<img src="https://raw.githubusercontent.com/thomasgregg/ring-view/6fe77630b2d14c1475c373d9de0a693e8fa5b3aa/docs/images/features/zoom.svg" alt="" width="18" height="18" align="absmiddle">&nbsp;Zoom and pan](#zoom-and-pan) | Zoom in on a parcel in fullscreen Live and drag to look around. |
| [<img src="https://raw.githubusercontent.com/thomasgregg/ring-view/6fe77630b2d14c1475c373d9de0a693e8fa5b3aa/docs/images/features/bell.svg" alt="" width="18" height="18" align="absmiddle">&nbsp;Doorbell alerts](#doorbell-notifications) | See a doorbell alert on your dashboard or open Live from a phone notification. |
| [<img src="https://raw.githubusercontent.com/thomasgregg/ring-view/6fe77630b2d14c1475c373d9de0a693e8fa5b3aa/docs/images/features/talk.svg" alt="" width="18" height="18" align="absmiddle">&nbsp;Talk (two-way audio)](#enable-native-home-assistant-two-way-audio) | Hold **Talk** to speak to a visitor. Release to mute your microphone. |
| [<img src="https://raw.githubusercontent.com/thomasgregg/ring-view/6fe77630b2d14c1475c373d9de0a693e8fa5b3aa/docs/images/features/open.svg" alt="" width="18" height="18" align="absmiddle">&nbsp;Open (door access)](#set-up-door-access) | In Live, hold **Open** to release the latch or **Unlock** to unlock the door. A contact sensor can show whether the door is open. |
| [<img src="https://raw.githubusercontent.com/thomasgregg/ring-view/6fe77630b2d14c1475c373d9de0a693e8fa5b3aa/docs/images/features/layouts.svg" alt="" width="18" height="18" align="absmiddle">&nbsp;Dashboard layouts](#dashboard-layouts) | Place controls over the picture or in a toolbar above or below it. |
| [<img src="https://raw.githubusercontent.com/thomasgregg/ring-view/6fe77630b2d14c1475c373d9de0a693e8fa5b3aa/docs/images/features/preview.svg" alt="" width="18" height="18" align="absmiddle">&nbsp;Previews and autoplay](#choose-how-the-dashboard-card-works) | Tap a still to play video or start streaming when the card comes into view. |
| [<img src="https://raw.githubusercontent.com/thomasgregg/ring-view/6fe77630b2d14c1475c373d9de0a693e8fa5b3aa/docs/images/features/setup.svg" alt="" width="18" height="18" align="absmiddle">&nbsp;Automatic setup](https://github.com/thomasgregg/ring-view/blob/v0.18.0-beta.20/docs/entities.md) | Choose a camera and let Ring View find related streams, recordings and sensors. |
| [<img src="https://raw.githubusercontent.com/thomasgregg/ring-view/6fe77630b2d14c1475c373d9de0a693e8fa5b3aa/docs/images/features/sources.svg" alt="" width="18" height="18" align="absmiddle">&nbsp;Camera sources](#use-one-camera-for-live-and-another-for-recordings) (beta) | Combine sources for the same view, such as Reolink for Live and Frigate for recordings. |
| [<img src="https://raw.githubusercontent.com/thomasgregg/ring-view/6fe77630b2d14c1475c373d9de0a693e8fa5b3aa/docs/images/features/editor.svg" alt="" width="18" height="18" align="absmiddle">&nbsp;Visual editor](#configure-visually) | Simulate a doorbell press and preview fullscreen without starting a stream. |

[Feature availability](https://github.com/thomasgregg/ring-view/blob/v0.18.0-beta.20/docs/compatibility.md) depends on your camera, integration and browser.

> **Version guide** · This page covers the [0.18 beta](https://github.com/thomasgregg/ring-view/releases/tag/v0.18.0-beta.20), including the Recordings browser. For the stable release, see the [0.17.0 guide](https://github.com/thomasgregg/ring-view/blob/v0.17.0/README.md).

## Get started

You need **Home Assistant Core 2026.12.2 or later** and a camera already available in Home Assistant. Ring View uses your existing Home Assistant connection. You can start with one `camera.*` entity from Ring, Reolink, UniFi Protect, ONVIF, Frigate or another integration.

[![Open Ring View in the Home Assistant Marketplace.](https://my.home-assistant.io/badges/marketplace_repository.svg)](https://my.home-assistant.io/redirect/marketplace_repository/?owner=thomasgregg&repository=ring-view&category=plugin)

1. In **Settings → Marketplace**, open **Ring View**. Install the stable release for everyday use or choose the **0.18 beta** for the Recordings browser.
2. Refresh Home Assistant. Marketplace registers the dashboard resource automatically when Home Assistant manages resources in the UI.
3. Edit your dashboard, select **Add card → Ring View**, choose **Camera** and save. If a source is missing, check **Advanced camera settings**.

Prefer YAML? Replace the example entity with your camera. Ring View looks for related sources automatically.

```yaml
type: custom:ring-view
entity: camera.front_door_live_view
```

[Manual installation](https://github.com/thomasgregg/ring-view/blob/v0.18.0-beta.20/docs/configuration.md#manual-installation) · [Camera entities and detection](https://github.com/thomasgregg/ring-view/blob/v0.18.0-beta.20/docs/entities.md) · [All settings and defaults](https://github.com/thomasgregg/ring-view/blob/v0.18.0-beta.20/docs/configuration.md#configuration-reference)

### Upgrading from 0.15.0

Keep your existing Live and recording pair. See the [migration guide](https://github.com/thomasgregg/ring-view/blob/v0.18.0-beta.20/docs/configuration.md#migration-from-older-cards) for older YAML settings and the [changelog](https://github.com/thomasgregg/ring-view/blob/v0.18.0-beta.20/CHANGELOG.md) for what changed in each release.

### Configure visually

The editor shows a still from the selected camera. Try **Simulate doorbell** and **Preview fullscreen** without starting a stream, using the microphone or operating a lock. The card picker uses an illustration, which also appears if the editor cannot load a still.

<p align="center">
  <a href="https://raw.githubusercontent.com/thomasgregg/ring-view/8d39894881b637c6a9a942de63a765de0e162891/docs/images/editor-overview.webp">
    <img src="https://raw.githubusercontent.com/thomasgregg/ring-view/8d39894881b637c6a9a942de63a765de0e162891/docs/images/editor-overview.webp" alt="Ring View editor with a camera selector, six settings sections, a still preview and the Simulate doorbell and Preview fullscreen buttons." width="88%">
  </a>
</p>

| To change | Open |
| --- | --- |
| Opening view, tap action, preview image or control layout | **Card behavior** |
| Recording autoplay and separate sound settings for the dashboard and fullscreen | **Playback & audio** |
| Camera name, image fit, button labels or picture-in-picture | **Appearance** |
| Recording history, Snapshot or Talk | **Features** |
| Lock, contact sensor or hold gesture | **Door access** |
| Live stream, recording source, history camera or dashboard stream | **Advanced camera settings** |

## Dashboard layouts

Under **Card behavior**, enable **Show camera controls** and choose a **Control layout**.

<p align="center">
  <a href="https://raw.githubusercontent.com/thomasgregg/ring-view/8d39894881b637c6a9a942de63a765de0e162891/docs/images/dashboard-layouts.webp">
    <img src="https://raw.githubusercontent.com/thomasgregg/ring-view/8d39894881b637c6a9a942de63a765de0e162891/docs/images/dashboard-layouts.webp" alt="The same gate camera in three equal-height cards. Overlay puts controls on the picture. Top toolbar and Bottom toolbar place them above and below it." width="100%">
  </a>
</p>

| Layout | Where the controls appear |
| --- | --- |
| **Overlay** | On the picture. This is the default when controls are enabled. |
| **Top toolbar** | Above the picture, leaving the camera view clear. |
| **Bottom toolbar** | Below the picture, with the snapshot menu opening upward. |

The examples use equal card heights. With automatic height, a toolbar adds 64 px and preserves the picture size. In a Sections dashboard, allow at least 12 columns. The expanded viewer always uses a top toolbar.

### Choose how the dashboard card works

| Setup | Settings under **Card behavior** |
| --- | --- |
| **Still preview** | Leave **Start video automatically** off. Choose **Preview image** and tap the picture to open fullscreen. |
| **Wall tablet** | Enable **Show camera controls** and set **Tap action → Play in card**. The first tap starts playback. |
| **Live monitor** | Choose **Opening view → Live** and enable **Start video automatically**. For silent playback, enable **Playback & audio → Card → Mute Live**. |

In the 0.18 beta, the first preview shows Home Assistant’s small spinner while the image loads. During refreshes, the current image stays visible until the replacement is ready. Changing cameras clears the previous image immediately. If loading fails or takes over ten seconds, the camera placeholder appears. You can still try Live.

For a lower-bandwidth dashboard, choose another **Dashboard stream** under **Advanced camera settings**. The expanded viewer keeps the primary stream. Enabling Talk or door access keeps the primary stream on the dashboard too.

[Dashboard settings and examples](https://github.com/thomasgregg/ring-view/blob/v0.18.0-beta.20/docs/configuration.md#dashboard-card-behavior) · [Newest image and capture times](https://github.com/thomasgregg/ring-view/blob/v0.18.0-beta.20/docs/configuration.md#freshest-snapshot-preview) · [Mixing streams and recordings](https://github.com/thomasgregg/ring-view/blob/v0.18.0-beta.20/docs/configuration.md#combining-camera-sources)

### Camera controls

- The **clock** selects Last recording and the **red dot** selects Live. The switcher appears when both are available. A green dot indicates an active Live stream.
- Choose **Recording history** to [browse older clips](#recordings), the **camera** to [save a snapshot](#save-a-snapshot), or the **four corners** to expand the viewer.
- Open **⋮ More actions** for controls that move off a narrow toolbar. The available actions depend on the selected camera and player.

[Annotated Top toolbar](https://raw.githubusercontent.com/thomasgregg/ring-view/8d39894881b637c6a9a942de63a765de0e162891/docs/images/ring-view-controls.webp) · [Status indicators](https://github.com/thomasgregg/ring-view/blob/v0.18.0-beta.20/docs/playback-and-troubleshooting.md#reading-the-status-badge)

### Picture-in-picture

Start **Live** or **Last recording** and choose the inset window when the video is ready. On supported dashboards the button appears dimmed until then. In native expanded Live, look at the lower right. In **Recordings**, use the player’s own controls. Desktop Chrome can also put picture-in-picture in the video menu.

Choose **Return to viewer** on the card to bring the floating video back. Entering picture-in-picture releases the microphone and cancels an unfinished door hold. Start in fullscreen if you plan to switch dashboards in the same tab. Some inline players reconnect when the card leaves the page.

[Supported players and browsers](https://github.com/thomasgregg/ring-view/blob/v0.18.0-beta.20/docs/compatibility.md#picture-in-picture) · [Picture-in-picture troubleshooting](https://github.com/thomasgregg/ring-view/blob/v0.18.0-beta.20/docs/playback-and-troubleshooting.md#picture-in-picture)

### Zoom and pan

Open **Live** in the expanded viewer. On a compatible Home Assistant player, pinch, double-click for 2× zoom, or hold **Ctrl** or **⌘** while scrolling. Drag to pan. Double-click again or use the overview in the upper right to reset. Zoom changes the displayed image only.

If zoom is missing, check **Appearance → Image fit → Fit**, keep **Picture-in-picture button** enabled and turn off **Playback & audio → Fullscreen → Mute Live**. Reopen Live. [Player requirements](https://github.com/thomasgregg/ring-view/blob/v0.18.0-beta.20/docs/compatibility.md#expanded-live-viewer)

### Save a snapshot

Turn on **Features → Snapshot**. Version 0.17 supports Live snapshots. Saving a recording frame requires the 0.18 beta.

| View | What you can save |
| --- | --- |
| **Live** | The camera icon opens a still from the configured snapshot camera or the Live camera. The still can be older than the stream. |
| **Last recording** | Pause on the frame you want. The camera icon appears when the browser can read the video frame. |
| **Recordings** | Pause a clip and open **⋮** for available actions. On supported Reolink cameras, **Save snapshot to Home Assistant** can request a past frame from the recorder. |

**Download snapshot** saves to your device. **Save to Home Assistant** normally writes to **Media → My media → ring-view**. Saving there requires administrator access, Media Source and a writable folder under `/media`.

[Snapshot settings and privacy](https://github.com/thomasgregg/ring-view/blob/v0.18.0-beta.20/docs/configuration.md#saving-a-manual-snapshot) · [Reolink past frames](https://github.com/thomasgregg/ring-view/blob/v0.18.0-beta.20/docs/configuration.md#camera-options)

## Recordings

**Recording history requires the [0.18 beta](https://github.com/thomasgregg/ring-view/releases/tag/v0.18.0-beta.20).** Last recording is also available in the stable release.

**Last recording** (the clock) plays the latest available clip. **Recording history** (the stacked play icon) opens the **Recordings** dialog so you can choose an earlier clip. Open it from a dashboard still image, during playback or from the expanded viewer. On a narrow toolbar, look under **⋮ More actions**.

<p align="center">
  <a href="https://raw.githubusercontent.com/thomasgregg/ring-view/v0.18.0-beta.20/docs/images/recordings.jpg">
    <picture>
      <source media="(max-width: 700px)" srcset="https://raw.githubusercontent.com/thomasgregg/ring-view/v0.18.0-beta.20/docs/images/recordings-mobile.jpg">
      <img src="https://raw.githubusercontent.com/thomasgregg/ring-view/v0.18.0-beta.20/docs/images/recordings.jpg" alt="The Gate recording list with Start time and Duration columns and the player showing the first clip." width="100%">
    </picture>
  </a>
</p>

*The first Gate recording started yesterday at 15:32:04 and runs for 42 seconds.*

1. **Find a clip.** Choose a date or folder. When every clip has timing information, **Start time** and **Duration** stay visible as you scroll. A play icon takes the place of a missing thumbnail. You can still select that clip.
2. **Narrow the list.** Search appears in lists of ten or more entries with names or dates. Lists containing only times and durations skip the search box. Choose **Show more** after the first 24 results.
3. **Watch and return.** Select a clip to play it in the same dialog. Use the player controls to seek or go fullscreen. **Back** restores your folder, search, resolution and scroll position. **×** closes the viewer and stops playback.

### Where recordings come from

Ring View browses the recordings your account can access in Home Assistant **Media**. Your camera or recorder decides what to save and how long to keep it.

| Source | What you can browse |
| --- | --- |
| **Reolink** | Days and clips, newest first. On a matched camera, use **⋮** above the dates to change resolution for this session or browse **All cameras**. |
| **Frigate** | Clips, recordings and snapshots for the matched camera. Event duration can be shorter than the video because Frigate can include footage before and after the event. |
| **UniFi Protect** | Camera events. Recognized event titles show the time, duration and event description. |
| **Other media folders** | Point `history_source` at a Home Assistant media folder, including [Shelly storage](https://github.com/thomasgregg/ring-view/blob/v0.18.0-beta.20/docs/configuration.md#recording-history). Entries without reliable timing keep their original titles. |
| **Ring and Ring-MQTT** | Use **Last recording** or [Event Select](#if-you-use-ring-mqtt-event-select-for-recordings) for Ring clips. For a browsable archive, supply a separate media folder. The continuous Ring timeline stays in the Ring app. |

**Missing thumbnails or clips?** Open the same camera, date and resolution in Home Assistant **Media** with the same account. Ring View requests thumbnails as you scroll. If Media also lacks the preview, try playing the clip directly.

### Use one camera for Live and another for recordings

In **Advanced camera settings → History camera**, choose the camera that supplies the clips. For example, use the Reolink Clear stream for Live and a Frigate camera covering the same gate for history.

```yaml
type: custom:ring-view
entity: camera.gate_clear
history_camera: camera.gate_frigate
```

A configured **Recording entity** takes priority for **Last recording**. Without one, Ring View can find the latest clip from a matched Reolink, UniFi Protect or Frigate camera. A custom `history_source` folder is for manual browsing.

To hide the stacked play icon, turn off **Features → Recording history**. You can still use **Last recording**. To keep history and disable automatic latest-clip lookup, set `recording_entity: false`.

[How Ring View chooses the latest clip](https://github.com/thomasgregg/ring-view/blob/v0.18.0-beta.20/docs/configuration.md#how-last-recording-is-chosen) · [Media folders, resolution and playback](https://github.com/thomasgregg/ring-view/blob/v0.18.0-beta.20/docs/configuration.md#recording-history) · [Camera compatibility](https://github.com/thomasgregg/ring-view/blob/v0.18.0-beta.20/docs/compatibility.md#recording-history)

### Recording age

**3 min ago** indicates the recording time when known. **Activity · 3 min ago** indicates a doorbell or motion event. An event can arrive before its video is ready.

For official Ring, enable the separate **Last recording** timestamp sensor under **Settings → Devices & services → Entities**. Ring View looks for it on the recording camera’s device. To choose another source, use **Advanced camera settings → Last activity**. This overrides automatic detection.

Reolink uses the recording start time. Keep the camera and Home Assistant in the same time zone. Frigate uses the event start when available. [How timestamps are chosen](https://github.com/thomasgregg/ring-view/blob/v0.18.0-beta.20/docs/configuration.md#last-activity-timestamp)

## Talk and door access

### Enable native Home Assistant two-way audio

1. For native Talk on supported cameras, enable **Two-way audio** under **Settings → System → Labs** while the feature is in preview. [Open Labs](https://my.home-assistant.io/redirect/labs/)
2. In the card editor, check **Advanced camera settings → Live stream**. Enable **Features → Talk** and leave **Audio connection** on **Automatic**.
3. Open Live over HTTPS. Hold **Talk** and grant microphone access. If the permission prompt interrupted the hold, press again. Speak when the microphone lights up and release to stop.

**Automatic** uses native two-way audio when the camera and Home Assistant player support it. On an official Ring Live camera, Ring View can fall back to its own player. To check native audio specifically, select **Home Assistant** as the provider and reopen Live.

[Audio providers](https://github.com/thomasgregg/ring-view/blob/v0.18.0-beta.20/docs/configuration.md#talkback-provider) · [Microphone troubleshooting](https://github.com/thomasgregg/ring-view/blob/v0.18.0-beta.20/docs/playback-and-troubleshooting.md#listen-and-hold-to-talk) · [Home Assistant’s Ring guide](https://www.home-assistant.io/integrations/ring/#two-way-audio)

### Set up door access

Under **Door access**, select a lock. Choose **Unlock** or, for a compatible lock, **Open door** to release the latch. A contact sensor can show whether the door is physically open.

By default, hold the button for 1.6 seconds in Live. The action appears in fullscreen and on dashboards with camera controls enabled. Choose **Fullscreen only** to keep it off a shared dashboard. A lost Live picture cancels an unfinished Live-only hold.

[Door states, visibility and safety settings](https://github.com/thomasgregg/ring-view/blob/v0.18.0-beta.20/docs/door-access.md) · [Playback and visitor actions](https://github.com/thomasgregg/ring-view/blob/v0.18.0-beta.20/docs/configuration.md#playback-and-visitor-actions)

## Doorbell notifications

An amber bell appears on the card for 12 seconds after a press. If you’re watching a recording, choose **Open live view** to answer when Live is available.

The optional **Ring View doorbell notification** blueprint sends an immediate alert to the Companion app, even with the dashboard closed. Tap the alert to open fullscreen Live when configured. The automation waits up to two minutes for a fresh preview and can add **Watch latest recording** when a matching clip is ready.

[![Import the Ring View doorbell notification blueprint](https://my.home-assistant.io/badges/blueprint_import.svg)](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https://github.com/thomasgregg/ring-view/blob/v0.17.0/blueprints/automation/ring_view/doorbell_notification.yaml)

Choose the same **Camera** as the saved card, then select your doorbell signal, phone, dashboard view and language. Before overwriting an existing blueprint, save your automation inputs and review the [upgrade steps](docs/notifications.md#upgrading-an-existing-automation).

If iOS shows an attachment error, review the [preview options and privacy implications](docs/notifications.md#public-snapshot-privacy). A file saved under `/config/www` is publicly accessible to anyone who knows its URL.

[Set up notifications](docs/notifications.md#setup) · [Use the signal in other automations](docs/notifications.md#build-on-the-same-doorbell-signal)

## Using Ring and Ring-MQTT

Start with Home Assistant’s [Ring integration](https://www.home-assistant.io/integrations/ring/). Select **Live view** for Live and Talk. For saved clips, enable the **Last recording** camera in Home Assistant. Both integrations need a Ring plan that includes recording to play saved Ring clips.

| Feature | Official Ring | [Ring-MQTT](https://github.com/tsightler/ring-mqtt) |
| --- | --- | --- |
| Live | **Live view** camera | [RTSP camera setup](https://github.com/thomasgregg/ring-view/blob/v0.18.0-beta.20/docs/compatibility.md#live-video-and-talkback) |
| Talk | Supported Ring device with a two-way audio player | Incoming audio only over RTSP. Pair with the official Live camera for Talk. |
| Recordings | **Last recording** camera, disabled by default | **Event Select** offers up to five clips per category. |
| Recording age | **Last recording** timestamp sensor | Ding or motion time indicates activity. |
| Doorbell | Ding event | Ding binary sensor |
| Preview | Last recording or Live still | Snapshot camera, with optional refresh before saving |

### When to add Ring-MQTT

You can keep the official Ring Live and Last recording cameras while using Ring-MQTT for specific features.

- For a dedicated still, choose the Ring-MQTT **Snapshot** camera under **Advanced camera settings → Device snapshot**. For phone previews, use a Snapshot Mode that includes **Ding**.
- For earlier clips, choose **Event Select** as the recording entity.
- For alerts, choose the Ring-MQTT **Ding** sensor as your doorbell signal.

#### If you use Ring-MQTT Event Select for recordings

**Newest event** uses the category reported by **Last activity** and selects the first slot in that category. Ring View waits for the matching event ID and URL before playing it. **Selected event** keeps your chosen entry, such as Ding 3 or Motion 2, and is the default when no suitable activity source is available.

If the browser rejects a direct recording, Ring View tries the matching **(Transcoded)** version. Ring-MQTT can take several seconds to prepare it. [Event selection and playback](https://github.com/thomasgregg/ring-view/blob/v0.18.0-beta.20/docs/compatibility.md#choosing-a-recording-source)

### 24/7 recording and event playback

Use **Last recording** for the most recent available event and the Ring app for the continuous timeline. If the clip and timestamp disagree, compare the recording camera and sensor in Home Assistant. A newer event can still be processing. [Core’s ready-recording fix](https://github.com/home-assistant/core/pull/195890)

### Built-in Ring integration and existing patches

The built-in Ring integration works without the temporary WebRTC backend patch. If you already use the patch, check the Ring library bundled with your Core release before removing it. [Check your installed version and retire the patch](docs/backend-patch.md)

## Guides and support

The card follows your Home Assistant theme and language. English, German and French are included, with English as the fallback. Ring View uses Home Assistant media sources and includes no telemetry or analytics.

| I want to… | Guide |
| --- | --- |
| Check a camera, integration or browser | [Compatibility](https://github.com/thomasgregg/ring-view/blob/v0.18.0-beta.20/docs/compatibility.md) · [Entity reference](https://github.com/thomasgregg/ring-view/blob/v0.18.0-beta.20/docs/entities.md) |
| Adjust settings or copy a YAML example | [Configuration](https://github.com/thomasgregg/ring-view/blob/v0.18.0-beta.20/docs/configuration.md) · [Door access](https://github.com/thomasgregg/ring-view/blob/v0.18.0-beta.20/docs/door-access.md) |
| Upgrade an older card | [Migration](https://github.com/thomasgregg/ring-view/blob/v0.18.0-beta.20/docs/configuration.md#migration-from-older-cards) · [Changelog](https://github.com/thomasgregg/ring-view/blob/v0.18.0-beta.20/CHANGELOG.md) · [Rollback](docs/rollback.md) |
| Troubleshoot playback, Talk or iPhone rotation | [Playback and troubleshooting](https://github.com/thomasgregg/ring-view/blob/v0.18.0-beta.20/docs/playback-and-troubleshooting.md) · [Report an issue](https://github.com/thomasgregg/ring-view/blob/v0.18.0-beta.20/docs/playback-and-troubleshooting.md#reporting-an-issue) |
| Check accessibility or privacy | [Keyboard, screen readers and data handling](https://github.com/thomasgregg/ring-view/blob/v0.18.0-beta.20/docs/privacy-and-accessibility.md) |
| Contribute | [Testing and development](docs/testing.md) · [Ring listener analysis](docs/ring-listener-reliability-analysis.md) |

## License

[MIT](LICENSE)
