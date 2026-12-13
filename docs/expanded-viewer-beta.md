# Ring View 0.16 viewer design and acceptance plan

This document describes the target experience across the beta series. The pull request tracks implementation and verification separately. A checked unit test does not imply a verified camera, browser or device.

## What should change

| Surface | Retain | Change |
| --- | --- | --- |
| Passive dashboard | Existing preview, tap behavior and startup policy | Show the same compact age badge. Keep gestures and startup unchanged. |
| Interactive dashboard | Overlaid controls, camera name, centered mode switch, PiP when eligible and expand | Replace the Live subtitle and central media loader with a compact status badge. Leave scrolling and card sizing alone. |
| Expanded desktop | Ring View session, keyboard handling, playback and actions | Rounded themed dialog with a separate header. Keep the entire top right of the video available for zoom. |
| Expanded mobile | Full-screen presentation, Back, touch and safe areas | Compact header, landscape height budget and responsive overflow. No bottom sheet or horizontal scrolling. |
| Picture-in-picture | Existing ownership, handoff and permission restrictions | Always show the full source frame. Keep an existing session alive across zoom and window changes. |

The card name follows the configured name or camera fallback. Keep the expanded title visible in both modes. Respect the dashboard name visibility and activity-time settings. Never insert a sample camera name, an entity quality label or a recording age as the title. Use one badge for recording age, activity age or playback status. Omit the separate subtitle. Use a history icon for recording age and a pulse for activity, with localized text such as **3 min ago**. Preserve localized relative time, hidden metadata and missing-timestamp behavior.

## Header and actions

