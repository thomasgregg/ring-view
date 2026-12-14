# Retiring the temporary Ring backend patch

[← Ring View](../README.md)

## Do I need another integration?

No. Ring View's recording, Live, and supported two-way audio features use the
official Home Assistant Ring integration. The card adds no Ring login of its
own. You can use it without the patch.

The separate [Ring WebRTC Backend Patch](https://github.com/thomasgregg/ring-webrtc-backend-patch)
is a temporary workaround for a specific session-cleanup defect in the
`ring-doorbell` library used by Home Assistant. It runs **alongside** the
built-in Ring integration; it does not replace it, create new camera entities,
or take over authentication.

## What problem does it address?

When Ring closes a WebRTC session, the library's reader task can enter cleanup
and try to await itself. Python rejects that with
`RuntimeError: Task cannot await on itself`. Cleanup then exits prematurely,
and a later Live connection may fail or take longer to recover.

This can be exposed by closing/reopening Live, reconnecting, or an iOS
Companion Web View reload during rotation. Rotation is a trigger in some
setups—not the underlying library defect.

The patch guards against that self-await. It does not change media negotiation,
camera credentials, or the dashboard. Patch version **0.1.6** supports
only **ring-doorbell 0.9.14** and checks the method signature before patching;
it will not silently patch an unknown library version.

## Check your installation after updating Core

Ring View now requires Core 2026.12.3 or later. A card update cannot update
Core or remove a separate integration.

1. Check the Ring manifest for your exact Core release. [Core 2026.12.2](https://github.com/home-assistant/core/blob/2026.12.2/homeassistant/components/ring/manifest.json) pinned the affected `ring-doorbell==0.9.14`.
2. The [Core update to 0.11.1](https://github.com/home-assistant/core/pull/198014) includes the [upstream cleanup fix](https://github.com/python-ring-doorbell/python-ring-doorbell/pull/534). If your installed library includes that fix, follow the [patch removal instructions](https://github.com/thomasgregg/ring-webrtc-backend-patch#readme).
3. Open and close Live several times to confirm that it reconnects. Leave dependency updates to Home Assistant.

[iPhone and playback troubleshooting](playback-and-troubleshooting.md)
