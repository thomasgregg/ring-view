# Compatibility

## Supported Home Assistant versions

Ring View and the bundled notification blueprint require **Home Assistant Core 2026.12.3 or later**. Enable the Two-way audio Labs preview for native Ring talkback.

## Other Home Assistant cameras

Start with `entity: camera.example`. The selected stream uses Home Assistant’s camera player. An image-only camera opens a still. Cameras that provide a browser-playable `video_url`, `recording_url` or `recordingUrl` can supply Last recording. A media browser or an NVR subscription alone does not provide that URL. For a camera offering both, assign the additional source manually.

Native Talk depends on the active WebRTC player and camera capabilities. The Ring View fallback requires official Ring. PiP depends on browser and player support. No compatibility guarantee is implied for a particular model, codec or recorder.

## Recording history

The [Live / Last recording switcher](configuration.md#how-last-recording-is-chosen) can use a camera-specific Reolink file, UniFi Protect event or Frigate clip when there is no direct recording source.

[Recording history](configuration.md#recording-history) opens the Recordings dialog directly from the dashboard or the expanded viewer. It works independently of Last recording and uses the media source exposed by Reolink, UniFi Protect or Frigate, or a Home Assistant media folder you choose. To use different integrations for video and recordings, choose a separate **History camera**. Check that the signed-in user can open the same folder and play the clip in Home Assistant Media. The card accepts same-origin HTTP(S) playback and image URLs. Browser codec support still applies.

| Camera | Automatic matches | Limits |
| --- | --- | --- |
| Reolink | Main, sub and snapshot camera roles and the visitor sensor on an unambiguous device | Multiple lenses may need manual sources. Past snapshots require a supported camera, a matching channel folder and a writable path. |
| UniFi Protect | Doorbell event and available streams on the same device | A direct ring shortcut needs an event ID and a unique camera match in the console folder. Privacy mode or disabled cameras can prevent a match. |
| Frigate | Object image entities on a device with a single camera | Each image represents the last detection of its class. Recording availability depends on Frigate retention. |
| Ring and Ring-MQTT | Existing Live and Last recording sources | The card cannot turn one recording URL into a cloud archive. A separate media folder can hold saved clips. |

## Official Ring and Ring-MQTT sources

Start with the official Ring integration. Select **Live view** for Live and
Talk, enable **Last recording** for subscribed cameras, and use the Ding
event for alerts. Ring View lets you choose each source independently.
You can [add Ring-MQTT for a specific feature](../README.md#when-to-add-ring-mqtt)
without replacing your other sources or creating a second card.

| Ring View feature | Official Ring source | Ring-MQTT source | User-visible behavior |
| --- | --- | --- | --- |
| Last recording | Last recording `camera.*`; [how Core selects a clip](../README.md#247-recording-and-event-playback) | `select.*` Event Select; Ring View can automatically choose the newest category or preserve a manual selection | Same Last recording tab and video controls. Ring View automatically uses Ring-MQTT's compatible delivery variant where needed. |
| Live | Live view `camera.*` | Home Assistant Generic Camera or RTSP-to-WebRTC camera configured from Ring-MQTT's `_live` RTSP path | Same Live tab. Ring-MQTT requires a separately configured camera entity. |
| Two-way audio | Live view camera with native audio (Labs) or Ring View’s player | The one-way RTSP feed carries incoming audio only | Automatic prefers native talkback when supported and otherwise uses Ring View’s player for official Ring Live. [Setup and provider selection](configuration.md#talkback-provider) |
| Picture-in-picture | Live and recordings | Live and recordings | Requires a [compatible browser and video player](#picture-in-picture). Dashboard navigation depends on the player. |
| Dashboard still | Last recording or Live camera image | Ring-MQTT snapshot `camera.*` | Same passive card. A snapshot camera is also the poster for Event Select recordings. |
| Live snapshot | Configured snapshot camera, otherwise Live camera | Snapshot camera plus its same-device Take Snapshot button | A Live still may differ from the video. Ring View waits for a new Ring-MQTT timestamp before saving. |
| Doorbell alert | Ding `event.*` | Ding `binary_sensor.*` | A 12-second bell alert. **Open live view** requires a Live source. |
| Phone notification blueprint | Ding event, Last recording preview/source, and Live view camera | Ding binary sensor, Snapshot preview, Event Select recording source, and Ring View Live camera | Automatic offers **View Live** for a streaming camera and **Watch latest recording** after a verified clip. A new snapshot adds only an image. The preview camera determines the update, regardless of the Ding source. |
| Recording age | Enabled **Last recording** timestamp sensor on the recording camera’s device | Ding and motion timestamps describe activity | Ring View shows a compact age such as **3 min. ago** when it finds the official sensor and no explicit activity source is selected. |
| Last activity | Ding or motion event, sensor or helper | Ding or motion binary-sensor attributes | Set **Last activity** to override automatic recording age. For Ring-MQTT, the freshest supported activity on the device wins. |
| Door access | Home Assistant `lock.*` and optional contact sensor | Same | **Unlock** is the default. **Open** requires latch support. Return from PiP to operate the door. |

For dedicated stills, select the Ring-MQTT Snapshot camera under **Advanced camera settings**.
If official doorbell events go missing, try the Ring-MQTT Ding sensor under
**Advanced camera settings**. You can keep the official Live and recording cameras
in either case. For [phone notifications](notifications.md#setup), choose the
signal and optional preview in the blueprint and set **Camera** to the card’s primary entity.

### Choosing a recording source

Use the official **Last recording** camera for the latest clip, including with
[24/7 recording](../README.md#247-recording-and-event-playback). Choose
Ring-MQTT **Event Select** to browse earlier events by category.

Event Select remembers your choice and offers up to five clips per category.
In automatic mode, configure **Last activity** with a source that
identifies the event category. Ring View selects slot 1 for the latest
reported category (Ding, Motion, Person or on-demand). In manual mode,
Ring View keeps the selected slot.

Ring View tries the direct recording first on every browser,
including iPhone and iPad. If playback fails, it requests the matching
**(Transcoded)** option. This transport change still represents the same event
and does not change the viewer design.

The visual editor keeps provider-independent design settings unchanged and adds
the recording-selection choice only for a recognized Ring-MQTT Event Select.
The runtime uses entity registry identity to adapt the transport behind the
same interface: signed Event Select MP4, snapshot refresh button, activity
attributes, or normal Home Assistant camera playback. Renamed entities remain
supported through registry `device_id`, `unique_id`, and original-name data;
ambiguous companion controls are not guessed.

### Live video and talkback

Automatic talkback checks the HA frontend and the selected camera’s capabilities.
Native audio needs an active WebRTC stream. An official Ring Live camera can
also use Ring View’s own player. Ring-MQTT’s one-way RTSP gateway can supply
Live video but lacks a microphone return path. See [Talkback provider](configuration.md#talkback-provider).

Ring-MQTT also requires its [documented one-time Home Assistant camera setup](https://github.com/tsightler/ring-mqtt/wiki/Video-Streaming#home-assistant-generic-camera-configuration)
for the RTSP path; that setup is outside the card. The included notification
blueprint uses the selected official Last recording camera or Ring-MQTT
Snapshot camera without starting a stream. An entity picture alone is a still image.

The viewer uses Home Assistant's application-level `show-dialog` contract for
dialog placement, browser Back behavior, and independence from responsive card
relayouts. The dialog itself remains part of Ring View and continues to own its
camera and talkback lifecycle.

Like Home Assistant's native camera More info dialog, Ring View places the
active camera identity and view mode in the current URL while the viewer is
open. Home Assistant's `refreshUrl` history convention lets a matching card
reconstruct the dialog if an iOS Companion Web View rebuild occurs during
rotation. Closing the viewer removes those parameters. Camera credentials,
media URLs, and microphone state are never stored there; media and talkback are
negotiated again after restoration. A restored Live session starts muted to
comply with the iOS Companion Web View's user-gesture requirement for audible
playback; the native video control can enable sound afterward.

The implementation currently expects `ha-camera-stream` to expose these properties:

- `stateObj`
- `controls`
- `muted`
- `allowExoPlayer`
- `aspectRatio`
- `fitMode`

These assumptions live only in `src/media/native-camera-adapter.ts`. The adapter checks for the custom element, asks `loadCardHelpers().importMoreInfoControl("camera")` to load it when needed, waits for definition, and reports a compatibility failure instead of leaving a spinner indefinitely. Native talkback additionally uses the frontend’s microphone toggle, microphone state, camera capability and active-stream events. Ring View’s own player prepares its microphone sender at initial negotiation.

### Where controls are available

| View | Picture-in-picture on supported video | Digital zoom | Manual snapshots |
| --- | --- | --- | --- |
| In-card Live | Beside or below Expand with camera controls on | No | With controls and Snapshot on |
| Expanded Live with Home Assistant’s camera player | In the player at lower right | [Zoom and pan](playback-and-troubleshooting.md#zoom-and-pan) | With Snapshot on |
| Expanded Live with fallback or Ring View’s Talk player | Header | No | With Snapshot on |
| Last recording | By Expand in the card with controls on, or in the expanded header | No | When Snapshot is on and the browser can read the frame |
| Still-only camera or editor preview | No | No | No |

PiP needs a compatible video, player and browser. Live snapshots need a usable still source and take the camera image independently of the zoomed viewport. The browser’s own video fullscreen can hide Ring View actions. Exit video fullscreen to see them again.

On local HTTP the native adapter uses the same optional microphone bridge as HA’s camera dialog. Only the Companion app can advertise this capability. The app supplies the session ID after connection, so a hold released while connecting can briefly transmit before the stop reaches the app. Regular browsers on a local network and the Ring View provider still require HTTPS.

### Expanded Live viewer

Ring View can embed the same `ha-camera-player` that HA uses in its camera dialog. This internal element can vary by frontend version. Ring View targets the player from frontend 20261125.5. It owns the picture, native status and zoom gestures. Tap or move over the picture to reveal controls. The overview and reset appear at the upper right when zoomed. Audio appears at the lower left when available. PiP and fullscreen appear at the lower right where supported. HA’s video fullscreen contains just its player. Exit fullscreen to use Ring View’s Talk, door and snapshot actions.

Ring View reads the HA player’s idle state to match its controls. HA supplies the timeout and touch gestures. If Ring View cannot identify the player overlay, the visitor actions stay visible. A held or keyboard-focused control stays reachable. The expanded toolbar shows playback status even when HA hides the controls. Select the status to open HA stream information when supported. Ring View hides the duplicate badge only in the recognized embedded player. HA’s video fullscreen keeps its own badge. Talking and longer messages stay clear of the zoom controls. Browsers can play some cross-origin recordings without allowing frame downloads.

This path requires native HA playback, `fit_mode: contain`, `live_muted: false` and `show_pip_button: true` (the defaults). HA handles browser autoplay restrictions. If the component is missing, its stream is inaccessible, playback must start muted (including restored sessions), or the card uses Ring View’s own WebRTC player, the previous controls remain. Fallback Live and expanded recordings use a separate header PiP control, including on compact screens. Digital zoom is unavailable in both cases. External app playback may omit the HA overlay. Dashboard gestures are unchanged.

### Picture-in-picture

The adapter checks for
`ha-camera-stream.videoElement` and `requestPictureInPicture()` at runtime.
It also opts into the frontend’s MJPEG video
support where available. Older players need a single identifiable video.
Recordings and the expanded viewer use the browser video API.
On iPhone and iPad, Ring View prepares PiP for MJPEG recordings when you
touch the PiP button. It uses the frames already on screen and releases
the temporary video stream when PiP closes or after 10 seconds without entry.
In a supported top-level browser tab, inline Live with native Home Assistant
two-way audio keeps the WebRTC player attached to the Home Assistant app.
The card displays the same media stream and the original video supplies
the floating window. Switching dashboards does not restart this connection.
Other inline WebRTC players use Document Picture-in-Picture when available
and fall back to ordinary video PiP where supported.

Support varies by browser, operating system, Companion app and playback path.
A browser may offer its own PiP control without exposing the API to a card.
Interactive dashboards reserve a dimmed PiP button on capable browsers even before playback. With only an image, no video track or an external app player, the dashboard button stays disabled and the expanded viewer can hide it. A browser policy can also hide the button. PiP needs
no Labs setting. Entering PiP reuses the active session.
If dashboard navigation removes an inline WebRTC player, a supported floating
window can reconnect through Home Assistant's native player.

### Native WebRTC reconnect indicator

During a native WebRTC restart, Ring View keeps HA's poster and hides its
known reconnect overlay inside the card's WebRTC player. A scoped mask
suppresses Chromium's own loading arc during that interval, including on the
dashboard's separate video. The mask leaves the bottom control strip intact.
Browser fullscreen and external players can still show their own indicators.
Changes to the HA overlay or browser controls may require adjusting this rule.

## Why use an internal component?

Home Assistant does not expose a public, standalone camera-player web component. Reusing its internal camera stream provides the same WebRTC/HLS negotiation and the MJPEG fallback needed by Ring recording entities that do not advertise `STREAM`. Reimplementing those protocols in this card would duplicate Home Assistant logic and create different live-session behavior.

The tradeoff is tracked explicitly: Home Assistant may change the internal component at any release. The automated adapter tests, visual-editor compatibility warning, and fallback path reduce the impact to one module.

## Browser scope

The intended browser scope is the set supported by Home Assistant: current Chrome, Edge, Firefox, Safari, and the iOS/Android Companion app webviews. Ring View opens an expanded Home Assistant dialog. Native video fullscreen and picture-in-picture depend on the browser and player.
