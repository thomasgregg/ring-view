# Playback, talkback, and troubleshooting

[← Ring View](../README.md)

## Preview and playback

The default card shows one still from Home Assistant’s camera
proxy. It sizes the image request to the card and screen pixel density,
refreshes every ten seconds while visible, and reacts to meaningful layout
changes. It starts no Live session.

Choose **Card behavior → Opening view** to select Last recording, Live or Last used view. Choose **Tap action → Play in card** to play on demand or **Start video automatically** to start a recording or Live when visible. [Compare dashboard settings](configuration.md#dashboard-card-behavior)

In fullscreen, recordings start automatically unless **Playback & audio → Fullscreen → Autoplay recordings** is off. Tap the image to start a waiting recording. This also
works on an on-demand interactive card. Live starts when you open the viewer
in Live or select Live. The highlighted mode shows which view you selected,
even if the recording has paused or ended.

Recording sound is configured separately for the two places that can play it:
**Playback & audio → Fullscreen · Mute recordings** and, for an interactive card,
**Playback & audio → Card · Mute recordings**. Ring View applies the
selected value exactly. If muted is off and the browser refuses automatic
playback with sound, the loaded recording stays ready and its native Play
control supplies the required tap; Ring View does not silently mute it. Changing
sound in the native controls affects the current playback only. The equivalent
Live settings remain separate because Live and recordings can have different
uses and browser behavior.

For an official Ring recording camera, Ring View uses the current ephemeral
`video_url` when available, with Home Assistant's camera renderer as the
alternative if it is missing or fails. A Ring-MQTT Event Select source instead
uses its direct `recordingUrl`. Ring View refreshes an absent, nearly expired,
or once-failed URL by re-selecting the current event and waiting for an explicit
entity update; it never passes a select entity to the camera renderer. Normal
Live uses Home Assistant's camera renderer and its WebRTC/HLS/MJPEG selection.
If a new Ring or Ring-MQTT event ID arrives with the previous clip’s URL,
the viewer waits up to 70 seconds for the replacement. Retry keeps the old
clip hidden. Renewing a URL for the same event preserves playback position.
On supported Ring cameras, **Features → Audio connection** selects native audio or Ring View’s WebRTC player.

Home Assistant's application-level dialog manager owns the viewer and its
history entry, independently of responsive dashboard card rearrangements.
Closing, switching modes, or going Back tears down the inactive media.
Hidden tabs suspend native playback unless that video is in picture-in-picture.
Active talkback stops when the tab is hidden.

## Reading the status badge

Both dashboard toolbar positions and the expanded viewer show the same status below the camera name. The recording age appears there when available. Other activity sources are labeled **Activity**. The green dot and **Live** stay visible while the stream is ready. Hiding the dashboard name leaves the status visible. With [native expanded Live](compatibility.md#expanded-live-viewer), select the status to open Home Assistant’s stream details. HA’s own video fullscreen has its own badge.

The default dashboard **Overlay** keeps the age at the top left. Startup, retry and error messages appear in the center. The green **Live** confirmation is brief. While talking, check the Talk button on the card. The expanded viewer also shows **Talking**.

The expanded viewer centers the mode switch when both sources are available. Native playback keeps PiP with HA’s controls. Other video players put PiP in the header when supported. Escape closes an open menu first.

If Talk says **Talk requires HTTPS**, open the dashboard through the secure Home Assistant Cloud URL or a trusted HTTPS address. A local HTTP page can show video while the browser blocks microphone capture. Allow microphone access for the secure origin when prompted.

If a restored Live camera is unavailable during startup, the viewer shows **Reconnecting…** for up to 30 seconds. When the camera and connection return, the visible viewer tries once with audio muted. Persistent failures retain Retry and the recording option. A genuine outage during normal operation can still show an immediate error.

If playback stops, a single red-dot badge and **Retry** appear in the video area. The dashboard, expanded viewer and Recordings player share this control. **Disconnected** refers to Live, **Recording unavailable** to a failed clip and **Unavailable** to an offline camera. Retry in Recordings opens the same clip again. Back returns to the list.

**Loading…** appears while Last recording starts. The Recordings dialog uses Home Assistant’s spinner while a list or clip loads. **Connecting…** means Live is starting.
**Reconnecting…** indicates an automatic retry or a detected interruption
of the active native video. The green **Live** badge appears when the player
reports readiness. The badge does not measure camera latency. A red
**Disconnected** indicator can appear when the Ring View WebRTC connection
drops or Live fails. A missing player component has its own explanation.

Ring View keeps explicit Resume, Retry and error messages. On first Talk,
Home Assistant can [restart the WebRTC session](https://github.com/home-assistant/frontend/blob/20261125.5/src/components/ha-web-rtc-player.ts#L174-L202) to add the microphone. Subsequent holds can reuse the audio sender while the same session stays open. During that handover, expanded Live briefly suppresses the native Play overlay. If autoplay fails, Play becomes available again. Ring View
keeps the available last frame and shows **Reconnecting…** while the video is
interrupted. The badge returns to Live when video is ready. Permission alone
does not change the badge. A center spinner can still come from browser
fullscreen, a different player or an unsupported frontend layout.

## Zoom and pan

Open **Live** in the expanded Ring View viewer. Move the pointer or tap the video to reveal the controls. Try zooming in on a detail such as a parcel. Zoom enlarges the picture locally and sends no movement command to the camera.

| Action | How |
| --- | --- |
| Zoom around a detail | Pinch with two fingers or hold Ctrl or ⌘ while scrolling over the video. Scrolling alone leaves zoom unchanged. |
| Inspect a point quickly | Double-click at normal size for 2×. Double-click while zoomed to reset. |
| Pan | Drag the magnified picture. The overview in the upper right shows the visible area. |
| Return to the full frame | Use the reset control in the upper right. It appears once you zoom in. |

These gestures and the [5× limit](https://github.com/home-assistant/frontend/blob/20261125.5/src/components/camera/zoom-pan.ts) come from [Home Assistant’s player](https://github.com/home-assistant/frontend/blob/20261125.5/src/components/camera/ha-camera-player.ts#L918-L1066) in frontend 20261125.5. Other frontend versions and external app players can differ.

**If zoom is missing**, check the following in order.

1. Open a saved card and expand Live. The editor, still images, playback inside the card and Last recording have no digital zoom.
2. Check the [three player settings](configuration.md#zoom-and-pan). **Fill**, hiding the PiP button or starting expanded Live muted selects a different player. Browser support for entering PiP is a separate check.
3. After recovery or rotation, close the viewer and reopen Live normally. A restored session can start muted. Unmuting a running stream does not replace its player.
4. Check which player is active. The native camera player must be available in the frontend. The fallback stream and Ring View’s own Talk player lack this overlay. Talk is optional. There is no separate zoom setting.

## Picture-in-picture

A recording age can appear on a still before playback starts. With on-demand
startup, tap the picture to load the recording. The card checks for PiP again
when video data becomes available, even if the first metadata lacked a width.

Start the video, then choose PiP beside or below **Expand** on the dashboard. In expanded Live, look beside fullscreen, or in the header for fallback Live. In expanded Last recording, use the header even on compact screens. The interactive card replaces the video and controls with
**Return to viewer**. If the expanded viewer was open, it minimizes.
Select **Return to viewer** to restore the video where you started.
The browser sends the same event for
closing PiP and returning to the tab. Ring View restores the expanded viewer
on the same visible dashboard unless another dialog is open.
When you start PiP from the expanded viewer, you can switch dashboards within
the same Home Assistant page. Closing PiP on another dashboard ends playback
and leaves that dashboard in place.
In the expanded viewer, Ring View keeps the same video, sound setting and
recording position. A doorbell event never opens a system window automatically.

**Switching dashboards from inline Live.** With native Home Assistant
two-way audio in a supported browser tab, the same WebRTC player keeps
running while you change dashboards. Switch back and select **Return to
viewer** to watch on the card again. Closing the floating window on another
dashboard ends the session.

Other inline WebRTC players can use Document Picture-in-Picture. If Home
Assistant removes the card, the floating window reconnects to the camera.
It closes if playback does not resume within 30 seconds.

- **Dimmed icon** — On an interactive dashboard, tap the preview to start playback and wait for video. An image-only player keeps the dashboard button dimmed. In fullscreen, the button can disappear if the player has no compatible video.
- **No icon** — Check **Appearance → Picture-in-picture button**, then check [player support](compatibility.md#picture-in-picture).
  If your Companion app uses a separate player, try the same dashboard in a browser.
- **Last recording on iPhone or iPad** — Start the recording and tap PiP. If the
  card asks for another tap, tap PiP again. Without a timeline, Home Assistant
  may be showing an MJPEG stream. Its floating window has video only.
- **Request rejected** — Check the site’s picture-in-picture permission and
  try again directly from the card. Ordinary playback stays available.
- **Window closed** — Reloading the page, changing modes or replacing a stream
  can end playback. For inline recordings, expand the viewer first if you
  plan to switch dashboards. Switching browser tabs
  keeps the current player mounted. Closing PiP offscreen allows playback
  to suspend again. Restore the card to resume normal viewing.
- **No visitor buttons** — Return to Ring View to talk or operate the door.
  Entering PiP cancels a held door action and releases the microphone.

## Listen and Hold to talk

To check native audio on an official Ring camera, turn on **Settings → System → Labs → Two-way audio** in Home Assistant. Open the **Live view** camera’s built-in more-info dialog and look for **Start talking**. Close that dialog, select **Home Assistant** under the Ring View card’s **Features → Audio connection**, and open Live over HTTPS. A successful hold now confirms the native path. With **Automatic**, the same button can also use Ring View’s own player. [Open Labs](https://my.home-assistant.io/redirect/labs/) · [Card setup and provider choices](configuration.md#talkback-provider)

Live starts without requesting the microphone. Hold **Talk** and start speaking when
the button lights up and the slash disappears from the microphone. On the dashboard,
the button indicates transmission. The expanded viewer also shows **Talking**.

On the first hold in a Live session, Home Assistant can briefly show **Reconnecting**
while it starts a WebRTC session with a microphone. Later holds normally reuse that
connection. If it reconnects on every hold, check whether Live is restarting between
holds. The **Ring View** provider prepares two-way audio when Live starts.
If the permission dialog interrupted the hold, release and press again
after granting access. HLS or MJPEG can still show video but cannot carry
speech back. Check the status message and the Talk tooltip for details.
[Provider selection and microphone requirements](configuration.md#talkback-provider)

### “Microphone access requires HTTPS”

Open Ring View over HTTPS and check the app or browser microphone permission.
On home Wi-Fi, the Companion app may switch to a local HTTP address. The
[built-in camera dialog](https://www.home-assistant.io/integrations/ring/#two-way-audio)
can use an app microphone bridge on supported versions. Ring View still
requires a secure connection. Use an HTTPS internal address or Home Assistant
Cloud to talk from the card.

## iPhone rotation and Resume

A dashboard relayout should leave the viewer open. Some iOS Companion setups
instead rebuild the Web View when orientation changes; the brief Home
Assistant logo is a useful sign of that reload.

Ring View puts the active camera pair and mode in the current URL, following
Home Assistant's camera-dialog restoration convention. A matching card can
reopen the viewer after the reload. Credentials, media URLs, and microphone
state are not stored there.

A restored Live viewer makes **one automatic, muted connection attempt** once
the page is visible and Home Assistant is connected. Use the video control to
enable sound afterward. If automatic recovery fails, a centered **Resume live
view** button provides a manual attempt; Ring View does not retry forever.

If video is connected but iOS blocks playback, Play/Resume starts the existing
stream instead of opening another camera session. **Low Power Mode can require
this manual tap**. Turning it off resolved that case in our iPhone testing,
but browser autoplay policy can still require interaction in other conditions.

## Connection failures

Look for feedback in the center of the card or near the top of the expanded video. A working video can stay Live while Talk requires HTTPS. In native Live, that reminder fades with the controls. A service failure takes priority over routine confirmation. Temporary messages clear on their own.

If WebRTC cannot establish a media connection, the card can retry Live once. During the retry it shows **Reconnecting** and clears the previous attempt’s error. When playback resumes, **Live** describes the new stream. If failures recur, note which camera was open, the time and whether it happened on opening Live or starting Talk.

Persistent camera failures keep Retry and alternative playback actions in the center. A doorbell alert takes priority. In Live, the camera menu identifies the image source and offers **Download snapshot** and **Save to Home Assistant**. See [manual snapshots](configuration.md#saving-a-manual-snapshot).

| What you see | What to check |
| --- | --- |
| Play/Resume over an otherwise connected stream | Check the browser’s autoplay policy. On iPhone, check Low Power Mode. Tap once to start playback. For recordings, enable the matching **Mute recordings** setting if automatic start matters more than initial sound. |
| Reconnecting, followed by Retry/error | Check Home Assistant connectivity and Ring Live availability. Core 2026.12.3 includes the Ring WebRTC cleanup fix. If you installed the temporary patch, [remove it after updating Core](backend-patch.md). |
| Live plays but the Talk button is missing | Check **Features → Talk** and **Advanced camera settings → Live stream**. With Automatic, an unsupported one-way feed has no Talk button. For official Ring, select its **Live view** camera. |
| Talk is visible but disabled | Wait for Live to connect and check the button’s status. Native audio needs active WebRTC, HTTPS in this card, and microphone permission. Reopen Live after changing settings. |
| Snapshot button is missing | Enable **Features → Snapshot**. For Last recording, wait for the clip to load. If the browser cannot read the video, playback can still work without the button. Passive cards open the viewer. |
| Snapshot button is disabled | Confirm that the configured device snapshot camera or Live camera is available and that Home Assistant is connected. |
| Snapshot cannot be saved | Start with `/media/ring-view`. For Home Assistant Container, mount `/media`. Custom folders may need `allowlist_external_dirs`. The editor can validate the path format, but only Home Assistant can test server write access. |
| Snapshot works with Ring-MQTT but not the official Live camera | Keep the Ring-MQTT camera configured as `snapshot_entity`. Ring View prefers it automatically. The official fallback can save only the still image exposed by that entity, not pixels from the active WebRTC player, so it may be unavailable or show the latest recording. |
| Missing or indistinguishable camera entries | Show disabled entities on the Ring device. Before enabling it, the camera disabled by default is Last recording; the camera enabled by default is Live view. Copy the exact IDs and do not rely on their suffixes. See [Choosing camera entities](configuration.md#choosing-camera-entities). |
| Last recording remains on an old clip | Open the official **Last recording** camera in Home Assistant. For [24/7 recording](../README.md#247-recording-and-event-playback), check whether your Core version includes the ready-event fix. If the ID changes but playback fails, Ring may have omitted the playback link. Check the event in the Ring app. |
| A snapshot appears older than the recording | Choose **Newest image** and check the [capture times and fallback](configuration.md#freshest-snapshot-preview). Renewing a playback link does not change the age of a clip with the same ID. |
| Ring-MQTT recording says it is unavailable | In automatic mode, confirm that Last activity reports a supported category and wait while Ring prepares that category's slot 1. In manual mode, open Event Select and choose the intended event. **Recording Not Found** means Ring-MQTT has no clip for that slot. **Transcoding in Progress** can take 10–15 seconds; keep the viewer open while Ring View waits. Ring View tries the direct recording first and automatically requests the matching **(Transcoded)** option if direct playback fails. |
| Old card behavior after updating | Confirm the installed Marketplace or HACS version and refresh the frontend. In the iOS Companion app, **Clear Web View Cache** may be necessary. |
| No new phone preview | Check the blueprint’s **Notification preview**. Within two minutes it needs a new recording ID (and a valid timestamp if configured) or a newer Ding snapshot. [Check preview settings](notifications.md#setup). |

A live attempt times out after **20 seconds**. Normal opens can retry once;
a failed automatic recovery offers Resume, and a failed manual attempt offers
Retry. Waiting for Resume or blocked playback does not run this timer.

If Home Assistant's signaling connection is lost, the two-way player waits
for Resume instead of replaying an old offer against a negotiated peer.
Temporary WebRTC disconnections allow browser recovery, but Ring outages,
network loss, device session limits, browser suspension, and competing Ring
clients can still interrupt Live.

If the native camera component cannot be loaded, Live offers Home Assistant's
standard camera dialog as a compatibility fallback.

## Reporting an issue

Include Ring View and Home Assistant versions, browser/Companion app and OS,
whether two-way audio is enabled and the exact steps to reproduce the issue.
For rotation, say whether the HA logo appeared, whether video moved before
rotation, what appeared afterward, whether Play/Resume worked, and roughly how
long recovery took. Note Low Power Mode and whether your connection uses HTTPS.

Do not post camera tokens, signed media URLs, Ring credentials, or raw debug
logs that may contain them. Automated browser coverage does not replace a
physical-device test; see [testing scope](testing.md).

[Configuration](configuration.md) · [Compatibility details](compatibility.md) · [Security and privacy](privacy-and-accessibility.md)
