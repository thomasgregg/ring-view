# Testing and development

Use Node.js 22.12 or newer to match the Node 22 validation environment.
Vite also supports Node 20.19 or newer in the 20.x series. Install the locked
dependencies with `npm ci`. For browser tests, run
`npx playwright install chromium webkit` (add `--with-deps` on Linux if needed).
For the [blueprint checks](#recording-timestamps-and-notification-freshness),
use a Python virtual environment with the test dependencies installed.

The production artifact is `dist/ring-view.js`. The browser suite uses a local
demo harness with mocked camera elements for interface behavior and renderer
teardown. The recovery fixture also connects real browser WebRTC peers and checks
advancing video frames in Chromium and WebKit. Home Assistant signaling and the
microphone source are simulated; no Ring session or physical microphone is used.
These checks do not replace Companion app testing against a real Ring camera.

The gesture-free recovery test uses fresh browser contexts, disables trace DOM
snapshots, and waits for the fixture to report six decoded video frames before
inspecting the page. This is intentional: Playwright's page evaluation (including
trace snapshots) can grant simulated user activation. The attached proof records
no activation at startup, playback, or after the moving frames; other recovery
tests retain normal failure traces.

## Switcher appearance and keyboard focus

- Switch between **Last recording** and **Live** with a pointer in both dashboard toolbars and the expanded viewer. Check that the selected circle has a neutral fill without a colored ring in light and dark themes. The overlay should stay translucent.
- Navigate with the arrow keys and check for a visible focus ring. Tab away and check that the ring disappears while the selected circle remains. Verify the switcher and touch targets keep their size.

## Adaptive dashboard actions

- Check that the name and recording age start 12 px from the dashboard toolbar edge. Recording age has no dot. Live retains its green dot. In the expanded viewer, check the native close button and title spacing, then use Shift+Tab and Escape.

- Check both toolbars at 376, 460 and 560 px with a long title, a switcher, History, Snapshot and Picture-in-picture. The switcher should stay centered even during a ring. Expand remains visible at every width.
- Open **More actions** with a click and with Arrow Down. Verify both snapshot actions are directly available on narrow cards. Check that the native desktop Chromium recording menu is the only menu offering PiP during native Live and recording playback. Check the disabled Picture-in-picture row and its tooltip before playback. Check the right edges, scroll on short cards and press Escape to return focus to the trigger. Reopen the menu and select Recording history. Check that Back returns to the dashboard.
- Resize the card with the menu open. Check that actions move back into the toolbar, the editor matches and no menu is left behind when its trigger disappears.

## Bottom toolbar

- Select **Bottom toolbar**. Verify the toolbar is below the picture in the editor and saved card, including a narrow card with a long title and an incoming ring. Check that the snapshot menu opens upward within the picture and closes on Escape.
- Open the expanded viewer and check that its toolbar stays at the top. Close it and check the dashboard toolbar returns below the picture. Compare both positions with automatic height and a fixed three-row grid.

## Switcher sizing

- Compare **Overlay**, **Top toolbar** and the expanded viewer on desktop and phone. Switch between Last recording and Live. The pill should stay 84 × 42 px with centered icons and a 36 px selection circle including its outline. Check that the entire 44 or 48 px button responds to taps, including outside the visible circle.

## Camera status

- Compare **Top toolbar** and the expanded viewer. Verify the same second line for recording age, loading, connecting, reconnecting and Live. Leave the stream idle for several seconds. The green Live indicator should remain visible while the stream is ready. Check that the default **Overlay** confirmation still fades.
- Select the status on native expanded Live to open HA stream information. Look for duplicate badges during zoom, Talk and door holds. Switch to HA video fullscreen and back. Its own badge should only appear in video fullscreen.
- Check dark and light card corners in the editor and dashboard, including with the name hidden.

## Top toolbar

- Enable **Show camera controls**, switch between **Overlay** and **Top toolbar**, then save. Verify the editor and saved card agree. Check both themes and narrow cards with a long camera name.
- Try automatic height and a three-row Sections card. Check the recording age, Live snapshot menu, PiP, doorbell alert, status badges and fullscreen return. Confirm native playback controls and visitor actions stay on the video.
- Disable controls and check that no empty toolbar remains.

## Camera setup and notifications

