# Security, privacy, and accessibility

[← Ring View](../README.md)

## Themes, languages, and accessibility

Ring View uses Home Assistant theme variables instead of fixed light or dark surfaces, so it follows the active dashboard theme.
Ring View follows each user’s Home Assistant language for the card, editor, viewer, activity times, warnings and screen-reader announcements. French (`fr-FR`, `fr-CA`, `fr-CH` and other French variants), German and English are included. Other languages fall back to English. No card setting is required. Camera names remain as you configured them.

The [notification blueprint](notifications.md) has its own language setting for English, German and French.

The card supports keyboard activation, Escape to close, focus trapping and restoration, screen-reader status messages, visible focus treatment, responsive phone and tablet layouts, and device safe areas.

## Security and privacy

- Home Assistant supplies the entities and media addresses. The browser can
  load a signed recording URL directly from the media host. Treat these links
  as sensitive when sharing screenshots or network traces.
- Ring View adds no Ring login, external scripts, remote fonts, telemetry or
  analytics. It does not save camera tokens or signed media URLs in the card
  configuration or browser storage, or write them to its logs.
- Notification links identify the saved camera and requested view. Expanded viewer recovery uses the Live and recording IDs in the URL. Those names can reveal camera
  locations if you share the link. A viewer opened from a card also uses a
  random reference in the URL. The current reference and the matching camera,
  name and door settings stay in the tab’s session storage. The URL contains
  no lock ID. Ring View uses only the mounted card to supply a lock.
- The [notification blueprint](notifications.md#public-snapshot-privacy) uses
  authenticated previews by default. **External image address** writes a JPEG
  under `/config/www`. Anyone with its URL can view it. Clearing the setting
  leaves the last file in place.
- Microphone access is requested only after the user presses **Talk**.
  Releasing stops the native HA microphone track. On local HTTP a supported Companion app opens a separate microphone session for the Live camera. Ring View requests a stop by session ID on release. During connection that ID is pending, so a short transmission after release is possible. The Ring View provider mutes its track between holds and releases it on session teardown.
- Door access calls only the standard Home Assistant service for the configured
  `lock.*` entity. Ring View stores no lock credentials, access codes, or vendor
  tokens. Home Assistant remains responsible for service authorization.
- Door access requires a 1.6-second hold by default. The hold is cancelled when the
  viewer closes, changes view, loses focus, or becomes hidden. A user who disables
  this confirmation accepts one-tap operation for everyone allowed to use that
  dashboard and entity.
- Dashboard controls are opt-in. **Door controls** defaults to **Card and
  fullscreen** when a lock is configured. Select **Fullscreen only** to hide
  it from the dashboard. A Live-only action waits for the inline Live picture.
- **The editor can show a real camera image.** While visible, the editor refreshes a still from the selected camera, even in the Live preview. Check what is visible before sharing a screenshot. The picker uses an illustration, which also serves as a fallback. Preview navigation and simulated presses cannot start video, request the microphone, save a snapshot or operate a lock.
- Inline media stops before fullscreen opens, suspends when its card or tab is
  hidden, and is coordinated across duplicate cards for the same Live camera.
  Only the video in picture-in-picture can keep playing offscreen. Its picture
  and any enabled audio may be visible or audible outside Home Assistant.
  Entering PiP releases the microphone and cancels an unfinished door hold.
  When switching dashboards removes an inline WebRTC stream, a supported
  floating window can reconnect to the same camera for viewing only. Closing
  the window stops that replacement stream. No microphone or door controls
  are available in the floating window.
  The minimized viewer releases keyboard focus and leaves the dashboard
  available. Closing PiP in a hidden tab dismisses the expanded viewer.
  Keyboard focus on a header button is indicated by an inset ring.
- The optional remembered view stores only the selected mode for that entity pair in the local browser.
- Recording snapshots use browser-readable video frames. Downloads stay on your device. Saving sends the JPEG to Home Assistant’s authenticated local media upload endpoint. Live downloads use the authenticated camera proxy. Live saves use Home Assistant’s `camera.snapshot` action.
- The recommended `/media` location requires Home Assistant authentication. Live images saved under `/config/www` can be publicly accessible and trigger an editor warning.

## A note on privacy & legality

Camera surveillance is regulated differently around the world. In many countries (including Germany and much of the EU), **recording public streets, sidewalks, or your neighbor's property may be restricted or unlawful**—home-camera use that extends even partially into a public space or neighboring property can fall outside the GDPR's household exemption. Before positioning a camera, check your local laws, use privacy zones or masking where your camera or platform supports them, and be transparent with visitors where required. Consider what the camera captures before saving snapshots or sharing notification previews. See the [European Data Protection Board's video-device guidelines](https://www.edpb.europa.eu/documents/guideline/guidelines-32019-on-processing-of-personal-data-through-video-devices_en) for further guidance.

## Recording history

While visible, the viewer and editor can check camera-specific media directories for the latest clip about once a minute using your Home Assistant account. They share metadata on the same connection. Selecting a video requests its playback URL. Hiding the history button with `history_source: false` still allows this lookup. Set `recording_entity: false` to opt out of discovery while keeping manual history.

Opening Recording history requests the chosen media source using the current Home Assistant session. A source may list multiple cameras. Use Home Assistant permissions to restrict access. Hiding a shortcut only changes the UI. The viewer keeps signed URLs in memory, loads thumbnails on demand and accepts only Home Assistant origin URLs for history. Browsing suspends the live player and removes microphone and door actions. The editor can query camera capability metadata without enabling the microphone. Saving a past Reolink snapshot writes a file through Home Assistant only after a button press.
