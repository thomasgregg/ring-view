# Door access guide

[← Ring View](../README.md) · [Configuration reference](configuration.md)

## Overview

Select a Home Assistant lock under **Door access → Door lock** to enable
the door control. By default, hold **Unlock** for 1.6 seconds in Live, either
in fullscreen or on a dashboard with camera controls enabled.
Choose **Open door** for a lock that can release the latch.

Entering [picture-in-picture](playback-and-troubleshooting.md#picture-in-picture)
cancels a hold in progress. Select **Return to viewer** to use the door control
again. A command already sent to Home Assistant cannot be recalled.

## Viewer design

### Separate visitor actions

When Talk and door access are both available, they appear side by side as
separate controls at the bottom of the viewer. Press and hold **Talk** to
speak. By default, hold **Open** or **Unlock** for 1.6 seconds to confirm.
Tooltips and screen readers give the full instructions for each action.

| Language | Microphone | Open latch | Unlock |
| --- | --- | --- | --- |
| English | Talk | Open | Unlock |
| German | Sprechen | Öffnen | Entriegeln |
| French | Parler | Ouvrir | Déverrouiller |

- In the dashboard and expanded view, icon-only actions use the native player’s 42 px circular surface, thin border, 22 px icon and translucent black background. Each target remains 48 px high. The default gap between the visible buttons is 8 px in both views. Text labels widen the same shape.
- In dashboard Live, a pair of labeled controls sits 48–58 px above the bottom on cards at least 320 px but under 540 px wide and at least 220 px tall, leaving space for the browser’s playback buttons. The row stays in place during connection. Single actions, icon-only layouts and shorter cards keep the compact placement.
- In native expanded Live, moving over the video or tapping it reveals the controls. When the player goes idle, the actions fade with it. Hover, keyboard focus, holding, permission requests, transmission and door operations keep actions visible. The same interactions keep HA’s stream status visible during a hold, including while the microphone request is pending. The idle controls cannot receive pointer presses. In a narrow viewer the actions move above the audio and fullscreen row.
- Dashboard, recording and fallback playback keep their controls visible. Location and mode settings still determine which actions are available.
- With a mouse, hovering adds Home Assistant’s 10% highlight inside the rim. Holding removes the highlight and keeps the button at full size. The door shows hold progress and Talk uses the theme’s action color while transmitting. Touch-only screens skip hover.
- Both actions keep 16 px of horizontal padding on each side, including on 320–343 px dashboard cards. The inset and border occupy 4 px, leaving 12 px of clear space at each end. The Talk label stays in place when transmission starts.
- Active Talk and the door confirmation fill use your Home Assistant theme’s
  primary color. Door progress moves from left to right. Green indicates
  success and red indicates an error.
- Both actions keep a 48-pixel target in desktop, landscape, and portrait views.
  Their outer geometry never changes during a press or hold.
- If only one action is shown, it remains centered as one independent control.
  There is no empty placeholder or decorative separator.
- The controls respect phone safe areas and stay reachable in portrait and
  landscape layouts.

**Appearance → Talk and door button labels** is enabled by default.
Turning it off changes both actions to independent 48-pixel icon buttons in the
dashboard card and fullscreen viewer. Tooltips, accessible names, status icons,
and door hold progress remain available. Exceptionally narrow layouts also hide
visible labels automatically before the controls can overflow.

### Availability and layout

Choose `door_entity` manually. No lock is inferred from a camera, link or doorbell signal. Still-only cards have no door action. A recording-only card needs `door_control_visibility: all_views` to show the action. Recorded video cannot confirm who is outside now.

Some [older cards](configuration.md#what-stays-compatible-and-why) keep the action in fullscreen only. Check **Door controls** before changing placement.

- **Live only** is the default and recommended visibility. It keeps the door
  operation next to a current camera view.
- Under **Door controls**, choose **Card and fullscreen** (default),
  **Fullscreen only** or **Card only**. This choice is independent of **Visible in**.
  Turning off camera controls hides a **Card only** action everywhere until you
  re-enable controls or change the location.
- On an interactive card, the Live-only door action stays disabled until the
  current Live picture is ready and hides if Live fails. Talk and door
  controls keep their action labels while connecting. Each icon and label
  stays dimmed until that control is available. The status badge, tooltips
  and screen reader instructions indicate connection status.
- On an exceptionally short interactive card, a Ding or blocking error temporarily takes visual priority instead of overlapping the
  bottom actions. The actions return when the message clears or more height is
  available.
- **Live and recordings** is an explicit option for households that need the
  action in both modes.
- When Talk is available, it appears beside the door action as a separate
  control.
- When Talk is disabled or unsupported, the door action remains centered on its
  own. No separate layout setting is needed.
- Talk itself remains a Live-only action because it depends on the live WebRTC
  session.
- An optional `door_contact_entity` makes the door control aware of the physical
  door state. It has no effect unless explicitly configured.

### Safe activation

The default confirmation is a press-and-hold interaction, not a second dialog:

1. Press and hold the door control.
2. A visible fill completes over 1.6 seconds.
3. Releasing early cancels without calling Home Assistant.
4. At completion, the configured lock service is called exactly once.

This keeps the visitor visible and avoids a modal covering the camera. Advanced
users can disable the hold requirement; the control then operates on a single
tap or click. Keyboard users hold Space or Enter for the same confirmation.

The hold is cancelled if the viewer closes, its view changes, the page becomes
hidden, focus is lost, the pointer is cancelled, or the lock becomes unsafe to
operate. With **Live only**, a video interruption also cancels the hold.
After reconnection, start a new hold.

When fullscreen reopens after a reload, Ring View checks the originating
card’s door settings. If the browser lost the reference or a notification
matches cards with conflicting settings, the viewer hides door actions.
Close the viewer and open the intended card directly to use its lock.
Changing an unverified camera channel in an older explicit configuration
also requires confirmation and clears the previous name, lock and contact.

### Door-contact display logic

The optional contact sensor decides what the icon means. With a contact, the
icon shows the physical door state. Without one, it shows the configured action.

| Contact configured | Sensor state | Icon | Primary text | Can operate? |
| --- | --- | --- | --- | --- |
| No | — | Unlock icon for `unlock`; open-door icon for `open` | **Unlock** or **Open** | Yes, when the lock is safe and available. |
| Yes | Closed (`off` or `closed`) | Closed door | The configured action text | Yes, when the lock is safe and available. |
| Yes | Open (`on` or `open`) | Open door | **Door open** | No; the action is replaced by physical-door status. |
| Yes | Unknown, unavailable, or missing | Warning | Configured action plus **Status unknown** | Yes, unless the lock itself is unsafe or unavailable. |

The contact reports only whether the door leaf is physically open. It does not
say whether a closed door is locked or unlocked. Ring View checks the lock
state separately. For example, an unlocked door can still offer **Open**
if the lock supports releasing the latch.

The physical-state icon takes priority for as long as a contact is configured.
Progress is therefore communicated by the text, color, and hold fill without
temporarily suggesting that the door has physically moved.

| Action phase | Without a contact sensor | With a contact sensor |
| --- | --- | --- |
| Ready or holding | Configured unlock/open action icon | Current closed/open/warning physical-state icon |
| Working | Loading icon | Current physical-state icon until the sensor changes |
| Success | Check icon | Current physical-state icon until the sensor changes |
| Error | Warning icon | Current physical-state icon; the error text appears in the card or viewer status area |

### Action states and feedback

| State | Text and feedback | Can operate? |
| --- | --- | --- |
| Ready | **Unlock** or **Open**. The tooltip and accessible name indicate when a hold is required. | Yes. |
| Holding | A fill in your theme’s primary color advances from left to right. Releasing cancels. | In progress; no service call until complete. |
| Working | **Unlocking…** or **Opening…** and repeat calls are blocked. | No. |
| Success | A command acknowledgement says **Open command sent** or **Unlock command sent**. Only device feedback confirms the physical state. | No while success is shown or the lock already reports the requested state. |
| Error | Returns to the configured action and shows a concise error in the card or viewer status area. | Yes; retry is available. |
| Lock unavailable | Disabled with **Door unavailable**. | No. |
| Lock jammed | Disabled with **Lock jammed**. | No. |
| Unsupported open action | Disabled with **Open unsupported** and a configuration warning. | No. |

The control shows its current action state. The status badge confirms
a successful command or explains a failure. Command success confirms that HA
accepted the request. A configured contact sensor reports physical door state.

## Home Assistant behavior

Ring View does not communicate with a lock vendor directly. It calls the
standard [Home Assistant lock service](https://www.home-assistant.io/integrations/lock/)
for the selected entity:

| Configuration | Home Assistant call | Intended behavior |
| --- | --- | --- |
| `door_action: unlock` | `lock.unlock` | Unlock the selected lock. |
| `door_action: open` | `lock.open` | Release or open the door latch on locks that advertise open support. |

The card validates that `door_entity` belongs to the `lock` domain. If **Open
door** is selected, the editor and viewer check Home Assistant's
[`OPEN` supported-feature flag](https://developers.home-assistant.io/docs/core/entity/lock/).
No lock credentials, access codes, or vendor tokens are stored by Ring View.

Service-call authorization continues to be enforced by Home Assistant. Users
who can view a dashboard containing an enabled one-tap door control may be able
to operate that entity, so dashboard access and Home Assistant permissions must
be treated accordingly.

## Visual editor

Open **Door access** directly from the main page. The doorbell event belongs to **Advanced camera settings**. The two settings work independently.

1. Initially, show only **Door lock**.
2. Once a `lock.*` entity is selected, reveal the optional **Door contact**, followed by **Action**, **Visible in**, and
   **Require hold to activate**.
3. **Door controls** appears when **Show camera controls** is on or **Card only**
   is already selected. This lets you change the location even with controls hidden.
4. If the lock does not support `open`, explain the issue next to the
   configuration while leaving **Unlock** available.

This places the highest-impact choice first, keeps inactive settings out of the
way, and presents dependent choices only when they can affect the viewer.

## Configuration options

| Visual editor setting | YAML option | Default | Accepted values | Meaning |
| --- | --- | --- | --- | --- |
| Door lock | `door_entity` | Not set | `lock.*` entity ID | Enables door access for the selected lock. Removing it hides the control and its dependent editor settings. |
| Door contact | `door_contact_entity` | Not set | `binary_sensor.*` entity ID | Makes the icon show the physical state and replaces the action with disabled **Door open** while open. |
| Action | `door_action` | `unlock` | `unlock`, `open` | Calls `lock.unlock`, or `lock.open` to release the latch when supported. |
| Visible in | `door_control_visibility` | `live_only` | `live_only`, `all_views` | Keeps the control in Live only, or explicitly also shows it over recordings. |
| Require hold to activate | `door_hold_to_activate` | `true` | `true`, `false` | Requires the 1.6-second hold confirmation; `false` enables one-tap operation. |
| Door controls | `door_control_location` | `dashboard_and_viewer` | `dashboard_and_viewer`, `viewer_only`, `dashboard_only` | Shows the action in fullscreen, on the dashboard or in both places. |
| Talk and door button labels | `show_action_button_labels` | `true` | `true`, `false` | Shows text inside both visitor actions, or uses compact icon-only controls while retaining tooltips and accessible names. This setting is in **Appearance**. |

Example:

```yaml
type: custom:ring-view
entity: camera.front_door_live_view
recording_entity: camera.front_door_last_recording
two_way_audio: true

door_entity: lock.front_door
door_contact_entity: binary_sensor.front_door_contact
door_action: open
door_control_visibility: live_only
door_hold_to_activate: true
door_control_location: viewer_only
show_action_button_labels: true
```

## Accessibility and motion

- All controls retain accessible names and tooltips. Visible text is enabled by
  default and can be hidden with `show_action_button_labels`; meaning is never
  conveyed by color alone.
- State changes use a polite screen-reader announcement. Errors use an alert.
- Disabled states remain legible and explain why the action cannot run.
- Touch targets meet the existing Ring View mobile sizing.
- Reduced-motion preferences remove non-essential animation while preserving the
  hold progress and state meaning.
- Closing the viewer restores focus and cancels any unfinished hold.

## Behavior guarantees

- A card without `door_entity` is visually and behaviorally unchanged.
- A card without `door_contact_entity` keeps the existing door-control behavior.
- A configured contact reporting closed shows a closed-door icon and keeps the configured action available.
- A configured contact reporting open shows an open-door icon, disables the action, and displays **Door open**.
- An unknown or unavailable contact shows a warning icon and never blocks the configured action.
- Talk and door access render as separate, fully rounded controls with an
  eight-pixel visual gap between the icon-only circles in the dashboard and native viewer.
- A single remaining action renders as one centered control.
- A short hold never calls a lock service; a completed hold calls it once.
- One-tap mode calls once per deliberate activation.
- Talk appears beside the door action whenever it is supported, and the door
  action remains centered when Talk is unavailable.
- `open` is blocked when the lock does not advertise support.
- Unavailable and jammed locks cannot be operated.
- Live-only and Live-plus-recordings visibility work independently of the opening
  view.
- Pointer, touch, and keyboard interaction receive equivalent feedback.
- English, French and German labels, errors, and announcements are included.
- Desktop and phone browser tests cover separate labelled and icon-only
  controls, narrow-card label removal, cancellation, service calls, visibility,
  hold progress, and automatic door-only fallback.

Within the same Home Assistant page, cards sharing a connection and lock ignore repeated commands while a request is pending, even after switching views. A timeout after 30 seconds leaves the result unknown. Check the door before retrying. Live-only actions require ready video in both views.
