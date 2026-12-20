# Removing the retired Ring WebRTC Backend Patch

[← Ring View](../README.md)

Home Assistant Core **2026.12.3** includes the fix for Ring Live reconnects. If you never installed the separate patch, there is nothing to remove. Ring View uses Home Assistant’s built-in Ring integration.

## Check your installation after updating Core

Check your Core version in **Settings → About**. Updating Ring View alone does not update Core.

| Home Assistant Core | Ring library | What to do |
| --- | --- | --- |
| [2026.12.2](https://github.com/home-assistant/core/blob/2026.12.2/homeassistant/components/ring/manifest.json) | `0.9.14` | Update Core before removing an active patch. |
| [2026.12.3](https://github.com/home-assistant/core/blob/2026.12.3/homeassistant/components/ring/manifest.json) | `0.11.1` | The fix is included. Remove the patch. |

## Removal

1. On Core **2026.12.3 or later**, go to **Settings → Devices & services** and remove **Ring WebRTC Backend Patch**. Keep **Ring** and its camera entities.
2. Remove **Ring WebRTC Backend Patch** from **Marketplace** (formerly HACS) if installed there.
3. Restart Home Assistant. Leave your Ring View card, camera assignments and automations unchanged.
4. Open **Live**, close it and reopen it several times. Switch between **Last recording** and **Live** and check that video resumes each time.

## What problem did it address?

When a Ring WebRTC session ended, the stream reader could try to wait for itself. The error `RuntimeError: Task cannot await on itself` interrupted cleanup and could prevent the next Live session from connecting. An iPhone rotating and reloading the viewer could trigger this sequence.

The [upstream fix](https://github.com/python-ring-doorbell/python-ring-doorbell/pull/534) protects both the reader and ping tasks. The [retired patch](https://github.com/thomasgregg/ring-webrtc-backend-patch) only applied to `ring-doorbell==0.9.14`. An `unsupported_version` warning on 0.11.1 means the patch skipped that version. Home Assistant manages the Ring library.

For other connection issues, see [iPhone and playback troubleshooting](playback-and-troubleshooting.md).