- Put Close on the left, followed by a truncating title with no reserved subtitle. Anchor the history/red Live switch to the geometric center of the whole header. Use equal flexible columns around an intrinsic center, symmetric insets and no width dependency on the title or action count.
- In beta 4, prefer the [native HA Live player](compatibility.md#expanded-live-viewer) with PiP beside fullscreen at the lower right. Keep the three-dot menu in the header. The selected tab outline uses HA’s primary theme color against the raised header.
- For expanded recordings and fallback Live, keep PiP and the three-dot menu in the header. Move PiP into overflow before squeezing the center or shrinking tap targets. Allow the title to truncate or use a second row on very narrow screens. Keep focus visible, restore focus on dismissal, close the menu before the viewer on Escape, and support keyboard operation.
- Prefer Home Assistant icon and dropdown primitives when registered. Its more-info header has no dedicated centered mode slot. Own the layout and provide themed fallbacks for older or lazy-loaded frontends. Use a single dialog. Read the native badge bounds when available and keep a fallback offset for unknown HA markup.
- With **Show snapshot button** enabled, offer **Download image from recording** for readable video in the dashboard camera menu and expanded menu. Probe one pixel when the menu opens. Keep **Download snapshot** independent of video access. Discard delayed results on close, mode or source change.
- Download snapshot retrieves an authorized full-resolution camera still using HA's authenticated camera proxy. Revoke temporary object URLs and handle missing access, unavailable cameras and failures. Describe this as a current camera still even if playback is showing a past recording. Never imply that it saves a zoom crop or a historical frame.
- Preserve the distinct configured save-to-HA service, visibility switch, live-only behavior, Ring-MQTT waiting and success/error feedback. Avoid duplicate requests. Show settings or device links only when the target and permission exist. Avoid an empty menu or a redundant settings cog.
- Match Talk and Open/Unlock to the native controls at the bottom of the picture. Observe native idle state, preserve active holds and keyboard access, and keep the controls available on an unknown player layout. Maintain existing hold duration, cancellation, disabled and pending states, two-way audio permissions and safety boundaries. A pan, second touch, lost capture, blur, mode switch or dismissal must never complete an access action.

## Status and recovery

| Condition | Display | Required invariant |
| --- | --- | --- |
| Idle, passive or deferred | Existing poster or start affordance | No green Live indicator, hidden camera start or microphone request |
| Starting Live | Connecting with white pulsing dot | No duplicate central Ring View media spinner |
| Verified playback | Live with green dot | The selected video is ready. A background stream or a stale ready event cannot assert this. |
| Replacing the active stream | Reconnecting with white pulsing dot | Preserve controls, audio preference and session. Hide stale video behind a clearly labeled still if needed. |
| Recording startup | Compact localized loading badge | Restore normal recording metadata on readiness. Keep the timeline operable. |
| Offline, unavailable or failed | Distinguish disconnected and unavailable where known | Retain actionable errors, retry, fallback and resume. Do not leave an indefinite connecting label. |
| Resume required or permission denied | Existing explicit action or explanation | No green Live claim for unavailable playback. A microphone-only failure must leave working video intact. |

In the interactive dashboard the camera name uses the badge’s small font and starts above its first icon. The pair spans the 42 px visible button height. The bell uses the same surface and drops to a free second-row position if needed. The mode switch retains its own styling and position. A width change can reposition the badge. A change from Connecting to Live or Talking keeps its anchor. Hiding the name leaves the status or age alone. Expanded playback keeps the badge on the video under the separate header. On very narrow cards place it below the controls if necessary. Use a 28 px badge with an 8 px dot in all views. At default spacing the top and left edges are 8 px from the video when the name is hidden. Keep longer messages readable by allowing them to wrap. Maintain high contrast, reduced motion and a single polite announcement path. Preserve doorbell priority. Use English, German and French. The native camera badge is version-dependent and its information action belongs to the surrounding HA player. Use an equivalent noninteractive fallback if the action or element cannot be provided.

### Player boundaries

1. A persistent dashboard player can render through a separate visible video. HA can replace the source MediaStream on the same video without changing aspect ratio, element identity or stream type. Rebind the visible sink to the replacement. Avoid redundant play calls, a second session, duplicate audio and callbacks after detachment.
2. HA can restart WebRTC on first Talk or during ICE recovery. A connected microphone, a pending permission request and an actual media restart are independent. Watch the active video and guard late events by session and source. An HLS stream continuing during WebRTC negotiation should remain Live.
3. Ring View's center loader, HA's reconnect spinner and Chromium's native buffering animation have separate owners. Remove our visual loader independently of media timers and recovery. Keep the Chromium mask narrowly scoped. Hide the HA reconnect overlay while retaining its poster. Check the visible dashboard copy separately.
4. Evaluate fixed Live mute and fullscreen controls with native Live controls disabled. Verify that native PiP, browser autoplay, mobile fullscreen, remote playback and keyboard access survive. Keep native recording controls at 1×. Do not scale the controls, status, errors or timeline with the image.
5. For #22 test a fresh dashboard with two independent cards. Check actual video availability before any mode switch, including metadata preceding dimensions, cached loads, suspended cards, remounts and renderer replacement. An on-demand poster alone cannot enter video PiP. Do not create a stream just to expose the action.

## Expanded digital zoom

Beta 4 delegates Live zoom and the viewport indicator to HA on supported sessions. The following items are targets for the full series. Recording zoom, equivalent fallback controls and keyboard parity remain open.

- Support Live and Last recording in the expanded viewer only. Provide 1× to 5× local magnification, anchored pinch, Ctrl/Cmd wheel and double-click or double-tap to 2× and back. Preserve ordinary page scroll outside the viewer and browser shortcuts outside the focused picture.
- Enable bounded drag when magnified. Compute from intrinsic dimensions and the actual contain/cover rectangle, excluding letterboxing. Preserve the normalized center across rotation, aspect changes and resize. Clamp each axis independently and avoid empty edges or division by zero before metadata.
- Show a miniature viewport indicator and an accessible reset at the upper right only when zoomed. Provide focused keyboard controls for plus, minus, zero and arrows. Exclude buttons, the menu, the timeline and safety actions from gesture recognition. Cancel cleanly on pointer loss.
- Zoom changes only presentation. Keep the same video and connection. Preserve framing across same-source recovery and PiP return, with full-frame PiP and snapshots. Reset on camera change, mode change or closing. No PTZ commands, new configuration, backend patch or stored per-camera preference.

## Verification before stable

- [ ] Independent regression tests for source replacement and first-load PiP. Include unsupported devices, disabled PiP, source teardown and stale events.
- [ ] Validate loading, playing, reconnection, offline, timeout, retry, resume and failed permissions. Exercise HA native, Ring View talkback, HLS and MJPEG where supported.
- [ ] Capture actual stalled Chromium video during first Talk, repeated Talk, ICE recovery and degraded networking. Verify zero duplicate rings, correct status, accessible controls and no frozen green frame. Check Safari/iOS, Companion and Android separately.
- [ ] Compare dashboard and expanded views at small phone, landscape, tablet and desktop widths with long localized names, missing metadata, hidden title, dark/light themes, high zoom and reduced motion.
- [ ] Exercise mouse, touch and keyboard zoom at edges and after rotation. Confirm unchanged playback position, no accidental door action, no microphone leak and no second WebRTC session.
- [ ] Verify menu focus, snapshot destinations and permission failures. Test PiP entry, return, dashboard navigation, Back, repeated open/close, tab visibility, card removal and multi-camera isolation.
- [ ] Run type checks, unit tests, Playwright and production build. Check the tracked bundle, release notes, configuration, troubleshooting, accessibility and rollback guides against the actual beta scope.

## Rollout

Keep the beta on its own branch. Verify media correctness separately, then the status transition, then the header, menu and zoom. Each revision should identify remaining gaps. No automatic migration or change to the default dashboard startup mode. To roll back, restore the previous stable frontend bundle, refresh the browser and reopen the dashboard. No camera, automation or backend migration is planned.
