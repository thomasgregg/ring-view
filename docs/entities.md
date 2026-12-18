# Camera entities and recording sources

[Ring View](../README.md) · [Entity fields](#entity-fields) · [Recording choices](#last-recording-and-recording-history) · [Examples](#examples) · [Older YAML](#existing-cards-with-an-explicit-pair)

Start with one camera that already works in Home Assistant. Select it under **Camera** in the editor or use its entity ID in YAML.

```yaml
type: custom:ring-view
entity: camera.front_door_live_view
```

Open **Advanced camera settings** to check what Ring View found. If the detected sources show the right camera, leave the other fields empty. Ring View uses existing entities. Find their IDs under **Settings → Devices & services → Entities**.

## How automatic matching works

Ring View uses the selected camera for Live if it advertises streaming or Home Assistant identifies it as Live view. A recording camera can supply a clip, and a still-only camera opens an enlarged picture. If a camera serves two roles, assign the second one explicitly.

| Source | What Ring View can find | What to check |
| --- | --- | --- |
| **Ring** | Live view, Last recording, the recording timestamp and a Ding event. | For saved clips, check your subscription and [enable the Last recording camera](configuration.md#choosing-camera-entities). The timestamp sensor only supplies the age. |
| **Ring-MQTT** | Event Select, a snapshot camera, Ding and motion sensors, and a related Generic Camera stream. | Expose the RTSP stream as a camera in Home Assistant. See [Ring and Ring-MQTT](#ring-and-ring-mqtt) for event selection. |
| **Reolink** | Recording days and clips, a dedicated snapshot camera and a visitor sensor when the channel matches uniquely. | Choose the correct lens or recorder channel. Clear and Fluent are live streams. Either can lead to recordings through Home Assistant Media. |
| **UniFi Protect** | Recorded events, available thumbnails and a matching doorbell event. | A direct link to the latest ring requires a unique camera match on the correct console and a valid event ID. |
| **Frigate** | Completed event clips, recording folders, snapshots and the newest timestamped object image on a single-camera device. | Check the recorder and camera. Choose **Object image** to follow one detection type, such as a person. |
| **Other cameras** | Live video or a still, depending on the camera. A playable recording URL can supply Last recording. | For older clips, choose a supported **History camera** or [point to a media folder](#custom-media-folder). |

Ring View keeps the selected channel. For Ring and Ring-MQTT it can match a Home Assistant device or the same 12-digit hexadecimal hardware ID across integrations. It ignores case, colons and hyphens in that ID. For Reolink, Protect and Frigate it checks enabled entities on the same device and integration, then uses camera or recorder identifiers to locate media. Similar names, shared areas and a recorder's MAC address are insufficient to identify a channel.

When several channels could match, check **Recording history** for a camera chooser or set the source explicitly. Detection runs again as Home Assistant supplies registry and state updates. A temporarily unavailable camera can retain its previous role.

<a id="all-eight-entity-fields"></a>

## Entity fields

Of the **11 entity fields**, only **Camera** is required for a new card. Open **Advanced camera settings** for the eight optional sources and **Door access** for the lock and contact. The editor shows fields that apply to your setup.

| Editor field | YAML key | What to select |
| --- | --- | --- |
| Camera | `entity` | A `camera.*` or a recognized Ring-MQTT Event Select (`select.*`). This identifies the card for [phone notifications](notifications.md#entity-inputs). |
| Live stream | `live_entity` | A streaming `camera.*`. Set this manually if Home Assistant omits the stream flag. Ring View’s optional Talk fallback uses the official Ring Live view camera. |
| Recording entity | `recording_entity` | A `camera.*` with a playable recording or a Ring-MQTT Event Select. This takes priority for **Last recording**. |
| History camera | `history_camera` | A Reolink, UniFi Protect or Frigate `camera.*` for the archive. Leave it empty to follow the Live camera. |
| Dashboard stream | `dashboard_stream` | An alternate streaming `camera.*` for dashboard playback. In YAML, `fluent` selects a uniquely matched Reolink substream. |
| Device snapshot | `snapshot_entity` | A `camera.*` for still previews, Event Select posters and manual snapshots in Live. Without a dedicated source, Live can supply the still. |
| Object image | `event_image_entity` | An `image.*` from any integration. Choose **Card behavior → Preview image → Last detected object** to show it while idle. |
| Last activity | `last_activity_entity` | Choose a `sensor.*`, `event.*`, `input_datetime.*` or `binary_sensor.*` for the age. YAML also accepts other entity IDs with a [readable timestamp](configuration.md#last-activity-timestamp). |
| Doorbell | `doorbell_entity` | A doorbell `event.*` or press `binary_sensor.*` for the 12-second card alert. A motion sensor here would treat motion as a press. |
| Door access → Door lock | `door_entity` | A manually selected `lock.*` for **Unlock** or **Open door**. Ring View never selects a lock automatically. |
| Door access → Door contact | `door_contact_entity` | An optional `binary_sensor.*` reporting the physical door position. An open contact blocks the action. An unknown contact warns you and may still allow the action. |

**Dashboard stream** changes only the inline live video. Fullscreen, recordings and manual snapshots keep their original sources. Ring View keeps the main stream when Talk or door access is configured, or when the alternate stream is unavailable.

An object image can be older than Live. It does not replace a manual camera snapshot.

## Last recording and Recording history

**Last recording** (clock) plays one clip. **Recording history** (stacked play icon) opens the browser. These controls can use different sources.

1. For **Last recording**, a direct recording camera or Event Select takes priority, even while offline. Without one, a card with Live can look up the latest clip on the History camera or, by default, the Live camera.
2. For **Recording history**, the card browses what your account can access in Home Assistant **Media**. A custom `history_source` is a media path, separate from the 11 entity fields. Set it in YAML to browse a specific folder.

| Goal | Setting |
| --- | --- |
| Use available recordings automatically | Leave `recording_entity` and `history_source` unset. |
| Browse clips from another camera | Set `history_camera`. It can also supply the latest clip if there is no direct recording source. |
| Keep Last recording and hide the browser | Turn off **Features → Recording history** or set `history_source: false`. Automatic latest-clip lookup can still run. |
| Keep the browser and disable Last recording | Set `recording_entity: false` on a card with `entity`. |
| Disable both | Set both `recording_entity: false` and `history_source: false`. |
| Browse a specific folder | Set `history_source` to a `media-source://…` path. This stops automatic latest-clip lookup. A direct recording source still works. |

If the clock is missing, check the assigned recording entity or try playing an archive clip in Home Assistant Media. A folder may allow browsing even when the card cannot identify a unique latest clip. If a clip has no thumbnail, the list shows a play icon. [Latest clip selection by integration](configuration.md#how-last-recording-is-chosen) · [Recording playback and resolution](configuration.md#recording-history)

### Automatic, pinned or disabled

When you set a primary `entity`, the same three choices apply to `live_entity`, `recording_entity`, `snapshot_entity`, `last_activity_entity` and `doorbell_entity`.

| Choice | Example |
| --- | --- |
| Automatic | Omit `recording_entity` to let Ring View find a source. |
| Pinned | Set `recording_entity: camera.garden_clip` to keep that assignment. |
| Disabled | Set `recording_entity: false` using an unquoted YAML boolean. |

- Clearing one of those five fields in the editor disables it. Keep at least one usable Live, recording or snapshot source. Disabling all three media fields is invalid.
- `snapshot_entity: false` also disables manual snapshots. `last_activity_entity: false` hides the age and disables activity-based event selection. **Newest image** can still compare capture times independently. `doorbell_entity: false` leaves phone automations unchanged.
- Clearing **History camera**, **Dashboard stream** or **Object image** removes the override. To disable automatic Frigate object images, use `event_image_entity: false` in YAML. Neither `history_camera` nor `dashboard_stream` accepts `false`.
- **Reset to automatic** removes all eight source overrides and the Event Select choice. It preserves `history_source`. With a custom path, remove that key in YAML to restore the history controls. Reset stays hidden while any of the five sources above is offline. A doorbell event waiting for its first press does not block reset.

Changing **Camera** in the editor also clears the history setting, name, preview selection, Talk setting, lock and contact. Switching to an unverified channel can prompt for confirmation and clear door access. Check the actual channel before reassigning [door access](door-access.md).

<a id="related-home-assistant-entities"></a>

## Ring and Ring-MQTT

When filling missing roles, Ring View prefers official Ring Live view over a matching Generic Camera stream and official Last recording over Event Select. An explicitly assigned Event Select uses its own device's activity source unless you choose another one.

| Related entity | How Ring View uses it |
| --- | --- |
| Ring Last recording timestamp | One enabled matching sensor on the recording camera’s device supplies the age. Renaming it is fine. |
| Ring-MQTT Ding and Motion | For Event Select, detection prefers a unique motion sensor with timestamps, then Ding. A selected MQTT binary sensor can use the newest supported event time on the same device. |
| Ring-MQTT Take Snapshot | For a recognized MQTT snapshot camera, download and save require one available matching button. The card presses it and waits up to 15 seconds for a fresh timestamp. |
| Ring-MQTT Snapshot Mode | Configure capture on a Ding or interval in the integration. The card leaves this selector alone. |

**Newest event** uses the category from **Last activity** to select slot 1. A timestamp alone can display age without identifying the category. Choose **Selected event** (`recording_selection: selected`) to keep manual control of Event Select. Without an activity source the card uses the selected event.

Ring View recognizes MQTT Event Select by a unique ID ending in `_event_select`, the original name `Event Select`, a `recordingUrl` attribute or an `eventId` on a Ring device. For a custom recording camera, use a playable `video_url`, `recordingUrl` or `recording_url`. A poster alone cannot play a clip.

## Examples

Replace the example IDs with entities from your installation.

### Live only

Keep the live camera and its still preview without looking up recordings.

```yaml
type: custom:ring-view
entity: camera.front_door_live_view
recording_entity: false
history_source: false
```

### Separate stream and recording

Use a direct recording camera when you know which entity supplies the video.

```yaml
type: custom:ring-view
entity: camera.garden_live
recording_entity: camera.garden_clip
```

### Reolink with Frigate recordings

Use Clear in fullscreen and Fluent on the dashboard. Browse Frigate clips for the same entrance and use its person image as the idle preview. Leave out `history_camera` to browse the Reolink camera instead.

```yaml
type: custom:ring-view
entity: camera.gate_clear
dashboard_controls: true
dashboard_stream: fluent
history_camera: camera.gate_frigate
event_image_entity: image.gate_person
preview_source: event
show_snapshot_button: true
```

### Custom media folder

This example assumes Home Assistant Media contains a local folder named Gate. Use the media source ID. Filesystem paths and web URLs are invalid here.

```yaml
type: custom:ring-view
entity: camera.gate
history_source: media-source://media_source/local/Gate
```

### Ring Live with Ring-MQTT clips and snapshots

```yaml
type: custom:ring-view
entity: camera.front_door_live_view
recording_entity: select.front_door_event_select
snapshot_entity: camera.front_door_snapshot
last_activity_entity: binary_sensor.front_door_motion
doorbell_entity: event.front_door_ding
show_snapshot_button: true
```

### Existing cards with an explicit pair

```yaml
type: custom:ring-view
live_entity: camera.front_door_live_view
recording_entity: camera.front_door_last_recording
```

Without `entity`, both IDs are required. This form keeps the exact pair, including mixed providers, older notification links and the browser’s saved view. Ring View still looks for a recording timestamp when no activity source is supplied.

Editing unrelated settings preserves the pair. Choosing a primary camera, resetting sources or clearing an individual source can switch to automatic detection. After switching, check [notification inputs](notifications.md#entity-inputs) and door placement. See [Migration from older cards](configuration.md#migration-from-older-cards) for the five older behavior keys.
