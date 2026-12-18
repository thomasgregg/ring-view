# Camera entities and older YAML

[Ring View](../README.md) · [All settings and defaults](configuration.md#configuration-reference) · [Phone notifications](notifications.md#setup)

Start with one camera that already works in Home Assistant. Ring View reads existing entities. It does not create a second set of cameras or sensors. Replace the example IDs with the IDs from **Settings → Devices & services → Entities**.

```yaml
type: custom:ring-view
entity: camera.front_door_live_view
```

Open **Advanced camera settings** to see which sources Ring View found. Check the actual channel before connecting a lock. A single stream, a single recording or a still image can each be used on their own.

## All eight entity fields

| Card field | Where to choose it | What to select and why |
| --- | --- | --- |
| `entity` | **Camera** | The primary `camera.*` for a new card. A recognized Ring-MQTT Event Select (`select.*`) can also be the primary recording source. |
| `live_entity` | **Live stream** | A `camera.*` that Home Assistant can stream. Use the official Ring Live view camera for Ring View’s optional Talk fallback. A Generic Camera can expose a Ring-MQTT RTSP stream. |
| `recording_entity` | **Recording entity** | An official Ring Last recording `camera.*`, a camera exposing a playable recording URL, or a Ring-MQTT Event Select. Without a direct recording, supported live cameras can use [the latest clip in history](configuration.md#how-last-recording-is-chosen). |
| `snapshot_entity` | **Device snapshot** | A `camera.*` for still previews, Event Select posters and manual snapshots in Live. A Ring-MQTT Snapshot camera is a common choice. |
| `last_activity_entity` | **Last activity** | The editor offers `sensor.*`, `event.*`, `input_datetime.*` and `binary_sensor.*`. Use a timestamp for age, or a source with event category and time for automatic Event Select playback. YAML accepts other valid entity IDs if their data can be read as a timestamp. |
| `doorbell_entity` | **Doorbell** | A doorbell `event.*` or `binary_sensor.*` for the 12-second in-card alert. A motion sensor here would treat motion as a press. Phone alerts are configured separately. |
| `door_entity` | **Door access → Door lock** | A manually chosen `lock.*` for Unlock or, where supported, Open door. Ring View never selects a lock automatically. |
| `door_contact_entity` | **Door access → Door contact** | Optional manual `binary_sensor.*` for the physical door. An open contact blocks the action. An unknown contact shows a warning and can still permit the action if the lock is usable. |

All eight fields are current. **The compatibility feature is the ability to omit `entity` and keep an explicit pair.** The five fields under **Advanced camera settings** still have a purpose on new cards, especially for mixed integrations and multi-channel recorders.

### Automatic, pinned or disabled

With `entity` set, the five advanced fields have three meanings.

| Example | Result |
| --- | --- |
| Omit `recording_entity` | Use the detected recording source if one exists. |
| `recording_entity: camera.front_door_last_recording` | Keep this exact assignment. |
| `recording_entity: false` | Disable recordings, even if a matching camera is detected. Use a YAML boolean without quotes. |

Clearing a source in the editor disables it. **Reset to automatic** removes all five overrides and the Event Select choice. The reset is hidden while a configured source is offline. An event waiting for its first press is allowed. To restore just one automatic choice in YAML, remove that key.

- Keep at least one usable Live, recording or snapshot source. If only a camera picture is available, the card can open an enlarged still. Disabling all three media fields is invalid.
- `snapshot_entity: false` disables the manual snapshot menu too. To use the Live camera for manual snapshots, leave the override out when there is no detected snapshot camera, or assign the Live camera explicitly.
- `last_activity_entity: false` hides the age and disables activity-based Event Select selection. The **Newest image** preview can still use the official recording timestamp independently.
- `doorbell_entity: false` disables the card alert. It has no effect on a separately installed notification automation.

## How automatic matching works

1. **Start with the selected channel.** A camera advertising stream support or identified as Live view supplies Live. A non-streaming Ring recording camera, a recording URL or a `last_video_id` can identify a recording. Other cameras supply a still. For a camera offering both stream and recording, explicitly assign the second role. If Home Assistant omits the stream flag, assign **Live stream** manually.
2. **Look for related Ring sources.** Ring View checks the Home Assistant device ID or a matching 12-digit hexadecimal hardware identifier. It checks MAC, Ring and MQTT registry entries and supported unique ID prefixes, ignoring case, colons and hyphens. Similar names and shared areas do not establish a match. It keeps the selected source in its own role. To fill missing roles, it prefers official Ring Live over a matching Generic Camera stream, and official Ring Last recording over Event Select. It can add a matching MQTT snapshot and an official Ding event or MQTT Ding sensor.
3. **Avoid guessing between channels.** Competing Ring recordings or multiple Live candidates from the same supported provider can stop automatic pairing. Set the intended IDs explicitly. Discovery runs again when registry data or relevant states arrive. A temporarily unavailable camera can keep its previously known role. An offline Ring camera with no evidence of either role is treated as a still until it can be identified.
4. **Apply your overrides.** An explicitly selected Event Select looks for its own activity source unless you supplied one. The editor asks for confirmation on unverified channel changes. Choosing a different primary camera clears the old name, source overrides, recording selection, preview choice, lock and contact. Review the door settings after any camera change.

For a custom recording, the card recognizes `video_url`, `recordingUrl` and `recording_url`. The browser must be able to play the media. A poster image alone does not create a playable clip. For Event Select, the card checks the MQTT provider and looks for a unique ID ending in `_event_select`, the original name `Event Select`, a `recordingUrl` attribute or an `eventId` on a Ring device. An arbitrary `select.*` cannot be used to control another device.

## Related Home Assistant entities

| Entity | How the card uses it |
| --- | --- |
| Official Ring **Last recording** camera | Supplies the video. Enable the camera in Home Assistant if it is disabled. A subscription that includes saved clips is required. |
| Official Ring **Last recording** timestamp sensor | Supplies the age. Ring View looks for one enabled matching Ring sensor on the recording camera’s device. It uses registry metadata, so renaming it is fine. The sensor is separate from the camera. |
| Ring-MQTT **Ding** and **Motion** binary sensors | A selected MQTT binary sensor can use the newest supported Ding or motion time from available MQTT binary sensors on the same device. For Event Select, discovery prefers a single motion source with motion timestamps, then the matching Ding sensor. Event Select also uses category information to choose slot 1. |
| Ring-MQTT **Take Snapshot** button | For a recognized Ring-MQTT snapshot camera, both download and save need a single matching, available button on that device. The card presses it and waits up to 15 seconds for a fresh capture timestamp. Ring View finds the button automatically. |
| Ring-MQTT **Snapshot Mode** selector | Configure this in the integration if you want snapshots on a Ding or interval. Ring View does not set the mode. It is separate from **Event Select**. |

A regular date/time sensor can display age without identifying the latest Ding, Motion, Person or On-demand clip. Choose **Selected event** if you want manual history browsing. [Recording behavior](configuration.md#choosing-camera-entities) · [Choosing a preview](configuration.md#freshest-snapshot-preview)

## Examples

### Live only

Use this for a Ring camera without saved clips. On a stream with no detected recording, the override is optional.

```yaml
type: custom:ring-view
entity: camera.front_door_live_view
recording_entity: false
```

### Separate stream and recording

Use this for two specific channels or a recorder that needs manual pairing. The second entity must expose a recording.

```yaml
type: custom:ring-view
entity: camera.garden_live
recording_entity: camera.garden_clip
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

Both IDs are required in this form. It preserves the exact pairing, including mixed providers, old notification links and the browser’s saved view for that pair. The card will still look for a matching recording timestamp when no activity source is supplied. Ordinary editor changes preserve the pair. Choosing a primary camera, resetting sources or clearing an individual source can switch to the new format.

To adopt automatic discovery, start with the first example on this page and check the resolved sources. Keep explicit overrides for any pairing that matters. Recheck the [notification inputs](notifications.md#entity-inputs) and door placement before saving. For the five older behavior keys and the reasons for retaining them, see [Migration from older cards](configuration.md#migration-from-older-cards).
