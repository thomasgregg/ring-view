# Changelog

See the [release archive](https://github.com/thomasgregg/ring-view/releases) for published versions.

## [0.19.0] - 2026-12-28

### Talk in the Companion app

- **Talk over local HTTP** now works in supported Home Assistant Companion apps with native two-way audio and WebRTC. Leave **Audio connection** on **Automatic** or **Home Assistant**. Regular browsers and the Ring View audio provider still need HTTPS.
- On phones, a single **Talk** button fits between the native player controls when space allows. Paired door controls keep their extra space.
- **Microphone timing** — If you release Talk while connecting, the app may transmit briefly before it returns the session ID. Ring View requests a stop as soon as it receives that ID.

### Doorbell notifications

- Removed an unused setting that triggered a Spook repair warning. A new press still restarts the preview wait.
- To clear the warning, [import the updated blueprint](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https://github.com/thomasgregg/ring-view/blob/v0.19.0/blueprints/automation/ring_view/doorbell_notification.yaml) and choose **Override blueprint**. Updating the card alone leaves the installed blueprint unchanged.

Requires Home Assistant Core 2026.12.3 or later.

## [0.19.0-beta.1] - 2026-12-22

### Talk in the Companion app

- On local HTTP, **Talk** can now use the same microphone connection as Home Assistant’s camera More info dialog. Your Companion app must support it and the Live camera needs native two-way audio and WebRTC. Keep **Audio connection** on **Automatic** or **Home Assistant**. No new settings.
- Over HTTPS, Talk continues to use the player microphone. Regular browsers on a local HTTP address and the Ring View audio provider still need HTTPS.
- On phone-sized expanded views, a single labeled Talk button now sits between the native player controls when space permits. Compact screens and paired door controls keep their extra clearance.

**Beta testing** — Try a short press, a longer hold and switching away from Live on a test camera. Check the phone’s microphone indicator after release. If you release during connection, the app only supplies a session ID once connected. Ring View requests a stop as soon as it receives that ID, so a brief transmission after release is possible. Please test away from private conversations.

Requires Home Assistant Core 2026.12.3 or later. No blueprint update required.

## [0.18.3] - 2026-12-20

**Requires Home Assistant Core 2026.12.3 or later** for both the card and the bundled notification blueprint. Update Core first. Existing automations do not need a blueprint re-import.

### Live view recovery

- After you close **Stream connection** in the expanded viewer, reloading Home Assistant now restores **Live** instead of returning to the dashboard. This works with both **Close** and the browser’s **Back** button.
- Video resumes muted. Your existing card settings and automations stay the same.

## [0.18.2] - 2026-12-19

### Camera timestamps follow Home Assistant

- The dashboard, expanded viewer and editor previews now use Home Assistant’s short time format for both activity and recording ages.
- Abbreviations and punctuation follow your language and region, including **2 min. ago** in US English and **2 min ago** in British English.
- Screen readers still announce the full time, and hovering over the timestamp shows the exact date and time.

## [0.18.1] - 2026-12-19

### Consistent playback errors

- Live video, Last recording and Recording history now use the same status pill and **Retry** button on the dashboard and in the expanded viewer.
- Retrying a recording keeps the selected clip. **Back** returns to the history list.
- Short dashboard cards keep door controls clear of **Retry**. Toolbar layouts show the error only once.

## [0.18.0] - 2026-12-18

### What’s new since 0.17.0

Open **Recording history** from the dashboard or expanded viewer. Choose a day, play a clip, then select **Back** to return to the same spot in the list. Start times and durations stay visible as you scroll when the source provides them.

![Recording history and playback in Ring View](https://raw.githubusercontent.com/thomasgregg/ring-view/v0.18.0/docs/images/recordings.jpg)

- **Find earlier recordings.** Browse Reolink recordings, UniFi Protect events, Frigate clips and folders available in Home Assistant Media. The clock still opens **Last recording**. Ring and Ring-MQTT users can choose a media folder for additional clips.
- **Combine camera sources.** Use one camera for Live and another for recordings. For example, watch a Reolink stream and browse Frigate clips of the same entrance.
- **Save a frame.** Pause a recording to download a JPEG or save it to Home Assistant when the browser allows it. Snapshot now recovers if the first frame is blank.
- **Watch on a phone.** The player keeps the full picture visible when you rotate the screen. Narrow toolbars group extra actions under **⋮ More actions**.
- **Smoother previews.** The dashboard keeps the current picture visible while the next one loads.

### Upgrading

Ring View requires **Home Assistant Core 2026.12.2 or later**. Existing 0.17.0 cards and notification automations need no migration. Recording history depends on what your integration exposes in Home Assistant Media. Refresh open dashboards after updating.

[Recording history](https://github.com/thomasgregg/ring-view#recordings) · [Camera sources](https://github.com/thomasgregg/ring-view#use-one-camera-for-live-and-another-for-recordings) · [Snapshot settings](https://github.com/thomasgregg/ring-view#save-a-snapshot)

## [0.18.0-beta.21] - 2026-12-18

### Snapshot recovery during recording playback

The Snapshot button can now appear when the browser takes a moment to draw the first video frame. Switching clips or closing the viewer cancels the pending check. Recordings that block frame export still play without a download button.

No configuration changes are required.

## [0.18.0-beta.20] - 2026-12-18

### Full recording playback on narrow screens

Recordings now keeps the entire video visible below the dialog header on phones and narrow windows. The player fits the clip to the available space when you rotate the screen or resize the window.

The [updated guide](https://github.com/thomasgregg/ring-view/blob/v0.18.0-beta.20/README.md#recordings) shows where to find Recording history, how to browse clips and how it differs from Last recording.

No configuration changes are required.

## [0.18.0-beta.19] - 2026-12-18

### Smoother dashboard camera previews

Ring View shows Home Assistant’s small spinner while the first image loads. When the same camera refreshes, the previous image stays visible until the next one is ready. This prevents a black flash when you return to the dashboard or Home Assistant refreshes a camera URL.

Switching cameras or accounts clears the old picture immediately. If a preview fails or takes over 10 seconds, the card shows the camera placeholder. You can still start Live when the stream is available.

No configuration changes are required.

## [0.18.0-beta.18] - 2026-12-18

### Recording times for more cameras

**Start time** and **Duration** now work with completed Frigate events, recognized UniFi Protect and Shelly event titles, and other media sources that supply timing information. Dates and event descriptions appear below the time and remain searchable.

Frigate shows the event duration. Playback can include extra footage before or after the event. When timing is unclear, the recording keeps its original title.

## [0.18.0-beta.17] - 2026-12-18

### Show more in Recordings

The native Home Assistant **Show more** button is centered below the recordings, with room for the full keyboard focus outline. Selecting it moves focus to the first newly displayed recording so you can continue where you left off.

## [0.18.0-beta.16] - 2026-12-18

### Fixed headers in Recordings

**Start time** and **Duration** stay visible as you scroll through recordings or select **Show more**. The headings use Home Assistant’s table typography, and dividers separate the clips.

Select a recording and return with **Back** to pick up where you left off. This update keeps the existing thumbnail behavior.

## [0.18.0-beta.15] - 2026-12-18

### Recording times and thumbnails

**Start time** and **Duration** now label the columns when every clip in the list has timing information. The headings are available in English, German and French.

Recording rows use Home Assistant’s default icon spacing until a preview loads. If only some thumbnails are available, the times stay aligned and the remaining clips keep their play icons.

This update does not fix missing thumbnails in Home Assistant’s own Reolink Media browser.

## [0.18.0-beta.14] - 2026-12-18

### A simpler recording player

Select a clip to play it in the **Recordings** dialog. The header shows the recording time, Back and Close. The player provides its own video controls. When snapshots are enabled and available, open **⋮** for the supported actions.

The list now requests thumbnails through Home Assistant and keeps the play icon when a preview is unavailable. Lists showing only times and durations hide Search. Named recordings and folders remain searchable.

If playback fails, the dialog says “Unable to play this recording.” **Retry** requests the same clip and resolution. This update does not fix Reolink stream errors in Home Assistant.

## [0.18.0-beta.13] - 2026-12-18

### Recordings in the camera viewer

Select a video in **Recordings** to play it in the expanded camera viewer. Switch to **Live** and tap the clock to return to the same clip. **Back** restores your folder, search, resolution and scroll position. **Close** returns to the dashboard.

The **⋮** menu separates **All cameras** from the resolution choices. The current quality uses your theme’s primary color. Home Assistant’s standard spinner is centered while the list loads.

**Retry** keeps the selected recording and resolution. Picture-in-picture and snapshot actions appear when supported by the player and browser.

## [0.18.0-beta.12] - 2026-12-18

### Recordings

Open **Recording history** to see a compact list in a Home Assistant dialog. The window stays the same size while folders load, when you search and when you switch cameras. Selecting a video opens a larger player.

Reolink dates and clips appear newest first, with **Today**, **Yesterday**, local times and clip lengths. Open **⋮** to change resolution or browse **All cameras**. Frigate event images keep their thumbnails.

Back restores the previous list, search and scroll position. Your existing card settings still apply.

## [0.18.0-beta.11] - 2026-12-18

### Camera headers

Recording age appears as plain text in every layout. The green dot still marks Live. Camera names and timestamps start 12 px from the edge of both dashboard toolbars. The expanded viewer uses Home Assistant’s close button when available and matches its dialog spacing.

### Centered controls

The Live / Last recording switcher stays centered on narrow viewers and short overlays. When the actions would crowd the switcher, open **⋮ More actions**. The editor preview uses the same layout rules.

### Picture-in-picture

During Live and recording playback with native desktop Chrome video controls, use the player’s Picture-in-picture menu. Ring View removes the duplicate entry from **⋮ More actions**. While waiting for video, the disabled row reads **Picture-in-picture** and keeps the explanation in its tooltip and accessible description.

## [0.18.0-beta.10] - 2026-12-18

### Recording age for archive clips

Last recording now shows when a Reolink clip or a timestamped Frigate event started. A neutral dot marks the recording age in the toolbar. Hover over the age for the full date and time. An explicit Last activity source still takes priority.

### Snapshot actions in one menu

Choose **Download snapshot** or **Save snapshot to Home Assistant** directly from **⋮ More actions**. The dedicated camera button still opens the snapshot preview when it fits on the toolbar.

### Picture-in-picture

During recording playback with native desktop Chrome controls, use the video player’s Picture-in-picture option. Ring View omits the duplicate entry from **⋮ More actions**. Live controls and players without native controls keep the card action.

## [0.18.0-beta.9] - 2026-12-17

### Centered dashboard controls

The Live / Last recording switcher stays in the middle of both the top and bottom toolbars, even with a long camera name or an incoming doorbell alert. Expand stays visible. On narrow cards, open **⋮ More actions** for Recording history, Snapshot options and Picture-in-picture. Snapshot returns to the toolbar first as space becomes available. The editor preview follows the same layout.

### Snapshot menu placement

The menu lines up with the right edge of the button you pressed, including when Snapshot moves to a second row in the overlay. It opens upward from the bottom toolbar and shifts or scrolls when space is tight. No configuration changes are required.

## [0.18.0-beta.8] - 2026-12-17

### Last recording works with history hidden

Turning off **Features → Recording history** hides the history button while keeping the **Live / Last recording** switcher when a clip is available. You can still choose a different **History camera** for the latest clip. The stacked play icon replaces the filmstrip on the dashboard, in the expanded viewer and in the editor preview.

### Snapshot menu placement

The menu opens below the overlay controls, even when Snapshot moves to a second row. On short cards it opens beside the controls and scrolls inside the card as needed. The button order stays the same.

### Upgrading

If you previously used `history_source: false` to prevent all archive lookups, also set `recording_entity: false` on your live-only card. An explicitly configured recording entity still takes priority over automatic discovery.

## [0.18.0-beta.7] - 2026-12-17

### Dashboard controls

The Live / Last recording switcher stays centered on standard dashboard overlays. Very short cards without History keep one row to leave room for Talk and door access. On narrow cards, History and Expand stay at the top right, with Snapshot and Picture-in-Picture underneath as needed. Long camera names end in an ellipsis. Hover over the name to read it in full.

The clock selects **Last recording**. The filmstrip opens **Recording history**.

### Recording history

Small folders open in a more compact dialog on desktop. Playback gets a larger view. Back moves up one level at a time, then returns to the dashboard or expanded viewer where you started. × closes the viewer.

On a matched Reolink camera, history opens the recording dates directly. You can still change resolution or browse all cameras.

### Playback and recovery

**Recording unavailable** keeps its red dot. **Retry** is a separate button with a refresh icon. The player stays hidden while an archived HLS stream starts, keeping its error banner clear of the camera name and its playback controls out of the loading screen.

If the latest Reolink clip fails to start, Ring View retries once. It switches quality only when the other stream has the same camera channel and exact start and end times. Otherwise it retries the original clip. A camera that rejects both requests can still report the recording as unavailable.

## [0.18.0-beta.6] - 2026-12-17

### Borderless camera controls

Removed the faint white outlines around Ring View’s overlay buttons so they match the **Live / Last recording** switcher, especially on dark video. The editor preview uses the same styling.

The translucent backgrounds, button sizes, hover feedback, keyboard focus rings and high-contrast controls are unchanged. No configuration changes are needed.

## [0.18.0-beta.5] - 2026-12-17

### Last recording from your camera’s history

Switch from **Live** to **Last recording** on the dashboard or in the expanded viewer. Ring View can now find a recent Reolink recording, UniFi Protect event or Frigate clip through Home Assistant Media. The switcher appears once the card finds a video for the selected camera. The clock still opens the full history.

### Combine sources in one card

Keep Reolink for Live, choose Frigate under **Advanced camera settings → History camera** and use an MQTT doorbell sensor. A dedicated recording camera or Ring-MQTT Event Select still takes priority for **Last recording**. You can also choose a separate object image and a dashboard stream from another device. With Talk or door access enabled, the dashboard keeps the main stream.

### What to check in this beta

- The card and editor check available clips while visible. Video playback starts only when requested. A new clip won’t interrupt one you’re watching.
- Empty or ambiguous archives and custom folders stay accessible through the clock. Playback depends on your Home Assistant permissions and browser codec support.
- No dashboard migration or additional backend is required. See the [mixed camera examples](https://github.com/thomasgregg/ring-view/blob/v0.18.0-beta.5/docs/configuration.md#combining-camera-sources).

## [0.18.0-beta.4] - 2026-12-17

### Open history directly from the dashboard

Tap the clock on a still image, the overlay or either toolbar to open **Recording history** in the expanded viewer. There is no need to start Live first. The editor shows the same shortcut without opening your media.

### Choose where recordings come from

Under **Advanced camera settings → History camera**, select the camera that provides recordings. For example, use a Reolink Clear stream for Live and a Frigate camera for clips and object images. Leave the field empty to follow the selected camera. This setting leaves Talk, door access and Last recording unchanged.

### Get to the right camera faster

- **Frigate** opens Clips, Recordings and Snapshots for the selected camera when its recorder and camera IDs are available. Friendly labels replace server addresses.
- **Reolink and UniFi Protect** skip the camera chooser when Home Assistant provides a unique matching folder.
- **All cameras** returns to the integration’s folders. Ambiguous devices still open the chooser. Explicit `history_source` folders keep their original starting point.

No configuration change is required. Existing `history_source: false` settings still hide the shortcut. Playback depends on the media exposed by Home Assistant. This beta was tested with simulated cameras.

## [0.18.0-beta.3] - 2026-12-17

### Browse recordings without leaving the camera

Open the expanded viewer and choose **Recording history**. Pick a camera or folder, filter the current list and open a clip or event image. Back takes you to the same list. Return to the camera to resume viewing. Ring View releases the live player while you browse.

### What changes for your camera

- **Reolink** can match a visitor sensor and a dedicated snapshot camera. Select a lighter dashboard stream under Advanced camera settings. On supported recordings, save a past snapshot from the current playback position.
- **UniFi Protect** can match doorbell events, show event thumbnails and link the latest ring when Home Assistant identifies the matching camera on the console.
- **Frigate** can show the latest detected object as the preview. Open history for individual object images, event clips and recording folders exposed by your integration.
- **Ring, Ring-MQTT and other cameras** keep their existing playback options. Point `history_source` at a Home Assistant media folder to browse saved clips. Last recording alone gives access to one clip.

### Shared controls and simpler setup

Select one camera and review the detected features in the editor. Talk uses Home Assistant's reported audio capabilities on compatible cameras. Locks always require explicit setup. The preview and player share Talk and door controls, ringing logic and timestamps. Native Home Assistant components handle relative time, stream status and history navigation where available.

### Testing this beta

Try the same camera in Home Assistant Media first. Folder contents, permissions, two-way audio and playback formats depend on your integration, device and browser. The browser tests use simulated cameras. Feedback from real recorders is welcome.

Existing YAML remains supported. Set `history_source: false` to hide history.

## [0.18.0-beta.2] - 2026-12-17

### Matching controls in the editor and player

The editor preview now uses the same Snapshot and Picture-in-Picture controls as the player. Icons, sizes, hover effects and tooltips stay in sync across the overlay, both toolbar positions and the expanded view.

The preview stays safe to explore. Hover over either icon to see its tooltip. Clicking it in the editor leaves the camera and player untouched.

### Testing recording snapshots

Enable **Features → Snapshot** and pause **Last recording** in the saved card. When your browser can read the frame, use the camera button to download a JPEG or save it to Home Assistant media as an administrator. The editor uses a still image, so it only shows the snapshot icon in Live.

You can upgrade from beta.1 without changing your configuration.

## [0.18.0-beta.1] - 2026-12-17

### Snapshots from Last recording

Pause a recording on the frame you want. If the browser can read it, the camera button opens the familiar snapshot menu on the dashboard and in the expanded viewer.

- **Download snapshot** saves a full-resolution JPEG to your device.
- **Save to Home Assistant** uploads that frame to local media. This requires an administrator account, Media Source and a folder under `/media` such as the default `/media/ring-view`.
- **Live** keeps using the existing camera snapshot actions.

Enable **Features → Snapshot**. For in-card playback, enable **Card behavior → Show camera controls** too. No blueprint update or new YAML option is needed. Requires Home Assistant Core 2026.12.2 or newer.

Some recording servers allow playback but block frame capture. Ring View tries ordinary playback if the initial cross-origin request fails. The camera button stays hidden when the frame is unreadable. Ring View never substitutes a Live image for a recording.

**Please test** a paused clip, switching back to Live, and playback when the button is absent. If you report a problem, include your browser or Companion app and camera integration. Keep signed recording URLs private.

## [0.17.0] - 2026-12-17

## Ring View — A camera card for Home Assistant

Live video, recordings, two-way audio, picture-in-picture, zoom, snapshots and door access. Works with Ring, Ring-MQTT and other Home Assistant cameras.

**This is our biggest update yet.** You can now set up a card with a single camera, move the controls off the picture and zoom in on a visitor in Live view. We’ve also redesigned the visual editor and brought more of Home Assistant's native playback controls into Ring View.

![Ring View at the gate with labels for Live, the doorbell alert, Snapshot, Picture-in-picture, Fullscreen, Talk and Open](https://raw.githubusercontent.com/thomasgregg/ring-view/46efec42639dcbeb7d107919bfd47952c000c5bf/docs/images/ring-view-overlay.webp)

*This overview combines controls from both modes. Snapshot and Talk are available in Live.*

## What’s new since v0.15.0

### Support for more cameras

Ring View now works with any Home Assistant `camera.*` entity, including cameras from Reolink, UniFi Protect, ONVIF and Frigate.

- Select one camera and let Ring View detect available video, recording and snapshot sources.
- Set up a card with just a live stream, a recording or a still image.
- Mix sources from different integrations. For example, keep official Ring Live and Talk while using Ring-MQTT for recordings or snapshots.
- Override individual sources in **Advanced camera settings** or reset them to automatic detection.

Available features depend on your camera, integration and browser.

### Three dashboard layouts

Choose where the controls sit to keep the most important part of the picture in view.

![The same gate camera with Overlay, Top toolbar and Bottom toolbar layouts side by side](https://raw.githubusercontent.com/thomasgregg/ring-view/8d39894881b637c6a9a942de63a765de0e162891/docs/images/dashboard-layouts.webp)

- **Overlay** keeps the familiar translucent controls on the picture. It remains the default.
- **Top toolbar** moves the camera name, status and controls above the picture.
- **Bottom toolbar** puts the controls below the picture, within easy reach on a wall tablet.

Both toolbars show the recording age when available or a green **Live** indicator when the stream is ready. With automatic card height, the video keeps its full size.

### Redesigned expanded viewer

The expanded viewer now uses more of Home Assistant’s native camera features.

- Zoom in on a detail, drag to pan and use the overview to reset on supported Live streams.
- Use native playback, volume and fullscreen controls.
- See when a stream is connecting, reconnecting or ready, and how long ago a recording was made.
- Enjoy an unobstructed view when idle controls fade away during native Live playback.
- Find the same familiar camera actions on the dashboard and in the expanded viewer.

### Completely redesigned visual editor

See how your card will look before saving it.

- Configure the card with native Home Assistant controls grouped by task.
- Preview a still from your selected camera without starting a stream.
- Try all three layouts, simulate a doorbell press and preview fullscreen without activating the microphone or operating a lock.
- Choose whether to open **Last recording**, **Live** or **Last used view**.
- Set playback and audio preferences separately for the card and fullscreen viewer.

### Improved picture-in-picture

- On supported browsers, the PiP button appears on the first dashboard still and becomes available when video is ready.
- Use consistent controls for Live and Last recording on the dashboard and in the expanded viewer.
- Open Last recording in PiP more reliably in the iPhone Companion app.
- Keep watching while navigating between dashboards and return to the viewer more easily.

### Two-way audio and door access

- Use Home Assistant’s native two-way audio on supported cameras with the Labs feature enabled. Automatic mode can fall back to Ring View’s player for official Ring Live.
- Release the microphone promptly when closing the viewer or entering PiP, even if audio setup is still in progress.
- Show door controls on the dashboard, in fullscreen or in both places.
- Live-only door actions now wait for video. If the stream drops during a hold, you’ll need to start a fresh hold after it reconnects.
- Changing camera channels prompts you to check the assignment before carrying over door access.

### Smarter doorbell notifications

A doorbell press can take you straight from a phone notification to the matching Ring View card, even when the dashboard is closed.

- Select a single camera in the updated blueprint, including for Live-only and recording-only setups.
- Receive an immediate alert, then let a fresh image update the same notification.
- Open Live straight away or watch the latest recording once a new clip is verified.
- Choose which playback actions appear on your phone.
- Set notification text and buttons to English, German or French, independently of the card language.

### Snapshots and recording previews

- Use the same Live snapshot menu on the dashboard and in the expanded viewer.
- Download an image or save it directly to Home Assistant.
- Wait for a fresh Ring-MQTT snapshot before downloading or saving it.
- Use **Newest image** to compare a recording with a snapshot when both sources provide capture times.
- Keep your playback position when a recording link renews, even while paused.

### Performance and reliability

We’ve reduced background work on busy dashboards, especially for wall tablets that stay on throughout the day.

- Unrelated sensor updates trigger fewer redraws and camera lookups.
- Live streams recover more reliably after interruptions.
- Leaving a dashboard stops unnecessary preview updates and timers.
- Temporary camera outages preserve previously detected sources.
- Expanded automated tests cover camera detection, playback, notifications, door access and mobile layouts.

## Before upgrading

> [!IMPORTANT]
> Ring View v0.17.0 and the updated notification blueprint require **Home Assistant Core 2026.12.2 or newer**.

- **Existing cards** — Your current YAML and saved camera assignments remain supported. No manual card migration is required.
- **Notification blueprint** — Updating the card alone leaves existing automations in place. Before overwriting the blueprint, save your automation inputs. After importing, select **Camera** and review each automation before saving. [Read the migration guide](https://github.com/thomasgregg/ring-view/blob/v0.17.0/docs/notifications.md#upgrading-an-existing-automation).

After updating, refresh Home Assistant in your browser and Companion app to load the latest version.

## Thank you

Thank you to everyone who tested the betas, reported issues, suggested improvements and shared their camera setups. Your feedback helped shape this release.

If you enjoy Ring View, please consider giving the project a ⭐ on [GitHub](https://github.com/thomasgregg/ring-view).

## [0.17.0-beta.15] - 2026-12-17

- The **Last recording / Live** switcher now uses a softly shaded circle to show the selected mode in both dashboard toolbars and the expanded viewer. The translucent overlay keeps its existing look.
- The toolbar ring now appears only for keyboard focus. The switcher size, touch targets and red Live dot stay the same.

No configuration changes or blueprint re-import required when upgrading from beta 14. Requires **Home Assistant Core 2026.12.2 or later**.

## [0.17.0-beta.14] - 2026-12-16

- Choose **Bottom toolbar** in **Card behavior → Show camera controls → Control layout** to put camera controls below the dashboard picture. **Top toolbar** and the default **Overlay** stay available.
- Preview the layout in the editor. The snapshot menu opens upward and the expanded viewer keeps its toolbar at the top. Talk, door actions and playback controls stay on the video.

No YAML changes or blueprint re-import required when upgrading from beta 13. Requires **Home Assistant Core 2026.12.2 or later**.

## [0.17.0-beta.13] - 2026-12-16

- Match the recording and Live switcher to the other camera controls in the dashboard toolbar and expanded viewer. Both now use the same 84 × 42 px pill as the overlay.
- Keep the 36 px selection circle, including the toolbar outline, centered on each icon. The larger touch targets and the existing overlay and toolbar colors are preserved.

No YAML changes or blueprint re-import required when upgrading from beta 12. Requires **Home Assistant Core 2026.12.2 or later**.

## [0.17.0-beta.12] - 2026-12-16

- The dashboard **Top toolbar** and expanded viewer now show recording age and connection status in the same place. A green dot and **Live** stay visible while the stream is ready. The default **Overlay** keeps its brief Live confirmation.
- Select the status in supported native expanded Live views to open Home Assistant stream details. Video fullscreen keeps its native badge.
- Fix the double border at rounded card corners, align actions on single-source cameras and distinguish reconnecting from a disconnected stream.

No YAML changes or blueprint re-import required when upgrading from beta 11. Requires **Home Assistant Core 2026.12.2 or later**.

## [0.17.0-beta.11] - 2026-12-16

- Under **Card behavior**, enable **Show camera controls** and choose **Control layout → Top toolbar** to move the camera name, recording age, view switch, doorbell indicator and available camera actions above the picture. **Overlay** remains the default.
- Preview the layout in the editor. Automatic height keeps the full picture size. On fixed-height dashboards the toolbar uses 64 pixels of the card.
- Status badges, Talk, door actions and playback controls stay on the video. Zoom remains available in supported expanded Live views.

No YAML changes or blueprint re-import required when upgrading from beta 10. Requires **Home Assistant Core 2026.12.2 or later**.

## [0.17.0-beta.10] - 2026-12-16

- Choose a single camera for phone notifications. Open the saved card on a cold or already visible dashboard. Conflicting matches stay on the dashboard. No new card YAML is needed.
- Keep notifications in English, German or French, make previews optional and group playback overrides, timestamp verification and the external image address under Advanced settings.
- Filter repeated reconnect events, stale viewer parameters and metadata-only image updates. Wait for a matching playback link and handle cameras recovering during the preview wait.
- Test notification routing in desktop Chromium and phone WebKit, including browser Back.

**Blueprint migration required when reimporting.** Install this card first. Save existing automation inputs and follow the [migration guide](https://github.com/thomasgregg/ring-view/blob/v0.17.0-beta.10/docs/notifications.md#upgrading-an-existing-automation) for the [new blueprint](https://github.com/thomasgregg/ring-view/blob/v0.17.0-beta.10/blueprints/automation/ring_view/doorbell_notification.yaml). Existing two-source card links still work. Requires Home Assistant Core 2026.12.2 or later.

## [0.17.0-beta.9] - 2026-12-15

- Skip repeated registry searches and unnecessary card, fullscreen and editor redraws when unrelated sensors change. Keep camera, activity, door and connection updates responsive.
- Stop pending updates from restarting preview observers or recording age timers after a card leaves the page.
- Separate door access, snapshots, recording playback and Live recovery into dedicated controllers. Cancel queued Event Select requests when their session ends.
- Avoid duplicate media searches in the native camera adapter. Reduce the size of the bundled fallback image while keeping its original 1536 × 1024 resolution.

No YAML changes or blueprint re-import required for users of beta 8. Requires **Home Assistant Core 2026.12.2 or later**.

## [0.17.0-beta.8] - 2026-12-15

- Restore fullscreen with the original card’s door settings. Hide door actions when a notification matches conflicting cards or the browser loses the saved reference.
- Disable Live-only door actions during video loss and require a fresh hold after recovery.
- Confirm channel changes in legacy camera pairs and clear the previous name, lock and contact on unverified changes.
- Wait for a new recording URL when the event ID arrives first. Preserve paused playback when the same clip’s link renews.
- Release the Ring View microphone immediately on close or PiP, even during track setup.
- Ignore attribute-only changes on doorbell sensors without Ding timestamps. Re-import the [notification blueprint](https://github.com/thomasgregg/ring-view/blob/v0.17.0-beta.8/blueprints/automation/ring_view/doorbell_notification.yaml) to apply the same fix to phone alerts.

No new YAML settings. Requires **Home Assistant Core 2026.12.2 or later**.

## [0.17.0-beta.7] - 2026-12-15

- Rename **Dashboard** to **Card behavior** and **Tap image** to **Tap action**. Use **Card** and **Fullscreen** consistently in the audio and door controls in English, German and French.
- Existing YAML keys, saved settings and playback behavior are unchanged.

Requires **Home Assistant Core 2026.12.2 or later**.

## [0.17.0-beta.6] - 2026-12-15

- Show a still from the selected camera in the editor and fullscreen preview. Refresh it while visible without opening a stream, starting playback or enabling device actions.
- Use the 1536 × 1024 front porch illustration in the card picker and when a camera still is unavailable. No new settings or YAML changes are needed.

Requires **Home Assistant Core 2026.12.2 or later**.

## [0.17.0-beta.5] - 2026-12-15

- Replace the golden puppy in the garden with **Special delivery**, the simpler blue illustration of a white puppy and parcel, in the card picker, editor and fullscreen preview. Camera feeds and saved settings are unchanged.

Requires **Home Assistant Core 2026.12.2 or later**.

## [0.17.0-beta.4] - 2026-12-15

- Keep playback idle when modern dashboard settings are mixed with an old, inactive `dashboard_start`. Existing interactive cards retain their startup behavior.
- Omit the default MQTT recording choice from saved YAML and preserve explicit manual selection. Remove obsolete camera selector labels in English, German and French.
- Keep the puppy and parcel preview in the picker and editor. Each rendered card now exposes its loaded version in the `data-ring-view-version` HTML attribute for cache troubleshooting.

Requires **Home Assistant Core 2026.12.2 or later**.

## [0.17.0-beta.3] - 2026-12-15

- Preview the card with a smaller puppy and parcel illustration in the card picker, editor and fullscreen preview.
- Keep detected camera roles through temporary outages and avoid mistaking an offline Ring stream for a recording.
- Check recording and snapshot channel changes on shared recorders before carrying over door access. Respect disabled activity sources when selecting MQTT recordings.
- Use the Home Assistant language for validation, improve still-image labels in English, German and French, and show Ring Protect guidance only for Ring cameras.
- Match the fullscreen doorbell indicator to the Home Assistant theme even when the browser uses a different appearance.

Requires **Home Assistant Core 2026.12.2 or later**.

## [0.17.0-beta.2] - 2026-12-15

- Keep a working camera selectable during an optional source outage. Discover delayed Ring and MQTT entities, retain known stream roles during disconnects and prefer an available camera in new cards.
- Confirm channel changes on shared recorders and clear the previous door access. The editor identifies disabled sources and preserves manual overrides.
- Use the selected Ring-MQTT device for activity detection. A recording without a poster now offers a playback prompt.
- Support additional doorbell event types, protect the immediate alert when a camera is missing and verify recording timestamps. Reimport the optional notification blueprint to pick up these changes.
- Extend regression coverage for single-source cameras, mixed setups, offline devices, mobile layouts and existing YAML.

Requires **Home Assistant Core 2026.12.2 or later**.

## [0.17.0-beta.1] - 2026-12-15

Start with one Home Assistant camera. Select a stream, a recording camera or a still image. Ring View adapts the dashboard, fullscreen viewer and simulated preview to the available sources.

- Advanced camera settings replaces provider buttons with native entity pickers. Assign a specific camera, clear an optional source, or reset to automatic detection.
- The new YAML form uses `entity`. Existing two-source configurations keep their saved assignments. Locks and contacts always need manual selection.
- Live and recording notification actions can be configured independently. Reimport the blueprint to update its behavior.
- Camera integrations vary in their support for WebRTC, Talk, playable recording URLs and still images.

Requires **Home Assistant Core 2026.12.2 or later**.

## [0.16.0-beta.28] - 2026-12-15

- Doorbell alerts keep their original expiry and reject stale presses. The notification blueprint supports French, normalizes timestamps, checks preview freshness and opens the latest recording. Reimport the blueprint to use the changes.
- Renewing a signed video link preserves playback and paused position. Hidden dashboard controls stay hidden, with an accessible Play button if autoplay is blocked.
- Downloading and saving a Ring-MQTT snapshot both wait for a fresh image. Repeated state updates share short-lived poster requests on the same connection.

Requires **Home Assistant Core 2026.12.2 or later**.

## [0.16.0-beta.27] - 2026-12-15

- Live-only door actions wait for ready video in both views. Switching views or cards cannot repeat a pending request on the same connection. Door feedback distinguishes a sent command from the physical door state.
- Ring-MQTT snapshots require an identifiable refresh button and a newer capture. Unrelated MQTT buttons are ignored.
- Last recording checks the requested Event Select option, event and URL. Compatible playback no longer loops back to the direct stream for the same activity.

Requires **Home Assistant Core 2026.12.2 or later**.

## [0.16.0-beta.26] - 2026-12-15

**Camera sources** now groups recording, live video and snapshot choices with the manual entity pickers. The collapsed header shows the configured providers. The section opens when a required source needs attention.

- Restoring the detected Live stream for the same camera keeps its name, lock and door contact. Reset is unavailable while a configured source is offline.
- Switching recording providers preserves custom activity sensors and deliberate dashboard preview changes.
- The editor flags incompatible recording choices and shows when manual snapshots temporarily use the live camera.
- RTSP setups can choose an available snapshot source even without a previous assignment. Listen-only streams keep your Talk preference for Ring Live.

Requires **Home Assistant Core 2026.12.2 or later**. No YAML changes are needed.

## [0.16.0-beta.25] - 2026-12-15

**Choose your camera first.** The visual editor replaces the Integration and Mixed choices with separate controls for **Recordings**, **Live video** and **Snapshot image**. Each control appears only when the selected camera has matching alternatives.

- Keep Ring Live and Talk while using Ring-MQTT recordings or snapshots. No separate RTSP stream is required for this combination.
- New setups prefer Ring recordings and Live, plus a Ring-MQTT snapshot when available. Existing cards keep their saved sources.
- Use **Advanced camera settings** to assign individual entities or **Reset to automatic** to restore the detected setup.

Requires **Home Assistant Core 2026.12.2 or later**. No YAML changes are needed.

## [0.16.0-beta.24] - 2026-12-15

**Ring-MQTT now appears in the visual editor as soon as Ring View detects Event Select or a Ring-MQTT snapshot.** You can choose it before setting up a separate live stream.

- If Ring View cannot match Live automatically, select the camera’s RTSP stream manually or choose **Mixed** to keep official Ring Live and Talk.
- The editor explains which sources are missing. Incomplete selections leave your existing card unchanged.
- Unrelated MQTT devices and stale, unavailable entities no longer appear as new camera choices.

Requires **Home Assistant Core 2026.12.2 or later**. No YAML changes are needed.

## [0.16.0-beta.23] - 2026-12-15

Ring View and the bundled doorbell notification blueprint now require **Home Assistant Core 2026.12.2 or later**. The card bundle is identical to beta 22. No configuration changes are needed.

On Core 2026.12.2, a recent Live session without a ready recording can leave the Ring camera and its timestamp sensor on different events. This can affect **Newest image** with 24/7 recording. See the [Core fix for ready recordings](https://github.com/home-assistant/core/pull/195890).

## [0.16.0-beta.22] - 2026-12-15

**Requires Home Assistant Core 2026.12.3 or later** for both the card and the doorbell notification blueprint. On earlier versions, stay on [beta 21](https://github.com/thomasgregg/ring-view/releases/tag/v0.16.0-beta.21) or your current stable release until you update Core.

### Visual editor and preview

- Choose a detected Ring, Ring-MQTT or mixed setup. The editor offers standalone Ring-MQTT when a matching stream or manual assignment is available.
- Use native Home Assistant controls and reach each setting within one expandable section. Review uncertain camera matches in **Advanced camera settings** or reset to automatic detection.
- Switch between Recording and Live, preview fullscreen, and simulate a doorbell press on a generated garden image. The preview keeps the microphone, door actions and camera playback inactive. Camera selectors can still show real thumbnails.

### Playback and door access

- Choose one opening view for dashboard and fullscreen. Dashboard autoplay follows that view. Fullscreen recording autoplay stays independent.
- Configure dashboard controls, image taps and audio separately. Each mute switch has its own labeled row.
- Show door controls on the dashboard, in fullscreen or in both places. New cards default to both. Recognizable legacy cards with a lock and no explicit placement keep fullscreen-only access.
- **Newest image** uses the official Ring recording timestamp when available.

### Existing cards

Older YAML still works. When you edit and save a card in the visual editor, Ring View converts five legacy settings and omits redundant defaults. Previously inactive Live starts stay off. [Read the migration guide](https://github.com/thomasgregg/ring-view/blob/v0.16.0-beta.22/docs/configuration.md#migration-from-older-cards).

## [0.16.0-beta.21] - 2026-12-14

- Moving the pointer between dashboard controls no longer brightens the entire camera preview. Individual buttons still highlight on hover, and the preview still responds when pressed.

## [0.16.0-beta.20] - 2026-12-14

- The interactive dashboard’s Recording / Live switch now matches the 42 px camera buttons while keeping the full tap areas.
- The camera name and recording age sit 12 px from the left on standard cards. The gradient stays darker behind the text and fades more gently over the controls.
- On narrower cards, labeled Talk and door buttons now sit at the same height as in expanded Live. Short cards adjust the spacing to clear the status and playback controls.

## [0.16.0-beta.19] - 2026-12-14

- Manual snapshots are available only in Live. Last recording hides the camera button on the dashboard and in the expanded viewer because some browsers block frame capture.
- In **Live**, the camera menu still offers **Download snapshot** and **Save to Home Assistant**. Recording playback, picture-in-picture and notification previews are unchanged.

## [0.16.0-beta.18] - 2026-12-14

- Fixed **Last recording** picture-in-picture in the iPhone Companion app when Home Assistant plays the recording as an MJPEG stream. This works from the dashboard and expanded viewer. If iOS needs another tap, the card prompts you once.
- For the built-in Ring integration, Ring View retries a failed recording startup once when the URL is still usable. This gives the original video and its timeline another chance to load. Playing recordings and Live stay uninterrupted.

## [0.16.0-beta.17] - 2026-12-14

- Dashboard recording ages now read **3 min ago**. The tooltip and screen reader still identify the recording. Live stays free of timestamps.
- In the expanded toolbar, Camera comes before PiP. Both views use 22 px icons, 42 px circles and an 8 px gap at default spacing.
- Native playback controls and snapshot behavior are unchanged. Some signed Ring recordings can play while the browser blocks copying individual frames.

## [0.16.0-beta.16] - 2026-12-14

- A standalone amber bell appears for 12 seconds on the interactive dashboard and in the expanded header. Another press restarts the timer. The name, recording age, controls and video stay in place.
- **Open live view** uses the new translucent pill with a full touch target. Opening Live removes the pill immediately and leaves the bell until the alert expires.
- Enable **Snapshots → Show snapshot button** to use the same camera menu in both views. The setting now controls the expanded menu too. PiP stays separate.
- **Download snapshot** and **Save to Home Assistant** use the current camera still in Live and the displayed video frame in Last recording. The preview identifies the source without a duration. Blocked frames never fall back to a live still.
- Saving recording frames requires administrator access and Home Assistant’s local Media Source under `/media`. Downloading a readable frame works independently.

## [0.16.0-beta.15] - 2026-12-14

- On supported browsers, interactive dashboards show a dimmed picture-in-picture (PiP) button from the first still image. It becomes available when the video is ready.
- Keep Snapshot, PiP and Expand in place as a recording or Live starts, including on narrow cards. On-demand cards still wait for a tap before starting playback.
- The existing **Show picture-in-picture button** setting and expanded viewer behavior are unchanged.

## [0.16.0-beta.14] - 2026-12-14

- The active **Talk** button now shows when you’re speaking on the dashboard. The centered **Talking** pill is gone. Microphone prompts, reconnect warnings and the expanded viewer’s **Talking** indicator remain.
- Restore plain camera names and recording or activity times on dashboard cards. Center connection and action feedback on the picture. The Live confirmation clears after about 1.5 seconds.
- Align dashboard snapshot and expand icons with their circular controls. Expanded playback keeps its existing toolbar and badges.

## [0.16.0-beta.13] - 2026-12-14

- Keep a newer snapshot visible when Ring renews a playback link for the same recording. Ring-MQTT playback continues to notice URL changes.
- Compare snapshot and recording times on dashboard load using the optional same-device **Last recording** sensor on stable Core 2026.12.3 and later. Preserve the activity badge override and existing preview fallback.
- Update the 24/7 recording and notification guides for [Home Assistant Core #195890](https://github.com/home-assistant/core/pull/195890), targeted for 2026.12.3. No configuration migration is required.

## [0.16.0-beta.12] - 2026-12-13

- Clear the previous player’s error on a failed Live attempt, including when Automatic switches to Home Assistant on retry. Ignore messages from the failed player during teardown. Keep the final failure and Retry controls available if recovery fails.
- Reproduce the stale ICE error on both the interactive dashboard and the expanded viewer. Leave WebRTC negotiation, retry limits and microphone behavior unchanged.

## [0.16.0-beta.11] - 2026-12-13

- Show the camera name in the expanded header in both modes, using Home Assistant’s More info typography. Keep the dashboard name optional and the name field editable.
- Use **Download snapshot** for the latest camera still everywhere. Offer **Download image from recording** only when the browser can read the video. Check without changing playback.
- Hide the temporary native Play overlay during the first WebRTC Talk handover. Restore manual playback if automatic resume fails.

## [0.16.0-beta.10] - 2026-12-13

- Use HA’s 28 px status badge and small text size across previews, dashboard playback and expanded views. Match the dashboard camera name to the badge text. Let longer feedback wrap.
- Align dashboard badges and visible utility buttons to the native 8 px edge spacing. Retain the centered switcher and extra clearance for the browser’s audio controls. Match the minimized PiP marker to the 42 px buttons.
- Restore expanded recording PiP to the header, with overflow on narrow screens. Keep dashboard and native Live PiP in place.
- Cover the distinction between microphone permission and a video interruption during first Talk.

## [0.16.0-beta.9] - 2026-12-13

- Keep HA’s own status badge visible in expanded Live when the mouse is over Talk or the door action, during microphone requests and transmission, and while operating the door. HA retains its connection warnings and controls timeout.
- Align the interactive dashboard name and unchanged age or status badge with the 42 px button faces. Preserve the switcher, overlay, large touch targets and narrow layout.
- Share the camera controls’ rim, fill, icon size and hover effect with the bell. Give the alert its own space beside or below the controls. Remove the pale press layer from the dashboard utilities and recording PiP.

## [0.16.0-beta.8] - 2026-12-13

- Keep the native Live badge at the top left during zoom and reset. The badge still opens stream information.
- Move Talking to the same corner once Live fades out. Leave space when HA shows a connection warning. Wrap below the zoom controls on narrow screens.
- Remove the pale press highlight on Talk and door actions in both layouts. Keep hover, keyboard focus, active Talk color and door progress.

## [0.16.0-beta.7] - 2026-12-13

- Keep the same end padding on labeled Talk and door buttons in narrow dashboard columns and expanded view. Measure spacing from the visible edges.
- Use one camera surface for the visitor actions, dashboard camera buttons and expanded recording PiP. Match HA’s hover highlight and themed press without shrinking the button. Preserve the larger touch targets, focus indication and hold feedback.

## [0.16.0-beta.6] - 2026-12-13

### Viewer beta 6

- Align the dashboard title with the symbol inside its own separate status badge. Keep Connecting, Live and Talking in the same position. Match camera and visitor controls to HA’s visual size without shrinking the touch targets.
- Reserve the native bottom row during connection. Align Talking beside HA’s clickable Live badge when there is space.
- Put expanded recording PiP at the lower right above browser controls. Keep the switch centered on narrow square dashboards by placing PiP below Expand when needed.
- With the snapshot option enabled, download a decoded recording frame from either interactive view. Keep the current camera image separately labeled. Preserve Live saving and existing configuration.

## [0.16.0-beta.5] - 2026-12-13

### Viewer beta 5

- Align the name with the clock, activity icon or Live dot on one translucent dashboard background. Preserve name visibility and a compact status-only badge.
- Match the expanded Talk and door controls to HA’s 42 px camera buttons and 22 px icons. Retain the 48 px targets, optional labels and hold progress.
- Follow native Live controls when idle. Keep actions reachable on hover, keyboard focus, microphone requests, transmission and door operation. Keep dashboard, recordings and fallback player controls available.
- Bring Talk, door, snapshot and PiP feedback to the upper left. Keep the stream status independent, remove the extra HTTPS banner and clear expired snapshot errors. Persistent playback failures retain recovery actions.
- Use one line for **Download snapshot**. **Save to Home Assistant** remains separate.

## [0.16.0-beta.4] - 2026-12-13

### Viewer beta 4

- Use Home Assistant’s camera player for compatible expanded Live sessions. HA provides zoom, pan, overview, reset, stream status, audio, PiP and fullscreen. Keep the existing centered mode switch, snapshot menu and hold actions.
- Explain the secure connection requirement beside disabled Talk controls, including icon-only layouts.
- Give restored Live viewers up to 30 seconds for an unavailable camera to return. Retain the single muted recovery attempt and actionable failure screen. Omit the technical entity ID and hide unavailable visitor controls.
- Preserve dashboard gestures and recording controls. See [compatibility](docs/compatibility.md#expanded-live-viewer) for fallback cases.

## [0.16.0-beta.3] - 2026-12-13

### Viewer beta 3

- Moved expanded controls above the picture. The themed header puts Close and the camera name on the left, the mode switch in the center and eligible PiP and More actions on the right. Narrow viewers move PiP into the menu.
- Added a current still download for both modes. The separate optional Live save to Home Assistant retains the existing target, refresh and folder settings.
- During native WebRTC restarts, including first Talk, keep the available camera poster and show status in the badge. Suppress the HA reconnect overlay and Chromium loading arc inside Ring View. The underlying HA session can still restart.
- Dashboard layout and control locations remain unchanged. Expanded digital zoom is planned for a later build.

## [0.16.0-beta.2] - 2026-12-13

### Viewer beta 2

- One badge now shows recording age, activity age or playback status. Removing the subtitle closes the gap below the camera name on the dashboard and in the expanded viewer.
- A history icon marks recording age and a pulse marks activity. The exact timestamp remains available on hover, with descriptive labels for screen readers. A missing timestamp leaves no empty badge.
- A red Disconnected indicator covers interrupted Ring View WebRTC sessions and failed Live playback. Recovery and explicit Retry and Resume actions remain available.

## [0.16.0-beta.1] - 2026-12-13

### Viewer beta 1

- A compact status badge replaces the Live subtitle and Ring View’s central media spinner on the interactive dashboard and in the expanded viewer. It shows Connecting, Reconnecting, Live or Loading in English, German and French. The recording age, retry and resume actions remain available.
- The interactive native WebRTC display follows a replacement stream even when Home Assistant reuses the same video and dimensions. During an observed restart, the dashboard waits for usable data on the visible video before returning to Live.
- Video PiP checks availability again as the first frames arrive. This covers a delayed-dimensions case related to [#22](https://github.com/thomasgregg/ring-view/issues/22). A waiting on-demand still remains idle until tapped.

### Scope and testing

- This build keeps the existing expanded controls and the native reconnect spinner safeguard. The separate header, snapshot menu and digital zoom are planned for later builds in [#23](https://github.com/thomasgregg/ring-view/pull/23).
- No configuration changes are needed. Check first-load PiP and the first Talk press with your usual player. To roll back, restore the 0.15.0 frontend bundle and refresh the browser.

## [0.15.0] - 2026-12-13

### Picture-in-picture

- Keep watching Live or a recording in a floating window while you use Home Assistant. Select the picture-in-picture button beside **Expand** or **Close**. The card immediately shows **Return to viewer** and the expanded viewer minimizes.
- Switch dashboards in the same browser tab without restarting playback from the expanded viewer. Interactive Live also keeps the same session when using Home Assistant’s native two-way audio. Other inline WebRTC players may reconnect during navigation.
- Choose **Card appearance → Show picture-in-picture button** to control visibility in both views. The button is on by default for supported browsers and players. Set `show_pip_button: false` to hide it.
- Entering picture-in-picture releases the microphone and cancels any unfinished door hold. Return to Ring View to use Talk, Open or Unlock.

### Viewer and configuration

- Switching between Recording and Live keeps the expanded window at its original size. The smaller Close icon aligns with Snapshot and picture-in-picture, with the same button size as before.
- The [configuration reference](https://github.com/thomasgregg/ring-view/blob/v0.15.0/docs/configuration.md#configuration-reference) lists the editor location, default and accepted values for each setting. No configuration changes are required to upgrade.

## [0.14.2] - 2026-12-12

### Fixed

- During native WebRTC reconnection in Chromium, only Home Assistant’s white spinner appears over the last frame. This includes the first Talk press when the microphone needs a new connection.

### Changed

- Talk, Open and Unlock keep their labels while Live connects. Disabled icons and labels dim together. Connection progress stays in the center of the card.
- Talk and door buttons now fit their translated labels with matching padding. Talk keeps its label while you hold it. The microphone icon and button color indicate when you can speak. Tooltips and screen readers still indicate when to release.
- Active Talk and the door confirmation fill now use the Home Assistant theme’s primary color. Success stays green and errors stay red.

## [0.14.1] - 2026-12-12

### Shorter camera controls

- The dashboard and fullscreen viewer now show **Talk / Open / Unlock**, **Sprechen / Öffnen / Entriegeln** or **Parler / Ouvrir / Déverrouiller**. The action stays readable on small screens without widening the buttons.
- Press and hold **Talk** to speak. **Open** and **Unlock** still require a 1.6-second hold by default. Tooltips and screen readers keep the full instructions. Existing single-tap and icon-only settings are unchanged.
- Added browser checks for clipped labels in all three languages. Thanks to @GotierLdl for the screenshot in [#19](https://github.com/thomasgregg/ring-view/issues/19).

## [0.14.0] - 2026-12-12

### French language support

- Ring View now follows your Home Assistant language in French, including the card, fullscreen viewer, editor, activity and recording times, errors and screen-reader announcements. French regional variants are supported automatically. No configuration change is needed.
- Added checks for language selection, translated controls, time formatting and missing or mismatched translations.

Merci à @GotierLdl pour les suggestions de traduction dans [#19](https://github.com/thomasgregg/ring-view/issues/19).

## [0.13.0] - 2026-12-07

### Native two-way audio

- Use Home Assistant’s native two-way audio from **Hold to talk** on compatible Live cameras. For official Ring, use Home Assistant 2026.12 or newer and turn on **Settings → System → Labs → Two-way audio** while the feature is in preview.
- Enable **Fullscreen viewer → Enable two-way audio** in the card editor. **Automatic** prefers native talkback and uses Ring View’s player for an official Ring Live camera when the native capability check fails. You can also select either provider explicitly. Existing cards with talkback enabled use Automatic.
- Open the dashboard over HTTPS, including in the Companion app. The first native press can briefly reconnect video. Release the control to stop speaking. Moving keyboard focus away also cancels a hold or pending microphone request.
- When Space and Enter overlap, the key that started the hold controls its release.

[Setup guide](https://github.com/thomasgregg/ring-view/blob/v0.13.0/README.md#enable-native-home-assistant-two-way-audio) · [Provider behavior and requirements](https://github.com/thomasgregg/ring-view/blob/v0.13.0/docs/configuration.md#talkback-provider)

## [0.12.11] - 2026-12-01

### Fixed

- Keep the dashboard card height stable while switching camera modes and
  entering or leaving dashboard edit mode. Automatic sizing adjusts when the
  active video reports a different shape.

### Documentation

- Explain why Home Assistant's Ring integration can report a stale or missing
  event clip with 24/7 recording enabled, and how to play available Ring-MQTT
  clips alongside official Ring Live and talkback.

## [0.12.10] - 2026-11-21

### Fixed

- Keep the inline Ring View card behind Home Assistant’s dashboard tabs when scrolling. Keyboard focus scrolls obscured camera controls into view.

### Changed

- Update the README badges and installation steps for the Home Assistant Marketplace.

### Tests

- Cover dashboard tab clicks, keyboard focus, fullscreen handoff, and offscreen Live suspension and recovery in Chromium and WebKit.

## [0.12.9] - 2026-10-03

### Added

- English/German notification language selection and an optional doorbell name.

### Fixed

- Distinguish fresh snapshots from ready recordings in blueprint notifications;
  offer Watch Recording only when a new recording is detected.
- Keep notification taps opening Live before and after preview updates.
- Use a separate notification tag for each doorbell entity.
- Keep the authenticated camera image as a fallback when the optional public
  snapshot save fails with a handled Home Assistant service error.

## [0.12.8] - 2026-10-03

### Fixed

- Clarify the German and English screen-reader announcement when a recording
  is ready with audio muted, without implying playback has already started.

## [0.12.7] - 2026-10-03

### Fixed

- Show “Live” only when live video is ready, and keep recording timestamps in
  Recording mode and dashboard previews.
- Keep camera names at the exact same position while switching between
  Recording, connecting, and Live, with matching subtitle spacing and typography.

### Tests

- Cover idle, connecting, ready, and unavailable Live subtitles and recording age.
- Compare title pixels, exact coordinates, and subtitle spacing on desktop and
  phone in both inline and fullscreen viewers.

## [0.12.6] - 2026-10-01

### Fixed

- Hide pending and failed background preview images in the interactive card and
  fullscreen viewer so missing camera images cannot display a broken image icon.
  Show the preview again when a replacement image loads, keeping media controls
  available throughout.

### Tests

- Cover pending previews, failed images, replacement image recovery, and continued
  recording player availability.

## [0.12.5] - 2026-10-01

### Added

- Automatically use an enabled Home Assistant 2026.10 Ring recording timestamp
  sensor from the same camera device, with “Recorded … ago” in the card and
  viewer. Explicit activity entities continue to take priority.
- Show an editor hint when the matching recording timestamp sensor needs enabling.
- Add an optional recording timestamp input to the notification blueprint to
  reject stale recordings during the existing wait, without delaying the first
  doorbell notification or Live action.

### Changed

- Try direct Ring-MQTT recordings first on all browsers, including iPhone and
  iPad; use the matching transcoded recording if direct playback fails.
- Update the README and configuration, notification, compatibility, playback,
  and testing documentation for these behaviors and Home Assistant 2026.10.

### Fixed

- Keep direct recordings playing at normal speed.

### Tests

- Cover recording timestamp discovery, overrides, unavailable values, age labels,
  card updates, and the editor hint.
- Validate the blueprint's actual timestamp template and immediate notification
  order automatically, and add that check to CI.
- Extend browser and unit coverage for recording ages and playback behavior.

## [0.12.4] - 2026-09-25

### Fixed

- Keep the native recording controls available while direct recordings are
  paused and after playback finishes. Browsers continue to manage their normal
  idle control visibility while a recording is actively playing.

### Tests

- Verify paused and completed direct recordings retain their controls on unit,
  desktop browser, phone browser, and live Home Assistant playback paths.

## [0.12.3] - 2026-09-20

### Fixed

- Preserve an interactive card's automatically detected media shape when Home
  Assistant rotates only the access token in a camera-proxy poster URL. Actual
  entity, poster path, and other query changes continue to reset automatic
  sizing normally.

### Tests

- Cover camera-proxy token identity, token-only interactive-card updates, and
  the boundary where a genuine poster resource change must still reset the
  outer card shape.

## [0.12.2] - 2026-09-15

### Changed

- Present Talk and door access as separate rounded controls instead of one
  shared capsule. Labelled actions use independent pills, icon-only actions use
  independent 48-pixel circles, and narrow layouts hide labels before the
  controls can overflow.
- Align the README, configuration examples, door-access guide, and testing guide
  with automatic image sizing, automatic Sections height, icon-only actions,
  and the separate Talk and door layout.

### Fixed

- Use the same fixed-surface, straight-edge door hold animation for labelled
  and icon-only controls.

### Tests

- Verify separate Talk and door controls, labelled and icon-only presentation,
  narrow-card fallback, hold progress, reduced motion, media shape changes, and
  fixed versus automatic Sections height across desktop and phone layouts.

## [0.12.1] - 2026-09-15

### Added

- Add **Newest event (automatic)** for Ring-MQTT Event Select recording
  sources. Ring View follows the latest activity category and selects its
  newest Ding, Motion, Person, or On-demand recording. **Selected event
  (manual)** remains available for browsing the Event Select history.
- Add **Card appearance → Show Talk and door button text**. Turning it off
  provides compact 48-pixel icon buttons in the interactive dashboard card
  and fullscreen viewer while retaining dynamic accessible names, hover
  descriptions, status icons, and press-and-hold door feedback.

### Changed

- Make **Automatic**, **Fit entire image**, and automatic grid height the
  defaults for settings that were not explicitly configured. Automatic image
  shape now follows valid poster and video dimensions, with a stable 16:9
  loading shape. Existing explicit image shapes, crop choices, and fixed row
  counts remain unchanged.
- Put **Automatic** first in the image-shape menu and **Fit entire image** first
  in the image-fit menu.

### Fixed

- Refresh repeated Ring-MQTT activity categories and wait for the matching
  newest recording instead of briefly reusing an earlier recording URL.
- Keep automatic image sizing consistent across preview posters, native Home
  Assistant cameras, direct recordings, Ring WebRTC, orientation changes, and
  height-limited fullscreen viewers.
- Keep icon-only door hold progress inside its highlighted inner circle from
  the first frame, with a straight advancing edge and complete reduced-motion
  feedback.

### Tests

- Expand unit and browser coverage for automatic media dimensions, fixed and
  automatic grid heights, Ring-MQTT recording selection, icon-only Talk and
  door states, press-and-hold behavior, reduced motion, short cards, narrow
  screens, desktop, phone portrait, and phone landscape layouts.

## [0.12.0] - 2026-09-14

### Added

- Add **View Live** and **Watch Recording** actions to the doorbell
  notification blueprint. The immediate alert opens Ring View in fullscreen
  Live mode; once fresh media is ready, the updated alert can open either Live
  or the matching recording. The matching Ring View Live camera and recording
  source are now required blueprint inputs.

### Fixed

- Restore notification deep links for Ring-MQTT cards whose recording source is
  an Event Select entity, while retaining camera-source validation for official
  Ring recordings.

## [0.11.3] - 2026-09-14

### Fixed

- Refresh recording preview images when a new Ring event arrives, even when
  Home Assistant keeps the same authenticated camera-proxy URL. Ring View now
  includes the recording event ID in the rendered image URL so the browser
  cannot retain a frame from the previous event.

### Tests

- Cover official Ring `last_video_id` and Ring-MQTT `eventId` revisions, query
  preservation for authenticated camera URLs, and the complete stale-preview
  regression lifecycle.

## [0.11.2] - 2026-09-14

### Added

- Add an optional external Home Assistant image address to the doorbell
  notification blueprint. When configured, the blueprint saves the confirmed
  fresh preview in `/config/www` and sends an absolute HTTPS `/local` URL for
  iOS notification extensions that reject authenticated or relative thumbnail
  URLs. The existing authenticated camera-proxy behavior remains the default.

### Documentation

- Document external-image setup, stable per-camera filenames, and the public
  access and retention implications of notification snapshots in `/config/www`.

## [0.11.1] - 2026-09-13

### Changed

- Show the optional **Camera name** field only after **Show camera name** is
  enabled, while preserving an existing custom name when display is turned off.

### Fixed

- Replace the remaining legacy blue focus rings on Ring View's custom camera
  surfaces with one neutral, glass-compatible focus treatment while preserving
  visible keyboard focus and operating-system forced-colour behavior.

### Tests

- Cover progressive camera-name disclosure and preserve an existing custom name
  while its display is disabled.
- Verify neutral keyboard focus and ring-free pointer selection across custom
  card, viewer, mode, playback, and recovery surfaces on desktop and phone.

## [0.11.0] - 2026-09-13

### Added

- Add one coherent, low-chrome control language for the fullscreen viewer and
  interactive dashboard card, with stable circular utilities, borderless
  translucent rails, consistent icon weight, and restrained semantic colour.
- Keep an Enlarge action at the far right of every interactive dashboard card
  so the complete Ring View viewer remains available independently of native
  browser or Home Assistant fullscreen controls.
- Add explicit **Start recordings muted** settings for the fullscreen viewer
  and interactive dashboard. Fullscreen recordings keep sound on by default;
  dashboard recordings start muted by default for reliable automatic playback.
- Add forced-colour treatments and compact-height message priority so controls,
  focus, Ding alerts, and recovery actions remain usable on narrow or short
  cards without reducing touch targets.

### Changed

- Give every custom Ring View control surface a shared glass treatment with
  backdrop blur, restrained saturation, and an adaptive neutral lift that stays
  visible over camera imagery and pure-black letterboxing. Native playback,
  volume, timeline, captions, and fullscreen controls remain unchanged.
- Standardize custom utility controls at 44 pixels on desktop and 48 pixels on
  touch layouts. Talk and door access use stable 48-pixel-high targets across
  desktop, landscape, portrait, and dashboard modes.
- Group Recording and Live in one top rail, with a plain red Live dot and inset
  selected, hover, pressed, and keyboard-focus states that do not change the
  control's outer size.
- Keep the mode selector centered against the full portrait viewport. On narrow
  widths it moves to a dedicated second row only when Snapshot, Bell, and Close
  cannot fit beside it without overlap.
- Separate Bell, Snapshot, and Close or Enlarge into individual circular glass
  controls. Close and Enlarge stay fixed at the far-right edge while contextual
  controls appear to their left.
- Keep portrait camera actions in a compact right-edge rail and group Snapshot
  with Close. Desktop and landscape retain their established header layout.
- Combine Talk and door access in one borderless visitor-action rail with inset
  interaction states. Talk turns red only while transmitting, and its active
  visible label is shortened to **Release** while assistive technology retains
  the full **Release to stop** instruction.
- Extend the default door confirmation to 1.6 seconds and show progress as a
  stationary, warm left-to-right fill with a rounded starting edge and straight
  moving edge.
- Present loading as a lightweight spinner and label, actionable recovery as a
  dark rounded action, and short snapshot, door, and session feedback in one
  centered dark message surface with left-aligned wrapping text.
- Preserve each configured recording-audio preference exactly. If a browser
  refuses audible autoplay, Ring View leaves the loaded recording and its
  native Play control ready instead of silently changing the mute state.
- Request the matching Ring-MQTT **(Transcoded)** event before playback on
  iPhone/iPad and as an automatic fallback when a direct Ring recording fails
  elsewhere, while preserving the selected Ding, Motion, or on-demand event.
- Give a newly selected or transcoding Ring-MQTT event one complete refresh
  cycle before showing a recording error.
- Move the validation and release workflows to the current Node 24-based
  checkout and Node setup actions so release checks run without the retired
  Node 20 action-runtime warning.

### Fixed

- Prevent snapshot, mode, Talk, door, hover, pressed, and focus states from
  changing control size, outer silhouette, or narrow-card bounds.
- Preserve the glass layer on Close and Enlarge after responsive positioning,
  and keep the material visible on desktop, portrait, and inline controls.
- Keep long status and translated text clear of camera titles, mode controls,
  visitor actions, and native playback controls. Short cards use concise errors
  and Retry actions while technical detail remains available in the full viewer
  and live region.
- Restore visitor actions when a compact message clears or a short card becomes
  tall enough, and anchor the rail eight pixels above the bottom of interactive
  dashboard cards.
- Keep loaded recordings and native Play controls available when iOS rejects
  autoplay; browser playback policy is no longer reported as a broken
  Ring-MQTT URL.
- Remount each distinct valid Ring-MQTT recording URL once before requesting a
  refresh, and accept a still-valid URL when Ring-MQTT republishes no change.
- Keep Ring View's mute state synchronized when sound changes through native
  recording controls.
- Replace the remaining legacy blue Resume surface with the shared dark,
  borderless recovery style.
- Cancel a door hold even at the final millisecond when the pointer is released
  or cancelled, and prevent pointer-up after activation from sending a second
  service call.

### Documentation

- Document the final custom-control layout and glass material, Enlarge action,
  independent recording-audio settings, Talk state, 1.6-second door hold,
  compact-message behavior, and automatic Ring-MQTT transcoding across the
  README and configuration, door-access, playback, compatibility, privacy, and
  testing guides.
- Correct stale editor guidance so two-way audio points to **Fullscreen viewer**
  and disabled recording autoplay accurately describes tapping the unobstructed
  camera image instead of showing a separate Play button.

### Tests

- Pass 204 unit and component tests and 144 browser scenarios across desktop
  and phone projects.
- Cover stable rail geometry, responsive 320- and 390-pixel portrait layouts,
  dashboard Enlarge behavior, forced colours, reduced motion, provider parity,
  native-control preservation, compact error geometry, door cancellation,
  recording-audio policy, iOS autoplay rejection, per-URL retries, exact
  transcoded-option selection, and direct-URL fallback.

## [0.10.0] - 2026-09-13

### Added

- Support Ring-MQTT Ding and motion binary sensors as last-activity sources,
  including renamed same-device companions and ISO, Unix-second, and
  Unix-millisecond timestamps.
- Refresh Ring-MQTT snapshots through the device's **Take Snapshot** button and
  wait for an explicit new image timestamp before saving the JPEG.
- Play Ring-MQTT Event Select recordings directly in the existing **Last
  recording** view, refreshing missing, expiring, failed, or transcoding URLs
  through Home Assistant state updates.
- Support official Ring and Ring-MQTT entities in one phone-notification
  blueprint, with the same visual inputs and notification flow.

### Changed

- Resolve recording, Live, snapshot, doorbell, and activity entities as
  independent source roles so official Ring, Ring-MQTT, and mixed setups share
  the same Ring View configuration and interface.
- Discover renamed same-device Ring-MQTT companion entities from Home
  Assistant's registry while refusing disabled or ambiguous matches.
- Keep the visual editor's sections, controls, and preview geometry consistent
  across official Ring and Ring-MQTT source profiles.
- Keep two-way audio limited to an official Ring Live camera because Ring-MQTT
  exposes one-way RTSP without a microphone return path.
- Send the phone notification immediately, then update that same alert only
  after a fresh official recording or Ring-MQTT Ding snapshot is available.

### Fixed

- Prevent Ring-MQTT snapshot saves from reporting success while persisting a
  stale image.
- Reject non-playable Ring-MQTT recording sentinels and URLs that are too close
  to expiry, with one bounded refresh attempt after a browser playback failure.
- Cancel pending snapshot and recording refreshes when the viewer closes,
  changes mode, becomes hidden, or is suspended.
- Detect rapid and repeated Ring-MQTT doorbell presses from advancing
  `lastDingTime`, `lastDing`, or entity-update timestamps while the configured
  Ding sensor remains `on`, without relying on a fixed debounce window.
- Recover a genuinely fresh Ring alert after the dashboard loads or an entity
  reconnects, while continuing to ignore stale retained MQTT state.
- Prefix the visible relative time with **Activity** so it cannot be mistaken
  for the age of an older recording selected through Ring-MQTT Event Select.
- Ignore stale, backward, malformed, and implausibly future doorbell markers,
  and avoid attaching an old notification preview after a timeout.

### Documentation

- Add a plain-language official Ring versus Ring-MQTT feature table and a
  recommended mixed-entity setup to the README.
- Explain exactly where to choose **Ding 1**, **Motion 1**, or a transcoded
  Ring-MQTT Event Select recording before opening **Last recording**.
- Align the doorbell guide with the current temporary bell and centered **Open
  live view** behavior.
- Document how to update the blueprint and configure its official Ring or
  Ring-MQTT Ding and preview sources.
- Publish the code- and test-backed analysis of the official Ring realtime
  listener failure and its recommended upstream repair sequence.

### Tests

- Pass 194 unit and component tests and 116 browser scenarios across desktop
  and phone projects.
- Cover provider parity, renamed entities, mixed sources, repeated Dings,
  reconnect freshness, timestamp normalization, snapshot refresh, Event Select
  playback, signed-URL expiry, cancellation, accessibility, and responsive
  layout behavior.

## [0.9.2] - 2026-09-12

### Fixed

- Move the Ding prompt into the shared centered viewer message area and keep it
  clear of visitor controls on phone and desktop layouts.
- Show a temporary header bell whenever a Ding arrives, but show **Open live
  view** only when Live is not actually running. The action remains available
  when an on-demand Live view is selected but still idle.
- Use one white tone for the normal header controls, leaving amber for the Ding
  bell and red for the active Live indicator.

### Tests

- Add responsive browser coverage for the centered Ding prompt, its placement,
  and its transition into Live.

## [0.9.1] - 2026-09-12

### Added

- Accept either an official Ring Ding event or a Ring-MQTT Ding binary sensor
  for the card's doorbell alert, inferring the correct transition behavior from
  the selected entity domain.

### Tests

- Cover official event semantics and Ring-MQTT `off` to `on` transitions,
  including initial, retained, reset, unavailable, and unsupported states.

## [0.9.0] - 2026-09-12

### Added

- Add an optional Live-only snapshot action to the interactive dashboard card
  and fullscreen viewer, saving timestamped JPEG files through Home Assistant's
  standard `camera.snapshot` action.
- Prefer a configured device snapshot camera, such as Ring-MQTT, and fall back
  to the Live camera when it is available.
- Add a configurable snapshot directory with `/media/ring-view` as the safe,
  Media-browser-friendly default and clear editor guidance for custom paths.

### Changed

- Rename **Viewer behavior** to **Fullscreen viewer** and organize the editor
  around Dashboard card, Fullscreen viewer, Snapshots, and the optional visitor
  features.
- Keep Recording and Live highlights as selected-view markers, including while
  an on-demand card waits for a tap or after recording playback ends.
- Start an idle recording by tapping the unobstructed camera image instead of
  covering it with a large central Play prompt.
- Use one centered viewer status treatment for snapshot, door-action, and Ring
  WebRTC feedback while keeping brief successful actions visible in their own
  controls.

### Fixed

- Keep snapshot feedback clear of the Talk and door controls on iPhone-sized
  layouts.
- Avoid duplicate success messages after a snapshot is saved.

### Documentation

- Add a concise snapshot setup guide and clarify which camera capabilities are
  general Home Assistant behavior and which features are Ring-specific.
- Refresh the README hero and visual-editor screenshots using current real Home
  Assistant captures with clean transparent rounded corners.

### Tests

- Expand unit and browser coverage for snapshot source selection, path safety,
  service failures, status layout, idle view semantics, and responsive controls.

## [0.8.1] - 2026-09-12

### Added

- Add the Ring View project camera-lens icon using its blue,
  charcoal, and white visual identity, with vector and web-ready PNG assets.

### Maintenance

- Verify the active HACS Default submission against the current dashboard
  plugin requirements and confirm that all applicable checks remain green.

## [0.8.0] - 2026-09-12

### Added

- Add an optional last-activity timestamp entity under **Card appearance**,
  showing a compact localized relative time below the camera name or by itself
  at the top left when the name is hidden.
- Accept ISO, Home Assistant input-datetime, and Unix-second or millisecond
  timestamp states, with an exact hover time and fuller screen-reader label.

### Fixed

- Let direct-recording controls fade after a paused or finished video becomes
  idle, while preserving tap-to-resume, tap-to-replay, and keyboard playback.
- Restore an interactive card immediately after returning to its Home Assistant
  dashboard view instead of waiting for the camera entity's next state update.

### Tests

- Cover timestamp parsing, localization, invalid and unavailable values, editor
  placement, name and no-name layouts, responsive widths, and separation from
  every header control on desktop and phone.
- Cover paused and ended recording-control cleanup, interaction delays, stale
  timers, replay-from-start, and desktop and phone playback behavior.
- Cover disconnecting and reinserting the same interactive card without any
  intervening Home Assistant camera-state update.

## [0.7.2] - 2026-09-11

### Fixed

- Keep long camera names clear of the mode switch and header actions at every
  supported card width, truncating the name with an ellipsis when needed.
- Reduce the inline camera-name size to 16px while retaining the 20px
  fullscreen heading.

### Tests

- Cover long camera-name geometry, truncation, control spacing, and font sizes
  across compact and wide dashboard layouts.

## [0.7.1] - 2026-09-11

### Maintenance

- Move the compatibility, testing, and rollback guides into `docs/`, and keep
  generated Playwright output out of version control.

## [0.7.0] - 2026-09-11

### Added

- Add **Control camera in card**, an optional interactive dashboard mode with
  Recording and Live tabs, playback, Talk, configured door access, and an
  explicit fullscreen button.
- Add independent dashboard startup choices to wait for a tap, play the last
  recording, or start Live muted.
- Add a separate **Door control location** choice for keeping door access in the
  fullscreen viewer or also placing it on the dashboard.

### Changed

- Start an on-demand recording by tapping or keyboard-activating the camera
  image, keeping the preview free of a large central Play button.
- Use action-specific **Open when ready** and **Unlock when ready** labels while
  an inline Live connection is starting.
- Keep the Talk and door dock at a consistent, touch-friendly size across card
  widths, with a compact loading layout at the minimum supported 12-column by
  3-row Sections size.

### Safety and lifecycle

- Keep the passive fullscreen-opening card as the default behavior and make all
  dashboard controls explicitly opt-in.
- Require a ready Live picture before enabling Live-only door actions, keep edit
  previews non-interactive, and prevent duplicate cards from opening competing
  Live sessions for the same camera.
- Stop inline media before opening fullscreen and suspend it while the card is
  not visible.

### Documentation

- Reorganize the README around a short setup path, the two dashboard behaviors,
  common configurations, and current visual-editor screenshots.
- Expand the configuration and door-access guides with option comparisons,
  safety guidance, examples, and visitor-control state explanations.

### Tests

- Cover interactive startup, door readiness and placement, fixed control sizing,
  minimum card geometry, inline/fullscreen handoff, duplicate Live sessions,
  and desktop and iPhone layouts.

## [0.6.3] - 2026-09-11

### Fixed

- Hide the browser's native video surface while a direct recording is still
  loading, preventing its buffering indicator from appearing underneath Ring
  View's loading spinner.

### Tests

- Verify the pending recording surface stays hidden while the Ring View loader
  remains visible on desktop and phone.

## [0.6.2] - 2026-09-11

### Changed

- Match the visitor-action dock's 6 px horizontal outer inset to the spacing on
  both sides of the divider, improving optical balance without changing the
  compact phone layout.

### Tests

- Verify the combined dock's outer padding and viewport containment on desktop
  and phone.

## [0.6.1] - 2026-09-11

### Changed

- Make the combined Talk/door dock a true segmented control: the sides next to
  the divider are flat while only the two exterior ends remain rounded. A
  balanced gap keeps the divider clear, while a single remaining action
  continues to render as a fully rounded pill.

### Tests

- Verify the combined and single-action corner geometry on desktop and phone.

## [0.6.0] - 2026-09-11

### Added

- Add opt-in door access for a Home Assistant `lock.*` entity, with safe hold
  confirmation, `unlock` or supported latch-opening actions, and configurable
  Live-only or all-view visibility.
- Add an optional binary door-contact sensor. When configured, the icon reflects
  the physical closed, open, or unknown state; an open door replaces the action
  with a disabled **Door open** status.
- Add a unified visitor-action dock that places Talk and door access in one
  balanced control with a subtle divider and automatic single-action fallback.

### Changed

- Release door access with opt-in configuration and safety defaults.
- Remove the redundant Talk-layout option: Talk and door access merge whenever
  both are available, and the layout collapses automatically otherwise.
- Expand the README and door-access guide with state/icon and configuration
  tables that explain the optional contact sensor and every safety state.

### Tests

- Cover configuration, lock capabilities, physical contact states, state/icon
  transitions, confirmation, service errors, responsive layout, and Talk/door
  integration in 115 unit and 72 desktop/phone browser tests.

## [0.5.11] - 2026-09-07

### Changed

- Move **Enable two-way audio** from **Doorbell features** to **Viewer behavior**,
  directly below **Start Live muted**, since talkback is useful on cameras without
  a doorbell too. Existing settings, playback, and viewer controls are unchanged.
- This stable release does not include the temporary playback diagnostic panel.

## [0.5.10] - 2026-09-07

### Fixed

- Recognize replacement recording players after returning from the background;
  ignore late playback promises from closed viewers or previous media sessions.
- Release local media immediately and show Live recovery controls even when the
  backend subscription or unsubscribe acknowledgment is still pending.
- Defer WebSocket listener removal until after Home Assistant finishes dispatch,
  without delaying microphone shutdown or skipping another disconnect listener.
- Preserve doorbell alerts' original expiry across card detach/reinsert, and
  avoid opening Live for an expired alert when browser timers were throttled.

### Changed

- Scope recording playback attempts to their video element, consolidate repeated
  attempt resets, and remove the unused initial-mode helper, redundant talk-button
  disabled condition, and unreachable native-audio fallback state/translations.
- Keep native candidate fallback in Home Assistant's camera renderer; retain
  Ring View's actual recording/WebRTC muted-playback fallbacks and bounded recovery.

### Tests

- Reproduce lifecycle failures before fixing them, including delayed recording
  success/rejection, repeated backgrounding, stalled subscription cleanup, and
  doorbell expiry before and after reinsertion.
- Match HA's live-array event dispatch in the browser fixture, and verify Retry,
  advancing video frames, and fresh talk presses while old cleanup is pending.

## [0.5.9] - 2026-09-07

### Changed

- Try one muted automatic Live recovery after a frontend reload, once the page
  is visible and Home Assistant's signaling connection is ready. Keep Resume
  available if the attempt fails or times out, without automatic retry loops.
- Preserve the connected player and its centered Resume control when iOS blocks
  autoplay. Resuming playback does not create another camera session.
- Cancel pending recovery on Close, mode changes, unavailable cameras, or page
  exit. A persisted page-cache return can recover without restoring a talk press.

### Tests

- Reproduce the missing automatic recovery before implementing it, then verify
  moving, muted video after reload in both orientations without any new gesture.
- Cover blocked autoplay, failed automatic connections, manual fallback, hidden
  or offline startup, stale events, listener cleanup, and microphone safety.

## [0.5.8] - 2026-09-07

### Fixed

- Restore Live after a frontend reload with a centered Resume live view button
  over the camera still, without an automatic connection or retry loop.
- Start one fresh Ring session on Resume and keep autoplay rejection separate
  from connection failure: a connected stream can wait for Play without timing out.
- Stop replaying stale WebRTC offers when Home Assistant reconnects, release
  microphone access immediately, and require a new talk press after resuming.
- Show talkback only after playback is ready and keep the Play control reachable
  by keyboard without overlapping loading or error messages.

### Tests

- Reproduce double autoplay rejection, stale session replacement, and reload
  recovery failures before changing the player.
- Add a local camera fixture using real WebRTC peers and advancing video frames
  for browser tests of both orientations, reconnection, and microphone cleanup.
  Home Assistant signaling and the microphone source are simulated; these tests
  do not replace validation with Ring hardware in the iOS Companion app.

## [0.5.7] - 2026-09-07

### Fixed

- Preserve the application-owned camera dialog and its exact media player when
  a responsive Home Assistant layout recreates a matching Ring View card.
- Adopt the replacement card as the dialog's focus target without dispatching
  another `show-dialog` request or restarting video, incoming audio, or
  talkback.
- Keep a restored viewer in one centered reconnecting state while a discarded
  Companion Web View's Ring session closes, then retry with bounded backoff
  without overlapping stale error or talkback controls.

### Tests

- Add deterministic desktop and iPhone/WebKit regressions for card recreation,
  Ring teardown races, and portrait-to-landscape frontend reload recovery.

## [0.5.6] - 2026-09-07

### Fixed

- Restore Ring live video muted after a Companion Web View rebuild so iOS does
  not reject audible autoplay when no fresh tap exists, while normal opens
  continue to follow the configured audio preference.
- Wait for Ring's video track before starting the media element when audio
  arrives first, matching Home Assistant's native camera playback sequence.

## [0.5.5] - 2026-09-07

### Fixed

- Let a discarded Companion Web View release its Ring live session before the
  restored viewer reconnects, then retry once with a short backoff if Ring is
  still finishing the previous session.
- Keep reconnecting, failure, and talkback status surfaces mutually exclusive
  so an error never overlaps a stale Connecting message or disabled talk button.

## [0.5.4] - 2026-09-07

### Fixed

- Restore an open viewer after the iOS Companion app rebuilds its Web View
  during rotation, following Home Assistant's native camera More info pattern.
- Restore the matching camera pair, selected Recording or Live mode, and any
  still-active doorbell notice without reopening a different Ring View card.
- Stop an active talk press, microphone track, and peer connection before the
  old frontend is discarded, then recreate the talkback controls with the new
  live session.
- Remove the recoverable viewer URL state on Close, browser Back, and normal
  navigation so a dismissed camera does not reopen.

### Tests

- Add full frontend-reload regression coverage at iPhone portrait and landscape
  sizes, including the Hold to talk control and URL cleanup.
- Add unit coverage for camera matching, mode and doorbell restoration,
  unavailable-camera errors, and microphone/peer cleanup.

## [0.5.3] - 2026-09-07

### Changed

- Open the camera viewer through Home Assistant's application-level dialog
  manager so responsive dashboard relayouts and card remounts do not interrupt
  an active recording, live view, or talkback session.
- Delegate browser-history ownership to Home Assistant while retaining Ring
  View's focus handling, Escape behavior, visibility safety, and deterministic
  media cleanup.

### Fixed

- Keep the viewer open when a phone or tablet rotates between portrait and
  landscape in a responsive Sections dashboard.
- Continue updating unavailable-camera errors and doorbell alerts after the
  originating dashboard card has been moved or recreated.
- Keep all microphone errors brief by removing the redundant video-connection
  sentence.

### Tests

- Add unit and desktop/mobile browser regression coverage for globally owned
  dialogs, card removal during an active stream, orientation changes, current
  error messages, and final stream cleanup.

## [0.5.2] - 2026-09-07

### Fixed

- Center talkback status messages in portrait and landscape, hide them after the
  same brief interval as the video controls, and shorten the HTTPS notice.

## [0.5.1] - 2026-09-07

### Changed

- Group dashboard image-source settings together in a dedicated visual-editor
  section and reveal the snapshot camera and capture-time fallback only when
  the selected source needs them.

### Fixed

- Show Hold to talk only for a streaming camera from Home Assistant's official
  Ring integration. Unsupported live entities now retain native video and any
  incoming-audio playback instead of mounting a nonfunctional talkback player.
- Keep the HTTPS/talkback status message above the low Hold to talk control on
  portrait phones, including when the message wraps to a second line.
- Explain that two-way audio needs an HTTPS Home Assistant connection while
  leaving video connected on an HTTP internal connection.

### Documentation

- Clarify that Companion apps using an HTTP internal URL on home Wi-Fi must use
  an HTTPS internal URL or the HTTPS Home Assistant Cloud connection for
  talkback.
- Clarify that talkback requires the official Ring `live_view` entity;
  Ring-MQTT can provide the optional snapshot but its RTSP camera path does not
  carry Ring View's microphone audio back to the doorbell.

### Tests

- Add regression coverage for the insecure-connection explanation and for
  keeping the portrait status message clear of the talkback control.
- Add visual-editor coverage for the progressive dashboard-preview fields.
- Add editor, unit, and desktop/mobile browser coverage for official-Ring
  talkback capability detection and unsupported-camera fallback.

## [0.5.0] - 2026-09-06

### Added

- Add an optional device snapshot camera for Ring-MQTT and other integrations.
- Add dashboard preview choices for the device snapshot and the newest snapshot
  or recording, with a configurable fallback when capture times cannot be
  compared.
- Read Ring-MQTT's explicit snapshot `timestamp`, recognize other explicit
  capture-time attributes, and follow snapshot timestamp or recording ID
  changes received while the dashboard is open. The viewer remains limited to
  the existing Recording and Live modes.

### Fixed

- Keep the camera viewer at full viewport height on short landscape phones so
  the media no longer collapses to a thin line.
- Move Hold to talk closer to the video edge on desktop and mobile, without
  applying portrait phone safe-area padding to a centered media frame.

### Tests

- Make the orientation regression test assert that the camera renderer and a
  meaningfully sized media frame remain visible, in addition to checking the
  controls.
- Add timestamp parsing, fallback, availability, source-switching, two-mode
  viewer, and talkback-position coverage.

## [0.4.5] - 2026-09-06

### Fixed

- Make the MIT license badge and its link render reliably in the HACS
  repository preview by serving both from absolute repository URLs.

## [0.4.4] - 2026-09-06

### Fixed

- Make the documentation images render in the HACS repository preview by using
  absolute GitHub image URLs.

### Changed

- Build every GitHub release description from its matching changelog section
  so the release explains what changed instead of only linking to a comparison.

## [0.4.3] - 2026-09-06

### Changed

- Lower the hold-to-talk control toward the otherwise unused center of the
  native media bar while preserving mobile safe-area clearance.

## [0.4.2] - 2026-09-06

### Documentation

- Remove the built-in outer gutter from the visual configuration screenshot so
  it uses the same full content width as the surrounding configuration text.
- Give the lead viewer screenshot consistent rounded corners, a subtle neutral
  shadow, and true transparency without the previous colored edge fringe.

## [0.4.1] - 2026-09-06

### Documentation

- Update the lead viewer image with the released hold-to-talk control and a
  matching set of mode and audio callouts.
- Restore the visual configuration screenshot with the current grouped editor,
  two-way audio switch, doorbell event picker, and dashboard preview.
- Tighten the opening description to focus on the unified Ring camera
  experience.

## [0.4.0] - 2026-09-06

### Added

- Add optional two-way audio that keeps live video, incoming audio, and
  push-to-talk on one WebRTC session through Home Assistant's official Ring
  live-view entity.
- Insert microphone audio into the existing connection only after explicit
  permission, without sending a second offer or restarting video.
- Add an optional doorbell event entity that displays an incoming-ring alert
  without starting or replacing the camera stream.
- Add a native Home Assistant notification blueprint for immediate doorbell
  alerts, one-tap Ring View access, duplicate suppression, and a recording
  preview update when Ring finishes processing the new clip.

### Safety

- Keep video connected if microphone permission or track insertion fails.
- Stop microphone transmission on pointer cancellation, focus loss, or when the
  page becomes hidden.
- Let temporary WebRTC disconnections recover without deliberately replacing
  the session.

### Changed

- Replace the separate microphone activation step with one hold-to-talk
  control that requests permission on the first hold.
- Hide the persistent connected status pill so it does not cover the camera
  timestamp; retain status messages for connection progress and problems.
- Add two-way audio and doorbell awareness to the standard `custom:ring-view` card and visual editor.

### Documentation

- Document the stable Doorbell features editor group, hold-to-talk behavior,
  complete YAML options, and one-click notification blueprint import.
- Remove the outdated visual-editor screenshot that predated the new group.

## [0.3.7] - 2026-09-06

### Documentation

- Add camera-surveillance privacy and legal guidance, including a reference to
  the European Data Protection Board's video-device guidelines.

## [0.3.6] - 2026-09-06

### Changed

- Remove the redundant view-mode icon from configured dashboard cards and
  remove its visual-editor option; mode switching remains in the detail viewer.

### Documentation

- Use the approved annotated real-camera viewer image in the README.
- Replace the configuration reference image with a clean, transparent rounded
  crop and a current dashboard preview without the removed mode icon.

## [0.3.5] - 2026-09-06

### Changed

- Use the bundled synthetic entrance scene in Home Assistant's card picker so
  opening the catalog never displays or requests a user's camera image.
- Remove the view-mode icon from the picker preview, where it is neither a
  status nor an available action.
- Keep configured dashboard cards on their selected real camera preview,
  including while editing a dashboard.
- Remove the demo-only Live label so the synthetic preview matches the real
  dashboard card more faithfully.

### Documentation

- Replace the private-camera screenshot gallery with one privacy-safe,
  annotated synthetic viewer guide using precisely aligned callouts.
- Add a contents list and identify which configuration options are available
  in Ring View's Config tab, Home Assistant's Layout tab, or handled
  automatically.

## [0.3.4] - 2026-09-06

### Documentation

- Remove captured dashboard pixels from outside every screenshot's rounded
  corners so the gallery sits cleanly on light and dark README backgrounds.
- Trim stray edge pixels from the configuration screenshot and preserve its
  dialog shape with a transparent, consistently rounded frame.

## [0.3.3] - 2026-09-06

### Documentation

- Replace the synthetic README images with carefully cropped, normalized
  screenshots of the real dashboard card, recording view, and live view.
- Group the product screenshots directly below the introduction and add the
  visual editor screenshot to the configuration reference.

## [0.3.2] - 2026-09-06

### Documentation

- Keep the one-click HACS button exclusively in the installation section to
  remove the duplicate call to action from the introduction.

## [0.3.1] - 2026-09-06

### Documentation

- Rebuild the README around Ring View's unified two-entity workflow and the
  problems it solves beyond a single native camera card.
- Add the official one-click HACS repository button and a concise installation
  path.
- Document every flat Ring View option, accepted value, default, and standard
  Home Assistant grid field.
- Move development details into the dedicated testing guide and keep release
  recovery in its own document.

## [0.3.0] - 2026-09-06

### Added

- Restore focused flat options for remembering the last selected view,
  recording autoplay, the dashboard preview source, and the view icon.
- Add English and German labels, choices, and contextual help for every
  restored option.

### Changed

- Make **Show camera name** control the name consistently in both the dashboard
  card and the detail viewer.
- Move the optional dashboard name to the top left to match the detail viewer
  and remove the former bottom gradient label.
- Preserve an accessible generic name for the detail dialog when the visible
  camera name is disabled.
- Keep stream timeout, retry, hidden-tab suspension, native controls, and
  Escape behavior automatic instead of exposing technical or safety switches.

## [0.2.1] - 2026-09-06

### Added

- Add English and German translations for the visual editor, card tooltips,
  viewer controls, loading and error states, warnings, and accessibility
  announcements.
- Follow Home Assistant's active BCP 47 language setting, including regional
  German variants such as `de-DE`, `de-AT`, and `de-CH`, with English as the
  fallback for unsupported languages.
- Reuse Home Assistant's own shared translation for common UI text where the
  frontend exposes it, while keeping complete bundled translations for reliable
  custom-card rendering.

## [0.2.0] - 2026-09-06

### Changed

- Redesign the visual editor around Home Assistant's native form language: keep
  the two camera selectors visible and group viewer behavior and card appearance
  into compact icon-led expandable rows.
- Remove the editor's duplicate dashboard preview because Home Assistant already
  provides the authoritative live preview beside the form.
- Replace the large custom settings cards and warning styling with native
  `ha-form` expandable sections and `ha-alert` warnings.
- Reduce the public configuration to the meaningful flat options:
  `default_mode`, `live_muted`, `show_name`, `name`, `aspect_ratio`, and
  `fit_mode`.

### Removed

- Remove the nested `preview`, `appearance`, `viewer`, and `performance`
  configuration groups without backward compatibility.
- Remove remembered-mode storage, configurable autoplay, preview-source and
  view-icon switches, media-control and Escape switches, and technical stream
  tuning from the visual editor and public configuration.
- Remove the distortion-prone `fill` image mode.

## [0.1.13] - 2026-09-06

### Fixed

- Preserve Home Assistant's native hover-to-reveal media controls across the
  entire live image while continuing to suppress accidental surface clicks.

## [0.1.12] - 2026-09-05

### Fixed

- Let Home Assistant's WebRTC live video fill the entire Ring View media frame
  instead of exposing a stale poster strip below it.
- Keep the live image surface passive so incidental clicks do not pause the
  stream, while preserving access to the native media control strip.

## [0.1.11] - 2026-09-05

### Changed

- Replace the dashboard preview's labeled mode pill with a compact icon-only
  indicator.
- Use one consistent mode language everywhere: a history icon for the last
  recording and a Home Assistant-themed red dot for Live.
- Keep the Live dot clean and solid, with only a subtle dark separation shadow
  instead of a contrasting white keyline.
- Rename the editor setting to **Show view icon** and include the selected mode
  in the card's accessible label and browser tooltip.

## [0.1.10] - 2026-09-05

### Changed

- Replace the labeled Recording/Live pill with two compact, centered icon tabs
  aligned to the close control and labeled with native browser tooltips.
- Leave audio and fullscreen exclusively to Home Assistant's native media bar,
  removing the duplicate overlay buttons.
- Remove the obsolete `appearance.switch_position` and
  `viewer.show_fullscreen` configuration options.
- Restyle the close control to match Home Assistant's plain icon-button
  treatment while retaining its 44-pixel accessible target.

## [0.1.9] - 2026-09-05

### Changed

- Match Home Assistant's native still-camera preview behavior by requesting a
  signed camera-proxy thumbnail sized for the rendered card and screen pixel
  density.
- Refresh dashboard thumbnails every ten seconds only while the card and browser
  tab are visible, and request an updated size after the card is resized.
- Keep the dashboard strictly still-image-only; recording and live renderers are
  still mounted exclusively inside the opened viewer.

## [0.1.8] - 2026-09-05

### Added

- Show the same persistent Mute/Unmute button for last-recording playback as
  live view, without restarting the recording when its audio state changes.

## [0.1.7] - 2026-09-05

### Fixed

- Start direct last-recording playback with audio instead of forcing it muted.
- Retry the same recording muted only when the browser rejects audible autoplay,
  while retaining native media controls so the user can enable sound.

## [0.1.6] - 2026-09-05

### Changed

- Start Ring live view with audio enabled by default, matching Home Assistant's
  native camera viewer. If the browser rejects playback with audio, retry muted.
- Keep an already-negotiated audio track across mute/unmute actions so sound
  returns immediately without starting another Ring session.

## [0.1.5] - 2026-09-05

### Fixed

- Recreate a muted WebRTC live renderer when the user enables audio so Home
  Assistant retains the arriving audio track, matching its native camera
  viewer behavior.
- Do not report a muted WebRTC session as having no camera audio, because Home
  Assistant intentionally omits audio tracks while that player is muted.

## [0.1.4] - 2026-09-05

### Fixed

- Listen for live audio/video capability reports on both Home Assistant's
  camera-stream host and its shadow renderer, and expose a precise accessible
  audio status after connection.

## [0.1.3] - 2026-09-05

### Fixed

- Play a Ring recording from its temporary native video source first so the
  original timestamps are preserved instead of being re-timed by MJPEG.
- Fall back to Home Assistant's native camera renderer when the temporary
  recording URL cannot play.
- Propagate Home Assistant's live-stream audio capability report and announce
  when an audio track is available.

## [0.1.2] - 2026-09-05

### Fixed

- Detect a native MJPEG image that loads before the adapter can subscribe to
  Home Assistant's `load` event, avoiding an incorrect permanent spinner.

## [0.1.1] - 2026-09-05

### Fixed

- Let Home Assistant finish its native WebRTC/HLS-to-MJPEG fallback instead of
  treating a failed preferred stream candidate as a final recording error.

## [0.1.0] - 2026-09-05

### Added

- Still-only dashboard preview with native card styling and optional name/mode badge.
- Accessible responsive viewer with recording/live segmented control.
- Isolated native `ha-camera-stream` adapter with lazy loading and compatibility fallbacks.
- Single-stream lifecycle enforcement, hidden-tab suspension, browser-history close, timeout, and one automatic live retry.
- Fullscreen, audio mute, keyboard, focus-trap, reduced-motion, and safe-area support.
- Visual Home Assistant editor with camera entity selectors and capability warnings.
- HACS metadata, unit tests, Playwright browser tests, release workflow, compatibility notes, and rollback instructions.
