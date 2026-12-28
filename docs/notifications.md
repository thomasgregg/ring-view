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

[![Import the Ring View doorbell notification blueprint.](https://my.home-assistant.io/badges/blueprint_import.svg)](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https://github.com/thomasgregg/ring-view/blob/v0.19.0/blueprints/automation/ring_view/doorbell_notification.yaml)

### Setup

Ring View **0.19.0** and its bundled blueprint require Home Assistant Core **2026.12.3 or later**. Install the card first and refresh the Companion app. The blueprint runs independently of the card. [Upgrading an existing automation](#upgrading-an-existing-automation)

1. Import the blueprint and create an automation. For **Camera**, select the same entity as **Camera** in the card editor. No card ID or new card YAML is required.
2. Select the **Doorbell signal** for that entrance. For example, choose an official Ring Ding event or a Ring-MQTT Ding binary sensor.
3. Choose an optional **Notification preview**. Use **Last recording** for a recording link or a timestamped snapshot camera for an image. With Ring-MQTT choose a Snapshot Mode that includes Ding. Leave the field empty to receive only the first notification.
4. Choose the **Phone or tablet** running the Companion app. Enter the **Dashboard view** path containing your card, such as `/lovelace/entrance`. Use a relative path. Other query parameters and the page fragment are retained. The blueprint removes copied Ring View parameters.
5. Choose **English**, **Deutsch** or **Français** for messages and buttons. This choice is independent of the card’s language. Optionally add an entrance name to the title. Save and test with a doorbell press.

### Entity inputs

| Input | Required | What it does |
| --- | --- | --- |
| `camera` · Camera | Yes | Finds the card on the chosen view. Use its primary `camera.*` or Ring-MQTT Event Select. On a card with an explicit pair and no primary, choose its Live camera. Either assigned source can identify that older card. |
| `doorbell_event` · Doorbell signal | Yes | A doorbell-class event or a binary sensor for presses. |
| `preview_camera` · Notification preview | No | Camera that publishes a new clip or a timestamped image. This can be a different integration for the same door. |
| `recording_timestamp` · Last recording timestamp | No | Official Ring timestamp sensor belonging to the preview camera. See the [age check](#optional-recording-age-check). |

Select the phone as a Companion app device. The blueprint has its own inputs. Changing the card’s [History camera or Dashboard stream](entities.md#entity-fields) leaves the notification target unchanged.

### Advanced settings

**Playback actions** (`playback_actions`) controls which buttons the phone offers. The automation cannot inspect a dashboard’s saved card settings. **Automatic** uses the camera’s advertised stream support and evidence of a fresh recording from the preview camera. If you have disabled a source in the card or use a custom stream, choose the corresponding override.

| Setting | Initial tap and Live button | Watch latest recording |
| --- | --- | --- |
| Automatic | Live when the camera advertises streaming, otherwise dashboard | After a verified clip |
| Live and recordings | Live | After a verified clip |
| Live only | Live | Never |
| Recordings only | Dashboard | After a verified clip |
| Dashboard only | Dashboard | Never |

For example, choose the official Live camera, the Ring-MQTT Ding sensor and the official Last recording preview. The initial alert opens Live. Once the recording arrives, **Watch latest recording** opens the saved card’s recording view. Choose a Ring-MQTT Snapshot preview instead if you only need an image. With an Event Select card, the configured event selection still applies.

**External image address** is optional. Leave it empty to use authenticated camera images. Read the [privacy implications](#public-snapshot-privacy) before enabling the iPhone thumbnail workaround.

### What happens

- Every valid press sends an immediate alert. A newer Ding timestamp can trigger a second alert while the sensor stays on. Battery changes alone do not count. A retained press already handled before a reconnect is ignored.
- The automation waits up to two minutes for an optional preview, including while its camera recovers from an outage. A verified clip adds the recording action when enabled. A fresh snapshot updates the image. Without reliable evidence the initial alert remains unchanged.
- The two messages use the same notification tag for each doorbell entity. A new press restarts the wait. Automations for the same doorbell share the tag.
- Tapping a video action targets one saved card, including when that dashboard is already open. If multiple cards match, the dashboard stays visible. If a second match appears late, the viewer closes. Choose a separate view per entrance when the same camera appears more than once.
- A still-only card or a missing playback role cannot open the requested video. Links never start the microphone, operate a lock or include a lock ID. The saved card supplies any visitor controls.
- A recording action opens the configured recording view at tap time. A newer event can have arrived in the meantime. It is not a permanent link to a particular clip.

### Upgrading an existing automation

**Spook warning about `max_exceeded`** — Import the blueprint from the button above and choose **Override blueprint** for the same path. An older copy can point back to its original release. If your automation already uses one **Camera** input, keep your selections. A new press still restarts the preview wait.

**Upgrading from two viewer inputs** — The new blueprint replaces the two viewer inputs with one **Camera**. Updating the card alone does not update an imported blueprint. Save the original automation inputs before replacing the blueprint. After import, edit each automation and save the new selections. Recreate it from the saved inputs if Home Assistant cannot display the old form. Keep only one active automation per phone and entrance.

| Previous input | New selection |
| --- | --- |
| `viewer_live_camera`, `viewer_recording_source` | Choose **Camera** from the saved card. For an explicit pair use the previous Live camera. Set **Playback actions** if you need to restrict the buttons. |
| `recording_camera` | **Notification preview** |
| Signal, phone, view path, language, doorbell name | Keep the current values. |
| Timestamp sensor and external image address | Keep the current values under **Advanced settings**. |

Existing two-source links still work with the same exact pair. The new blueprint does not require either old viewer field.

### Optional recording-age check

Ring View compares recording IDs and playback links. A new ID paired with the previous link waits for the replacement. Renewing a link alone does not count as a new clip. Sources with no ID need a new capture timestamp and link. A camera returning from an outage needs time evidence because there may be no previous clip to compare.

For an official Ring preview, enable its **Last recording** timestamp sensor and choose it in **Advanced settings**. A recording must then fall between five seconds before the press and five seconds after the current time. This tolerance adds no delay. An unavailable sensor prevents a recording update until it recovers within the wait. A clip already present at the first check needs a timestamp at or after the press and a matching recent camera update.

Generic still cameras need a reliable [capture timestamp](configuration.md#freshest-snapshot-preview). A rename, changed access token or Home Assistant update time does not establish a new image. A Ring-MQTT snapshot marked as motion does not qualify as a Ding.

### Public-snapshot privacy

For iOS attachment errors, the optional **External image address** accepts your Home Assistant HTTPS base address. It saves the latest notification preview under `/config/www`. Anyone with its stable `/local/` URL can see the saved frame without authentication. A later successful capture overwrites it. Clearing the setting leaves the file in place. A handled snapshot service failure keeps the authenticated proxy URL for that alert.

### Changing sources

If you change the card’s primary camera, update **Camera** in the automation. Changing only its assigned playback sources no longer requires copying their IDs. Recheck the preview, doorbell signal and action choices after a device replacement.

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
