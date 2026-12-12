# Optional temporary Ring backend patch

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

## With and without the patch

- **Without it:** use Ring View normally. The backend defect may still affect
  repeated Live sessions; not every playback failure is caused by this defect.
- **With it:** the same features and entity IDs remain available, with the
  guarded cleanup on a supported backend version.
- **Either way:** HTTPS and microphone permission are required for talkback.
  iOS autoplay restrictions, including Low Power Mode, can still require a
  manual Play/Resume tap. Network problems, Ring outages, camera session limits,
  and competing clients remain possible.

For installation, compatibility checks, diagnostics, and removal instructions,
use the [patch repository's guide](https://github.com/thomasgregg/ring-webrtc-backend-patch#readme).
Keep its release separate from the Ring View card release.

## Upstream status and retirement

Checked against Home Assistant Core **2026.12.2** on 13 December 2026.

- Home Assistant’s [Ring manifest](https://github.com/home-assistant/core/blob/2026.12.2/homeassistant/components/ring/manifest.json) still pins `ring-doorbell==0.9.14`. The optional patch applies to this version.
- The library maintainers merged [PR #534](https://github.com/python-ring-doorbell/python-ring-doorbell/pull/534) on 9 December. The [0.11.1 release](https://github.com/python-ring-doorbell/python-ring-doorbell/blob/0.11.1/ring_doorbell/webrtcstream.py) already checks whether the reader is the current task before awaiting it.
- Home Assistant installs its own pinned dependency. Check the manifest for your installed Core release before deciding whether the workaround still applies.

Once Core includes the fix, follow the [patch removal instructions](https://github.com/thomasgregg/ring-webrtc-backend-patch#readme)
and verify that Live reconnects after several open and close cycles. Leave
dependency updates to Home Assistant.

[iPhone and playback troubleshooting](playback-and-troubleshooting.md)
