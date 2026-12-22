# Installation and configuration

[← Ring View](../README.md) · [Entity reference](entities.md) · [Older YAML](#migration-from-older-cards) · [PiP](#picture-in-picture) · [Zoom](#zoom-and-pan)

## Manual installation

Check that Home Assistant Core is **2026.12.3 or later** before installing this build.

1. Download `ring-view.js` from the [latest stable release](https://github.com/thomasgregg/ring-view/releases/latest).
2. Copy it to `<config>/www/ring-view.js`.
3. Add `/local/ring-view.js` as a **JavaScript module** under **Settings → Dashboards → Resources**.
4. Refresh the browser. After upgrades, a hard refresh may be necessary.

To verify an upgrade, inspect the rendered `<ring-view>` element in browser developer tools. Its `data-ring-view-version` attribute shows the loaded bundle version. If it differs from the version you installed, check for duplicate resources and refresh that client.

For installation through the Home Assistant Marketplace, see [Get started](../README.md#get-started).

## Configuration reference

See [Camera entities and recording sources](entities.md) for all 11 entity fields, automatic matching and examples. [Last recording and Recording history](entities.md#last-recording-and-recording-history) explains how to configure the two controls independently.

Select **Camera** using the Home Assistant entity picker. The only required source for a new card is `entity`. Any Home Assistant `camera.*` can be selected. A recognized Ring-MQTT Event Select can also serve as the primary source.

```yaml
type: custom:ring-view
entity: camera.garden
```

Ring View uses the selected stream, playable recording or still image. The switcher appears when Live has a direct recording source or a video is found in the selected camera’s history. Still-only cards open an enlarged image. Choose a specific channel on multi-stream devices. The card and editor can check archive metadata during setup. The editor never starts a stream.

Open **Advanced camera settings** to review detected sources or assign a different entity. Clearing **Live stream**, **Recording entity**, **Device snapshot**, **Last activity** or **Doorbell** disables that source. Clearing **History camera**, **Dashboard stream** or **Object image** restores its default. Choosing another primary camera clears the old name, source overrides, Talk and door access. Switching between unverified streams on one recorder also requires confirmation and clears door access. Always check the chosen channel before enabling door access. Locks and contacts are manual.

```yaml
type: custom:ring-view
entity: camera.front_door_live_view
recording_entity: select.front_door_event_select
snapshot_entity: camera.front_door_snapshot
last_activity_entity: binary_sensor.front_door_motion
doorbell_entity: event.front_door_ding
```

With `entity`, each of `live_entity`, `recording_entity`, `snapshot_entity`, `last_activity_entity` and `doorbell_entity` accepts an entity ID, omission for automatic selection, or the YAML boolean `false` to turn it off. For example, use `recording_entity: false` on a Ring camera without a subscription. If Home Assistant does not advertise stream support, manually select **Live stream** to try its native camera player. A video URL accessible to the browser is required for custom recording playback.

Ring View looks for unambiguous Ring matches on the same device or an exact hardware identifier. Ring recordings and Ring Live are preferred, along with a matching MQTT snapshot when available. Choose an alternative directly by its entity ID. Automatic mode cannot identify arbitrary recorder channels from their name or area. When you select an Event Select override, Ring View looks for activity on that selector’s device. With no matching activity source the default is **Selected event**. Explicit activity assignments take precedence.

A source marked **Disabled** stays off across reloads. With no remaining video role, a primary camera can still provide an image if snapshots are allowed. The editor rejects a setup with no source. Explicitly disabling all three media roles in YAML is invalid. Pick an entity to re-enable it. [Reset to automatic](entities.md#automatic-pinned-or-disabled) clears source assignments and the Event Select choice. It preserves the Recording history toggle or custom `history_source` path. Reset is hidden while any of the five sources above is offline. A doorbell event waiting for its first press does not block setup.

### Existing YAML

Configurations without `entity` keep their explicit Live and recording pair. No migration is required. Editing unrelated settings preserves the pair. Choosing a new primary camera or resetting sources opts into automatic detection. For these older configurations, `live_entity` and `recording_entity` are both required and must be entity IDs. Defaults describe a full two-mode setup.

### Card settings and defaults

Open **Card behavior** for controls, opening view, automatic playback, tap behavior and the preview image. Each section opens directly from that page. **Playback & audio** groups sound settings under **Card** and **Fullscreen** and controls fullscreen recording autoplay. Only reachable dashboard modes have sound switches. The editor uses native Home Assistant controls. A single video source determines the opening mode. A still-only card opens an enlarged image and hides playback, Talk, door and PiP controls.

| YAML option | Editor location | Default | Accepted values | Purpose |
| --- | --- | --- | --- | --- |
| `type` | Card picker | `custom:ring-view` | `custom:ring-view` | Required in YAML. The card picker sets this automatically. |
| `entity` | Camera | Required for new cards | `camera.*` or Ring-MQTT Event Select | Primary camera for automatic detection. Existing explicit pairs can omit this field. |
| `recording_entity` | Advanced camera settings → Recording entity | Automatic | `camera.*`, Ring-MQTT Event Select or `false` | A camera with a recording URL, Ring Last recording or Ring-MQTT Event Select. |
| `recording_selection` | Advanced camera settings → Event | `newest` | `newest`, `selected` | `newest` maps the category from `last_activity_entity` to that category's slot 1 before playback. `selected` preserves the Event Select choice for manual history browsing. Without an activity source, Event Select uses the selected event. The editor omits the default `newest` value. This setting has no effect on camera recording sources. |
| `live_entity` | Advanced camera settings → Live stream | Automatic | `camera.*` or `false` | Camera entity for live video in Home Assistant. |
| `dashboard_stream` | Advanced camera settings → Dashboard stream | Not set | `camera.*` or `fluent` | Optional camera stream for the dashboard, including another device. Inactive with Talk or door access. |
| `event_image_entity` | Advanced camera settings → Object image | Not set | `image.*` or `false` | An object image from any integration, separate from camera snapshots. |
| `history_camera` | Advanced camera settings → History camera | Not set | `camera.*` | Use recordings from another Reolink, UniFi Protect or Frigate camera. Leave empty to follow the Live camera. |
| `history_source` | Features → Recording history | Not set | `media-source://…` or `false` | Set a folder in YAML for manual browsing only. The editor toggle sets `false` to hide the history button without disabling latest-clip lookup. |
| `dashboard_controls` | Card behavior → Show camera controls | `false` | `true`, `false` | Show the toolbar, player controls and configured visitor actions in the card. |
| `dashboard_control_layout` | Card behavior → Control layout | `overlay` | `overlay`, `toolbar`, `bottom` | Enable **Show camera controls** to choose **Overlay**, **Top toolbar** or **Bottom toolbar**. The toolbar places the name, recording age, mode switch and available camera actions above or below the picture. Talk, door actions and playback controls stay on the video. Automatic height preserves the picture size. With fixed rows the toolbar uses part of the card height. |
| `dashboard_tap_action` | Card behavior → Tap action | `fullscreen` | `fullscreen`, `play` | Open the viewer or start playback in the card. With autoplay and controls, `play` is labeled **Use player controls**. A running player without controls opens fullscreen on tap. |
| `opening_view` | Card behavior → Opening view | `last_recording` | `last_recording`, `live`, `last_used`, `last_used_or_live` (migration) | Choose the first view for dashboard playback and direct fullscreen opens. |
| `dashboard_autoplay` | Card behavior → Start video automatically | `false` | `true`, `false` | Start the opening view when the card becomes visible. |
| `dashboard_recording_muted` | Playback & audio → Card → Mute recordings | `true` | `true`, `false` | Starts recordings muted on the dashboard. |
| `dashboard_live_muted` | Playback & audio → Card → Mute Live | `true` | `true`, `false` | Starts Live muted on the dashboard. |
| `preview_source` | Card behavior → Preview image | `last_recording` | `last_recording`, `live`, `default`, `snapshot`, `newest`, `event` | With automatic start off. Choose the still image. `default` follows the opening view. `newest` compares the snapshot and recording. |
| `preview_fallback` | YAML only · If capture times cannot be compared | `last_recording` | `last_recording`, `snapshot` | Used with `preview_source: newest`. Select the still to show if Ring View cannot determine which image is newer. |
| `fullscreen_autoplay_recording` | Playback & audio → Fullscreen → Autoplay recordings | `true` | `true`, `false` | Starts the recording immediately in fullscreen. Turn off to wait for a tap. |
| `recording_muted` | Playback & audio → Fullscreen → Mute recordings | `false` | `true`, `false` | Starts fullscreen recordings muted. When disabled, a browser that refuses audible autoplay leaves the recording ready for a manual Play instead of changing this preference. |
| `live_muted` | Playback & audio → Fullscreen → Mute Live | `false` | `true`, `false` | Starts Live muted. Browser autoplay rules can still require muted playback. |
| `two_way_audio` | Features → Talk | `false` | `true`, `false` | Enables push-to-talk in Live when a supported provider is available. |
| `talkback_provider` | Advanced camera settings → Audio connection | `auto` | `auto`, `home_assistant`, `ring_view` | The provider picker appears with Talk enabled on an official Ring Live source. Automatic also checks other cameras for native talkback. |
| `snapshot_entity` | Advanced camera settings → Device snapshot | Automatic | `camera.*` entity ID or `false` | Still for previews and Event Select posters, preferred for manual snapshots. Explicit `false` also disables manual capture. **Newest image** compares a recording camera with a snapshot camera. |
| `show_snapshot_button` | Features → Snapshot | `false` | `true`, `false` | Shows the camera menu in Live and on readable recording frames in either view. |
| `snapshot_directory` | Advanced camera settings → Save folder | `/media/ring-view` | Absolute directory path | Appears when **Snapshot** is on. Choose a directory Home Assistant can write to. |
| `doorbell_entity` | Advanced camera settings → Doorbell | Automatic | `event.*` or `binary_sensor.*` entity ID or `false` | Shows a 12-second alert for a supported doorbell event or binary sensor, including repeated Ring-MQTT presses with a newer Ding timestamp. |
| `door_entity` | Door access → Door lock | Not set | `lock.*` entity ID | Enables door access for the selected Home Assistant lock. |
| `door_contact_entity` | Door access → Door contact | Not set | `binary_sensor.*` entity ID | Appears after selecting a lock. Optionally makes the icon reflect the physical door state. An open contact replaces and disables the door action until the door closes. |
| `door_action` | Door access → Action | `unlock` | `unlock`, `open` | Appears after selecting a lock. Calls `lock.unlock`, or `lock.open` for locks that advertise latch-opening support. |
| `door_control_visibility` | Door access → Visible in | `live_only` | `live_only`, `all_views` | Appears after selecting a lock. Shows the door action only in Live by default, or also over recordings. |
| `door_hold_to_activate` | Door access → Require hold to activate | `true` | `true`, `false` | Appears after selecting a lock. Requires a 1.6-second press-and-hold confirmation. Disable for one-tap operation. |
| `door_control_location` | Door access → Door controls | `dashboard_and_viewer` | `dashboard_and_viewer`, `viewer_only`, `dashboard_only` | Choose where to show the door action. The **Card only** option requires **Show camera controls** to be on. |
| `show_name` | Appearance → Show camera name | `false` | `true`, `false` | Shows the name at the top left of the dashboard card. The expanded header always identifies the camera. |
| `name` | Appearance → Camera name | Not set | Text | Sets the expanded title and the optional dashboard name. Defaults to the primary entity’s friendly name, or the recording source’s name on an explicit pair. |
| `last_activity_entity` | Advanced camera settings → Last activity | Automatic | `sensor.*`, `event.*`, `input_datetime.*`, or `binary_sensor.*` entity ID or `false` | Omission allows discovery. Clearing the picker writes `false` to hide the age. Select a source to override discovery or show activity from Ring-MQTT. |
| `show_action_button_labels` | Appearance → Talk and door button labels | `true` | `true`, `false` | Shows **Talk**, **Open** or **Unlock** beside the icons. Disable for icon-only controls on the dashboard and in fullscreen. Tooltips and screen readers retain the full instructions, including any required hold. |
| `show_pip_button` | Appearance → Picture-in-picture button | `true` | `true`, `false` | Enables [PiP](#picture-in-picture) on supported players. Turning it off also disables the [native zoom player](#zoom-and-pan). |
| `aspect_ratio` | Appearance → Image shape | `auto` | `auto`, `16:9`, `4:3`, `1:1` | Sets the image shape. `auto` detects the media shape; explicit values fix the shape. |
| `fit_mode` | Appearance → Image fit | `contain` | `contain`, `cover` | **Fit** keeps the entire picture. **Fill** crops it and bypasses the zoom player. |
| `grid_options` | Layout tab | Not set | Object | Sizing for Sections dashboards. See [layout options](#layout-options) for individual defaults. |

### Layout options

Home Assistant stores these six Sections layout fields under `grid_options`. The card picker sets `rows: auto` on new cards.

| Field | Card default | Purpose |
| --- | --- | --- |
| `columns` | `12` | Numeric widths below 12 are raised to 12. Use `full` for full width. |
| `rows` | `auto` for newly added cards | Fixed values have a minimum of 3 rows. If omitted, automatic image shape uses intrinsic height and a fixed image shape uses 3 rows. |
| `min_columns` | `12` | The card reports 12 as its minimum width even if another value is supplied. |
| `min_rows` | `3` with fixed height, unset for auto height | An explicit minimum is at least 3 rows. |
| `max_columns` | Not set | Optional upper limit, at least 12 columns. |
| `max_rows` | Not set | Optional upper limit, at least 3 rows. |

`aspect_ratio: auto` starts at 16:9 until a poster or video provides valid
dimensions. An interactive dashboard card keeps its measured shape when
switching between Recording and Live or entering and leaving dashboard edit
mode. It resizes if the active video reports a different aspect ratio. When the
player only exposes a still image, the card keeps its last measured shape
through these transitions. The expanded viewer measures the initial media.
Switching between Recording and Live then keeps that window shape until you
close it. The selected image fit controls how each video fills the frame.

With a fixed row count, `fit_mode: contain` shows the entire image and may
leave empty space. Use `cover` to fill the slot by cropping the edges.

### Example with common options

```yaml
type: custom:ring-view

entity: camera.front_door_live_view
recording_entity: camera.front_door_last_recording
snapshot_entity: camera.front_door_snapshot
name: Entrance
last_activity_entity: sensor.front_door_last_activity

dashboard_controls: true
dashboard_tap_action: play

show_snapshot_button: true

two_way_audio: true
doorbell_entity: event.front_door_ding

door_entity: lock.front_door
door_contact_entity: binary_sensor.front_door_contact
door_action: open
door_control_visibility: live_only
door_hold_to_activate: true
door_control_location: viewer_only

show_name: true

grid_options:
  columns: 12
  rows: auto
  min_columns: 12
```

For Ring-MQTT, select its Ding binary sensor instead:

```yaml
doorbell_entity: binary_sensor.front_door_ding
```

A fresh `ring` event triggers an alert. Doorbell-class events can also use `press`, `single_press` or `ding`. A binary sensor normally triggers on a recent `off` to `on` transition. If it supplies `lastDingTime` or `lastDing`, the timestamp must be fresh and advance when a previous value exists. While the sensor stays `on`, a press requires two valid timestamps with the newer one inside the alert window. Without a Ding marker, the sensor must return to
`off` before another press. Battery updates alone cannot ring the bell.
Returning to the dashboard can show the
remaining time on a recent alert. [Set up phone notifications](notifications.md#setup)

### Last activity timestamp

When playing an archive clip in **Last recording**, Ring View uses the Reolink file start time or the Frigate event start time if provided. Set Reolink and Home Assistant to the same time zone. Ring View omits ambiguous times during a daylight saving transition. An explicit activity source or `last_activity_entity: false` overrides this behavior.

Ring View automatically uses the enabled official
Ring **Last recording** timestamp sensor on the selected recording camera's
device when `last_activity_entity` is unset. Enable that sensor in Home
Assistant's entity settings; it is disabled by default. Discovery uses registry
metadata and requires a single matching sensor, so renamed entities work.
An explicit source always takes precedence. Hover over the
time for the exact date and time. Screen readers also identify the source. Ring-MQTT
works without this sensor.

Open **Advanced camera settings** and choose **Last activity** to show compact
relative text below the camera name on the dashboard. Home Assistant’s short
time format follows your language and region, including punctuation. If the
native component is unavailable, the card uses the browser’s short relative
time format for the same locale. In US English, a Ring recording
timestamp shows **2 min. ago**. Other activity sources show
**Activity · 2 min. ago**. With the name hidden, the timestamp appears alone.
Missing or invalid timestamps are omitted. Active Live playback hides the timestamp. A passive preview can still show the last activity.
Both dashboard toolbar positions and the expanded viewer use the same second line.
It shows **Loading…** while a recording opens, then the available timestamp.
In Live mode it shows connection progress and keeps the green **Live**
indicator visible while the stream is ready.

For sensor, event, and input-datetime entities, the selected entity's state must
contain a complete date and time. Ring View accepts ISO 8601 values, Home
Assistant input-datetime values such as `2026-09-12 10:15:30`, and Unix
timestamps in seconds or milliseconds.

A Ring-MQTT Ding or motion binary sensor can be selected directly. Ring View
uses its explicit `lastDingTime`, `lastMotionTime`, `lastDing`, and `lastMotion`
attributes and, when Home Assistant's device registry is available, chooses the
freshest supported timestamp across available Ring-MQTT binary sensors on the
same device. This continues to work when entities are renamed. It deliberately
does not use the Ring-MQTT Info sensor state, `last_changed`, or `last_updated`,
because those values can change for reasons unrelated to visitor activity.

Hovering the relative time shows the exact localized date and time. Assistive
technology receives the fuller label **Last activity, 2 minutes ago**. The editor warns about a missing or invalid configured activity source. With automatic discovery, a missing sensor simply leaves the age blank.

## Saving a manual snapshot

Enable **Features → Snapshot**. If the switch is missing, check that a video source is configured and `snapshot_entity` is not set to `false`. If you previously used the expanded download with this setting off, turn it on to restore access. A passive card opens the viewer.

**Download snapshot** saves an image on your device. **Save to Home Assistant** writes to the configured destination. The thumbnail identifies the source when you open the menu. The image is captured when you choose the action.

**Last recording** checks the displayed video for a readable frame. Pause first to capture a specific moment. The menu shows a thumbnail and the selected action captures a full-resolution JPEG. Ring View keeps playback paused and never substitutes the poster or Live image. Downloads work without administrator permissions. Saving to Home Assistant requires an administrator account and the local Media Source. Paths under `/media` map to **My media** on the default setup. Check your local media mount if you use custom paths.

When snapshots and playback controls are enabled, Ring View requests anonymous cross-origin access for direct remote recordings. If the initial request fails, it retries ordinary playback. Some servers, including some Ring recording sources, may allow playback without granting access to the pixels. Only readable video shows the camera icon. The editor preview and still images cannot capture a recording.

**Live** uses the authenticated camera proxy for downloads. Saving uses `camera.snapshot`. Ring View selects the camera in this order.

1. Use the detected or manually assigned `snapshot_entity` when that entity exists and is
   available. This is normally the Ring-MQTT snapshot camera.
2. Otherwise use the configured `live_entity`, normally the official Ring Live
   view camera.
3. Disable both actions if neither camera is available.

The first choice uses the same **Device snapshot** already configured
for dashboard snapshot previews. When it belongs to Ring-MQTT, Ring View first
finds the enabled **Take Snapshot** button on the same Home Assistant device,
presses it, and waits for the camera’s capture time (usually `timestamp`)
to appear or advance. Both Download and Save wait for the fresh image before continuing.
This wait reacts to Home Assistant state updates and never polls. It times out
after 15 seconds rather than saving the old image. A missing or ambiguous
Ring-MQTT refresh control is also reported as an error instead of false success.
Renaming either entity is supported through registry and device identity.

The Live image comes from the selected Home Assistant camera entity.

The official Ring Live camera is a compatibility fallback, not a guarantee of
a current Live frame. `camera.snapshot` can save only the still image that the
entity exposes to Home Assistant. It cannot copy pixels from the active WebRTC
player. With current official Ring behavior, the result can be unavailable or
represent the latest recording instead. Configure the Ring-MQTT snapshot
camera when a fresh device snapshot is required. Ring devices that cannot take
a snapshot while recording or streaming can still time out; Ring View reports
that limitation and does not save a stale frame.

The default folder is `/media/ring-view`. [Home Assistant OS creates `/media`
automatically](https://www.home-assistant.io/more-info/local-media/setup-media/).
Home Assistant Container users must mount a directory at
`/media`. Open **Media > My media > ring-view** to view saved files. Media files
require Home Assistant authentication, unlike files under `/config/www`, which
can be publicly accessible.

The editor checks that the configured path is absolute and rejects the
filesystem root, path traversal, control characters, and template markers. It
warns about `/config/www` and custom locations. Only Home Assistant can verify
that the server folder exists and is writable, so the real write check happens
when the button is pressed. Custom locations may need to be added to
[`allowlist_external_dirs`](https://www.home-assistant.io/docs/configuration/basic/)
in `configuration.yaml`. Home Assistant creates the final subfolder when the
standard [`camera.snapshot`](https://www.home-assistant.io/actions/camera.snapshot/)
action saves the first image.

Files are named like
`entrance_2026-09-12_18-42-03-125.jpg`, using Home Assistant's configured time
zone. Each tap creates a new file. Ring View does not currently provide a
gallery, automatic cleanup, or a retention limit.

Saving a file does not replace the dashboard preview. The preview continues to
follow **Preview image** and its own camera entity. A saved JPEG is a file, not a
camera entity, so treating it as the new preview would require a separate
Local file camera and would change the meaning of the existing preview setting.

## Dashboard card behavior

Open **Card behavior** and turn on **Show camera controls** to reveal **Control layout**. Choose **Overlay** (`overlay`, the default), **Top toolbar** (`toolbar`) or **Bottom toolbar** (`bottom`). [Compare all three layouts](../README.md#dashboard-layouts).

[![Card behavior example with Show camera controls enabled, Bottom toolbar selected and the controls below the gate preview.](images/editor-card-behavior.webp)](images/editor-card-behavior.webp)

The top and bottom toolbars keep the switcher centered. Expand stays visible. With all three optional actions available, the toolbar adapts to the width of the card. Only supported, enabled actions appear.

| Space available | Toolbar actions | ⋮ More actions |
| --- | --- | --- |
| Narrow | Expand and ⋮ | Recording history, Download snapshot, Save snapshot to Home Assistant, Picture-in-picture |
| Medium | Snapshot, Expand and ⋮ | Recording history, Picture-in-picture |
| Wide | Recording history, Snapshot, Picture-in-picture and Expand | Hidden |

The **⋮** menu offers the two snapshot actions directly when the camera button is hidden. In desktop Chromium, Ring View relies on the native video menu for Picture-in-picture during Live and recording playback with native video controls. The dedicated snapshot button includes a preview. Both menus align with the right edge of the button that opened them. It shifts when necessary to stay inside the card. The overlay snapshot menu opens below the camera controls. If space is tight it opens beside them and scrolls inside the card. The bottom toolbar opens the menu upward. The expanded viewer always keeps its toolbar at the top. On narrow cards the camera name shortens to leave room for the buttons.

A toolbar takes 64 px of height. Use automatic height to preserve the picture size, or allow an extra row in a fixed-height Sections card.

To match the example above, replace `camera.front_door` with your camera’s entity ID. This card starts Live automatically when visible, with sound muted. The clock in the centered switcher selects **Last recording** when a recording is available. The stacked play icon opens **Recording history**.

The switcher stays centered. In short overlays and narrow expanded viewers, use **⋮ More actions** when space is tight. Camera names and timestamps share a 12 px inset in both dashboard toolbars. The expanded viewer uses Home Assistant’s close button when available. On narrow cards, Snapshot and Picture-in-Picture can move below the top-right controls to keep History and Expand within reach. Long names end in an ellipsis (…). Hover over a shortened name to see it in full.

```yaml
type: custom:ring-view
entity: camera.front_door
dashboard_controls: true
dashboard_control_layout: bottom
opening_view: live
dashboard_autoplay: true
dashboard_live_muted: true
dashboard_tap_action: play
show_name: true
name: Entrance
show_snapshot_button: true
grid_options:
  rows: auto
```

| Example | Show camera controls | Opening view | Start video automatically | Tap action |
| --- | --- | --- | --- | --- |
| Simple preview (default) | Off | Last recording | Off | Open fullscreen |
| Preview with shortcuts | On | Live | Off | Open fullscreen |
| Wall tablet | On | Last used view | Off | Play in card |
| Unobstructed recording | Off | Last recording | Off | Play in card |
| Live monitor | Off | Live | On | Open fullscreen |

**Opening view** sets the first tab in both the card and the expanded viewer. With one video source, the viewer uses that source and hides the tab selector. Autoplay still depends on the playback settings. Expanding a running card keeps its current tab. **Last used view** remembers your tab selection in this browser for the recording and live entity pair. It normally starts with Last recording if no selection is available. See [migration](#migration-from-older-cards) for the older Live fallback. If you enable **Start video automatically** after using Live, the camera can reconnect as soon as the card is visible.

With automatic start off, **Preview image** selects the dashboard still. **Follow opening view** uses the selected tab’s image. The default card only loads an image. With controls visible you can select Recording or Live directly.

While the first dashboard image loads, the card shows Home Assistant’s small spinner. When the same camera refreshes, the current still stays in place until the replacement is ready. Changing cameras clears the old image immediately. If an image fails or takes over 10 seconds, the card shows the camera placeholder. You can still start playback if video is available.

When **Play in card** is selected, the first tap starts playback. With controls hidden, tap again to open fullscreen. With controls visible, use the expand button. For automatic playback with controls, choose whether the image opens fullscreen or uses the player controls. Without controls the image always opens fullscreen during playback.

Automatic media starts only while the card is visible. Dashboard audio starts muted by default. Under **Playback & audio → Fullscreen**, **Autoplay recordings** controls whether a recording starts immediately in fullscreen. It has no effect on dashboard playback. Live can show Snapshot and Talk. Door controls follow their placement and visibility settings.

The editor and its fullscreen preview request a still from Home Assistant while visible and refresh it every 10 seconds. **Live** shows a still, even when automatic playback is enabled. Some cameras, including Ring, may return a frame from the last recording. The card picker always shows a bundled front porch illustration. The editor uses it if the selected source is unavailable or its still cannot load, then switches back when a still becomes available. Switch Recording and Live in the editor or expand the preview to check fullscreen controls. The editor always shows **Simulate doorbell** and **Preview fullscreen** below the picture. Enabling **Show camera controls** also shows the fullscreen icon in the selected control layout. The editor initially shows Live when it can display Talk, Snapshot or a Live-only door action on the dashboard. Select Last recording to check the recording controls. Changing the preview mode leaves the configured startup view unchanged.

If you still see the previous illustration after an update, reload the dashboard. The browser keeps the old card code in memory until the page reloads. To check the running version, inspect the `<ring-view>` element in your browser. Its `data-ring-view-version` attribute shows the loaded version.

**Simulate doorbell** shows the amber bell for 12 seconds, even without a configured doorbell entity. In Recording, **Open live view** switches the preview to Live. The simulation sends no doorbell event. Playback, microphone, door, snapshot and PiP actions stay inactive.

### Migration from older cards

Existing YAML still works. To convert a card, change a setting in the visual editor and save the card in Home Assistant. Opening the editor alone leaves the dashboard untouched. Cards maintained directly in YAML can keep the old keys or use the following mapping.

#### What stays compatible and why

The [explicit camera pair](entities.md#existing-cards-with-an-explicit-pair) keeps stored camera assignments intact. With a primary `entity`, the same two fields are active overrides. Keep them if the automatic choices differ from the pairing you want. Locks and contacts always require explicit selection.

These five older inputs are **read and translated**. The editor writes their modern equivalents when it saves a change. Defaults can disappear from the saved YAML.

| Older key | Values and current behavior | Why it is still read |
| --- | --- | --- |
| `default_mode` | `live` or `last_recording` maps to `opening_view`. | Preserve which video opens first. |
| `remember_last_mode` | `true` maps to `last_used`, or `last_used_or_live` with an old Live default. `false` uses the fixed preference. | Preserve the browser’s saved tab and first-visit fallback. |
| `autoplay_recording` | Sets `fullscreen_autoplay_recording`. `false` waits for Play. | Keep manual recording playback without enabling in-card autoplay. |
| `dashboard_behavior` | `open_viewer` uses the passive defaults. `interactive` defaults to controls on and `dashboard_tap_action: play`. Without explicit controls or tap settings it also uses `preview_source: default`. | Retain the old distinction between a still that opens fullscreen and an in-card player, including the old interactive preview. |
| `dashboard_start` | Only active with `dashboard_behavior: interactive`. `live` or `last_recording` requests autoplay on that tab. `on_demand` waits for a tap. | Preserve an existing monitor’s startup policy and prevent a dormant Live value from starting a stream on other cards. |

**Precedence.** Explicit `opening_view`, `dashboard_autoplay`, `dashboard_controls`, `dashboard_tap_action` and `fullscreen_autoplay_recording` win individually. If autoplay is active and no opening view is specified, an active legacy start wins over the older remembered mode. For an old interactive card with neither modern controls nor tap action set, the preview follows the opening view even if a separate preview was stored.

**Remembered views.** Both remembered options use browser storage keyed by recording and Live IDs. `last_used` falls back to Last recording. The migration value `last_used_or_live` falls back to Live. The editor displays **Last used view** with a note about the Live fallback. Choose a fixed view and then **Last used view** to return to the ordinary fallback.

**Door placement.** An older card with a lock, a legacy behavior key and no explicit placement keeps `viewer_only` unless it already uses modern card behavior. Specifically, when `dashboard_behavior` is absent, any explicit controls, tap, opening view or card autoplay setting selects the modern placement default. To keep door access in fullscreen regardless of other choices, set `door_control_location: viewer_only`.

**Saved YAML.** The editor keeps the primary camera or explicit pair, pinned or disabled sources, non-default preferences, layout and extension settings such as `card_mod`. It omits inferred assignments, redundant defaults and inactive door options. Clearing a source on an older pair can add `entity` so the editor can store an explicit `false`.

**Ignored keys.** The old nested `preview`, `appearance`, `viewer` and `performance` blocks and `show_mode_icon` are ignored and dropped when the editor writes the card. They have no automatic translation. Move any intended settings to the flat options in the [reference](#card-settings-and-defaults). The current `dashboard_*` keys still control the card. The section was renamed **Card behavior** and **Tap image** became **Tap action** without renaming those keys.

### Control visibility

In **Overlay**, dashboard status messages appear in the center of the image. Live shows a
brief confirmation when connected, then clears the picture. Talk and door
feedback use the same space. Either toolbar position keeps playback status outside the image while Talk and door feedback stay on the video. A failed connection leaves Retry available.
In native expanded Live, the Talk and door controls follow the player’s visibility. A tap on the picture reveals hidden controls. A separate press is required to use one. The existing location, mode, text label and hold settings still apply. The card adds no new setting.

### Picture-in-picture

Open **Appearance → Picture-in-picture button**. The switch is on by default and applies to Live and recordings in both the interactive card and fullscreen viewer. To hide Ring View’s button on a wall tablet, add this line to that card’s YAML.

```yaml
show_pip_button: false
```

On supported browsers the interactive dashboard reserves the PiP button from the first still image. It stays dimmed until a compatible video is ready. The snapshot menu is independent of PiP. With controls and Snapshot enabled in Live, it uses an available still source. Neither control starts playback automatically.

The setting does not change the browser’s own playback controls. To restore the button, turn the switch on or remove the line. On a supported player, start the video, select the PiP button beside **Expand** on the dashboard, or directly below it in narrow layouts. In [native expanded Live](compatibility.md#expanded-live-viewer), use the bottom right. For expanded recordings and fallback Live, use the header or **⋮ More actions**. A disabled **Picture-in-picture** entry means the video is still preparing. Use **Return to viewer** on the card to bring it back. [Dashboard navigation and troubleshooting](playback-and-troubleshooting.md#picture-in-picture)

### Zoom and pan

There is no zoom key. [Home Assistant’s native expanded Live player](compatibility.md#expanded-live-viewer) supplies digital zoom when available. Start with **Appearance → Image fit → Fit**, **Appearance → Picture-in-picture button** on, and **Playback & audio → Fullscreen → Mute Live** off. These are the defaults. The separate **Card → Mute Live** switch does not disable expanded zoom.

```yaml
type: custom:ring-view
entity: camera.front_door_live_view
opening_view: live
fit_mode: contain
show_pip_button: true
live_muted: false
```

Open Live from the saved card to try it. The editor, in-card player, Last recording, muted recovery sessions and Ring View’s own Talk player do not offer this zoom. [Gestures and troubleshooting](playback-and-troubleshooting.md#zoom-and-pan)

### Playback and visitor actions

**Playback & audio** groups the separate dashboard and fullscreen sound settings. **Door access** controls where the door action appears. Hiding controls on the dashboard leaves the configured fullscreen actions available.

Talk is always Live-only and requires **Talk** plus a Live camera
with a supported talkback provider. If Talk and door access are both available, they appear
next to each other as independent, fully rounded controls. If either is
unavailable, the remaining action stays centered on its own.

### Common configurations

#### Wall tablet with on-demand media, Talk and a latch action

```yaml
type: custom:ring-view
entity: camera.front_door_live_view
recording_entity: camera.front_door_last_recording

dashboard_controls: true
dashboard_tap_action: play
two_way_audio: true

door_entity: lock.front_door
door_contact_entity: binary_sensor.front_door_contact
door_action: open
door_control_visibility: live_only
door_control_location: dashboard_and_viewer
door_hold_to_activate: true
```

#### Muted Live monitor with Talk

```yaml
type: custom:ring-view
entity: camera.front_door_live_view
recording_entity: camera.front_door_last_recording

dashboard_controls: true
dashboard_tap_action: play
opening_view: live
dashboard_autoplay: true
two_way_audio: true
```

#### Door access kept inside the fullscreen viewer

```yaml
type: custom:ring-view
entity: camera.front_door_live_view
recording_entity: camera.front_door_last_recording

door_entity: lock.front_door
door_contact_entity: binary_sensor.front_door_contact
door_action: unlock
door_control_visibility: live_only
door_control_location: viewer_only
door_hold_to_activate: true
```

**Door controls** offers **Card and fullscreen** (default), **Fullscreen only**
and **Card only**. The [migration rules](#migration-from-older-cards) preserve fullscreen-only placement on legacy cards.
To keep a lock off the dashboard, set `door_control_location: viewer_only`. If you select **Card only** and hide the camera
controls, the action is hidden in both places. The location remains editable.
On the dashboard, a Live-only action keeps its **Open** or
**Unlock** label and stays dimmed and disabled until the current Live player
connects. Connection progress appears in the toolbar or the center of the video, depending on the selected layout. If Live fails, the
action disappears and the Retry control and mode tabs remain available.

On an exceptionally short interactive card, Ring View temporarily prioritizes
a connection, Ding, or error message instead of stacking it over the bottom
actions. The actions return when the message clears or the card has enough
height.

## Door access

Open **Door access** and select a Home Assistant lock to enable the feature. The
remaining settings appear only after a lock is selected. Removing the lock
returns the card to its previous behavior and removes the inactive door settings
from the saved visual configuration.

**Door contact** is optional. When configured, `on` means the physical
door is open and `off` means it is closed, following Home Assistant's binary
sensor convention. The icon then follows the physical state: closed door for
`off`, open door for `on`, and a warning for an unknown or unavailable state.
While open, the door control reads **Door open** and cannot be activated. A
closed contact leaves the configured Unlock or Open action available. If the
contact is unknown or unavailable, the action remains usable and shows
**Status unknown**; the lock itself must still be available and support the action. Without a contact
sensor, the icon continues to represent the configured action.

**Unlock** uses the standard `lock.unlock` service. **Open door** uses
`lock.open`, intended for locks such as compatible Nuki devices that can release
the latch. Ring View disables Open when the selected entity does not advertise
that capability.

**Require hold to activate** is the default confirmation. It is not a pop-up:
hold the action for 1.6 seconds while a visible progress fill completes, or release
early to cancel. Turning it off makes the action respond to a single deliberate
tap, click, Space, or Enter activation.

**Live only** is the recommended default. **Live and recordings** is
available for users who intentionally want door access while viewing historical
footage. When Talk and door access are both visible, they appear next to each
other as separate, fully rounded controls with an eight-pixel gap. If Talk is
disabled or unsupported by the configured camera, the door action remains
centered on its own.

[Full door-access guide](door-access.md)

## Freshest snapshot preview

In **Advanced camera settings**, check **Recording entity** and **Device snapshot**. You can pair a Ring recording camera with a Ring-MQTT snapshot camera. With **Start video automatically** off, set **Preview image** to **Newest image**. This only changes the still image. The configured tap action and the Recording and Live tabs stay the same.

Ring-MQTT supplies a snapshot `timestamp` in Unix seconds. Ring View compares that time with the recording camera’s capture time when available. It checks `timestamp`, `capture_timestamp`, `captured_at`, `recorded_at`, `last_recording_at` and `recording_timestamp` for usable capture times. A camera with only a changing playback URL gives no reliable capture time.

Ring View can also use the official **Last recording** timestamp sensor on
the recording camera’s device. Enable it to compare times on first load.
While a newer event is still processing, Home Assistant uses the
[newest ready recording](../README.md#247-recording-and-event-playback).
Ring View requires one matching enabled sensor, a
recording ID and a playback link. A custom **Last activity** still
controls the timestamp independently. After a match, a sensor update alone
cannot make the previous clip look newer.

When times are unavailable, Ring View follows changes to the recording ID
and snapshot timestamp observed while the card is open. A renewed video
link for the same recording ID does not count as a new clip. Equal times or
an unknown order use `preview_fallback` (YAML only, default `last_recording`). Home Assistant
`last_updated` never determines capture time.

## Choosing camera entities

Start with any camera in Home Assistant. For a live-only Ring card, select **Live view**. For saved videos, enable **Last recording**. With a suitable Ring subscription, Home Assistant provides both but [disables Last recording by default](https://www.home-assistant.io/integrations/ring/#camera).

1. Open **Settings → Devices & services → Ring**, then open your Ring device and its entity list.
2. Show disabled entities. Before enabling it, the disabled camera entry is **Last recording**; enable it if you have the required Ring subscription. The camera enabled by default is **Live view**.
3. Select the camera in Ring View. If needed, assign both entities in **Advanced camera settings**.

The `_last_recording` and `_live_view` suffixes in this guide are examples, not requirements. Home Assistant entity IDs can be changed and may be assigned differently. In one [field report covering fresh 2K and 4K Ring doorbell installations](https://community.home-assistant.io/t/ring-doorbell-live-stream/855118/8), both camera entries appeared alike and neither entity ID used the expected suffix. Identify the entities by their roles and default enabled state rather than relying on their displayed names or ID suffixes.

For Ring-MQTT recording playback:

1. In **Advanced camera settings**, assign the device’s **Event Select** to **Recording entity**.
2. For **Newest event**, choose a Ring **Last activity**
   entity that reports the event category. Official Ring last-activity sensors
   and same-device Ring-MQTT Ding/motion timestamps are supported.
3. For **Selected event**, open Event Select and choose the recording
   you want. Each category offers up to five slots. Slot 1 is the newest.
4. Open Ring View and select **Last recording**.

Automatic mode reads the latest activity category, selects Ding 1, Motion 1,
Person 1, or On-demand 1, and waits for the Event Select `eventId` and
`recordingUrl` to update. A newer event in the same category also causes slot 1
to be reselected. Manual mode leaves the current Event Select option unchanged.
Ring View tries the direct recording first on every browser, including iPhone
and iPad, while preserving the event slot. If direct playback fails, it requests
the matching **(Transcoded)** option. If a signed URL is missing or within 30
seconds of expiry, Ring View refreshes it and waits up to 70 seconds for
Ring-MQTT to publish a playable URL. The wait is driven by Home Assistant state
updates; it does not poll. Closing the viewer, changing modes, hiding the page,
or suspending an inline card cancels the wait and cannot start a late recording.

Ring-MQTT can report **Recording Not Found** or **Transcoding in Progress**
instead of a URL. Ring View treats both as unavailable media and shows Retry
after the refresh wait. Configure the Ring-MQTT snapshot camera as
`snapshot_entity`; it supplies
the still image used behind the Last recording view because Event Select is not
a camera entity.

For Live, follow Ring-MQTT's [Home Assistant Generic Camera instructions](https://github.com/tsightler/ring-mqtt/wiki/Video-Streaming#home-assistant-generic-camera-configuration)
once, using the device's `_live` RTSP path and its snapshot proxy as the still
image when available. Choose the resulting camera as `live_entity`. Ring View
then uses the Live tab and Home Assistant player for that stream. Do not enable camera stream preloading: opening
Ring View already starts the stream on demand.

### Talkback provider

For an official Ring Live camera, turn on **Features → Talk** to reveal **Audio connection** under **Advanced camera settings**. Other cameras can use compatible native Talk automatically and do not show the provider picker. **Automatic** is the default, including for existing YAML with `two_way_audio: true` and no provider specified. With two-way audio switched off, Live skips provider detection.

For official Ring native audio, turn on **Settings → System → Labs → Two-way audio**. Choose the official Ring **Live view** entity as the card’s **Live stream**. Reopen Live after changing Labs so the card checks the camera again. [Open Labs](https://my.home-assistant.io/redirect/labs/) · [Home Assistant’s Ring requirements](https://www.home-assistant.io/integrations/ring/#two-way-audio)

| Talkback provider | When Live starts |
| --- | --- |
| **Automatic** (`auto`) | Prefers Home Assistant when the frontend has microphone support and the Live camera reports both two-way audio and WebRTC. If the check fails or takes over 2.5 seconds, an official Ring streaming camera uses the Ring View player. Other cameras continue with available playback and no Talk button. |
| **Home Assistant** (`home_assistant`) | Uses native talkback only. If the initial check fails, the viewer reports **Native talkback unavailable** and offers normal Live playback. Select this provider to verify native audio on a particular camera. |
| **Ring View** (`ring_view`) | Selects Ring View’s WebRTC player directly for an official Ring streaming camera. It prepares the audio return path when Live opens and works with the Labs preview switched off. |

The choice depends on the **Live stream**. You can use Ring-MQTT for recordings or snapshots alongside an official Ring Live camera. A one-way Ring-MQTT RTSP feed alone has no microphone return path.

Both providers use the same **Talk** button. Hold it to speak and release it to stop. HA may briefly reconnect
video the first time you speak. Watch the button turn active before speaking.
Releasing it stops native microphone capture. Ring View’s provider mutes its
track between holds. If permission is denied or native playback switches to HLS or MJPEG, Talk becomes unavailable for that session. Automatic keeps the current player and does not request the microphone a second time through the fallback provider. After correcting permissions, reopen Live.

Use HTTPS for browser microphone access and the Ring View audio provider.
On local HTTP, a compatible Companion app can handle the microphone for
native **Home Assistant** audio, including when **Automatic** selects it.
The app reports this capability to HA. No extra setting is needed.
If you release during connection the app may transmit briefly before
it returns the session ID and Ring View can stop that session.

```yaml
two_way_audio: true
talkback_provider: auto
```

[Playback and troubleshooting](playback-and-troubleshooting.md) · [Doorbell notifications](notifications.md)

## Combining camera sources

For a Reolink camera such as **Carport Fluent**, start with just the streaming camera and enable dashboard controls. When Home Assistant Media lists a video for that channel, the card adds **Last recording** next to **Live**. If the switcher is missing, open **Recording history** and check whether your account can play a clip there. A second live stream such as Clear belongs in **Dashboard stream** or **Live stream**. It cannot provide a recorded clip by itself.

Each source can come from a different integration. For example, use the Reolink Clear stream in fullscreen, Fluent on the dashboard, Frigate for the latest clip and history, a specific object image and a doorbell sensor provided by MQTT. Substitute your own Home Assistant entity IDs.

```yaml
type: custom:ring-view
entity: camera.gate_clear
dashboard_controls: true
dashboard_stream: camera.gate_fluent
history_camera: camera.gate_frigate
event_image_entity: image.gate_person
doorbell_entity: binary_sensor.gate_ding
```

To use Ring-MQTT for **Last recording** while keeping the Frigate history button, add these lines to the same card. Use the Event Select for the intended camera. The selected event remains under your control.

```yaml
recording_entity: select.front_door_event_select
recording_selection: selected
```

### How Last recording is chosen

1. A direct recording camera or Ring-MQTT Event Select takes priority, including during an outage. Use **Recording entity** for a playable source. Keep a streaming camera in **Live stream**.
2. With no direct source, the card checks **History camera**, defaulting to the live camera. The dashboard stream alone never changes the archive. Automatic matches use integration identifiers and camera channels. Similar names are insufficient.
3. The card starts in Live when it relies on history. Visible viewers and the editor share metadata checks about once a minute. Choosing **Last recording** requests playback from Home Assistant. Return to Live and select Last recording again to pick up a newer clip.

| Integration | Automatic lookup |
| --- | --- |
| Reolink | Latest valid file from the two newest available recording days. Fluent prefers the substream. A single-resolution camera uses its main stream. |
| UniFi Protect | First video in the camera’s recent events, up to 30 days. |
| Frigate | Latest completed event clip for the exact recorder and camera. Object images and continuous recording folders remain separate. |

If there is no unique match or your account cannot browse the source, use **Recording history** to browse manually. Playback requires a supported browser codec and a URL served through Home Assistant. A custom `history_source` folder is for manual browsing only. Set `recording_entity: false` to disable **Last recording** and its automatic lookup while keeping the history button. To hide both, set `recording_entity: false` and `history_source: false`.

Advanced selectors show compatible entities across devices. Review the selected channel before enabling Talk or door access. [Clearing a source and resetting automatic detection](entities.md#automatic-pinned-or-disabled)

## Recording history

Choose the stacked play icon for **Recording history** on the dashboard or in the expanded viewer. The dashboard shortcut opens the [Recordings dialog](../README.md#recordings) directly, including on still-image cards. The editor shows an inactive preview of the same icon.

Ring View uses the live camera’s integration by default. Under **Advanced camera settings → History camera**, choose another camera to supply recordings and object images. For example, use a Reolink stream with Frigate detections.

```yaml
type: custom:ring-view
entity: camera.gate_clear
history_camera: camera.gate
```

The example assumes that the second entity belongs to Frigate. The two cameras are paired explicitly. This setting leaves Live, Talk, locks and any direct recording source unchanged. Without a direct source, the latest video also comes from this history camera. Clear the selector to restore automatic detection. A custom `history_source` path takes precedence.

For Reolink and UniFi Protect the card opens a uniquely matched camera folder. For Frigate it uses the recorder ID and camera name to scope Clips, Recordings and Snapshots. Open **⋮ → All cameras** in the Recordings header to browse the integration. Use Back to return to your camera. If the camera cannot be identified, choose a recorder or camera manually.

The folder can contain other cameras that your account can access. The Recordings dialog keeps the same size while you browse. Reolink days and clips appear newest first, with localized dates, start times and durations where available. Dates use Home Assistant’s time zone. Unrecognized or mixed folders keep the original ordering. Frigate object images keep a thumbnail grid.

**Start time** and **Duration** stay visible while scrolling when every entry is a timed clip. Durations use minutes and seconds, with hours for longer clips. Dates and event descriptions appear beneath the time when available. You can still search by event or original title.

| Recording source | Timing shown |
| --- | --- |
| Reolink | Camera clock and file length from the recording identifier. |
| Frigate | Completed events use the event start in Home Assistant’s time zone and the elapsed event time. Video playback can include extra footage before or after the event. Hourly folders alone do not establish a clip length. |
| UniFi Protect | The local date, time and event duration from a recognized Home Assistant event title. The original date order is preserved. |
| Shelly storage | Local time and duration when the Home Assistant title includes both. Use a custom media folder to browse Shelly storage. |
| Other media folders | A video can supply `start_time` and either `end_time` or a numeric `duration` in seconds. Use Unix seconds, Unix milliseconds or ISO timestamps with a time zone. These fields are optional extensions to Home Assistant Media. |

Folders and mixed lists omit both headings. If timing is missing or unclear, the entry keeps its original title. Browsing does not load video files to measure their length.

Ring View requests preview images from Home Assistant as rows become visible. The list uses standard Home Assistant icon spacing until a preview loads. If only some clips have previews, the times stay aligned and the remaining clips keep their play icons. Opening a list does not start each video.

If previews are missing, check the same camera, resolution and date in **Media → Reolink**. When previews are missing there too, the card may have no image to display. Playback is a separate request.

**Search** appears in folders with ten or more entries when the list includes names or dates. Lists containing only clip times and durations omit Search. Choose **Show more** to go beyond the first 24 results.

Select a clip to play it in the Recordings dialog. The header shows the selected time or title and the camera when identified. Use the player’s own controls for playback, fullscreen and picture-in-picture where available. If **Snapshot** is enabled, **⋮** shows the available download and save actions. The regular camera viewer keeps its Live switcher, Talk and door controls.

From a clip, **Back** restores the list, filter, resolution and scroll position. **Back** or Escape returns one level at a time. At the top level, Back returns to the dashboard if you opened history there, or to the expanded viewer if you started there. The × button closes the viewer and ends playback.

When Home Assistant lists standard Reolink resolution folders for a matched channel, history opens the dates directly. Fluent uses low resolution and Clear uses high resolution when available. If Home Assistant omits the stream hint, Ring View prefers low resolution. Open **⋮** above the dates to select a different resolution. This only changes your current browsing session.

If **Last recording** fails to start, Ring View makes one automatic retry for an archive clip. For Reolink it checks the other resolution for the same channel, lens and exact recording interval. Without an exact match it retries the original clip. Playback from a manually selected history entry keeps your chosen quality. If playback still fails, use **Retry** or choose another clip from **Recording history**.

With another camera, or to start at a specific folder, set a Home Assistant media source ID in YAML. This example assumes that Home Assistant Media already contains a local folder named Gate.

```yaml
type: custom:ring-view
entity: camera.gate
history_source: media-source://media_source/local/Gate
```

Turn off **Features → Recording history** or set `history_source: false` to hide the history button on the dashboard and in the expanded viewer. The **Live / Last recording** switcher still appears when a recording is available. The **History camera** selector stays editable because it also supplies the latest clip.

**Upgrading from 0.18.0-beta.7 or earlier** — If you used `history_source: false` to prevent all archive lookups, add `recording_entity: false` to a live-only card. A direct recording entity still takes priority and already prevents automatic lookup.

Remove a custom YAML path to return to automatic detection. The card does not create recordings or change retention.

### Camera options

- Select **Advanced camera settings → Dashboard stream** for inline playback. The expanded viewer keeps the primary stream. Reolink also supports `dashboard_stream: fluent` for a uniquely matched substream. An unavailable stream, configured door access or enabled Talk keeps the primary camera.
- On supported Reolink recordings, enable **Snapshot** and navigate from the camera folder to the clip. Pause and choose **⋮ → Save snapshot to Home Assistant**. The card calls `reolink.snapshot_past` with the recording start plus whole seconds of playback. This assumes matching HA and camera time zones. Clock changes and keyframe timing can affect the result. The configured snapshot directory must be writable and allowed in Home Assistant.
- Frigate users can choose **Last detected object** as the preview or set `preview_source: event`. Pin an `image.*` with `event_image_entity`, or set it to `false` to disable automatic object images. Object images can predate the current live view. A manual Live snapshot continues to use the camera.
- If a folder is unavailable, check the same source under Home Assistant Media and retry. A media library, the Last recording button and the Live camera are independent features.
