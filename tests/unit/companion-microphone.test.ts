import { afterEach, describe, expect, it, vi } from "vitest";
import { companionBridge, CompanionMicrophone } from "../../src/media/companion-microphone";

const bridge = () => ({
  config: { webrtc: { hasCameraMicrophoneStream: true } },
  sendMessage: vi.fn(async () => ({ session_id: "one" })),
  fireMessage: vi.fn(),
});
const stopped = (session_id: string, code = "interrupted") =>
  window.dispatchEvent(new CustomEvent("webrtc-stream-stopped", { detail: { session_id, code } }));

afterEach(() => vi.unstubAllGlobals());

describe("HA Companion microphone", () => {
  it("only uses the complete advertised bridge on HTTP", () => {
    const app = bridge();
    vi.stubGlobal("isSecureContext", true);
    expect(companionBridge(app)).toBeUndefined();
    vi.stubGlobal("isSecureContext", false);
    expect(companionBridge()).toBeUndefined();
    expect(companionBridge({ ...app, config: {} })).toBeUndefined();
    expect(companionBridge({ ...app, fireMessage: undefined } as unknown as typeof app)).toBeUndefined();
    expect(companionBridge(app)).toBe(app);
    expect(app.sendMessage).not.toHaveBeenCalled();
  });

  it("stops a late grant by ID without touching a newer hold or another camera", async () => {
    const app = bridge();
    let grant!: (v: { session_id: string }) => void;
    app.sendMessage.mockImplementationOnce(() => new Promise(resolve => { grant = resolve; }));
    const first = vi.fn(), second = vi.fn();
    const a = new CompanionMicrophone(app, first);
    const pending = a.start("camera.a");
    a.stop();
    const b = new CompanionMicrophone(app, second);
    await b.start("camera.b");
    grant({ session_id: "late" });
    await pending;
    stopped("late");
    expect(first).not.toHaveBeenCalled();
    expect(second.mock.calls).toEqual([["on"]]);
    expect(app.fireMessage.mock.calls).toEqual([[{ type: "webrtc/stream/stop", payload: { session_id: "late" } }]]);
    b.stop();
    b.stop();
    stopped("one");
    expect(app.fireMessage).toHaveBeenCalledTimes(2);
    expect(second).toHaveBeenCalledTimes(1);
  });

  it("stops each cancelled hold once when the same camera connects out of order", async () => {
    const app = bridge(), report = vi.fn();
    const grants: Array<(result: { session_id: string }) => void> = [];
    app.sendMessage.mockImplementation(() => new Promise(resolve => grants.push(resolve)));
    const holds = [0, 1, 2].map(() => new CompanionMicrophone(app, report));
    const starts = holds.map(mic => {
      const start = mic.start("camera.front");
      mic.stop();
      mic.stop();
      return start;
    });
    for (const index of [2, 0, 1]) {
      grants[index]!({ session_id: String(index) });
      await starts[index];
      expect(app.fireMessage).toHaveBeenLastCalledWith({
        type: "webrtc/stream/stop", payload: { session_id: String(index) },
      });
    }
    expect(app.fireMessage).toHaveBeenCalledTimes(3);
    expect(report).not.toHaveBeenCalled();
  });

  it.each([["microphone_denied", "denied"], ["interrupted", "interrupted"], ["timeout", "failed"],
    ["server_unavailable", "failed"], ["signaling_failed", "failed"]])("handles %s without retry", async (code, result) => {
    const app = bridge(), report = vi.fn();
    app.sendMessage.mockRejectedValueOnce({ code });
    const mic = new CompanionMicrophone(app, report);
    await mic.start("camera.front");
    expect(report.mock.calls).toEqual([[result]]);
    expect(app.sendMessage).toHaveBeenCalledTimes(1);
    expect(app.fireMessage).not.toHaveBeenCalled();
  });

  it("handles app interruption just once and never stops another session", async () => {
    const app = bridge(), report = vi.fn();
    const mic = new CompanionMicrophone(app, report);
    await mic.start("camera.front");
    stopped("other");
    stopped("one");
    stopped("one");
    mic.stop();
    expect(report.mock.calls).toEqual([["on"], ["interrupted"]]);
    expect(app.fireMessage).not.toHaveBeenCalled();
  });
});
