# Security, privacy, and accessibility

[← Ring View](../README.md)

## Themes, languages, and accessibility

Ring View uses Home Assistant theme variables instead of fixed light or dark surfaces, so it follows the active dashboard theme.
Ring View follows each user’s Home Assistant language for the card, editor, viewer, activity times, warnings and screen-reader announcements. French (`fr-FR`, `fr-CA`, `fr-CH` and other French variants), German and English are included. Other languages fall back to English. No card setting is required. Camera names remain as you configured them.

The [notification blueprint](notifications.md) has its own language setting for English or German.

The card supports keyboard activation, Escape to close, focus trapping and restoration, screen-reader status messages, visible focus treatment, responsive phone and tablet layouts, and device safe areas.

## Security and privacy

- Home Assistant supplies the entities and media addresses. The browser can
  load a signed recording URL directly from the media host. Treat these links
  as sensitive when sharing screenshots or network traces.
- Ring View adds no Ring login, external scripts, remote fonts, telemetry or
  analytics. It does not save camera tokens or signed media URLs in the card
  configuration or browser storage, or write them to its logs.
- The expanded viewer and notification links use the Live and recording entity
  IDs and view mode in the dashboard URL. Those names can reveal camera
  locations if you share the link.
- The [notification blueprint](notifications.md#public-snapshot-privacy) uses
  authenticated previews by default. **External image address** writes a JPEG
  under `/config/www`. Anyone with its URL can view it. Clearing the setting
  leaves the last file in place.
- Microphone access is requested only after the user presses **Talk**.
  Releasing stops the native HA microphone track. The Ring View provider mutes its track between holds and releases it on session teardown.
- Door access calls only the standard Home Assistant service for the configured
  `lock.*` entity. Ring View stores no lock credentials, access codes, or vendor
  tokens. Home Assistant remains responsible for service authorization.
- Door access requires a 1.6-second hold by default. The hold is cancelled when the
  viewer closes, changes view, loses focus, or becomes hidden. A user who disables
  this confirmation accepts one-tap operation for everyone allowed to use that
  dashboard and entity.
- Interactive dashboard controls are opt-in. **Door control location** defaults
  to fullscreen only; choosing dashboard and fullscreen deliberately exposes it
  inline. A Live-only action on the card waits for the inline Live picture.
  Home Assistant edit and card-picker previews never connect or expose visitor
  actions.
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
- Live saves use Home Assistant’s `camera.snapshot` action. A recording frame is encoded in the browser. **Save to Home Assistant** sends that JPEG to the authenticated local Media Source upload endpoint. Only administrators can upload. Downloading a recording frame keeps the image on your device.
- The recommended `/media` location requires Home Assistant authentication. Live images saved under `/config/www` can be publicly accessible and trigger an editor warning.

## A note on privacy & legality

Camera surveillance is regulated differently around the world. In many countries (including Germany and much of the EU), **recording public streets, sidewalks, or your neighbor's property may be restricted or unlawful**—home-camera use that extends even partially into a public space or neighboring property can fall outside the GDPR's household exemption. Before positioning a camera, check your local laws, use privacy zones or masking where your camera or platform supports them, and be transparent with visitors where required. Consider what the camera captures before saving snapshots or sharing notification previews. See the [European Data Protection Board's video-device guidelines](https://www.edpb.europa.eu/documents/guideline/guidelines-32019-on-processing-of-personal-data-through-video-devices_en) for further guidance.
