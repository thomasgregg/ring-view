# Doorbell alerts and phone notifications

[← Ring View](../README.md)

## Alerts inside the card

Open **Advanced camera settings → Doorbell** to check the detected signal or choose a doorbell event or binary sensor. Ring Ding and Ring-MQTT Ding both work. For a device with the `doorbell` event class, Ring View also accepts `press`, `single_press` and `ding`.

A fresh `ring` event, a supported doorbell press, an off-to-on transition or a newer Ding timestamp starts a 12-second alert. Each new press restarts the timer. Reopening the viewer keeps the remaining time.

On the interactive dashboard, an amber bell appears in a free slot by the camera controls. In the expanded viewer it stays in the header, clear of zoom. Hiding the camera name never moves the bell or the recording age. The bell swings once unless reduced motion is enabled.

With Live configured, while watching a recording or waiting to start the interactive card, tap **Open live view**. This clears the action immediately. The bell remains until the timer expires. If Live is already running, it continues uninterrupted. A passive card shows **Someone is at the door** and opens Live when tapped during the alert.

## Phone notifications, even when the dashboard is closed

A dashboard card cannot reliably notify your phone while the dashboard is
closed. The included
[Ring View doorbell notification blueprint](../blueprints/automation/ring_view/doorbell_notification.yaml)
runs in Home Assistant instead.

