# Doorbell alerts and phone notifications

[← Ring View](../README.md)

## Alerts inside the card

In the visual editor, open **Advanced camera settings** and select either your official
Ring Ding event entity, for example `event.front_door_ding`, or a Ring-MQTT Ding
binary sensor such as `binary_sensor.front_door_ding`.

A fresh `ring` event, an off-to-on Ding transition or a newer Ding timestamp starts a 12-second alert. Each new press restarts the timer. Reopening the viewer keeps the remaining time.

On the interactive dashboard, an amber bell appears in a free slot by the camera controls. In the expanded viewer it stays in the header, clear of zoom. Hiding the camera name never moves the bell or the recording age. The bell swings once unless reduced motion is enabled.

While watching a recording or waiting to start the interactive card, tap **Open live view**. This clears the action immediately. The bell remains until the timer expires. If Live is already running, it continues uninterrupted. A passive card shows **Someone is at the door** and opens Live when tapped during the alert.

## Phone notifications, even when the dashboard is closed

A dashboard card cannot reliably notify your phone while the dashboard is
closed. The included
[Ring View doorbell notification blueprint](../blueprints/automation/ring_view/doorbell_notification.yaml)
runs in Home Assistant instead.

[![Import the Ring View doorbell notification blueprint.](https://my.home-assistant.io/badges/blueprint_import.svg)](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https://github.com/thomasgregg/ring-view/blob/v0.17.0-beta.1/blueprints/automation/ring_view/doorbell_notification.yaml)

### Setup

1. Import the blueprint and create an automation from it. If it is already
   installed, import it again and choose **Overwrite**. Check any existing
   automations for missing required inputs, especially the two playback sources.
2. Under **Ring View sources**, choose the **Doorbell signal** and
   **Notification preview camera** for the same door. You can mix providers.
   Use the official Ding event or Ring-MQTT Ding binary sensor for the signal.
   Choose the preview based on the action you want.

   | Preview camera | What the notification adds when a new preview arrives |
   | --- | --- |
   | Official **Last recording** | A recording preview and **Watch latest recording**. You can also enable the [optional timestamp check](#optional-recording-age-check). |
   | Ring-MQTT **Snapshot** | A new image. **View Live** remains the only Ring View action. |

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

### What happens

- An official Ring or Ring-MQTT Ding sends an immediate **Someone is at the
  door** notification. Repeated Ring-MQTT presses are detected even while its
  Ding sensor remains `on`.
- Tapping the immediate alert or choosing **View Live** opens Ring View directly
  in fullscreen Live mode.
  The viewer retains its normal controls, including **Talk** when the
  official Ring Live view camera and two-way audio are configured.
- The automation waits up to **two minutes** for a new official recording ID or
  a newer Ring-MQTT Ding snapshot timestamp.
- When a new recording is detected, the same notification says **Recording
  ready** and offers **View Live** and **Watch latest recording**. A fresh snapshot or
  generic camera update instead says **New image available** and offers only
  **View Live**: an image alone does not confirm a recording is ready.
- Tapping the notification always opens Live, before and after its image update.
  **Watch latest recording** opens recording mode separately when offered. The preview
  does not start an extra Ring live session.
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
  notification remains unchanged; an older image is never attached as if it
  were current.
- Another ring restarts that automation's wait. Both stages use a tag derived
  from the doorbell entity, so separate doorbells do not overwrite each other's
  notifications. Automations for the same doorbell still share its tag.
  After upgrading, dismiss any old alert using the previous shared tag once.

On iOS and macOS, the Companion app automatically appends its configured Snooze
actions to notifications. To show only the Ring View actions, open **Settings →
Companion app → Notifications → Snooze Actions** in the app and turn off the
durations you do not want. This is a device-wide Companion app preference, not
a setting that Ring View can disable for only this notification.

The blueprint requires Home Assistant Core **2026.12.2 or later**, a supported Ding
entity, a camera preview entity, the Ring View Live and recording sources, and a
working Companion app notification device.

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
If the ID stays the same, the alert keeps **View Live** without adding a
preview. The [optional timestamp check](#optional-recording-age-check)
also filters out older clips. Ring-MQTT snapshot previews use their own
freshness check.

## Build on the same doorbell signal

You can use the doorbell signal in additional Home Assistant automations to:

- Turn on an entrance light after dark.
- Announce a visitor on a speaker.
- Choose different notification behavior depending on who is home.

These are extension ideas; the shipped blueprint does not control lights,
speakers, or presence logic. Keep those actions explicit in your own
automations. Neither the blueprint nor a notification grants microphone
permission or starts transmitting audio.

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

[Card configuration](configuration.md) · [Talkback help](playback-and-troubleshooting.md)

### Changing sources

After changing a camera source in the card, check the corresponding entity IDs in your automation. **Watch latest recording** opens the latest clip available when you tap. A newer event can replace the original clip. A preview image alone never verifies a playable recording.