Use the [release notes](../CHANGELOG.md) and [player support table](compatibility.md#where-controls-are-available) as the expected behavior. The following are manual checks.

- Compare a single stream, a recording-only card, a still and an [older pair](entities.md#existing-cards-with-an-explicit-pair). Check detected, pinned and disabled sources after an editor save. Verify that changing the primary channel clears the old lock and contact.
- Compare the Snapshot and Picture-in-Picture icons in the editor’s Live preview with the saved card once Live is ready. Check sizing, alignment, tooltips and hover styling in the overlay, both toolbars and the expanded viewer. The preview icons should skip keyboard focus and remain inactive when clicked.
- Check the illustrated picker and the editor still in light and dark themes in English, German and French. Simulate a ring and open the fullscreen preview. Confirm no stream, microphone request, door operation or manual snapshot occurs.
- Exercise PiP in Live and Last recording, then return to the same player. Check pinch, modified scroll, drag and reset on native expanded Live. Repeat with Fill, fullscreen Live muted and the PiP button hidden, one change at a time. Expect fallback controls without zoom.
- Confirm a Ding attribute update without a new press stays silent. Try a newer Ding timestamp while the sensor remains on. Choose the [card camera](notifications.md#entity-inputs). Open notification actions from a closed and an already visible dashboard. Repeat with competing cards, stale parameters, a delayed camera and a temporarily offline timestamp sensor.
- Compare the first dashboard image with Picture Entity in light and dark themes. Test a narrow overlay, both toolbars and a passive preview. Delay a still, rotate its token twice, fail a request and restore it. Check for one small HA spinner on first load, no blank frame or size change during refresh, and no old image after switching cameras. Start Live before the first image arrives and check that only playback feedback remains.
- Ring View keeps its own still requests for sized signed paths and recording revisions. It uses `ha-spinner` and `ha-camera-placeholder` when registered. Check the localized text fallback with those components absent.
- Remove the card during preview refresh, change unrelated sensor states and verify that detached images stop refreshing. Check the active camera still updates.

The numbered viewer checks below trace the earlier 0.16 design work. Use the current support table for shipped features.

## Viewer beta 7

- Compare dashboard and expanded buttons against the [camera player](https://github.com/home-assistant/frontend/blob/20261125.5/src/components/camera/ha-camera-player.ts), [icon button](https://github.com/home-assistant/frontend/blob/20261125.5/src/components/ha-icon-button.ts) and [neutral button](https://github.com/home-assistant/frontend/blob/20261125.5/src/components/ha-button.ts) from HA Core 2026.12.2. Check the 42 px surface and 22 px glyph. Ring View overlay buttons should have no white border, including over dark video and in the editor. Verify that keyboard focus remains visible. Compare the rendered filters too. In Chrome on HA 2026.12.2, the installed buttons have no backdrop blur. At 333 × 333 px, check that the browser mute control clears Open with the pointer over the picture. At default spacing, measure 8 px between painted edges.
- Check 319, 320, 333, 343 and 344 px dashboard widths with English, German and French. Verify 13 px of clearance at each end of the button face when labels are shown. Check keyboard focus, touch without hover, a stationary pointer, moving off the button, disabled controls and simulated holds. Active Talk and door progress must retain their own colors.

## Viewer beta 6

- At 320, 326, 390 and 600 px, check the plain dashboard name and age. Measure the 20 px and 16 px line boxes. Confirm the snapshot and expand paths are centered in the 42 px faces, including with PiP below Expand. Check that the selected tab stays fixed and the bell never shifts a button.
- Check that Connecting, Live and single-line feedback are 28 px tall and centered on the dashboard picture. Live should clear after about 1.5 seconds, even with reduced motion. Hold Talk through the first native reconnect and again without leaving Live. Verify the active microphone button, no centered Talking or Live pill while speaking, and no Live flash on release. The expanded viewer keeps its Talking indicator. Check the centered passive doorbell alert and the 42 px PiP marker.
- Verify native Talk and door height before and after the player loads. Compare the badge centers while transmitting. Verify Live stays at the same top inset during zoom and reset. Hover over Talk and the door control. Check that the native status stays visible while other HA controls fade, during a microphone request, while transmitting and during a door hold. Move away and release, then check normal auto-hide. Check that Talk and simulated door holds have no pale flash in either layout. Zoom and rotate the phone and verify fallback wrapping when space runs out.
- In both recording views, check that the camera button appears only with a readable frame and stays unavailable during seeks. Confirm PiP remains in the expanded header and returning from PiP keeps the recording tab selected.
- Confirm that one-tap Live save and dashboard scroll gestures still work.

## Viewer beta 5

- In native expanded Live, verify that idle, mouse leave and touch toggle hide the buttons. Verify that a reveal tap over the former door position cannot call the door service, even with hold disabled. Check hover, keyboard focus, active holds and pending permissions. Verify that hiding and showing controls preserves the stream.
- On dashboard previews and interactive cards, compare the left edges of the title, clock and Live dot. Check narrow widths, icon-only mode and hidden names. Confirm one-line download and separate HA save.
- Check feedback for HTTP, denied microphone permission, failed door operations and snapshot errors. Check that the warning and success areas leave the native stream badge clickable. Repeat with forced colors and reduced motion.

## Viewer beta 4

- Compare normal expanded Live with HA camera More Info. Check one stream, one badge, zoom by double-click and pinch, drag, reset, audio, PiP return and fullscreen exit. Check the first and second microphone hold, including a release during permission prompts. Use a test camera and simulated door services.
- In a regular browser, test an insecure local origin and a trusted HTTPS origin. Confirm that the HTTPS hint is visible with labels hidden on HTTP and that no microphone request starts there.
- Simulate an unavailable camera at restore. Verify a bounded wait, one muted recovery, timeout with Retry and alternate mode, and cancellation on close or mode change. Check a normal camera outage separately.
- Check recording playback, muted startup, hidden PiP, non-contain fit, an unavailable native player and Ring View WebRTC for unchanged fallback behavior.

## Viewer beta 3

1. Reload two interactive cards with Recording selected. Use automatic playback on one and on-demand on the other. The first should offer PiP once the video is eligible. The second should show dimmed PiP and stay idle until tapped. Check that tapping the disabled button starts no player. Tap the picture directly, without changing tabs, then compare the PiP and Expand positions before loading, during loading and after playback starts. Repeat with Live, blocked PiP and the button setting off.
2. Delay startup and verify a single loading message. In Overlay, the timestamp stays under the name while loading. In either toolbar, check that the age replaces Loading when playback is ready. Test hidden names, unavailable timestamps and narrow columns with PiP. Switching modes should keep the name and tabs still. Confirm the green Live badge disappears on failure, suspension and Resume. Check English, German and French, including reduced motion and a short dashboard card.
3. On a PiP-capable dashboard using HA native talkback, observe first Talk and recovery. Confirm a fresh image, one audible source, no extra session and no green Live during a detected empty-video interval. A permission prompt alone should not change the video status.
4. Force a real native reconnect. Check for a single Reconnecting badge, a retained poster where available and no central ring. Repeat on first Talk, later holds and a genuine interruption. Record the browser, frontend, provider and whether the same player recovered. Keep camera images and signed URLs private.

## Picture-in-picture checks

The PiP tests simulate browser events and verify video ownership, source
changes, error recovery, microphone cancellation and offscreen cleanup. The
browser suite measures header alignment and tap targets with all three
languages, optional snapshots, a ringing doorbell and narrow card widths.
The tests measure painted icon centers, spacing and loading positions.
Chromium uses a canvas video and the browser’s PiP API for both layouts
when available.

In **Appearance**, disable **Picture-in-picture button**. Check
that the button disappears while loading and during playback in both views.
Turn it back on and confirm that the other buttons stay aligned.

For a device check, use a recording and both Live talkback providers. Enter
PiP from the interactive card and expanded viewer. Check mute state, scroll
out of view, switch tabs and return. Confirm the same session continues.
Check that the expanded viewer disappears, the dashboard responds and
**Return to viewer** restores the same video. Close PiP with the tab hidden
and confirm that returning to it leaves the dashboard clear.
From expanded Live, enter PiP with a loaded poster. Verify that neither the
poster nor video covers the dashboard. Navigate to another dashboard in
the same tab. Check for moving video in PiP, then close it there and verify
that the original dashboard stays closed.
Repeat from inline Live in Chrome with native two-way audio. Check that the
card immediately shows **Return to viewer** and hides all visitor controls.
Switch dashboards and back. Verify that the original video keeps playing,
its timer advances and no connecting message appears. Select **Return to
viewer** on an on-demand card and confirm that the same session continues.
With the Document PiP fallback, expect a reconnect after the card is removed.
Repeat with a recording in the expanded viewer.
Exit once from the system window and once from the card. Repeat while a Talk
permission prompt or door hold is pending. Confirm neither action continues.
Test a second camera, a stream interruption and leaving the dashboard.
Check the iOS Companion app independently from Safari.

## Automated checks

Run before every release:

```bash
npm run check
npm test
python tests/notification_timestamp_test.py
npm run test:browser
npm run build
```

The command above runs all browser projects. The [Validate workflow](../.github/workflows/validate.yml)
runs four jobs concurrently on main and beta branch pushes, pull requests, and
manual runs. One checks types, unit tests, blueprints, the build and HACS.
Two split the full desktop suite by test, and the fourth runs the phone tests
for native talkback, French, picture-in-picture, notification navigation and dashboard toolbars. A failed job leaves the
other jobs running. New runs supersede older ones on the same branch or PR.

To reproduce the browser jobs locally, run each command separately.

```sh
npm run test:browser -- --project=desktop --fully-parallel --shard=1/2
npm run test:browser -- --project=desktop --fully-parallel --shard=2/2
npm run test:browser -- --project=phone --fully-parallel tests/browser/native-talkback.spec.ts tests/browser/french.spec.ts tests/browser/picture-in-picture.spec.ts tests/browser/notification.spec.ts tests/browser/dashboard-toolbar.spec.ts
```

[Release](../.github/workflows/release.yml) accepts a successful latest push or
manual Validate run for the exact tagged commit. Otherwise it runs the same
four jobs on the tag before publishing. To avoid a second run, wait for branch
validation to pass before pushing the tag.

In the card picker, check for the porch illustration and no camera requests. In the editor, switch cameras and tabs with automatic playback enabled. Confirm only still images are requested, including in fullscreen. Hide the tab, simulate an unavailable camera, then restore it. Verify the porch fallback clears when the still succeeds and no microphone, stream or device action starts.

Language tests verify that every translation file is registered, has the same keys as English, and preserves placeholders such as `{name}` and `{time}`. To add a language, copy `src/translations/en.json` to the new language code, translate its values, and register it in `src/localize.ts`. Check the editor and viewer with a regional locale, for example `/demo/?lang=fr-CA&activity=1`.

The unit suite covers configuration defaults and validation, manual snapshot
source selection, paths, timezone-aware filenames and service feedback,
snapshot timestamp parsing and freshest-preview fallbacks, official and
Ring-MQTT last-activity timestamp formats, sibling resolution and localization,
Ring-MQTT on-demand snapshot discovery and event-driven refresh waits,
Ring-MQTT Event Select identification, signed-URL expiry, event-driven recording
refresh and cancellation, newest-versus-selected recording behavior,
camera-poster selection, automatic media dimensions, fixed and automatic grid
height, native editor structure and progressive dashboard fields, labelled and
icon-only visitor actions, entity and talkback capability states,
unsupported-camera fallback, doorbell alerts, timeout invalidation,
passive-dashboard privacy, single-renderer switching, close teardown,
disconnect teardown, single-offer two-way audio, press-to-talk muting,
interrupted microphone permission, and insecure-connection guidance.

Browser tests check that **Talk**, **Open** and **Unlock** fit in English, German and French. They compare the rendered text width with the available space, check the full tooltips and accessible names, and verify that the inline card switches to icons at 319 px.

The WebRTC reconnect test stalls a video request in Chromium and checks the
rendered pixels before, during and after the Home Assistant reconnect overlay mounts. During the overlay neither loading ring should be visible.
It also checks that the original video element and its controls stay in place.

The browser suite additionally covers the unobstructed on-demand image start
surface, automatic starts, door-location and Live-readiness gating, separate
Talk and door controls, labelled and icon-only presentation, matching distances
from each button edge to its content, matching disabled icon and label colors,
stable button positions as Live connects, a steady Talk label and changing
accessible instructions while requesting the microphone and speaking, narrow-card label removal, theme colors for Talk and door progress,
reduced motion, inert edit previews, duplicate inline cards, and
inline-to-fullscreen handoff without overlapping streams. It also checks
activity placement with and without a camera name, long and localized relative
times, invalid-to-valid entity changes, automatic media dimensions, fixed and
automatic Sections height, and separation from every header control at
responsive widths. Existing opening, switching, recovery, accessibility,
layout, and stream-count checks remain.

Provider-parity coverage builds equivalent official Ring and Ring-MQTT source
profiles, asserts an identical visual-editor schema, and compares the measured
card, media, title, mode, header-action, and visitor-control geometry on a phone
viewport. Transport elements may differ behind the surface; visible structure
and spacing may not.

The lifecycle regressions additionally cover repeated recording background/resume,
late playback promises after switching or reopening, stalled subscription and
unsubscribe acknowledgments, and doorbell alert expiry across card reinsertion.
Connection-event mocks use HA's live-array iteration rather than DOM EventTarget
semantics where listener removal matters. Browser recovery checks verify Retry,
advancing frames, and fresh talkback while an old cleanup acknowledgment remains
pending, and confirm that completing the old cleanup cannot disturb the new peer.
Native playback failures are exercised through the real adapter contract and
timeouts, not a synthetic native media-error event that production never emits.

## Real Home Assistant acceptance pass

Keep the native `picture-entity` card and Live tile for comparison. Add this [existing pair](entities.md#existing-cards-with-an-explicit-pair) alongside them.

```yaml
type: custom:ring-view
recording_entity: camera.front_door_last_recording
live_entity: camera.front_door_live_view
show_name: true
name: Entrance test
```

Use a supported Home Assistant release (Core 2026.12.3 or later) for these checks.

1. The dashboard preview remains a still and no Ring live session starts.
2. The viewer opens on **Last recording**. Verify that video advances using the recording URL when available. Test the Home Assistant camera fallback separately with a camera that supplies no playable URL.
3. **Live** starts a real Ring WebRTC/HLS session with the same startup behavior as Home Assistant’s native viewer.
4. Switching to **Recording** closes the live session.
5. With PiP off, verify that closing the viewer or navigating away tears down Live and hiding the tab suspends playback. Repeat with [PiP active](#picture-in-picture-checks) to check continued playback.
6. Rapid repeated switching never leaves two active media renderers.
7. iOS and Android Companion apps both play recording and live views.
8. Fullscreen recordings follow **Playback & audio → Fullscreen · Mute recordings** and interactive-card
   recordings independently follow **Playback & audio → Card · Mute recordings**. With
   either option disabled, an audible-autoplay rejection keeps the recording
   and native Play control available without silently muting it.
9. No authenticated URL or token appears in browser logs or Lovelace storage.
10. With two-way audio enabled, Live connects once with incoming audio and no microphone prompt.
11. Holding **Talk** requests permission when needed, sends audio only while held, and preserves the video session with the Ring View provider. HA native can reconnect on the first press.
12. Releasing, cancelling the press, switching apps, or hiding the page immediately mutes the microphone.
13. A configured doorbell event shows the in-card alert without opening a new live session.
14. A configured Ring-MQTT snapshot uses its `timestamp`, falls back when unavailable, and never adds a third viewer tab.
    In **Newest image**, take a new snapshot and let the older clip’s signed link renew. The snapshot should remain until a newer recording arrives. With the official recording sensor enabled on a supported Core version, check the selection again after reloading the dashboard.
    For 24/7 hardware validation on Core with [#195890](https://github.com/home-assistant/core/pull/195890), record a motion event and open Live before the next refresh. Check that the ready motion clip remains playable while the newer event has no recording. Then confirm the camera ID, timestamp and preview advance when the next clip is ready. Check that an unrelated older clip is excluded by the blueprint’s optional age check. Avoid sharing signed URLs.
15. Rotating without a frontend reload preserves the current player and moving video.
16. If the Companion app reloads during rotation (the HA logo appears), the restored viewer attempts automatic muted playback once. Confirm visible motion without a tap, then enable incoming audio and try a new talk press. If the automatic connection fails, a centered **Resume live view** button offers one manual attempt without a retry loop.
17. If the browser blocks Live playback, the centered **Play** button remains available without a connection-error timeout. Tapping it resumes the existing session.
18. Losing the Home Assistant connection or reloading while talking immediately releases the microphone. After resuming, speech is sent only after a fresh talk press.
19. Automatic recovery waits while the page is hidden or Home Assistant is offline; closing or switching mode cancels it. Check both a full frontend reload and a persisted page-cache return. The automated tests simulate page-cache events; actual Companion behavior still needs device validation.
20. Start a recording, switch to another app, and return twice. The replacement
    recording remains playable beyond 20 seconds without a false unavailable error.
21. Trigger a doorbell alert and move the dashboard card while it is visible.
    The alert still expires twelve seconds after the ring, not twelve seconds
    after the move. Returning after expiry must not force the next opening to Live.
22. Configure a last-activity timestamp, then check the card and fullscreen
    viewer with the camera name both enabled and disabled. Confirm the relative
    time updates, the exact hover time is correct, and neither line reaches the
    mode or close/fullscreen controls at the narrowest supported card width.
    Repeat with a Ring-MQTT Ding sensor and verify a newer motion timestamp from
    the same device is reflected without using the Info sensor or HA metadata.
23. Enable snapshots with `/media/ring-view`. Check the Live preview and both destinations in both views. Switch to Last recording with the menu open. Confirm it closes. For a readable clip, pause and verify the exported JPEG matches that moment. Check that a blocked clip plays without the camera button. Return to Live and confirm the button opens the Live menu. Check that the amber bell stays clear of PiP, zoom, the name and recording time, including when the name is hidden. Ring again during the 12-second alert and check the new expiry. Opening Live should clear the action immediately and leave the bell until expiry.
24. If a Ring-MQTT snapshot camera is configured, confirm it is targeted first.
    Press the snapshot action and confirm its same-device Take Snapshot button
    is called before `camera.snapshot`, and that saving waits for the camera's
    timestamp to change. Make it unavailable and confirm the official Live
    camera is used instead. Remove or disable the refresh button and confirm the
    card reports an error without saving an old frame.
    Also verify the button does not collide with the mode or fullscreen controls
    at the narrowest supported card width.
25. Force a door-service failure and a microphone-permission failure. Confirm
    both use the same feedback area as snapshot failures in each view,
    remain clear of the bottom visitor actions, and disappear without leaving a
    second pill or toast behind.
26. Set `recording_entity` to a renamed Ring-MQTT Event Select and choose a
    playable event. Confirm desktop and iPhone/iPad Last recording both try the
    direct MP4 before requesting the same event's matching **(Transcoded)**
    option after a playback failure. Both must use the configured snapshot
    camera as poster without mounting Home Assistant's camera renderer. Test a
    missing and an expired `recordingUrl`: Ring View must call
    `select.select_option`, wait for a playable URL, and cancel cleanly when
    switching to Live, closing, hiding the page, or suspending the card. Also
    test Recording Not Found, Transcoding in Progress, a service failure, a
    70-second timeout, and a browser playback error that falls back once to the
    matching compatible option. No signed URL may appear in logs.
27. Leave **Image shape** on **Automatic**, **Image fit** on **Fit entire image**,
    and Sections height on automatic. Confirm portrait, square, and widescreen
    posters and video update the card shape without stretching. Switch between
    Recording and Live when their media shapes differ, rotate a phone, and
    confirm the interactive card shape updates again. In the expanded viewer,
    confirm that switching modes keeps the window dimensions fixed throughout
    loading and playback. Reopen to measure again. Then set an explicit image shape and a
    fixed row count such as three rows; both choices must remain fixed, with
    Image fit controlling cropping or letterboxing inside the saved slot.
28. Enable Talk and door access together and test **Talk and door button labels** both on and off in the interactive card and fullscreen viewer. The
    actions must remain separate, fully rounded, equally high, centered, and
    eight pixels apart. Icon-only mode must retain 48-pixel targets, tooltips,
    accessible names, status icons, and the same clipped left-to-right door hold
    fill. At widths below 320 pixels, visible labels must disappear before the
    controls overflow even when the text setting is enabled. Repeat the hold
    with reduced motion and verify complete progress feedback without animation.

## Visual matrix

Check light and dark themes at:

- 320 × 568 phone portrait
- 390 × 844 phone portrait
- 844 × 390 phone landscape
- 768 × 1024 tablet portrait
- 1024 × 768 tablet landscape
- 1280 × 800 desktop
- 1920 × 1080 desktop
- 200% browser zoom

There must be no horizontal page scroll, clipped safe-area controls, double dialog scrollbar, media layout jump, touch target under 44px, or persistent black/empty region after resize.

### Recording timestamps and notification freshness

`npm test` covers same-device recording timestamp discovery, renamed sensors,
explicit overrides, disabled and ambiguous sensors, missing timestamps, recording
labels and the editor enablement hint. The notification template tests execute
the actual blueprint Jinja template for fresh, stale, future, unavailable and
unchanged recordings, its optional-source fallback, and immediate-alert ordering.
Run them in a Python environment with the dependencies in
`tests/requirements-blueprint.txt` installed:

```sh
python -m pip install -r tests/requirements-blueprint.txt
python tests/notification_timestamp_test.py
```

On a phone, verify that a new official recording adds **Watch latest recording**.
A Ring-MQTT Ding snapshot should update the image and keep **View Live** as the
only Ring View action. If no qualifying update arrives within two minutes, the
first notification should remain unchanged.

Both suites run in the Validate workflow. Template tests do not replace checking
notifications against an actual Home Assistant installation.

## Native talkback checks

Use a second person at the doorbell or a second device at the camera speaker.
Use the same Live entity, phone, network and speaker volume for both provider
runs. In the card editor enable **Two-way audio**. Select **Home Assistant**
for the first run and **Ring View** for the comparison. Use **Automatic** for
the selection tests. Record the HA Core/frontend version, Ring model, client
and version, HTTPS or HTTP, Labs state and selected provider.

| Case | Steps | Expected result |
| --- | --- | --- |
| Native baseline | On Core 2026.12.3 or later, enable the Labs preview. Check Start talking in the camera’s built-in More info dialog. End that session, open Ring View over HTTPS. | Live opens with incoming sound according to the mute setting. Opening the viewer alone never prompts for or activates the mic. |
| First word and repeated holds | Grant permission. Hold until the button indicates transmission, say “one, two, three”, release and say “four”. Repeat three times with each provider. | Visitor hears one through three and cannot hear four. Note any missing word, time to active and visible picture interruption. A first native reconnect is expected. |
| Permission interrupted | Reset browser mic permission. Press, release while the prompt is open, then allow. Wait five seconds without touching the button. Press again. | Visitor hears nothing following the delayed grant. Only a fresh hold can transmit. |
| Denial and unavailable mic | Deny permission, then separately try a missing or busy input. | Video continues. Permission denial is indicated. The card does not try the other provider or prompt twice. After correcting the input/permission, reopen Live. |
| Active hold interrupted | While speaking, release outside the button, cancel a touch, switch apps, close Live, or switch to Recording. Repeat with a permission request pending. | Speech stops. Returning or granting permission later never resumes a previous hold. No mic control appears over a recording. |
| Keyboard and repeated input | Focus Talk, hold Space, keep it down through key repeats, release. Tap Enter while holding Space, then reverse the keys. Tab away with permission pending and again while transmitting. Press a second pointer during a pointer hold. | Only the starting key releases a keyboard hold. Moving focus off Talk stops it immediately, even if permission arrives later. A second pointer cannot take ownership. |
| Offline and rotation | While speaking, disconnect HA, navigate away, and rotate the phone. Reopen or resume the viewer. | A removed or disconnected player releases its mic. A restored session starts with the mic off and needs a fresh hold. |
| Detection boundaries | Disable Labs and reopen with Automatic on official Ring. Repeat with Home Assistant forced and with one-way Ring-MQTT RTSP. | Automatic retains Ring View talkback on official Ring. Forced native shows unavailability. One-way RTSP keeps video without a working microphone. Enabling Labs is picked up on the next session. |
| Transport change | Use an HA camera that advertises two-way audio but plays over HLS, or simulate WebRTC → HLS in the automated test. | Native Talk is disabled. Active/pending transmission stops. Incoming audio alone never enables the control. |
| Clients and isolation | Repeat desktop Chromium and iPhone Companion over HTTPS, in fullscreen and interactive dashboard. Check two cards for different cameras. Repeat Companion using an HTTP internal URL. | The intended camera hears the hold. Exiting a view releases its mic. On HTTP, compare with native More info. Test a compatible app and a client without the bridge. Only the latter should require HTTPS with a compatible native camera. |
| Companion audio | On iOS and Android use a test camera away from private conversations. Release before permission, release during connection, then press again. Switch to a recording, enter PiP, lock the phone and interrupt Wi-Fi. | Verify the actual sound at the camera and the OS microphone indicator. A late start must receive its own stop immediately on connection. Check for brief audio after release. No automatic restart or microphone transfer between cameras. |
| Regression controls | Turn off two-way audio. Open Recording, Live, dashboard preview and editor. Test door access separately if configured. | No talkback capability probe or microphone prompt from the passive preview, recording, or disabled feature. Existing video, stills and door controls keep working. |

Automated coverage lives in `tests/unit/native-talkback.test.ts` and
`tests/browser/native-talkback.spec.ts`. Both simulate HA camera events and
permissions. The physical checks above establish first-word delivery, audible
cut-off and real device timing that a simulated player cannot measure.

## Viewer lifecycle and performance

The card, expanded viewer and editor use `src/utilities/viewer-inputs.ts` to
compare relevant state references. The device index follows the lifetime of the
Home Assistant entity registry. Source selection and service calls still read
the current entities. The editor also checks for new unregistered cameras within
one second of otherwise unrelated state changes.

The dialog renders controls and coordinates sessions. The controllers under
`src/controllers/` handle door actions, snapshot capture and download, recording
URL changes and Event Select refresh, and single-attempt Live recovery. Keep
native renderer discovery inside the camera adapter.

Run `npm test -- tests/unit/viewer-performance.test.ts` to check registry
enumeration, rendering, late entities, cleanup, and 100 viewer open/close cycles.
These tests count operations so they are independent of runner speed. They use
simulated HA entities. For device testing, compare idle and expanded views while
unrelated sensors update, then background and resume the Companion app. Confirm
that playback resumes once, the age label refreshes, and PiP survives navigation.

## Recording history

Check the HA spinner is centered in the available content area without a second loading label. Keep the native keyboard focus indicator, one icon per menu row and the current quality in the theme’s primary color. Open a clip in the same HA dialog. Verify the header, native controls and optional ⋮ snapshot menu. Check that the Live switcher, Talk and door buttons stay hidden. Use Back or Escape. Check lists with only times hide Search and named lists keep it. Test visible thumbnails both before and after opening HA Media. Check Start time and Duration align with the values at 320 px in English, French and German. Scroll to the end of the list and tab to Show more. At phone and desktop widths, check that the native plain HA button is centered with its entire focus ring visible in both themes. The standalone preview uses an HTML button when HA has not registered its button component. Press Enter and check that focus moves to the first newly shown recording. Repeat until the button disappears, then play a clip and go back. Both headings must stay below the dialog title while only the recordings scroll. The header uses a non-interactive HA row with HA data table typography and dividers. Keeping it outside the scrolling HA list preserves the list’s keyboard navigation and lets the dialog restore the scroll position without accessing a virtual table’s internal scroller. Folders, mixed lists, empty results and the player should omit both labels. Missing, denied or corrupt previews should leave usable play icons with the native row inset. Check mixed preview success keeps all times aligned. A decoded image should replace the corresponding icon. HA Media’s thumbnail element has no public image success event, so rows use HA’s authenticated fetch and the browser image load event. Fixed grid tiles can use the native thumbnail element directly. Check pagination, filter, focus and scroll position. Confirm Retry stays on the selected clip and resolution. Verify Close stops playback and the next opening uses the normal camera mode.

Check UniFi Protect motion and object detections, Frigate events, a Shelly storage folder and a folder with structured timestamps. At 320 px verify the native supporting text keeps dates and event names below the start time, and both columns align with and without thumbnails. Filter by detection label and go back from playback. Check an ongoing Frigate event, an hourly recording and an unrecognized title keep their original names. Verify no video requests are made to calculate durations.

With a slow connection, compare the dialog bounds while loading a single folder, a long date list, an empty search and a failed request. The header should stay in place until playback. Use **⋮** to change quality and switch cameras. Check Reolink dates around midnight in the installation time zone, newest first. Filter by original title and localized date, scroll, open a day and return. Confirm the search and scroll position persist. Check the native dialog and the fallback with no HA elements registered.

Check multiple channels and an offline camera on one recorder. Verify that doorbell events and snapshots stay with their device. Open a recording folder, filter a long list, play a clip, return to the list and then to Live. Repeat with access denied. Compare Protect thumbnails, Frigate object images and Reolink past snapshots with the original event. Check Talk only on devices where HA offers it. Test all three dashboard positions, the expanded viewer and a narrow phone. Automated browser tests use simulated media sources. Confirm hardware, permissions and codecs on a real recorder before promoting to stable.

Select a Frigate history camera for a Reolink live feed. Verify that only the matching recorder and camera appear until you choose **All cameras**. Check a camera that exposes only a still image as well as both toolbars and the overlay. Clearing History camera should restore automatic selection without affecting Live. Check that the editor only browses metadata and never resolves or plays clips. Verify that changing the dashboard stream leaves the archive unchanged, and that Talk or door access keeps the primary stream. Switch to Last recording, wait for a new event and confirm the current clip stays selected. Switch back to Live, then select Last recording to retrieve the latest event. Verify a direct recording overrides the archive and disabling the recording role leaves the history button available. Hide history and confirm the switcher still works in the editor preview, dashboard and expanded viewer. Disable both roles and confirm the card makes no media browse requests.

Open Snapshot with controls on one and two rows. Resize the card while the menu is open. Verify the menu stays inside the card, clears Snapshot and PiP, and stays usable in German and French. Check Escape and return focus.

Open history from the dashboard and from the expanded viewer. At the top level, verify Back returns to the origin and × closes the viewer. Test a Reolink channel with both resolutions. Check the initial quality, switch quality and open a day. Verify a failed history clip shows “Unable to play this recording.” with Retry, and a working clip has fully visible controls. Confirm a different time interval never plays as a fallback.