[![Import the Ring View doorbell notification blueprint.](https://my.home-assistant.io/badges/blueprint_import.svg)](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https://github.com/thomasgregg/ring-view/blob/v0.17.0-beta.9/blueprints/automation/ring_view/doorbell_notification.yaml)

### Setup

If you already imported the 0.17.0-beta.8 blueprint, you can keep it for beta 9. Reimport older versions to pick up the fix for repeated alerts on battery and other attribute changes.

1. Import the blueprint and create an automation from it. When updating an existing blueprint, choose **Overwrite**. Check any existing
   automations for missing required inputs, and check the optional playback sources against the card.
2. Under **Ring View sources**, choose the **Doorbell signal** and
   **Notification preview camera** for the same door. You can mix providers.
   Use the official Ding event or Ring-MQTT Ding binary sensor for the signal.
   Choose the preview based on the action you want.

   | Preview camera | What the notification adds when a new preview arrives |
   | --- | --- |
   | Official **Last recording** | A recording preview and, with a matching recording source, **Watch latest recording**. You can also enable the [optional timestamp check](#optional-recording-age-check). |
   | Ring-MQTT **Snapshot** | A new image. Only **View Live** is offered, and only if configured. |

3. For a Ring-MQTT preview, set the camera's **Snapshot Mode** to an option that includes
   **Ding**. Choose **Interval + Ding** if you also want periodic dashboard
   images.
4. Under **Notification delivery**, select the **Phone or tablet** registered with the Home Assistant Companion app.
5. Set **Ring View dashboard path** to the actual view containing your Ring View card,
   such as `/lovelace/entrance`. Replace the example/test path; the blueprint
   does not create or configure a dashboard for you.
6. Match the Live and recording entities in **Advanced camera settings**. Leave any missing source empty. A live-only card gets **View Live**. A recording-only card can get **Watch latest recording** after a verified clip. If Live is absent, the notification body opens the configured dashboard. Choose a camera with a current preview for the image.
7. If iOS shows an attachment-error thumbnail, set **External image address**
   to the full HTTPS address used to reach Home Assistant remotely, for example
   `https://example.ui.nabu.casa`. Ring View then saves the fresh frame under
   `/config/www` and gives iOS an absolute `/local/...` image URL. Leave this
   field empty when authenticated camera-proxy thumbnails already work.
8. Choose **Notification language** (**English**, **Français** or **Deutsch**) and optionally
   enter a **Doorbell name** to identify the entrance in the title. Existing
   automations default to English when these new inputs are not set.
9. Save, then test with a real doorbell press. Confirm phone notification
   permission is enabled.

### Entity inputs

These five inputs belong to the automation. They are separate from the [eight card fields](entities.md#all-eight-entity-fields). The **Phone or tablet** input is a Companion app device, chosen separately.

| Blueprint input | Required | What to choose |
| --- | --- | --- |
| `doorbell_event` · Doorbell signal | Yes | A doorbell `event.*` or a `binary_sensor.*` for presses. Despite its original name, the input also accepts the Ring-MQTT Ding binary sensor. |
| `recording_camera` · Notification preview camera | Yes | A `camera.*` that supplies the thumbnail. The existing key also accepts a Ring-MQTT Snapshot or another camera with a current picture. Event Select cannot supply an image here. |
| `recording_timestamp` · Last recording timestamp | No | The corresponding official Ring `sensor.*` with timestamp device class. Adds a freshness check to the recording ID check. Leave blank for snapshot previews. |
| `viewer_live_camera` · Ring View Live camera | For Live links | The exact `camera.*` shown under **Live stream** on the saved card. |
| `viewer_recording_source` · Ring View recording source | For recording links | The exact recording `camera.*` or Ring-MQTT `select.*` shown under **Recording entity** on the saved card. A verified recording preview is also required for the Watch action. |

**Match both playback IDs.** Ring View compares the complete pair, including missing sources. If your card has both, fill in both even when you only plan to open Live. Leave an ID blank when that role is absent from the card. A still-only card can receive a dashboard link. The notification cannot choose a lock or operate it.

For example, a mixed card might show `camera.front_door_live_view` and `select.front_door_event_select` in **Advanced camera settings**. Copy those two IDs to the viewer inputs. Choose `camera.front_door_snapshot` for the preview and `binary_sensor.front_door_ding` for the signal. This gives you a Live link and a refreshed image. The snapshot does not verify a recording, so this combination has no Watch action.

### What happens

- A supported doorbell press sends an immediate **Someone is at the
  door** notification. Repeated Ring-MQTT presses are detected even while its
  Ding sensor remains `on` if its Ding timestamp advances. A binary sensor
  without a Ding timestamp must return to `off` between presses. Battery and
  other attribute changes alone cannot repeat the alert.
- With Live configured, the alert and **View Live** open the fullscreen player. Without Live, tapping the alert opens your dashboard.
- The automation waits up to **two minutes** for a new recording, a newer Ring-MQTT Ding snapshot or an updated camera image. An unavailable preview camera leaves the immediate alert in place.
- A verified recording enables **Watch latest recording** if the recording source is configured. A snapshot only updates the image. Generic cameras may update their state without changing the image, so prefer a timestamped snapshot or a recording ID when freshness matters.
- German notifications use **Jemand ist an der Tür**, **Live ansehen**, and
  **Letzte Aufnahme ansehen**, with **Aufnahme verfügbar** for recordings and
  **Neues Bild verfügbar** for other images. An optional doorbell name is
  appended to the title in either language.
- By default the preview uses Home Assistant's authenticated camera proxy. If
  **External image address** is configured, the blueprint instead writes one
  current JPEG per selected camera to `/config/www` and sends its absolute
  HTTPS `/local/...` URL. This works around iOS notification-extension setups
  that can open the expanded camera view but cannot resolve an authenticated or
  relative compact thumbnail. If saving the public snapshot fails with a
  handled Home Assistant service error, the update continues using the
  authenticated camera proxy. This fallback may retain the original iOS
  thumbnail limitation, but the text and Live/recording actions remain useful.
- If the camera does not publish a new image within two minutes, the immediate
  notification remains unchanged.
- Another ring restarts that automation's wait. Both stages use a tag derived
  from the doorbell entity, so separate doorbells do not overwrite each other's
  notifications. Automations for the same doorbell still share its tag.
  After upgrading, dismiss any old alert using the previous shared tag once.

On iOS and macOS, the Companion app automatically appends its configured Snooze
actions to notifications. To show only the Ring View actions, open **Settings →
Companion app → Notifications → Snooze Actions** in the app and turn off the
durations you do not want. This is a device-wide Companion app preference, not
a setting that Ring View can disable for only this notification.

The blueprint requires Home Assistant Core **2026.12.2 or later**, a doorbell signal, a preview camera and a working Companion app notification device. The playback sources are optional.

Ring-MQTT snapshot timing depends on the camera and its **Snapshot Mode**. For
the most useful doorbell preview, choose a mode that includes Ding snapshots.
Low-power cameras may not always produce a snapshot while recording; in that
case the immediate alert still arrives and the blueprint safely leaves it
without a stale preview.

### Public-snapshot privacy

The optional external-image method deliberately stores the latest notification
preview in `/config/www`. Home Assistant serves that file without
authentication. Its camera-derived filename is stable and the next successful
doorbell notification overwrites it; it is not automatically deleted. Use this
option only when you accept that anyone who learns the full URL can view the
latest saved frame. Clearing **External image address** returns the blueprint to
the authenticated camera-proxy method, but does not remove an existing file
from `/config/www`.

With [24/7 recording](../README.md#247-recording-and-event-playback), Core
versions with the ready recording fix can skip a recent Live View event that
has no ready clip. Core 2026.12.2 can miss a recording in this case. The newest ready
clip may still predate the doorbell press. The blueprint sends the initial
alert immediately and waits up to two minutes for a different recording ID.
A clip that arrived before the automation started can also qualify when both the camera and its timestamp already showed a fresh recording at the first check. The [optional timestamp check](#optional-recording-age-check)
also filters out older clips. Ring-MQTT snapshot previews use their own
freshness check.

### Optional recording-age check

For an official Ring recording preview, enable and select the same device's
**Last recording** timestamp sensor in **Ring View sources → Last recording timestamp (optional)**.
A changed recording ID must then also have a valid recording timestamp between
five seconds before the doorbell press and five seconds after the current time.
The five seconds are a comparison tolerance, not a delay. The immediate alert
and Live action are sent first; the check runs within the existing preview
wait. If the selected sensor is unavailable, no recording preview is attached
until it becomes valid within that wait. Leave the field empty to retain the
recording-ID check alone; Ring-MQTT snapshot previews retain their existing
checks. The timestamp does not prove that the camera serves the corresponding
clip, so the recording-ID check remains in place.

### Changing sources

After changing a camera source in the card, check the corresponding entity IDs in your automation. **Watch latest recording** opens the latest clip available when you tap. A newer event can replace the original clip. A preview image alone never verifies a playable recording.

## Build on the same doorbell signal

You can use the doorbell signal in additional Home Assistant automations to:

- Turn on an entrance light after dark.
- Announce a visitor on a speaker.
- Choose different notification behavior depending on who is home.

These are extension ideas; the shipped blueprint does not control lights,
speakers, or presence logic. Keep those actions explicit in your own
automations. Neither the blueprint nor a notification grants microphone
permission or starts transmitting audio.

[Card configuration](configuration.md) · [Talkback help](playback-and-troubleshooting.md)
