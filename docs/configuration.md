# Installation and configuration

[← Ring View](../README.md)

## Manual installation

1. Download `ring-view.js` from the [latest release](https://github.com/thomasgregg/ring-view/releases/latest).
2. Copy it to `<config>/www/ring-view.js`.
3. Add `/local/ring-view.js` as a **JavaScript module** under **Settings → Dashboards → Resources**.
4. Refresh the browser. After upgrades, a hard refresh may be necessary.

For installation through the Home Assistant Marketplace, see [Get started](../README.md#get-started).

## Configuration reference

For a new card, choose **Recording source** and **Live camera**. Home Assistant adds the card type. The other settings use the defaults below. The **Editor location** column uses the English labels from the visual editor. Some fields appear only after you enable a related feature.

<p align="center">
  <a href="https://github.com/thomasgregg/ring-view/blob/main/docs/images/configuration-editor-wide.png">
    <img src="https://raw.githubusercontent.com/thomasgregg/ring-view/main/docs/images/configuration-editor-wide.png" alt="Ring View visual configuration editor with the interactive dashboard settings expanded" width="860">
  </a>
  <br>
  <sub>Choose a simple preview or expose camera controls directly on the dashboard.</sub>
</p>

| YAML option | Editor location | Default | Accepted values | Purpose |
| --- | --- | --- | --- | --- |
| `type` | Card picker | `custom:ring-view` | `custom:ring-view` | Required in YAML. The card picker sets this automatically. |
| `recording_entity` | Recording source | Required | `camera.*` or `select.*` entity ID | Official Ring Last recording camera, or the Ring-MQTT Event Select entity whose current option identifies the recording to play. |
| `recording_selection` | Ring-MQTT recording (Event Select only) | `newest` | `newest`, `selected` | `newest` maps the category from `last_activity_entity` to that category's slot 1 before playback. `selected` preserves the Event Select choice for manual history browsing. It has no effect on camera recording sources. |
| `live_entity` | Live camera | Required | `camera.*` entity ID | Camera entity that starts the Ring live view. |
| `dashboard_behavior` | Dashboard card → Dashboard behavior | `open_viewer` | `open_viewer`, `interactive` | Keeps the passive card that opens fullscreen, or exposes camera controls directly in the card. |
| `dashboard_start` | Dashboard card → Start media automatically | `on_demand` | `on_demand`, `last_recording`, `live` | Interactive only. Wait for a tap or start Recording or Live when the card becomes visible. |
| `dashboard_recording_muted` | Dashboard card → Start recordings muted | `true` | `true`, `false` | Interactive only. Starts recordings muted on the dashboard. |
| `dashboard_live_muted` | Dashboard card → Start Live muted | `true` | `true`, `false` | Interactive only. Starts Live muted on the dashboard. |
| `preview_source` | Dashboard card → Image source | `last_recording` | `last_recording`, `live`, `default`, `snapshot`, `newest` | For **Open fullscreen viewer**. Choose the still image. `default` follows the opening view. `newest` compares the snapshot and recording. |
| `preview_fallback` | Dashboard card → If capture times cannot be compared | `last_recording` | `last_recording`, `snapshot` | Appears for `preview_source: newest`. Select the still to show if Ring View cannot determine which image is newer. |
| `default_mode` | Fullscreen viewer → Open viewer on | `last_recording` | `last_recording`, `live` | View selected when the viewer opens. |
| `remember_last_mode` | Fullscreen viewer → Remember last selected view | `false` | `true`, `false` | Remembers the most recent view in the current browser and uses it instead of `default_mode`. |
| `autoplay_recording` | Fullscreen viewer → Play recording automatically | `true` | `true`, `false` | Starts the recording immediately in fullscreen. Turn off to wait for a tap. |
| `recording_muted` | Fullscreen viewer → Start recordings muted | `false` | `true`, `false` | Starts fullscreen recordings muted. When disabled, a browser that refuses audible autoplay leaves the recording ready for a manual Play instead of changing this preference. |
| `live_muted` | Fullscreen viewer → Start Live muted | `false` | `true`, `false` | Starts Live muted. Browser autoplay rules can still require muted playback. |
| `two_way_audio` | Fullscreen viewer → Enable two-way audio | `false` | `true`, `false` | Enables push-to-talk in Live when a supported provider is available. |
| `talkback_provider` | Fullscreen viewer → Talkback provider | `auto` | `auto`, `home_assistant`, `ring_view` | Appears when two-way audio is enabled. Automatic prefers native talkback and can fall back to Ring View for official Ring cameras. |
| `snapshot_entity` | Snapshots → Device snapshot camera | Not set | `camera.*` entity ID | The editor requires a snapshot camera for **Device snapshot** and **Newest snapshot or recording** previews. Also used for Event Select posters and preferred for manual snapshots when available. |
| `show_snapshot_button` | Snapshots → Show snapshot button | `false` | `true`, `false` | Enables the recording frame action and dashboard snapshot menu. In Live, enables saving a still to Home Assistant. |
| `snapshot_directory` | Snapshots → Save folder | `/media/ring-view` | Absolute directory path | Appears when **Show snapshot button** is on. Choose a directory Home Assistant can write to. |
| `doorbell_entity` | Doorbell features → Doorbell entity | Not set | `event.*` or `binary_sensor.*` entity ID | Shows a 12-second alert for an official Ding event or a Ring-MQTT Ding press, including repeated presses with a newer Ding timestamp. |
| `door_entity` | Door access → Door lock | Not set | `lock.*` entity ID | Enables door access for the selected Home Assistant lock. |
| `door_contact_entity` | Door access → Door contact sensor | Not set | `binary_sensor.*` entity ID | Appears after selecting a lock. Optionally makes the icon reflect the physical door state. An open contact replaces and disables the door action until the door closes. |
| `door_action` | Door access → Action when pressed | `unlock` | `unlock`, `open` | Appears after selecting a lock. Calls `lock.unlock`, or `lock.open` for locks that advertise latch-opening support. |
| `door_control_visibility` | Door access → Show control in | `live_only` | `live_only`, `all_views` | Appears after selecting a lock. Shows the door action only in Live by default, or also over recordings. |
| `door_hold_to_activate` | Door access → Require hold to activate | `true` | `true`, `false` | Appears after selecting a lock. Requires a 1.6-second press-and-hold confirmation. Disable for one-tap operation. |
| `door_control_location` | Door access → Door control location | `viewer_only` | `viewer_only`, `dashboard_and_viewer` | Appears with a lock in interactive mode. Choose where to show the door action. |
| `show_name` | Card appearance → Show camera name | `false` | `true`, `false` | Shows the name at the top left of the dashboard card. The expanded header always identifies the camera. |
| `name` | Card appearance → Camera name | Not set | Text | Sets the expanded title and the optional dashboard name. If left blank, Ring View uses the recording source’s friendly name. |
| `last_activity_entity` | Card appearance → Last activity timestamp | Not set | `sensor.*`, `event.*`, `input_datetime.*`, or `binary_sensor.*` entity ID | When blank, Ring View looks for an enabled official Ring recording timestamp. Select a source to override discovery or show activity from Ring-MQTT. |
| `show_action_button_labels` | Card appearance → Show Talk and door button text | `true` | `true`, `false` | Shows **Talk**, **Open** or **Unlock** beside the icons. Disable for icon-only controls on the dashboard and in fullscreen. Tooltips and screen readers retain the full instructions, including any required hold. |
| `show_pip_button` | Card appearance → Show picture-in-picture button | `true` | `true`, `false` | Shows the button for Live and recordings on the interactive card and in fullscreen on supported players. [How to use it](#picture-in-picture). |
| `aspect_ratio` | Card appearance → Image shape | `auto` | `auto`, `16:9`, `4:3`, `1:1` | Sets the image shape. `auto` detects the media shape; explicit values fix the shape. |
| `fit_mode` | Card appearance → Image fit | `contain` | `contain`, `cover` | Fits the entire image inside the card or crops it to fill the card. |
| `grid_options` | Layout tab | Not set | Object | Sizing for Sections dashboards. See [layout options](#layout-options) for individual defaults. |

### Layout options

Home Assistant stores these six Sections layout fields under `grid_options`. The card picker sets `rows: auto` on new cards.

| Field | Card default | Purpose |
| --- | --- | --- |
| `columns` | `12` | At least 12 grid columns, or `full`. |
| `rows` | `auto` for newly added cards | Fixed values have a minimum of 3 rows. If omitted, automatic image shape uses intrinsic height and a fixed image shape uses 3 rows. |
| `min_columns` | `12` | Minimum supported width in grid columns in both dashboard modes. |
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

recording_entity: camera.front_door_last_recording
live_entity: camera.front_door_live_view
snapshot_entity: camera.front_door_snapshot
name: Entrance
last_activity_entity: sensor.front_door_last_activity

default_mode: last_recording
remember_last_mode: false
autoplay_recording: true
recording_muted: false
live_muted: false

dashboard_behavior: interactive
dashboard_start: on_demand
dashboard_recording_muted: true
dashboard_live_muted: true

show_snapshot_button: true
snapshot_directory: /media/ring-view

two_way_audio: true
talkback_provider: auto
doorbell_entity: event.front_door_ding

door_entity: lock.front_door
door_contact_entity: binary_sensor.front_door_contact
door_action: open
door_control_visibility: live_only
door_hold_to_activate: true
door_control_location: viewer_only

show_name: true
show_action_button_labels: true
show_pip_button: true
aspect_ratio: auto
fit_mode: contain

grid_options:
  columns: 12
  rows: auto
  min_columns: 12
```

For Ring-MQTT, select its Ding binary sensor instead:

```yaml
doorbell_entity: binary_sensor.front_door_ding
```

A new official `ring` event or a Ring-MQTT Ding transition from `off` to `on`
triggers an alert. If the sensor stays `on`, a newer `lastDingTime` or `lastDing`
also counts as a press. If neither update has a Ding marker, Ring View falls
back to comparing `last_updated`. Returning to the dashboard can show the
remaining time on a recent alert. [Set up phone notifications](notifications.md#setup)

Use the flat YAML options above. Legacy nested `preview`, `appearance`,
`viewer` and `performance` blocks are unsupported.

### Last activity timestamp

With Home Assistant 2026.10+, Ring View automatically uses the enabled official
Ring **Last recording** timestamp sensor on the selected recording camera's
device when `last_activity_entity` is unset. Enable that sensor in Home
Assistant's entity settings; it is disabled by default. Discovery uses registry
metadata and requires a single matching sensor, so renamed entities work.
An explicit source always takes precedence. Hover over the
time for the exact date and time. Screen readers also identify the source. Older versions and
Ring-MQTT continue to work without this sensor.

Open **Card appearance** and choose **Last activity timestamp** to show compact
relative text below the camera name on the dashboard. A Ring recording
timestamp shows **Recorded 2 min ago**. Other activity sources show
**Activity · 2 min ago**. With the name hidden, the timestamp appears alone.
Missing or invalid timestamps are omitted. Live hides the timestamp.
The expanded viewer keeps its separate title bar and video badge, with a
history icon for recordings and a pulse icon for other activity.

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
technology receives the fuller label **Last activity, 2 minutes ago**. Unknown,
unavailable, or invalid values are not displayed; the visual editor shows a
configuration warning instead.

## Saving a manual snapshot

Open **⋮** in the expanded viewer. On an interactive dashboard, enable
**Snapshots → Show snapshot button** and use the camera icon in Last recording.

- **Download image from recording** saves a JPEG of the displayed video at its
  original dimensions. Pause to choose a moment. The filename includes the playback
  offset in milliseconds. Open the menu after playback starts. The card checks
  whether the browser allows reading the video before offering the action.
  Many signed cross-origin recordings allow playback only. On these sources,
  the menu offers the separate camera snapshot when available. Ring View never
  substitutes a different image, reloads the recording or opens a second stream.
- **Download snapshot** in either mode requests the latest camera still through the authenticated camera proxy.
  The expanded viewer offers this independently of the snapshot button setting.
  Availability depends on camera access and frontend download support.
- **Save to Home Assistant** is available in Live when **Snapshots → Show snapshot
  button** is enabled. The interactive dashboard retains its camera button.
  This action saves a timestamped JPEG through Home Assistant, including the
  configured refresh step for Ring-MQTT. The dashboard icon briefly turns green
  on success. The expanded viewer shows a confirmation. Errors appear over
  the picture with Talk and door controls still accessible.

The two current-still actions use the same camera selection. The save folder applies only to
**Save to Home Assistant**.

Ring View automatically chooses the capture entity:

1. Use the configured `snapshot_entity` when that entity exists and is
   available. This is normally the Ring-MQTT snapshot camera.
2. Otherwise use the configured `live_entity`, normally the official Ring Live
   view camera.
3. Disable the button if neither camera is available.

The first choice uses the same **Device snapshot camera** already configured
for dashboard snapshot previews. When it belongs to Ring-MQTT, Ring View first
finds the enabled **Take Snapshot** button on the same Home Assistant device,
presses it, and waits for the snapshot camera's explicit `timestamp` attribute
to change. Only then does it call `camera.snapshot` to save the fresh image.
This wait reacts to Home Assistant state updates and never polls. It times out
after 15 seconds rather than saving the old image. A missing or ambiguous
Ring-MQTT refresh control is also reported as an error instead of false success.
Renaming either entity is supported through registry and device identity.

The Snapshots section deliberately does not add another camera selector. The
saved image comes from the selected Home Assistant camera entity; it is not a
browser screenshot of the visible video frame.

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
follow **Image source** and its own camera entity. A saved JPEG is a file, not a
camera entity, so treating it as the new preview would require a separate
Local file camera and would change the meaning of the existing preview setting.

## Dashboard card behavior

Open **Dashboard card** and choose one of two intentionally distinct surfaces:

| Behavior | Dashboard | Fullscreen |
| --- | --- | --- |
| **Open fullscreen viewer** (default) | One passive still image; tapping opens the viewer. | Recording, Live, Talk, and configured door access. |
| **Control camera in card** | Recording/Live tabs, media controls, optional Talk and optional door access, plus fullscreen. | The same full viewer, opened with the currently selected mode. |

The interactive fields appear only after that mode is selected. **No — wait for
a tap** is the safest startup and does not mount a player until Recording or
Live is started. The selected view remains highlighted while its still image is
idle, making it clear what tapping the image will start. When a recording is
waiting to start in either the dashboard card or fullscreen viewer, tap or
click the camera image to play it. The large central Play button is
intentionally omitted so the image stays unobstructed. The image surface is
also keyboard accessible. The Recording mode remains highlighted after the
video ends because it identifies the selected view, not the current playback
state. Automatic Live starts only while the card is visible and is muted by
default. Home Assistant edit and card-picker previews never connect to the
camera and never expose Talk or door actions.

### Control visibility

Dashboard status messages appear in the center of the image. Live shows a
brief confirmation when connected, then clears the picture. Talk and door
feedback use the same space. A failed connection leaves Retry available.
In native expanded Live, the Talk and door controls follow the player’s visibility. A tap on the picture reveals hidden controls. A separate press is required to use one. The existing location, mode, text label and hold settings still apply. The card adds no new setting.

### Picture-in-picture

Open **Card appearance → Show picture-in-picture button** below **Show Talk and door button text**. The switch is on by default and applies to Live and recordings in both the interactive card and fullscreen viewer. To hide Ring View’s button on a wall tablet, add this line to that card’s YAML.

```yaml
show_pip_button: false
```

On supported browsers the interactive dashboard reserves the PiP button from the first still image. It stays dimmed until a compatible video is ready. If Live is selected on demand and Snapshot is enabled, its button also keeps its place until you start Live. Neither control starts playback automatically.

The setting does not change the browser’s own playback controls. To restore the button, turn the switch on or remove the line. On a supported player, start the video, select the PiP button beside **Expand** on the dashboard, or directly below it in narrow layouts. In [native expanded Live](compatibility.md#expanded-live-viewer), use the bottom right. For expanded recordings and fallback Live, use the header or **⋮** on compact screens. Use **Return to viewer** on the card to bring it back. [Dashboard navigation and troubleshooting](playback-and-troubleshooting.md#picture-in-picture)

### Settings that control different parts of the experience

| Visual editor setting | It controls | It does not control |
| --- | --- | --- |
| **Dashboard behavior** | Whether the dashboard is a still image or an interactive camera. | Which media starts. |
| **Start media automatically** | What an interactive card starts: nothing, Recording or Live. | What opens in fullscreen. |
| **Start recordings muted** (Dashboard card) | Initial recording sound inside an interactive dashboard card. | Fullscreen recording or Live sound. |
| **Start Live muted** (Dashboard card) | Initial Live sound inside an interactive dashboard card. | Fullscreen Live or recording sound. |
| **Open viewer on** | Whether fullscreen initially shows Recording or Live. | The interactive dashboard startup. |
| **Start recordings muted** (Fullscreen viewer) | Initial recording sound in the fullscreen viewer. | Dashboard recording or Live sound. |
| **Start Live muted** (Fullscreen viewer) | Initial Live sound in the fullscreen viewer. | Dashboard Live or recording sound. |
| **Show control in** | Whether the door action appears only in Live or also over recordings. | Whether it appears on the dashboard. |
| **Door control location** | Fullscreen only, or dashboard and fullscreen. | Whether Talk is supported. |

Talk is always Live-only and requires **Enable two-way audio** plus a Live camera
with a supported talkback provider. If Talk and door access are both available, they appear
next to each other as independent, fully rounded controls. If either is
unavailable, the remaining action stays centered on its own.

### Common configurations

| Use case | Dashboard behavior | Startup | Door location | Suggested safety |
| --- | --- | --- | --- | --- |
| Normal phone or desktop dashboard | Open fullscreen viewer | Not applicable | Fullscreen only | Live-only door action with hold enabled. |
| Shared family dashboard | Open fullscreen viewer | Not applicable | Fullscreen only | Keep the door action out of the dashboard. |
| Wall tablet, start only when needed | Control camera in card | No, wait for a tap | Dashboard and fullscreen | Live-only, muted Live, hold enabled. |
| Always-on entrance monitor | Control camera in card | Live | Your choice | Start muted; add dashboard door access only on a trusted tablet. |

#### Wall tablet with on-demand media, Talk and a latch action

```yaml
type: custom:ring-view
recording_entity: camera.front_door_last_recording
live_entity: camera.front_door_live_view

dashboard_behavior: interactive
dashboard_start: on_demand
dashboard_recording_muted: true
dashboard_live_muted: true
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
recording_entity: camera.front_door_last_recording
live_entity: camera.front_door_live_view

dashboard_behavior: interactive
dashboard_start: live
dashboard_recording_muted: true
dashboard_live_muted: true
two_way_audio: true
```

#### Door access kept inside the fullscreen viewer

```yaml
type: custom:ring-view
recording_entity: camera.front_door_last_recording
live_entity: camera.front_door_live_view

door_entity: lock.front_door
door_contact_entity: binary_sensor.front_door_contact
door_action: unlock
door_control_visibility: live_only
door_control_location: viewer_only
door_hold_to_activate: true
```

**Door control location** offers **Fullscreen viewer only** or **Dashboard
and fullscreen**. On the dashboard, a Live-only action keeps its **Open** or
**Unlock** label and stays dimmed and disabled until the current Live player
connects. The center badge shows connection progress. If Live fails, the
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

**Door contact sensor** is optional. When configured, `on` means the physical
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

**Live view only** is the recommended default. **Live and recordings** is
available for users who intentionally want door access while viewing historical
footage. When Talk and door access are both visible, they appear next to each
other as separate, fully rounded controls with an eight-pixel gap. If Talk is
disabled or unsupported by the configured camera, the door action remains
centered on its own.

[Full door-access guide](door-access.md)

## Freshest snapshot preview

With **Open fullscreen viewer** selected, open **Dashboard card** and set **Image source** to **Newest snapshot or
recording**, then open **Snapshots** and select **Device snapshot camera**. Ring View still
renders only one passive image on the dashboard, and tapping it opens the
configured Recording or Live view—there is no third viewer tab.

Ring-MQTT supplies a snapshot `timestamp` in Unix seconds. Ring View compares
that time with the recording camera’s capture time when available.

On stable Core 2026.12.3 and later, Ring View can also use the official
**Last recording** timestamp sensor on the recording camera’s device. Enable
that sensor in Home Assistant to compare times on first load. This assumes
the [Core ready-event fix](../README.md#247-recording-and-event-playback)
targeted for 2026.12.3. Ring View requires one matching enabled sensor, a
recording ID and a playback link. A custom **Last activity timestamp** still
controls the timestamp independently. After a match, a sensor update alone
cannot make the previous clip look newer.

When times are unavailable, Ring View follows changes to the recording ID
and snapshot timestamp observed while the card is open. A renewed video
link for the same recording ID does not count as a new clip. Equal times or
an unknown order use **If capture times cannot be compared**. Home Assistant
`last_updated` never determines capture time.

## Choosing camera entities

For the official Ring integration, use its last-recording and live-view entities. With a suitable Ring subscription, Home Assistant provides both but [disables Last recording by default](https://www.home-assistant.io/integrations/ring/#camera).

1. Open **Settings → Devices & services → Ring**, then open your Ring device and its entity list.
2. Show disabled entities. Before enabling it, the disabled camera entry is **Last recording**; enable it if you have the required Ring subscription. The camera enabled by default is **Live view**.
3. Open each entry and copy its exact entity ID into the corresponding Ring View field.

The `_last_recording` and `_live_view` suffixes in this guide are examples, not requirements. Home Assistant entity IDs can be changed and may be assigned differently. In one [field report covering fresh 2K and 4K Ring doorbell installations](https://community.home-assistant.io/t/ring-doorbell-live-stream/855118/8), both camera entries appeared alike and neither entity ID used the expected suffix. Identify the entities by their roles and default enabled state rather than relying on their displayed names or ID suffixes.

For Ring-MQTT recording playback:

1. Choose the device’s **Event Select** entity under **Recording source**.
2. For **Newest event (automatic)**, choose a Ring **Last activity timestamp**
   entity that reports the event category. Official Ring last-activity sensors
   and same-device Ring-MQTT Ding/motion timestamps are supported.
3. For **Selected event (manual)**, open Event Select and choose the recording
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

In the card editor, turn on **Fullscreen viewer → Enable two-way audio** to reveal **Talkback provider**. **Automatic** is the default, including for existing YAML with `two_way_audio: true` and no provider specified. With two-way audio switched off, Live skips provider detection.

For official Ring native audio, use HA 2026.12 or newer. While the feature is in preview, turn on **Settings → System → Labs → Two-way audio**. Choose the official Ring **Live view** entity as the card’s **Live camera**. Reopen Live after changing Labs so the card checks the camera again. [Open Labs](https://my.home-assistant.io/redirect/labs/) · [Home Assistant’s Ring requirements](https://www.home-assistant.io/integrations/ring/#two-way-audio)

| Talkback provider | When Live starts |
| --- | --- |
| **Automatic** (`auto`) | Prefers Home Assistant when the frontend has microphone support and the Live camera reports both two-way audio and WebRTC. If the check fails or takes over 2.5 seconds, an official Ring streaming camera uses the Ring View player. Other cameras continue with available playback and no Talk button. |
| **Home Assistant** (`home_assistant`) | Uses native talkback only. If the initial check fails, the viewer reports **Native talkback unavailable** and offers normal Live playback. Select this provider to verify native audio on a particular camera. |
| **Ring View** (`ring_view`) | Selects Ring View’s WebRTC player directly for an official Ring streaming camera. It prepares the audio return path when Live opens and works with the Labs preview switched off. |

The choice depends on the **Live camera**. You can use Ring-MQTT for recordings or snapshots alongside an official Ring Live camera. A one-way Ring-MQTT RTSP feed alone has no microphone return path.

Both providers use the same **Talk** button. Hold it to speak and release it to stop. HA may briefly reconnect
video the first time you speak. Watch the button turn active before speaking.
Releasing it stops native microphone capture. Ring View’s provider mutes its
track between holds. If permission is denied or native playback switches to HLS or MJPEG, Talk becomes unavailable for that session. Automatic keeps the current player and does not request the microphone a second time through the fallback provider. After correcting permissions, reopen Live.

Open the dashboard over HTTPS to use the microphone in a browser or the
Companion app. HA’s built-in camera dialog has a separate Companion microphone
bridge for local HTTP. Use HTTPS to talk from this card.

```yaml
two_way_audio: true
talkback_provider: auto
```

[Playback and troubleshooting](playback-and-troubleshooting.md) · [Doorbell notifications](notifications.md)
