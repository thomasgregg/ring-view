const Ji = /* @__PURE__ */ new WeakMap();
function ui(e, t) {
  const i = e.entities;
  if (!i) return [];
  let s = Ji.get(i);
  if (!s) {
    s = /* @__PURE__ */ new Map();
    for (const r of Object.values(i)) {
      if (!r.device_id) continue;
      const n = s.get(r.device_id);
      n ? n.push(r.entity_id) : s.set(r.device_id, [r.entity_id]);
    }
    Ji.set(i, s);
  }
  return s.get(t) ?? [];
}
function nn(e, t) {
  return e.user?.id !== t.user?.id || e.entities !== t.entities || e.devices !== t.devices || e.connection !== t.connection || e.config !== t.config || e.language !== t.language || e.locale !== t.locale || e.themes !== t.themes || e.states === t.states;
}
function _i(e, t, i) {
  if (nn(e, t)) return !0;
  const s = (a) => e.states[a] !== t.states[a];
  if ([
    i.entity,
    i.history_camera,
    i.dashboard_stream,
    i.event_image_entity,
    i.recording_entity,
    i.live_entity,
    i.snapshot_entity,
    i.last_activity_entity,
    i.doorbell_entity,
    i.door_entity,
    i.door_contact_entity
  ].some((a) => a && s(a))) return !0;
  const n = t.entities?.[i.history_camera || i.live_entity || i.entity || ""];
  if (n?.platform === "frigate" && n.device_id && i.event_image_entity === void 0 && ui(t, n.device_id).some((a) => a.startsWith("image.") && s(a))) return !0;
  let o;
  for (const a of [i.recording_entity, i.last_activity_entity, i.snapshot_entity]) {
    const d = a && t.entities?.[a];
    if (!(!d || !d.device_id || d.device_id === o || !(i.recording_entity.startsWith("select.") && a === i.last_activity_entity) && d.platform !== "ring" && d.platform !== "mqtt") && (o = d.device_id, ui(t, d.device_id).some(s)))
      return !0;
  }
  return !1;
}
let de, te;
function on(e) {
  return de?.entityId === e.live_entity ? de : void 0;
}
function $i() {
  if (!(!document.pictureInPictureEnabled || window.top !== window || typeof HTMLVideoElement.prototype.requestPictureInPicture != "function"))
    return document.querySelector("home-assistant")?.shadowRoot ?? void 0;
}
class Ri {
  constructor(t, i) {
    this.entityId = t, this.connection = i, this.player = document.createElement("ring-view-native-camera-adapter"), this.disposed = !1, this.close = () => {
      this.disposed || (this.disposed = !0, this.unwatch(), window.clearTimeout(this.timer), this.player.remove(), te === this && (te = void 0), de === this && (de = void 0, this.notify()));
    }, this.player.style.cssText = "position:fixed;inset:0 auto auto 0;width:1px;height:1px;opacity:0;pointer-events:none", this.player.inert = !0, this.player.controls = !1, this.player.allowExoPlayer = !1, this.player.connection = i;
  }
  static acquire(t, i) {
    if (te?.entityId === t && te.connection === i && te.player.isConnected && te.video?.srcObject) {
      const s = te;
      return te = void 0, window.clearTimeout(s.timer), s.unwatch(), s;
    }
    return new Ri(t, i);
  }
  park(t) {
    return this.disposed || !t.isConnected || this.connection?.connected === !1 || this.player.pictureSource?.video !== t || !t.srcObject ? !1 : (this.player.stopTalking(), de?.close(), de = this, this.video = t, t.addEventListener("leavepictureinpicture", this.close), t.addEventListener("emptied", this.close), t.addEventListener("error", this.close), window.addEventListener("pagehide", this.close), this.connection?.addEventListener?.("disconnected", this.close), document.dispatchEvent(new Event("ring-view-picture-changed")), !0);
  }
  returnPicture() {
    return de !== this || (te?.close(), de = void 0, te = this, this.video?.removeEventListener("leavepictureinpicture", this.close), this.timer = window.setTimeout(this.close, 3500), this.video?.matches(":picture-in-picture") && document.exitPictureInPicture().catch(this.close), this.notify()), "live";
  }
  notify() {
    document.dispatchEvent(new Event("ring-view-picture-changed")), document.dispatchEvent(new Event("viewer-closed"));
  }
  unwatch() {
    this.video?.removeEventListener("leavepictureinpicture", this.close), this.video?.removeEventListener("emptied", this.close), this.video?.removeEventListener("error", this.close), window.removeEventListener("pagehide", this.close), this.connection?.removeEventListener?.("disconnected", this.close);
  }
}
function an(e) {
  if (!(typeof MediaStream > "u" || !(e.srcObject instanceof MediaStream) || !e.srcObject.getVideoTracks().length || window.top !== window))
    return window.documentPictureInPicture;
}
let De;
function dn(e) {
  return De?.entityId === e.live_entity ? De : void 0;
}
class cn {
  constructor(t, i, s) {
    this.popup = t, this.onClose = s, this.path = location.pathname, this.closed = !1, this.syncSource = () => {
      this.source && (this.muted = this.source.muted, this.source.srcObject && this.screen.srcObject !== this.source.srcObject && (this.screen.srcObject = this.source.srcObject));
    }, this.follow = () => {
      const n = this.adapter?.pictureSource?.video.srcObject;
      this.closed || !(n instanceof MediaStream) || !n.getVideoTracks().length || this.screen.srcObject !== n && (this.screen.onplaying = () => {
        window.clearTimeout(this.timer), this.status.textContent = "";
      }, this.screen.srcObject = n, this.screen.onerror = this.close);
    }, this.close = () => {
      this.closed || (this.closed = !0, this.releaseSource(), window.clearTimeout(this.timer), window.removeEventListener("pagehide", this.close), this.popup.removeEventListener("pagehide", this.close), this.connection?.removeEventListener?.("disconnected", this.close), this.screen.srcObject = null, this.adapter?.remove(), this.popup.closed || this.popup.close(), De === this && (De = void 0, document.dispatchEvent(new Event("ring-view-picture-changed")), document.dispatchEvent(new Event("viewer-closed"))), this.onClose?.());
    };
    const r = t.document;
    r.body.style.cssText = "margin:0;background:black;color:white;display:grid;place-items:center;height:100vh;font:14px system-ui", this.screen = r.createElement("video"), this.screen.style.cssText = "width:100vw;height:100vh;object-fit:contain;display:block", this.screen.autoplay = !0, this.screen.playsInline = !0, this.screen.muted = !0, this.screen.disablePictureInPicture = !0, this.screen.srcObject = i.srcObject, this.muted = i.muted, this.source = i, i.addEventListener("volumechange", this.syncSource), i.addEventListener("loadedmetadata", this.syncSource), this.status = r.createElement("span"), this.status.style.position = "absolute", r.body.append(this.screen, this.status), t.addEventListener("pagehide", this.close, { once: !0 }), window.addEventListener("pagehide", this.close, { once: !0 });
  }
  releaseSource() {
    this.source?.removeEventListener("volumechange", this.syncSource), this.source?.removeEventListener("loadedmetadata", this.syncSource), this.source = void 0;
  }
  handoff(t, i, s) {
    return this.closed || this.popup.closed || location.pathname === this.path || i?.connected === !1 || !document.body.isConnected ? !1 : (this.releaseSource(), this.onClose = void 0, De?.close(), De = this, this.entityId = t.entity_id, this.connection = i, i?.addEventListener?.("disconnected", this.close), this.status.textContent = s, this.screen.srcObject = null, document.dispatchEvent(new Event("ring-view-picture-changed")), queueMicrotask(() => {
      if (this.closed || this.popup.closed) return this.close();
      const r = this.adapter = document.createElement("ring-view-native-camera-adapter");
      r.style.cssText = "position:fixed;inset:0 auto auto 0;width:1px;height:1px;opacity:0;pointer-events:none", r.inert = !0, r.stateObj = t, r.connection = i, r.controls = !1, r.allowExoPlayer = !1, r.muted = this.muted, r.addEventListener("native-media-error", this.close), r.addEventListener("native-media-ready", this.follow), r.addEventListener("native-video-changed", this.follow), r.addEventListener("ring-view-media-aspect-ratio", this.follow), this.timer = window.setTimeout(this.close, 3e4), (document.querySelector("home-assistant")?.shadowRoot ?? document.body).append(r);
    }), !0);
  }
  returnPicture() {
    return this.close(), "live";
  }
}
const rt = "ring-view-camera", nt = "ring-view-live-entity", ot = "ring-view-recording-entity", at = "ring-view-card", Bs = "ring-view:viewer";
function ee(e) {
  return JSON.stringify([
    e.entity,
    e.live_entity,
    e.recording_entity,
    e.snapshot_entity,
    e.doorbell_entity,
    e.door_entity,
    e.door_contact_entity,
    e.door_action,
    e.door_hold_to_activate,
    e.door_control_location,
    e.door_control_visibility,
    e.name
  ]);
}
function ln(e) {
  try {
    const t = Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-");
    return sessionStorage.setItem(Bs, JSON.stringify([t, ee(e)])), t;
  } catch {
    return "unverified";
  }
}
function Fs(e) {
  try {
    const t = JSON.parse(sessionStorage.getItem(Bs) ?? "null");
    if (Array.isArray(t) && t[0] === e && typeof t[1] == "string") return t[1];
  } catch {
  }
}
const dt = "ring-view-mode", ct = "ring-view-ringing-until";
function Ae() {
  return `${window.location.pathname}${window.location.search}${window.location.hash}`;
}
function ei(e = new URLSearchParams(window.location.search)) {
  const t = e.get(rt), i = e.get(dt);
  if (!(!t || !/^(camera|select)\.[a-z0-9_]+$/.test(t) || i !== "live" && i !== "last_recording" || e.getAll(rt).length !== 1 || e.getAll(dt).length !== 1 || [nt, ot, at, ct].some((s) => e.has(s))))
    return { camera: t, mode: i };
}
function ze(e = window.location.search) {
  const t = e instanceof URLSearchParams ? e : new URLSearchParams(e);
  if (t.has(rt)) return;
  const i = t.get(nt) ?? "", s = t.get(ot) ?? "", r = t.get(dt);
  if (i && !/^camera\.[a-z0-9_]+$/.test(i) || s && !/^(camera|select)\.[a-z0-9_]+$/.test(s) || !(r === "live" ? i : s) || r !== "live" && r !== "last_recording")
    return;
  const n = t.get(ct), o = n === null ? void 0 : Number(n);
  return {
    liveEntity: i,
    recordingEntity: s,
    cardId: t.get(at) ?? void 0,
    mode: r,
    ringingUntil: o !== void 0 && Number.isFinite(o) ? o : void 0
  };
}
function Oe(e, t) {
  return e?.liveEntity === t.live_entity && e.recordingEntity === t.recording_entity;
}
function hn(e, t) {
  const i = new URL(e, window.location.origin);
  return i.searchParams.delete(rt), t.liveEntity ? i.searchParams.set(nt, t.liveEntity) : i.searchParams.delete(nt), t.recordingEntity ? i.searchParams.set(ot, t.recordingEntity) : i.searchParams.delete(ot), i.searchParams.set(dt, t.mode), t.cardId !== void 0 ? i.searchParams.set(at, t.cardId) : i.searchParams.delete(at), t.ringingUntil !== void 0 && t.ringingUntil > Date.now() ? i.searchParams.set(ct, String(t.ringingUntil)) : i.searchParams.delete(ct), `${i.pathname}${i.search}${i.hash}`;
}
function Pt(e) {
  const t = new URL(e, window.location.origin);
  return t.searchParams.delete(rt), t.searchParams.delete(nt), t.searchParams.delete(ot), t.searchParams.delete(dt), t.searchParams.delete(at), t.searchParams.delete(ct), `${t.pathname}${t.search}${t.hash}`;
}
function $e(e, t) {
  try {
    const i = window.history.state && typeof window.history.state == "object" ? window.history.state : {};
    let s = i;
    if (t === null) {
      const { refreshUrl: r, ...n } = i;
      s = n;
    } else t !== void 0 && (s = { ...i, refreshUrl: t });
    window.history.replaceState(
      s,
      "",
      e
    );
  } catch {
  }
}
const qe = "ring-view-dialog", Ei = 12e3;
let ve;
const Mt = /* @__PURE__ */ new Map();
function ti(e, t) {
  t ? Mt.set(e, t) : Mt.delete(e), ve?.checkRestoreAccess();
}
function Ns(e, t) {
  return e.entity ? e.entity === t : e.live_entity === t || e.recording_entity === t;
}
function Ks(e) {
  return Array.from(Mt.values()).filter((t) => Ns(t, e));
}
function un(e) {
  for (const t of Mt.values())
    if (e.live_entity === t.live_entity && e.recording_entity === t.recording_entity && ee(e) !== ee(t)) return !0;
  return !1;
}
function pn(e) {
  ve = e;
}
function vn(e) {
  ve === e && (ve = void 0);
}
function Qe(e) {
  return ve?.minimizedFor(e) ? ve : on(e) ?? dn(e);
}
function mn(e) {
  return !e.restored || !ve?.isOpenFor(e) ? !1 : (ve.adoptRestoredDialog(e), !0);
}
function Ye(e, t) {
  if (mn(t)) return;
  const i = Pt(Ae());
  $e(i), e.dispatchEvent(
    new CustomEvent("show-dialog", {
      detail: {
        dialogTag: qe,
        dialogImport: () => Promise.resolve().then(() => zd),
        dialogParams: { ...t, returnUrl: i },
        addHistory: !0
      },
      bubbles: !0,
      composed: !0
    })
  );
}
const gn = {
  "editor.history_camera": "Kamera für Aufnahmeverlauf",
  "editor.recording_hint": "Eine Aufnahmekamera oder Ring-MQTT Event Select hat Vorrang vor dem Verlauf. Eine andere Kamera ist möglich.",
  "editor.history_hint": "Kamera für Verlauf und letzte Aufnahme wählen. Leer lassen, um der Live-Kamera zu folgen.",
  "history.clips": "Clips",
  "history.recordings": "Aufnahmen",
  "history.snapshots": "Schnappschüsse",
  "history.all": "Alle Kameras",
  "history.recorder": "Rekorder",
  "history.folders": "Kameraordner",
  "editor.dashboard_stream": "Dashboard-Stream",
  "editor.history_visibility": "Zeigt die Schaltfläche für den Verlauf. Die letzte Aufnahme bleibt verfügbar, wenn ein Clip gefunden wird.",
  "editor.history_source": "Aufnahmeverlauf",
  "editor.event_image_entity": "Objektbild",
  "editor.event_preview": "Zuletzt erkanntes Objekt",
  "editor.stream_hint": "Anderen Stream im Dashboard verwenden. Bei Sprechen oder Türzugang bleibt der Hauptstream aktiv.",
  "editor.detected": "Erkannt",
  "editor.check_at_playback": "Prüfung bei Wiedergabe",
  "history.invalid": "Ungültige Medienquelle oder Bildentität.",
  "history.title": "Aufnahmeverlauf",
  "history.back": "Zurück",
  "history.retry": "Erneut versuchen",
  "history.more": "Mehr anzeigen",
  "history.empty": "Keine Aufnahmen in diesem Ordner.",
  "history.failed": "Medien nicht verfügbar. Zugriff in Home Assistant unter Medien prüfen.",
  "history.loading": "Medien werden geladen",
  "history.dashboard": "Zurück zum Dashboard",
  "history.exit": "Zurück zur Kamera",
  "history.ring": "Letztes Klingeln",
  "history.search": "Suchen",
  "history.start_time": "Startzeit",
  "history.duration": "Dauer",
  "history.today": "Heute",
  "history.yesterday": "Gestern",
  "history.no_results": "Keine Ergebnisse",
  "history.browse": "Kamera oder Ordner auswählen",
  "history.library": "Mediathek",
  "history.latest": "Letzte Objektbilder",
  "viewer.more_actions": "Weitere Aktionen",
  "viewer.pip_label": "Bild-in-Bild",
  "viewer.pip_waiting": "Bild-in-Bild verfügbar, sobald das Video bereit ist",
  "viewer.pip_return": "Zurück zur Kamera",
  "viewer.pip_enter": "Bild-in-Bild starten",
  "viewer.pip_exit": "Bild-in-Bild beenden",
  "viewer.pip_failed": "Bild-in-Bild konnte nicht umgeschaltet werden. Bitte erneut versuchen.",
  "viewer.pip_tap_again": "Zum Öffnen der Aufnahme erneut auf Bild-in-Bild tippen.",
  "talkback.webrtc_required": "Gegensprechen erfordert einen aktiven WebRTC-Stream.",
  "talkback.native_unavailable": "Natives Gegensprechen nicht verfügbar. Prüfe die Live-Kamera und die Labs-Einstellung für Zwei-Wege-Audio.",
  "config.talkback_provider": "Wähle für talkback_provider auto, home_assistant oder ring_view.",
  "editor.talkback_provider": "Audioverbindung",
  "editor.talkback_auto": "Automatisch",
  "common.camera": "Kamera",
  "common.close": "Schließen",
  "common.last_recording": "Letzte Aufnahme",
  "common.live": "Live",
  "common.optional": "optional",
  "common.retry": "Erneut versuchen",
  "editor.recording_entity": "Aufnahmeentität",
  "editor.recording_selection": "Ereignis",
  "editor.recording_selection_newest": "Neuestes Ereignis",
  "editor.recording_selection_selected": "Ausgewähltes Ereignis",
  "editor.live_entity": "Livebild",
  "editor.snapshot_entity": "Geräte-Snapshot",
  "editor.show_snapshot_button": "Snapshot",
  "editor.snapshot_directory": "Speicherordner",
  "editor.helper_snapshot_directory_public": "Dateien im Ordner www können öffentlich zugänglich sein.",
  "editor.helper_snapshot_directory_custom": "Dieser benutzerdefinierte Ordner muss möglicherweise zuerst in Home Assistant freigegeben werden.",
  "editor.dashboard_autoplay": "Video automatisch starten",
  "editor.dashboard_recording_muted": "Aufnahmen stumm",
  "editor.dashboard_live_muted": "Live stumm",
  "editor.fullscreen_autoplay_recording": "Aufnahmen automatisch starten",
  "editor.recording_muted": "Aufnahmen stumm",
  "editor.live_muted": "Live stumm",
  "editor.two_way_audio": "Gegensprechen",
  "editor.doorbell_entity": "Türklingel",
  "editor.door_access": "Türzugang",
  "editor.door_entity": "Türschloss",
  "editor.door_contact_entity": "Türkontakt",
  "editor.door_action": "Aktion",
  "editor.door_action_unlock": "Entriegeln",
  "editor.door_action_open": "Tür öffnen",
  "editor.door_control_visibility": "Sichtbar bei",
  "editor.door_visibility_live": "Nur Live",
  "editor.door_visibility_all": "Live und Aufnahmen",
  "editor.door_hold_to_activate": "Zum Aktivieren halten",
  "editor.door_control_location": "Türsteuerung",
  "editor.door_location_viewer": "Nur Vollbild",
  "editor.door_location_dashboard_only": "Nur Karte",
  "editor.door_dashboard_hidden": "Die Türsteuerung ist ausgeblendet. Aktiviere unter „Kartenverhalten“ die Option „Kamerasteuerung anzeigen“.",
  "editor.door_location_dashboard": "Karte und Vollbild",
  "editor.card_appearance": "Erscheinungsbild",
  "editor.name": "Kameraname",
  "editor.show_name": "Kameranamen anzeigen",
  "editor.last_activity_entity": "Letzte Aktivität",
  "editor.show_action_button_labels": "Text auf Sprech- und Türtasten",
  "editor.show_pip_button": "Bild-in-Bild-Schaltfläche",
  "editor.preview_source": "Vorschaubild",
  "editor.preview_fallback": "Wenn Aufnahmezeiten nicht vergleichbar sind",
  "editor.aspect_ratio": "Bildformat",
  "editor.fit_mode": "Bildanpassung",
  "editor.preview_recording": "Letzte Aufnahme",
  "editor.preview_live": "Standbild aus Live",
  "editor.preview_default": "Der Startansicht folgen",
  "editor.preview_snapshot": "Geräte-Snapshot",
  "editor.preview_newest": "Neuestes Bild",
  "editor.aspect_widescreen": "Breitbild (16:9)",
  "editor.aspect_standard": "Standard (4:3)",
  "editor.aspect_square": "Quadratisch (1:1)",
  "editor.aspect_auto": "Automatisch",
  "editor.fit_cover": "Ausfüllen",
  "editor.fit_contain": "Einpassen",
  "editor.warnings": "Konfigurationswarnungen",
  "card.open_viewer": "Kameraansicht „{name}“ öffnen — {mode}",
  "card.open_image": "Bild im Vollbild öffnen",
  "card.open_named_image": "Bild von „{name}“ im Vollbild öffnen",
  "card.open_live": "Live-Ansicht öffnen",
  "card.open_recording": "Letzte Aufnahme öffnen",
  "card.preview_alt": "Vorschau für {name}",
  "card.preview_unavailable": "Kameravorschau nicht verfügbar",
  "card.description": "Kameras, Livebilder und Aufnahmen in Home Assistant anzeigen.",
  "activity.relative": "Aktivität · {time}",
  "activity.accessible": "Letzte Aktivität, {time}",
  "activity.title": "Letzte Aktivität: {time}",
  "warning.unavailable": "{name} ist nicht verfügbar.",
  "warning.recording_media": "Die Aufnahmequelle liefert weder eine abspielbare Aufnahme-URL noch ein verwendbares Kamerabild.",
  "warning.live_stream": "Die Live-Kamera meldet keine Unterstützung für Kamera-Streaming.",
  "warning.talkback_unsupported": "Zwei-Wege-Audio erfordert die offizielle Ring-Live-Ansicht-Kamera. Video bleibt verfügbar und vorhandenes eingehendes Audio bleibt unbeeinträchtigt.",
  "warning.doorbell_event": "Dieses Ereignis meldet keinen unterstützten Klingeltyp.",
  "warning.door_open_unsupported": "Das ausgewählte Schloss unterstützt das Öffnen der Türfalle nicht. Wähle Entriegeln oder ein kompatibles Schloss.",
  "warning.snapshot_required": "Wähle eine Kamera für Geräte-Schnappschüsse aus, um diese Vorschauoption zu verwenden.",
  "warning.activity_timestamp": "Die ausgewählte Entität für die letzte Aktivität liefert derzeit kein gültiges Aktivitätsdatum mit Uhrzeit.",
  "warning.compatibility": "Die native Kamerakomponente von Home Assistant ist noch nicht geladen. Die Karte versucht, sie beim Öffnen zu laden.",
  "config.invalid": "Ungültige Kartenkonfiguration.",
  "config.entity_required": "{label} muss eine Kamera-Entität sein.",
  "config.recording_source_required": "Die Aufnahmequelle muss eine Kamera- oder Auswahl-Entität sein.",
  "config.recording_entity": "Entität für letzte Aufnahme",
  "config.recording_selection": "recording_selection muss newest oder selected sein.",
  "config.live_entity": "Live-Kamera-Entität",
  "config.snapshot_entity": "Entität für Geräte-Schnappschuss",
  "config.snapshot_directory_required": "snapshot_directory ist erforderlich.",
  "config.snapshot_directory_absolute": "snapshot_directory muss ein absoluter Pfad sein, der mit / beginnt.",
  "config.snapshot_directory_root": "snapshot_directory darf nicht das Stammverzeichnis des Dateisystems sein.",
  "config.snapshot_directory_unsafe": "snapshot_directory enthält einen unsicheren oder nicht unterstützten Pfadabschnitt.",
  "config.last_activity_entity": "last_activity_entity muss eine gültige Entitäts-ID sein.",
  "config.default_mode": "default_mode muss last_recording oder live sein.",
  "config.preview_source": "preview_source ist ungültig.",
  "config.preview_fallback": "preview_fallback muss last_recording oder snapshot sein.",
  "config.aspect_ratio": "aspect_ratio ist ungültig.",
  "config.fit_mode": "fit_mode ist ungültig.",
  "config.doorbell_entity": "doorbell_entity muss eine Ereignis- oder Binärsensor-Entität sein.",
  "config.door_entity": "door_entity muss eine Schloss-Entität sein.",
  "config.door_contact_entity": "door_contact_entity muss eine Binärsensor-Entität sein.",
  "config.door_action": "door_action muss unlock oder open sein.",
  "config.door_control_visibility": "door_control_visibility muss live_only oder all_views sein.",
  "config.door_control_location": "door_control_location muss viewer_only, dashboard_only oder dashboard_and_viewer sein.",
  "config.dashboard_behavior": "dashboard_behavior muss open_viewer oder interactive sein.",
  "config.dashboard_start": "dashboard_start muss on_demand, last_recording oder live sein.",
  "ring.alert": "Jemand ist an der Tür",
  "ring.open_live": "Live-Ansicht öffnen",
  "viewer.close_aria": "Kameraansicht schließen",
  "viewer.expand_aria": "Kameraansicht im Vollbild öffnen",
  "viewer.camera_view": "Kameraansicht",
  "viewer.entity_unavailable": "Kamera-Entität ist nicht verfügbar.",
  "viewer.suspended": "Wiedergabe pausiert, solange dieser Tab ausgeblendet ist.",
  "snapshot.options": "Schnappschussoptionen",
  "snapshot.recording": "Bild aus der Aufnahme",
  "snapshot.admin_required": "Nur Home Assistant-Administratoren können Aufnahmebilder speichern.",
  "snapshot.media_required": "Zum Speichern Media Source aktivieren und einen Ordner unter /media wählen.",
  "snapshot.frame_failed": "Das Bild aus der Aufnahme konnte nicht gespeichert werden.",
  "snapshot.live": "Live-Schnappschuss",
  "snapshot.download_unavailable": "Herunterladen ist hier nicht möglich.",
  "snapshot.download": "Schnappschuss herunterladen",
  "snapshot.downloading": "Download läuft…",
  "snapshot.download_failed": "Das aktuelle Kamerabild konnte nicht heruntergeladen werden.",
  "snapshot.save_named": "Schnappschuss in Home Assistant speichern",
  "snapshot.save_ha": "In Home Assistant speichern",
  "viewer.stream_details": "Streamdetails anzeigen",
  "viewer.badge_connecting": "Verbinden…",
  "viewer.badge_reconnecting": "Neu verbinden…",
  "viewer.badge_unavailable": "Nicht verfügbar",
  "viewer.badge_disconnected": "Getrennt",
  "viewer.badge_loading": "Laden…",
  "viewer.connecting_live": "Live-Ansicht wird verbunden…",
  "viewer.loading_recording": "Letzte Aufnahme wird geladen…",
  "viewer.play_recording": "Letzte Aufnahme abspielen",
  "viewer.start_live": "Live-Ansicht starten",
  "viewer.resume_live": "Live-Ansicht fortsetzen",
  "viewer.native_unavailable_title": "Native Kamerawiedergabe ist nicht verfügbar.",
  "viewer.native_unavailable_detail": "Diese Home-Assistant-Version stellt die erwartete Kamerakomponente nicht bereit.",
  "viewer.open_ha_camera": "Home-Assistant-Kamera öffnen",
  "viewer.live_failed": "Live-Ansicht konnte nicht gestartet werden.",
  "viewer.recording_unavailable_short": "Aufnahme nicht verfügbar",
  "viewer.recording_refresh_timeout": "Ring-MQTT hat nicht rechtzeitig eine neue Aufnahme-URL bereitgestellt.",
  "viewer.recording_refresh_failed": "Home Assistant konnte die Ring-MQTT-Aufnahme-URL nicht aktualisieren.",
  "viewer.recording_selection_missing": "Wähle zuerst ein Ereignis in der Ring-MQTT-Entität „Event Select“ aus.",
  "viewer.recording_playback_failed": "Die ausgewählte Ring-MQTT-Aufnahme konnte nicht abgespielt werden.",
  "viewer.recording_source_unsupported": "Diese Auswahl-Entität liefert weder eine abspielbare Aufnahme-URL noch ein erkanntes Ring-MQTT-Bedienelement „Event Select“.",
  "viewer.ring_protect": "Möglicherweise ist ein Ring-Protect-Abonnement erforderlich.",
  "viewer.switch_live": "Zu Live wechseln",
  "viewer.switch_recording": "Zur letzten Aufnahme wechseln",
  "viewer.mode_selected_live": "Live-Ansicht ausgewählt.",
  "viewer.mode_selected_recording": "Letzte Aufnahme ausgewählt.",
  "snapshot.saving": "Schnappschuss wird aufgenommen",
  "snapshot.saved": "Schnappschuss gespeichert",
  "snapshot.unavailable": "Schnappschuss-Kamera nicht verfügbar.",
  "snapshot.write_failed": "Home Assistant kann nicht in den Schnappschuss-Ordner schreiben.",
  "snapshot.camera_failed": "Die Kamera konnte keinen Schnappschuss bereitstellen.",
  "snapshot.refresh_unavailable": "Das Ring-MQTT-Bedienelement zum Aktualisieren des Schnappschusses ist nicht verfügbar.",
  "snapshot.connection_failed": "Home Assistant ist nicht verfügbar. Versuche es erneut, sobald die Verbindung wiederhergestellt ist.",
  "snapshot.permission_failed": "Du bist nicht berechtigt, diesen Schnappschuss aufzunehmen.",
  "snapshot.timeout": "Zeitüberschreitung bei der Schnappschuss-Anfrage.",
  "snapshot.failed": "Der Schnappschuss konnte nicht gespeichert werden.",
  "viewer.recording_loaded_muted": "Die Aufnahme ist bereit. Aktiviere den Ton bei Bedarf über die Videosteuerung.",
  "viewer.recording_loaded_audio": "Letzte Aufnahme geladen. Audio ist verfügbar.",
  "viewer.live_connected_audio": "Live-Ansicht verbunden. Audio ist verfügbar.",
  "viewer.live_connected_no_audio": "Live-Ansicht verbunden. Keine Audiospur erkannt.",
  "viewer.live_connected_muted": "Live-Ansicht verbunden. Audio ist stummgeschaltet.",
  "viewer.live_detecting_audio": "Live-Ansicht verbunden. Audiostatus wird noch ermittelt.",
  "viewer.trying_ha": "Wiedergabe über die Home-Assistant-Kamera wird versucht.",
  "viewer.refreshing_recording": "Ring-MQTT-Aufnahme-URL wird aktualisiert…",
  "viewer.preparing_latest_recording": "Neueste Ring-MQTT-Aufnahme wird vorbereitet…",
  "viewer.preparing_compatible_recording": "Kompatible Ring-MQTT-Aufnahme wird vorbereitet…",
  "viewer.recording_audio_blocked": "Der Browser hat die automatische Wiedergabe mit Ton blockiert. Drücke Wiedergabe, um die Aufnahme zu starten.",
  "viewer.recording_manual_playback": "Die Aufnahme ist bereit. Starte sie über die Videosteuerung.",
  "viewer.retrying_live": "Live-Ansicht wird erneut verbunden…",
  "talkback.connecting": "Video und eingehendes Audio werden verbunden.",
  "talkback.connecting_short": "Sprechen – Verbindung wird hergestellt…",
  "talkback.requesting_microphone": "Mikrofon wird angefordert",
  "talkback.talk_short": "Sprechen",
  "talkback.hold_to_talk": "Zum Sprechen halten",
  "talkback.release_to_stop": "Zum Beenden loslassen",
  "talkback.permission_denied": "Mikrofonzugriff abgelehnt.",
  "talkback.no_microphone": "Kein Mikrofon gefunden.",
  "talkback.microphone_busy": "Mikrofon nicht verfügbar.",
  "talkback.microphone_ended": "Mikrofon gestoppt.",
  "talkback.talking": "Mikrofon aktiv",
  "talkback.https_short": "Sprechen erfordert HTTPS",
  "talkback.https_required": "Mikrofonzugriff erfordert HTTPS.",
  "talkback.playback_muted": "Der Browser hat die Live-Ansicht stumm gestartet. Ton kann über die Videosteuerung aktiviert werden.",
  "talkback.temporarily_disconnected": "Verbindung unterbrochen. Wiederherstellung derselben Sitzung wird abgewartet.",
  "talkback.webrtc_unavailable": "Dieser Browser oder die Home-Assistant-Verbindung kann Zwei-Wege-Audio nicht starten.",
  "door.actions": "Besucheraktionen",
  "door.hold_to_unlock": "Zum Entriegeln halten",
  "door.hold_to_open": "Zum Öffnen halten",
  "door.unlock": "Entriegeln",
  "door.open_short": "Öffnen",
  "door.open": "Tür öffnen",
  "door.unlocking": "Wird entriegelt…",
  "door.opening": "Tür wird geöffnet…",
  "door.unlocked": "Tür entriegelt",
  "door.opened": "Tür geöffnet",
  "door.unavailable": "Tür nicht verfügbar",
  "door.jammed": "Türschloss blockiert",
  "door.open_unsupported": "Öffnen nicht unterstützt",
  "door.contact_open": "Tür offen",
  "door.contact_unknown": "Status unbekannt",
  "door.open_when_ready": "Tür kann geöffnet werden, sobald das Live-Video verbunden ist",
  "door.unlock_when_ready": "Tür kann entriegelt werden, sobald das Live-Video verbunden ist",
  "door.unlock_failed": "Die Tür konnte nicht entriegelt werden.",
  "door.open_failed": "Die Tür konnte nicht geöffnet werden.",
  "recording_time.accessible": "Aufgenommen {time}",
  "recording_time.title": "Aufgenommen: {time}",
  "editor.enable_recording_timestamp": "Aktiviere den Ring-Sensor Letzte Aufnahme unter Einstellungen → Geräte & Dienste → Entitäten, um das Aufnahmealter automatisch anzuzeigen.",
  "config.dashboard_controls": "dashboard_controls muss true oder false sein.",
  "config.dashboard_control_layout": "Für dashboard_control_layout overlay, toolbar oder bottom angeben.",
  "editor.dashboard_control_layout": "Anordnung der Bedienelemente",
  "editor.layout_overlay": "Über dem Bild eingeblendet",
  "editor.layout_toolbar": "Obere Symbolleiste",
  "editor.layout_bottom": "Untere Symbolleiste",
  "config.dashboard_tap_action": "Für dashboard_tap_action fullscreen oder play angeben.",
  "editor.dashboard_controls": "Kamerasteuerung anzeigen",
  "editor.dashboard_tap_action": "Aktion beim Tippen",
  "editor.tap_fullscreen": "Vollbild öffnen",
  "editor.tap_play": "In der Karte abspielen",
  "editor.tap_player": "Player bedienen",
  "editor.helper_second_tap": "Erneut tippen für Vollbild.",
  "editor.features": "Funktionen",
  "editor.sources": "Erweiterte Kameraeinstellungen",
  "editor.playback": "Wiedergabe und Ton",
  "editor.choose_camera": "Kamera auswählen",
  "editor.cancel": "Abbrechen",
  "editor.apply_sources": "Quellen übernehmen",
  "editor.match_hint": "Prüfe, ob die Quellen zusammengehören. Ein Kamerawechsel entfernt Titel und Türzugang.",
  "editor.card_behavior": "Kartenverhalten",
  "editor.card": "Karte",
  "editor.fullscreen": "Vollbild",
  "editor.reset_sources": "Auf Automatik zurücksetzen",
  "editor.single_tap": "Ein Tipp reicht für die Türaktion.",
  "editor.door_recordings": "Die Tür reagiert auch bei der Wiedergabe alter Aufnahmen.",
  "editor.autoplay_sound": "Der Browser kann Autostart mit Ton blockieren.",
  "editor.simulate_ring": "Klingeln simulieren",
  "editor.preview_fullscreen": "Vollbildvorschau",
  "editor.opening_view": "Startansicht",
  "editor.last_used": "Zuletzt verwendete Ansicht",
  "editor.autoplay_last_used": "War Live zuletzt aktiv, verbindet sich die Kamera automatisch.",
  "config.opening_view": "opening_view muss last_recording, live, last_used oder last_used_or_live sein.",
  "config.dashboard_autoplay": "dashboard_autoplay muss true oder false sein.",
  "config.fullscreen_autoplay_recording": "fullscreen_autoplay_recording muss true oder false sein.",
  "editor.last_used_live_fallback": "Öffnet Live, wenn in diesem Browser noch keine Ansicht gespeichert ist.",
  "editor.invalid_recording": "Wähle eine Aufnahmekamera oder Ring-MQTT Event Select. Live- und Snapshot-Kameras können keine Aufnahmen wiedergeben.",
  "editor.snapshot_fallback": "Manuelle Snapshots verwenden vorübergehend die Live-Kamera.",
  "door.open_sent": "Öffnungsbefehl gesendet",
  "door.unlock_sent": "Entriegelungsbefehl gesendet",
  "door.unconfirmed": "Keine Antwort. Vor erneutem Versuch Tür prüfen.",
  "config.boolean": "true oder false ohne Anführungszeichen verwenden.",
  "config.no_sources": "Keine aktive Quelle. In den erweiterten Kameraeinstellungen eine Quelle auswählen oder auf Automatik zurücksetzen.",
  "editor.source_hint": "Zum Deaktivieren die Auswahl löschen.",
  "editor.offline_source": "Diese Quelle ist nicht verfügbar. Bitte die Entität prüfen oder eine andere wählen.",
  "editor.source_disabled": "Deaktiviert. Entität wählen oder auf Automatik zurücksetzen."
}, fn = {
  "editor.history_camera": "History camera",
  "editor.recording_hint": "A recording camera or Ring-MQTT Event Select takes priority over history. You can use another camera.",
  "editor.history_hint": "Choose a camera for history and the latest clip. Leave empty to follow the live camera.",
  "history.clips": "Clips",
  "history.recordings": "Recordings",
  "history.snapshots": "Snapshots",
  "history.all": "All cameras",
  "history.recorder": "Recorder",
  "history.folders": "Camera folders",
  "editor.dashboard_stream": "Dashboard stream",
  "editor.history_visibility": "Show the history button. Last recording stays available when a clip is found.",
  "editor.history_source": "Recording history",
  "editor.event_image_entity": "Object image",
  "editor.event_preview": "Last detected object",
  "editor.stream_hint": "Use another stream on the dashboard. Talk or door access keeps the main stream active.",
  "editor.detected": "Detected",
  "editor.check_at_playback": "Checked during playback",
  "history.invalid": "Invalid media source or image entity.",
  "history.title": "Recording history",
  "history.back": "Back",
  "history.retry": "Retry",
  "history.more": "Show more",
  "history.empty": "No recordings in this folder.",
  "history.failed": "Media unavailable. Check access to this source in Home Assistant Media.",
  "history.loading": "Loading media",
  "history.dashboard": "Return to dashboard",
  "history.exit": "Return to camera",
  "history.ring": "Last doorbell event",
  "history.search": "Search",
  "history.start_time": "Start time",
  "history.duration": "Duration",
  "history.today": "Today",
  "history.yesterday": "Yesterday",
  "history.no_results": "No results",
  "history.browse": "Choose a camera or folder",
  "history.library": "Media library",
  "history.latest": "Latest object images",
  "viewer.more_actions": "More actions",
  "viewer.pip_label": "Picture-in-picture",
  "viewer.pip_waiting": "Picture-in-picture available when video is ready",
  "viewer.pip_return": "Return to viewer",
  "viewer.pip_enter": "Enter picture-in-picture",
  "viewer.pip_exit": "Exit picture-in-picture",
  "viewer.pip_failed": "Could not switch picture-in-picture mode. Try again.",
  "viewer.pip_tap_again": "Tap PiP again to open the recording.",
  "talkback.webrtc_required": "Talk requires an active WebRTC stream.",
  "talkback.native_unavailable": "Native talkback unavailable. Check the Live camera and the Two-way audio Labs setting.",
  "config.talkback_provider": "Select auto, home_assistant or ring_view for talkback_provider.",
  "editor.talkback_provider": "Audio connection",
  "editor.talkback_auto": "Automatic",
  "common.camera": "Camera",
  "common.close": "Close",
  "common.last_recording": "Last recording",
  "common.live": "Live",
  "common.optional": "optional",
  "common.retry": "Retry",
  "editor.recording_entity": "Recording entity",
  "editor.recording_selection": "Event",
  "editor.recording_selection_newest": "Newest event",
  "editor.recording_selection_selected": "Selected event",
  "editor.live_entity": "Live stream",
  "editor.snapshot_entity": "Device snapshot",
  "editor.show_snapshot_button": "Snapshot",
  "editor.snapshot_directory": "Save folder",
  "editor.helper_snapshot_directory_public": "Files in www can be publicly accessible.",
  "editor.helper_snapshot_directory_custom": "This custom folder may need to be allowed in Home Assistant first.",
  "editor.dashboard_autoplay": "Start video automatically",
  "editor.dashboard_recording_muted": "Mute recordings",
  "editor.dashboard_live_muted": "Mute Live",
  "editor.fullscreen_autoplay_recording": "Autoplay recordings",
  "editor.recording_muted": "Mute recordings",
  "editor.live_muted": "Mute Live",
  "editor.two_way_audio": "Talk",
  "editor.doorbell_entity": "Doorbell",
  "editor.door_access": "Door access",
  "editor.door_entity": "Door lock",
  "editor.door_contact_entity": "Door contact",
  "editor.door_action": "Action",
  "editor.door_action_unlock": "Unlock",
  "editor.door_action_open": "Open door",
  "editor.door_control_visibility": "Visible in",
  "editor.door_visibility_live": "Live only",
  "editor.door_visibility_all": "Live and recordings",
  "editor.door_hold_to_activate": "Require hold to activate",
  "editor.door_control_location": "Door controls",
  "editor.door_location_viewer": "Fullscreen only",
  "editor.door_location_dashboard_only": "Card only",
  "editor.door_dashboard_hidden": "Door controls are hidden. Turn on “Show camera controls” under “Card behavior”.",
  "editor.door_location_dashboard": "Card and fullscreen",
  "editor.card_appearance": "Appearance",
  "editor.name": "Camera name",
  "editor.show_name": "Show camera name",
  "editor.last_activity_entity": "Last activity",
  "editor.show_action_button_labels": "Talk and door button labels",
  "editor.show_pip_button": "Picture-in-picture button",
  "editor.preview_source": "Preview image",
  "editor.preview_fallback": "If capture times cannot be compared",
  "editor.aspect_ratio": "Image shape",
  "editor.fit_mode": "Image fit",
  "editor.preview_recording": "Last recording",
  "editor.preview_live": "Live still",
  "editor.preview_default": "Follow opening view",
  "editor.preview_snapshot": "Device snapshot",
  "editor.preview_newest": "Newest image",
  "editor.aspect_widescreen": "Widescreen (16:9)",
  "editor.aspect_standard": "Standard (4:3)",
  "editor.aspect_square": "Square (1:1)",
  "editor.aspect_auto": "Automatic",
  "editor.fit_cover": "Fill",
  "editor.fit_contain": "Fit",
  "editor.warnings": "Configuration warnings",
  "card.open_viewer": "Open {name} viewer — {mode}",
  "card.open_image": "Open image in fullscreen",
  "card.open_named_image": "Open {name} image in fullscreen",
  "card.open_live": "Open live view",
  "card.open_recording": "Open last recording",
  "card.preview_alt": "{name} preview",
  "card.preview_unavailable": "Camera preview unavailable",
  "card.description": "View cameras, live video and recordings in Home Assistant.",
  "activity.relative": "Activity · {time}",
  "activity.accessible": "Last activity, {time}",
  "activity.title": "Last activity: {time}",
  "warning.unavailable": "{name} is unavailable.",
  "warning.recording_media": "The recording source has neither a playable recording URL nor a usable camera image.",
  "warning.live_stream": "The live camera does not advertise camera streaming support.",
  "warning.talkback_unsupported": "Two-way audio requires the official Ring Live view camera. Video remains available, and any incoming audio is unaffected.",
  "warning.doorbell_event": "This event does not advertise a supported doorbell press.",
  "warning.door_open_unsupported": "The selected lock does not advertise support for opening the door latch. Choose Unlock or a compatible lock.",
  "warning.snapshot_required": "Select a device snapshot camera to use this preview option.",
  "warning.activity_timestamp": "The selected last activity entity does not currently provide a valid activity date and time.",
  "warning.compatibility": "Home Assistant’s native camera component is not loaded yet. The card will attempt to load it when opened.",
  "config.invalid": "Invalid card configuration.",
  "config.entity_required": "{label} must be a camera entity.",
  "config.recording_source_required": "Recording source must be a camera or select entity.",
  "config.recording_entity": "Last recording entity",
  "config.recording_selection": "recording_selection must be newest or selected.",
  "config.live_entity": "Live camera entity",
  "config.snapshot_entity": "Device snapshot entity",
  "config.snapshot_directory_required": "snapshot_directory is required.",
  "config.snapshot_directory_absolute": "snapshot_directory must be an absolute path starting with /.",
  "config.snapshot_directory_root": "snapshot_directory cannot be the filesystem root.",
  "config.snapshot_directory_unsafe": "snapshot_directory contains an unsafe or unsupported path segment.",
  "config.last_activity_entity": "last_activity_entity must be a valid entity ID.",
  "config.default_mode": "default_mode must be last_recording or live.",
  "config.preview_source": "preview_source is invalid.",
  "config.preview_fallback": "preview_fallback must be last_recording or snapshot.",
  "config.aspect_ratio": "aspect_ratio is invalid.",
  "config.fit_mode": "fit_mode is invalid.",
  "config.doorbell_entity": "doorbell_entity must be an event or binary sensor entity.",
  "config.door_entity": "door_entity must be a lock entity.",
  "config.door_contact_entity": "door_contact_entity must be a binary sensor entity.",
  "config.door_action": "door_action must be unlock or open.",
  "config.door_control_visibility": "door_control_visibility must be live_only or all_views.",
  "config.door_control_location": "door_control_location must be viewer_only, dashboard_only or dashboard_and_viewer.",
  "config.dashboard_behavior": "dashboard_behavior must be open_viewer or interactive.",
  "config.dashboard_start": "dashboard_start must be on_demand, last_recording, or live.",
  "ring.alert": "Someone is at the door",
  "ring.open_live": "Open live view",
  "viewer.close_aria": "Close camera viewer",
  "viewer.expand_aria": "Open fullscreen camera viewer",
  "viewer.camera_view": "Camera view",
  "viewer.entity_unavailable": "Camera entity is unavailable.",
  "viewer.suspended": "Playback paused while this tab is hidden.",
  "snapshot.options": "Snapshot options",
  "snapshot.recording": "Snapshot from recording",
  "snapshot.admin_required": "Saving recording frames requires a Home Assistant administrator.",
  "snapshot.media_required": "To save a recording frame, enable Media Source and use a folder under /media.",
  "snapshot.frame_failed": "Could not save this recording image.",
  "snapshot.live": "Live snapshot",
  "snapshot.download_unavailable": "Downloads are unavailable here.",
  "snapshot.download": "Download snapshot",
  "snapshot.downloading": "Downloading…",
  "snapshot.download_failed": "Could not download the current camera image.",
  "snapshot.save_named": "Save snapshot to Home Assistant",
  "snapshot.save_ha": "Save to Home Assistant",
  "viewer.stream_details": "Show stream details",
  "viewer.badge_connecting": "Connecting…",
  "viewer.badge_reconnecting": "Reconnecting…",
  "viewer.badge_unavailable": "Unavailable",
  "viewer.badge_disconnected": "Disconnected",
  "viewer.badge_loading": "Loading…",
  "viewer.connecting_live": "Connecting to live view…",
  "viewer.loading_recording": "Loading last recording…",
  "viewer.play_recording": "Play last recording",
  "viewer.start_live": "Start live view",
  "viewer.resume_live": "Resume live view",
  "viewer.native_unavailable_title": "Native camera playback is unavailable.",
  "viewer.native_unavailable_detail": "This Home Assistant version did not provide the expected camera component.",
  "viewer.open_ha_camera": "Open Home Assistant camera",
  "viewer.live_failed": "Live view could not be started.",
  "viewer.recording_unavailable_short": "Recording unavailable",
  "viewer.recording_refresh_timeout": "Ring-MQTT did not provide a fresh recording URL in time.",
  "viewer.recording_refresh_failed": "Home Assistant could not refresh the Ring-MQTT recording URL.",
  "viewer.recording_selection_missing": "Choose an event in the Ring-MQTT Event Select entity first.",
  "viewer.recording_playback_failed": "The selected Ring-MQTT recording could not be played.",
  "viewer.recording_source_unsupported": "This select entity does not expose a playable recording URL or a recognized Ring-MQTT Event Select control.",
  "viewer.ring_protect": "A Ring Protect subscription may be required.",
  "viewer.switch_live": "Switch to Live",
  "viewer.switch_recording": "Switch to Last recording",
  "viewer.mode_selected_live": "Live view selected.",
  "viewer.mode_selected_recording": "Last recording selected.",
  "snapshot.saving": "Taking snapshot",
  "snapshot.saved": "Snapshot saved",
  "snapshot.unavailable": "Snapshot camera unavailable.",
  "snapshot.write_failed": "Home Assistant cannot write to the snapshot folder.",
  "snapshot.camera_failed": "The camera could not provide a snapshot.",
  "snapshot.refresh_unavailable": "The Ring-MQTT snapshot refresh control is unavailable.",
  "snapshot.connection_failed": "Home Assistant is unavailable. Try again when it reconnects.",
  "snapshot.permission_failed": "You do not have permission to take this snapshot.",
  "snapshot.timeout": "The snapshot request timed out.",
  "snapshot.failed": "The snapshot could not be saved.",
  "viewer.recording_loaded_muted": "The recording is ready. Enable sound in the video controls if needed.",
  "viewer.recording_loaded_audio": "Last recording loaded. Audio is available.",
  "viewer.live_connected_audio": "Live view connected. Audio is available.",
  "viewer.live_connected_no_audio": "Live view connected. No audio track was detected.",
  "viewer.live_connected_muted": "Live view connected. Audio is muted.",
  "viewer.live_detecting_audio": "Live view connected. Audio status is still being detected.",
  "viewer.trying_ha": "Trying Home Assistant camera playback.",
  "viewer.refreshing_recording": "Refreshing the Ring-MQTT recording URL…",
  "viewer.preparing_latest_recording": "Preparing the newest Ring-MQTT recording…",
  "viewer.preparing_compatible_recording": "Preparing a compatible Ring-MQTT recording…",
  "viewer.recording_audio_blocked": "The browser blocked automatic playback with sound. Press Play to start the recording.",
  "viewer.recording_manual_playback": "The recording is ready. Use the video controls to play it.",
  "viewer.retrying_live": "Reconnecting live view…",
  "talkback.connecting": "Connecting video and incoming audio.",
  "talkback.connecting_short": "Talk – Connecting…",
  "talkback.requesting_microphone": "Requesting microphone",
  "talkback.talk_short": "Talk",
  "talkback.hold_to_talk": "Hold to talk",
  "talkback.release_to_stop": "Release to stop",
  "talkback.permission_denied": "Microphone permission denied.",
  "talkback.no_microphone": "No microphone found.",
  "talkback.microphone_busy": "Microphone unavailable.",
  "talkback.microphone_ended": "Microphone stopped.",
  "talkback.talking": "Talking",
  "talkback.https_short": "Talk requires HTTPS",
  "talkback.https_required": "Microphone access requires HTTPS.",
  "talkback.playback_muted": "The browser started live view muted. Use the video controls to enable sound.",
  "talkback.temporarily_disconnected": "Connection interrupted. Waiting for the same session to recover.",
  "talkback.webrtc_unavailable": "This browser or Home Assistant connection cannot start two-way audio.",
  "door.actions": "Visitor actions",
  "door.hold_to_unlock": "Hold to unlock",
  "door.hold_to_open": "Hold to open",
  "door.unlock": "Unlock",
  "door.open_short": "Open",
  "door.open": "Open door",
  "door.unlocking": "Unlocking…",
  "door.opening": "Opening…",
  "door.unlocked": "Door unlocked",
  "door.opened": "Door opened",
  "door.unavailable": "Door unavailable",
  "door.jammed": "Lock jammed",
  "door.open_unsupported": "Open unsupported",
  "door.contact_open": "Door open",
  "door.contact_unknown": "Status unknown",
  "door.open_when_ready": "Open door available after live video connects",
  "door.unlock_when_ready": "Unlock available after live video connects",
  "door.unlock_failed": "Couldn’t unlock the door.",
  "door.open_failed": "Couldn’t open the door.",
  "recording_time.accessible": "Recorded {time}",
  "recording_time.title": "Recorded: {time}",
  "editor.enable_recording_timestamp": "Enable the Ring Last recording sensor in Settings → Devices & services → Entities to show recording age automatically.",
  "config.dashboard_controls": "dashboard_controls must be true or false.",
  "config.dashboard_control_layout": "Use overlay, toolbar or bottom for dashboard_control_layout.",
  "editor.dashboard_control_layout": "Control layout",
  "editor.layout_overlay": "Overlay",
  "editor.layout_toolbar": "Top toolbar",
  "editor.layout_bottom": "Bottom toolbar",
  "config.dashboard_tap_action": "Use fullscreen or play for dashboard_tap_action.",
  "editor.dashboard_controls": "Show camera controls",
  "editor.dashboard_tap_action": "Tap action",
  "editor.tap_fullscreen": "Open fullscreen",
  "editor.tap_play": "Play in card",
  "editor.tap_player": "Use player controls",
  "editor.helper_second_tap": "Tap again for fullscreen.",
  "editor.features": "Features",
  "editor.sources": "Advanced camera settings",
  "editor.playback": "Playback & audio",
  "editor.choose_camera": "Choose a camera",
  "editor.cancel": "Cancel",
  "editor.apply_sources": "Apply sources",
  "editor.match_hint": "Check that the sources belong together. Changing cameras clears the title and door access.",
  "editor.card_behavior": "Card behavior",
  "editor.card": "Card",
  "editor.fullscreen": "Fullscreen",
  "editor.reset_sources": "Reset to automatic",
  "editor.single_tap": "One tap operates the door.",
  "editor.door_recordings": "The door action works even during recorded playback.",
  "editor.autoplay_sound": "Your browser may block autoplay with sound.",
  "editor.simulate_ring": "Simulate doorbell",
  "editor.preview_fullscreen": "Preview fullscreen",
  "editor.opening_view": "Opening view",
  "editor.last_used": "Last used view",
  "editor.autoplay_last_used": "If you last used Live, the camera will reconnect automatically.",
  "config.opening_view": "opening_view must be last_recording, live, last_used, or last_used_or_live.",
  "config.dashboard_autoplay": "dashboard_autoplay must be true or false.",
  "config.fullscreen_autoplay_recording": "fullscreen_autoplay_recording must be true or false.",
  "editor.last_used_live_fallback": "Opens Live if this browser has no saved view.",
  "editor.invalid_recording": "Choose a recording camera or Ring-MQTT Event Select. Live and snapshot cameras cannot play recordings.",
  "editor.snapshot_fallback": "Manual snapshots temporarily use the live camera.",
  "door.open_sent": "Open command sent",
  "door.unlock_sent": "Unlock command sent",
  "door.unconfirmed": "No response. Check the door before trying again.",
  "config.boolean": "Use true or false without quotes.",
  "config.no_sources": "No active source. Choose a source or reset to automatic in Advanced camera settings.",
  "editor.source_hint": "Clear a source to disable it.",
  "editor.offline_source": "This source is unavailable. Check the entity or choose another.",
  "editor.source_disabled": "Disabled. Select an entity or reset to automatic."
}, bn = {
  "editor.history_camera": "Caméra de l’historique",
  "editor.recording_hint": "Une caméra d’enregistrement ou Ring-MQTT Event Select a priorité sur l’historique. Une autre caméra est possible.",
  "editor.history_hint": "Choisissez la caméra pour l’historique et le dernier enregistrement. Laissez vide pour suivre la caméra en direct.",
  "history.clips": "Clips",
  "history.recordings": "Enregistrements",
  "history.snapshots": "Instantanés",
  "history.all": "Toutes les caméras",
  "history.recorder": "Enregistreur",
  "history.folders": "Dossiers de la caméra",
  "editor.dashboard_stream": "Flux du tableau de bord",
  "editor.history_visibility": "Affiche le bouton de l’historique. Le dernier enregistrement reste disponible si une vidéo est trouvée.",
  "editor.history_source": "Historique des enregistrements",
  "editor.event_image_entity": "Image de l’objet",
  "editor.event_preview": "Dernier objet détecté",
  "editor.stream_hint": "Utilisez un autre flux sur le tableau de bord. Le micro ou l’accès à la porte maintient le flux principal.",
  "editor.detected": "Détecté",
  "editor.check_at_playback": "Vérification pendant la lecture",
  "history.invalid": "Source multimédia ou entité image non valide.",
  "history.title": "Historique des enregistrements",
  "history.back": "Retour",
  "history.retry": "Réessayer",
  "history.more": "Afficher plus",
  "history.empty": "Aucun enregistrement dans ce dossier.",
  "history.failed": "Média indisponible. Vérifiez les droits dans la section Médias de Home Assistant.",
  "history.loading": "Chargement des médias",
  "history.dashboard": "Retour au tableau de bord",
  "history.exit": "Retour à la caméra",
  "history.ring": "Dernière sonnerie",
  "history.search": "Rechercher",
  "history.start_time": "Heure de début",
  "history.duration": "Durée",
  "history.today": "Aujourd’hui",
  "history.yesterday": "Hier",
  "history.no_results": "Aucun résultat",
  "history.browse": "Choisir une caméra ou un dossier",
  "history.library": "Médiathèque",
  "history.latest": "Dernières images d’objets",
  "viewer.more_actions": "Autres actions",
  "viewer.pip_label": "Image dans l’image",
  "viewer.pip_waiting": "Image dans l’image disponible dès que la vidéo est prête",
  "viewer.pip_return": "Revenir à la caméra",
  "viewer.pip_enter": "Activer le mode image dans l’image",
  "viewer.pip_exit": "Quitter le mode image dans l’image",
  "viewer.pip_failed": "Impossible de changer le mode image dans l’image. Réessayez.",
  "viewer.pip_tap_again": "Touchez à nouveau le bouton pour ouvrir l’enregistrement en image dans l’image.",
  "talkback.webrtc_required": "Pour parler, un flux WebRTC actif est nécessaire.",
  "talkback.native_unavailable": "L’audio bidirectionnel natif est indisponible. Vérifiez la caméra en direct et l’option « Audio bidirectionnel » dans les fonctionnalités expérimentales de Home Assistant.",
  "config.talkback_provider": "Pour talkback_provider, choisissez auto, home_assistant ou ring_view.",
  "editor.talkback_provider": "Connexion audio",
  "editor.talkback_auto": "Automatique",
  "common.camera": "Caméra",
  "common.close": "Fermer",
  "common.last_recording": "Dernier enregistrement",
  "common.live": "Direct",
  "common.optional": "facultatif",
  "common.retry": "Réessayer",
  "editor.recording_entity": "Entité d’enregistrement",
  "editor.recording_selection": "Événement",
  "editor.recording_selection_newest": "Événement le plus récent",
  "editor.recording_selection_selected": "Événement sélectionné",
  "editor.live_entity": "Flux en direct",
  "editor.snapshot_entity": "Instantané de l’appareil",
  "editor.show_snapshot_button": "Instantané",
  "editor.snapshot_directory": "Dossier de destination",
  "editor.helper_snapshot_directory_public": "Les fichiers du dossier www peuvent être accessibles au public.",
  "editor.helper_snapshot_directory_custom": "Vous devrez peut-être d’abord autoriser ce dossier personnalisé dans Home Assistant.",
  "editor.dashboard_autoplay": "Démarrer la vidéo automatiquement",
  "editor.dashboard_recording_muted": "Couper le son des enregistrements",
  "editor.dashboard_live_muted": "Couper le son du direct",
  "editor.fullscreen_autoplay_recording": "Lecture automatique des enregistrements",
  "editor.recording_muted": "Couper le son des enregistrements",
  "editor.live_muted": "Couper le son du direct",
  "editor.two_way_audio": "Conversation",
  "editor.doorbell_entity": "Sonnette",
  "editor.door_access": "Accès à la porte",
  "editor.door_entity": "Serrure de la porte",
  "editor.door_contact_entity": "Contact de porte",
  "editor.door_action": "Action",
  "editor.door_action_unlock": "Déverrouiller",
  "editor.door_action_open": "Ouvrir la porte",
  "editor.door_control_visibility": "Afficher dans",
  "editor.door_visibility_live": "Direct uniquement",
  "editor.door_visibility_all": "Direct et enregistrements",
  "editor.door_hold_to_activate": "Exiger un appui prolongé",
  "editor.door_control_location": "Commandes de porte",
  "editor.door_location_viewer": "Plein écran uniquement",
  "editor.door_location_dashboard_only": "Carte uniquement",
  "editor.door_dashboard_hidden": "Les commandes de porte sont masquées. Activez « Afficher les commandes » dans « Comportement de la carte ».",
  "editor.door_location_dashboard": "Carte et plein écran",
  "editor.card_appearance": "Apparence",
  "editor.name": "Nom de la caméra",
  "editor.show_name": "Afficher le nom de la caméra",
  "editor.last_activity_entity": "Dernière activité",
  "editor.show_action_button_labels": "Libellés des boutons de conversation et de porte",
  "editor.show_pip_button": "Bouton d’incrustation vidéo",
  "editor.preview_source": "Image d’aperçu",
  "editor.preview_fallback": "Si les heures de capture ne sont pas comparables",
  "editor.aspect_ratio": "Format de l’image",
  "editor.fit_mode": "Ajustement de l’image",
  "editor.preview_recording": "Dernier enregistrement",
  "editor.preview_live": "Image du direct",
  "editor.preview_default": "Suivre la vue d’ouverture",
  "editor.preview_snapshot": "Instantané de l’appareil",
  "editor.preview_newest": "Image la plus récente",
  "editor.aspect_widescreen": "Écran large (16:9)",
  "editor.aspect_standard": "Standard (4:3)",
  "editor.aspect_square": "Carré (1:1)",
  "editor.aspect_auto": "Automatique",
  "editor.fit_cover": "Remplir",
  "editor.fit_contain": "Ajuster",
  "editor.warnings": "Avertissements de configuration",
  "card.open_viewer": "Ouvrir la caméra « {name} » — {mode}",
  "card.open_image": "Afficher l’image en plein écran",
  "card.open_named_image": "Afficher l’image de « {name} » en plein écran",
  "card.open_live": "Ouvrir la vue en direct",
  "card.open_recording": "Ouvrir le dernier enregistrement",
  "card.preview_alt": "Aperçu de la caméra « {name} »",
  "card.preview_unavailable": "Aperçu de la caméra indisponible",
  "card.description": "Affichez les caméras, le direct et les enregistrements dans Home Assistant.",
  "activity.relative": "Activité · {time}",
  "activity.accessible": "Dernière activité, {time}",
  "activity.title": "Dernière activité : {time}",
  "warning.unavailable": "{name} est indisponible.",
  "warning.recording_media": "La source d’enregistrement ne fournit ni URL de lecture valide ni image de caméra exploitable.",
  "warning.live_stream": "La caméra en direct ne signale pas de prise en charge de la diffusion vidéo.",
  "warning.talkback_unsupported": "L’audio bidirectionnel nécessite la caméra « Vue en direct » de l’intégration officielle Ring. La vidéo reste disponible et la réception du son n’est pas affectée.",
  "warning.doorbell_event": "Cet événement ne propose aucun type de sonnerie pris en charge.",
  "warning.door_open_unsupported": "La serrure sélectionnée ne signale pas de prise en charge de l’ouverture du pêne. Choisissez « Déverrouiller » ou une serrure compatible.",
  "warning.snapshot_required": "Sélectionnez une caméra fournissant les instantanés de l’appareil pour utiliser cet aperçu.",
  "warning.activity_timestamp": "L’entité de dernière activité sélectionnée ne fournit actuellement aucun horodatage valide.",
  "warning.compatibility": "Le composant caméra natif de Home Assistant n’est pas encore chargé. La carte tentera de le charger à l’ouverture.",
  "config.invalid": "Configuration de la carte invalide.",
  "config.entity_required": "Le champ « {label} » doit désigner une entité de type camera.",
  "config.recording_source_required": "La source des enregistrements doit être une entité de type camera ou select.",
  "config.recording_entity": "Entité du dernier enregistrement",
  "config.recording_selection": "recording_selection doit valoir newest ou selected.",
  "config.live_entity": "Entité de la caméra en direct",
  "config.snapshot_entity": "Entité d’instantané de l’appareil",
  "config.snapshot_directory_required": "Le paramètre snapshot_directory est obligatoire.",
  "config.snapshot_directory_absolute": "snapshot_directory doit être un chemin absolu commençant par /.",
  "config.snapshot_directory_root": "snapshot_directory ne peut pas désigner la racine du système de fichiers.",
  "config.snapshot_directory_unsafe": "snapshot_directory contient un élément de chemin dangereux ou non pris en charge.",
  "config.last_activity_entity": "last_activity_entity doit être un identifiant d’entité valide.",
  "config.default_mode": "default_mode doit valoir last_recording ou live.",
  "config.preview_source": "La valeur de preview_source est invalide.",
  "config.preview_fallback": "preview_fallback doit valoir last_recording ou snapshot.",
  "config.aspect_ratio": "Le paramètre aspect_ratio est invalide.",
  "config.fit_mode": "La valeur de fit_mode est invalide.",
  "config.doorbell_entity": "doorbell_entity doit désigner une entité de type event ou binary_sensor.",
  "config.door_entity": "door_entity doit désigner une entité de type lock.",
  "config.door_contact_entity": "door_contact_entity doit désigner une entité de type binary_sensor.",
  "config.door_action": "door_action doit valoir unlock ou open.",
  "config.door_control_visibility": "door_control_visibility doit valoir live_only ou all_views.",
  "config.door_control_location": "door_control_location doit valoir viewer_only, dashboard_only ou dashboard_and_viewer.",
  "config.dashboard_behavior": "dashboard_behavior doit valoir open_viewer ou interactive.",
  "config.dashboard_start": "dashboard_start doit valoir on_demand, last_recording ou live.",
  "ring.alert": "Quelqu’un est à la porte",
  "ring.open_live": "Ouvrir la vue en direct",
  "viewer.close_aria": "Fermer la vue de la caméra",
  "viewer.expand_aria": "Afficher la caméra en plein écran",
  "viewer.camera_view": "Vue de la caméra",
  "viewer.entity_unavailable": "L’entité de la caméra est indisponible.",
  "viewer.suspended": "Lecture en pause tant que cet onglet est masqué.",
  "snapshot.options": "Options de capture",
  "snapshot.recording": "Image de l’enregistrement",
  "snapshot.admin_required": "Seul un administrateur Home Assistant peut enregistrer une image de la vidéo.",
  "snapshot.media_required": "Activez Media Source et choisissez un dossier sous /media.",
  "snapshot.frame_failed": "Impossible d’enregistrer cette image de la vidéo.",
  "snapshot.live": "Instantané en direct",
  "snapshot.download_unavailable": "Téléchargement indisponible ici.",
  "snapshot.download": "Télécharger un instantané",
  "snapshot.downloading": "Téléchargement…",
  "snapshot.download_failed": "Impossible de télécharger l’image actuelle de la caméra.",
  "snapshot.save_named": "Enregistrer un instantané dans Home Assistant",
  "snapshot.save_ha": "Enregistrer dans Home Assistant",
  "viewer.stream_details": "Afficher les détails du flux",
  "viewer.badge_connecting": "Connexion…",
  "viewer.badge_reconnecting": "Reconnexion…",
  "viewer.badge_unavailable": "Indisponible",
  "viewer.badge_disconnected": "Déconnecté",
  "viewer.badge_loading": "Chargement…",
  "viewer.connecting_live": "Connexion au direct…",
  "viewer.loading_recording": "Chargement du dernier enregistrement…",
  "viewer.play_recording": "Lire le dernier enregistrement",
  "viewer.start_live": "Démarrer le direct",
  "viewer.resume_live": "Reprendre le direct",
  "viewer.native_unavailable_title": "La lecture native de la caméra est indisponible.",
  "viewer.native_unavailable_detail": "Cette version de Home Assistant ne fournit pas le composant caméra attendu.",
  "viewer.open_ha_camera": "Ouvrir la caméra dans Home Assistant",
  "viewer.live_failed": "Impossible de démarrer le direct.",
  "viewer.recording_unavailable_short": "Enregistrement indisponible",
  "viewer.recording_refresh_timeout": "Ring-MQTT n’a pas fourni de nouvelle URL d’enregistrement dans le délai imparti.",
  "viewer.recording_refresh_failed": "Home Assistant n’a pas pu actualiser l’URL de l’enregistrement Ring-MQTT.",
  "viewer.recording_selection_missing": "Choisissez d’abord un événement dans le sélecteur d’événement Ring-MQTT (Event Select).",
  "viewer.recording_playback_failed": "Impossible de lire l’enregistrement Ring-MQTT sélectionné.",
  "viewer.recording_source_unsupported": "Cette entité de type select ne fournit ni URL de lecture valide ni sélecteur d’événement Ring-MQTT reconnu.",
  "viewer.ring_protect": "Un abonnement Ring Protect peut être nécessaire.",
  "viewer.switch_live": "Passer au direct",
  "viewer.switch_recording": "Passer au dernier enregistrement",
  "viewer.mode_selected_live": "Vue en direct sélectionnée.",
  "viewer.mode_selected_recording": "Dernier enregistrement sélectionné.",
  "snapshot.saving": "Capture en cours",
  "snapshot.saved": "Instantané enregistré",
  "snapshot.unavailable": "Caméra d’instantanés indisponible.",
  "snapshot.write_failed": "Home Assistant ne peut pas écrire dans le dossier des instantanés.",
  "snapshot.camera_failed": "La caméra n’a pas pu fournir d’instantané.",
  "snapshot.refresh_unavailable": "La commande d’actualisation des instantanés Ring-MQTT est indisponible.",
  "snapshot.connection_failed": "Home Assistant est indisponible. Réessayez une fois la connexion rétablie.",
  "snapshot.permission_failed": "Vous n’avez pas l’autorisation de prendre cet instantané.",
  "snapshot.timeout": "Le délai de capture de l’instantané est dépassé.",
  "snapshot.failed": "Impossible d’enregistrer l’instantané.",
  "viewer.recording_loaded_muted": "L’enregistrement est prêt. Si nécessaire, activez le son dans les commandes vidéo.",
  "viewer.recording_loaded_audio": "Dernier enregistrement chargé. Le son est disponible.",
  "viewer.live_connected_audio": "Connexion au direct établie. Le son est disponible.",
  "viewer.live_connected_no_audio": "Connexion au direct établie. Aucune piste audio détectée.",
  "viewer.live_connected_muted": "Connexion au direct établie. Le son est coupé.",
  "viewer.live_detecting_audio": "Connexion au direct établie. Détection du son en cours.",
  "viewer.trying_ha": "Tentative de lecture via la caméra Home Assistant.",
  "viewer.refreshing_recording": "Actualisation de l’URL de l’enregistrement Ring-MQTT…",
  "viewer.preparing_latest_recording": "Préparation du dernier enregistrement Ring-MQTT…",
  "viewer.preparing_compatible_recording": "Préparation d’un enregistrement Ring-MQTT compatible…",
  "viewer.recording_audio_blocked": "Le navigateur a bloqué la lecture automatique avec le son. Appuyez sur Lecture pour lancer l’enregistrement.",
  "viewer.recording_manual_playback": "L’enregistrement est prêt. Utilisez les commandes vidéo pour lancer la lecture.",
  "viewer.retrying_live": "Reconnexion au direct…",
  "talkback.connecting": "Connexion à la vidéo et au flux audio entrant.",
  "talkback.connecting_short": "Parler – Connexion…",
  "talkback.requesting_microphone": "Demande d’accès au micro",
  "talkback.talk_short": "Parler",
  "talkback.hold_to_talk": "Maintenir pour parler",
  "talkback.release_to_stop": "Relâcher pour arrêter",
  "talkback.permission_denied": "Accès au micro refusé.",
  "talkback.no_microphone": "Aucun micro détecté.",
  "talkback.microphone_busy": "Micro indisponible.",
  "talkback.microphone_ended": "Le micro s’est arrêté.",
  "talkback.talking": "Micro actif",
  "talkback.https_short": "HTTPS requis pour parler",
  "talkback.https_required": "L’accès au micro nécessite HTTPS.",
  "talkback.playback_muted": "Le navigateur a démarré le direct sans le son. Activez le son dans les commandes vidéo.",
  "talkback.temporarily_disconnected": "Connexion interrompue. En attente du rétablissement de la session en cours.",
  "talkback.webrtc_unavailable": "Ce navigateur ou cette connexion à Home Assistant ne permet pas de démarrer l’audio bidirectionnel.",
  "door.actions": "Commandes d’accueil des visiteurs",
  "door.hold_to_unlock": "Maintenir pour déverrouiller",
  "door.hold_to_open": "Maintenir pour ouvrir",
  "door.unlock": "Déverrouiller",
  "door.open_short": "Ouvrir",
  "door.open": "Ouvrir la porte",
  "door.unlocking": "Déverrouillage…",
  "door.opening": "Ouverture…",
  "door.unlocked": "Porte déverrouillée",
  "door.opened": "Porte ouverte",
  "door.unavailable": "Porte indisponible",
  "door.jammed": "Serrure bloquée",
  "door.open_unsupported": "Ouverture non prise en charge",
  "door.contact_open": "Porte ouverte",
  "door.contact_unknown": "État inconnu",
  "door.open_when_ready": "Ouverture de la porte disponible dès que la vidéo en direct est connectée",
  "door.unlock_when_ready": "Déverrouillage disponible dès que la vidéo en direct est connectée",
  "door.unlock_failed": "Impossible de déverrouiller la porte.",
  "door.open_failed": "Impossible d’ouvrir la porte.",
  "recording_time.accessible": "Enregistrement effectué {time}",
  "recording_time.title": "Date de l’enregistrement : {time}",
  "editor.enable_recording_timestamp": "Activez le capteur Ring « Dernier enregistrement » dans Paramètres → Appareils et services → Entités pour afficher automatiquement le temps écoulé depuis l’enregistrement.",
  "config.dashboard_controls": "dashboard_controls doit être true ou false.",
  "config.dashboard_control_layout": "Utilisez overlay, toolbar ou bottom pour dashboard_control_layout.",
  "editor.dashboard_control_layout": "Disposition des commandes",
  "editor.layout_overlay": "En superposition",
  "editor.layout_toolbar": "Barre d’outils en haut",
  "editor.layout_bottom": "Barre d’outils en bas",
  "config.dashboard_tap_action": "Utilisez fullscreen ou play pour dashboard_tap_action.",
  "editor.dashboard_controls": "Afficher les commandes",
  "editor.dashboard_tap_action": "Action au toucher",
  "editor.tap_fullscreen": "Ouvrir en plein écran",
  "editor.tap_play": "Lire dans la carte",
  "editor.tap_player": "Utiliser le lecteur",
  "editor.helper_second_tap": "Touchez à nouveau pour le plein écran.",
  "editor.features": "Fonctionnalités",
  "editor.sources": "Paramètres avancés de la caméra",
  "editor.playback": "Lecture et audio",
  "editor.choose_camera": "Choisir une caméra",
  "editor.cancel": "Annuler",
  "editor.apply_sources": "Appliquer les sources",
  "editor.match_hint": "Vérifiez les sources. Changer de caméra efface le titre et l’accès à la porte.",
  "editor.card_behavior": "Comportement de la carte",
  "editor.card": "Carte",
  "editor.fullscreen": "Plein écran",
  "editor.reset_sources": "Revenir au mode automatique",
  "editor.single_tap": "Un appui suffit pour actionner la porte.",
  "editor.door_recordings": "La commande de porte reste active pendant la lecture.",
  "editor.autoplay_sound": "Le navigateur peut bloquer la lecture automatique avec le son.",
  "editor.simulate_ring": "Simuler une sonnerie",
  "editor.preview_fullscreen": "Aperçu en plein écran",
  "editor.opening_view": "Vue au démarrage",
  "editor.last_used": "Dernière vue utilisée",
  "editor.autoplay_last_used": "Si vous avez utilisé le direct en dernier, la caméra se reconnectera automatiquement.",
  "config.opening_view": "opening_view doit valoir last_recording, live, last_used ou last_used_or_live.",
  "config.dashboard_autoplay": "dashboard_autoplay doit valoir true ou false.",
  "config.fullscreen_autoplay_recording": "fullscreen_autoplay_recording doit valoir true ou false.",
  "editor.last_used_live_fallback": "Ouvre le direct si ce navigateur n’a aucune vue enregistrée.",
  "editor.invalid_recording": "Choisissez une caméra d’enregistrement ou Ring-MQTT Event Select. Les caméras de direct et d’instantanés ne peuvent pas lire les enregistrements.",
  "editor.snapshot_fallback": "Les instantanés manuels utilisent temporairement la caméra en direct.",
  "door.open_sent": "Commande d’ouverture envoyée",
  "door.unlock_sent": "Commande de déverrouillage envoyée",
  "door.unconfirmed": "Aucune réponse. Vérifiez la porte avant de réessayer.",
  "config.boolean": "Utilisez true ou false sans guillemets.",
  "config.no_sources": "Aucune source active. Choisissez une source ou rétablissez la détection automatique dans les paramètres avancés de la caméra.",
  "editor.source_hint": "Effacez la sélection pour désactiver la source.",
  "editor.offline_source": "Cette source est indisponible. Vérifiez l’entité ou choisissez-en une autre.",
  "editor.source_disabled": "Désactivé. Choisissez une entité ou rétablissez la détection automatique."
}, pi = {
  de: gn,
  en: fn,
  fr: bn
};
function yn(e) {
  return Object.hasOwn(pi, e);
}
function wn(e) {
  const t = typeof document > "u" ? void 0 : document.documentElement.lang, i = typeof navigator > "u" ? void 0 : navigator.language;
  return e?.language || e?.locale?.language || t || i || "en";
}
function It(e) {
  const [t = ""] = wn(e).trim().toLowerCase().split(/[-_]/);
  return yn(t) ? t : "en";
}
function c(e, t, i = {}) {
  return (pi[It(e)][t] ?? pi.en[t]).replace(
    /\{([a-z_]+)\}/gi,
    (r, n) => n in i ? String(i[n]) : r
  );
}
function Ws(e, t, i) {
  return e?.localize?.(t) || c(e, i);
}
const kn = {
  "talkback.connecting_short": "talkback.talk_short",
  "door.open_when_ready": "door.open_short",
  "door.unlock_when_ready": "door.unlock",
  "talkback.hold_to_talk": "talkback.talk_short",
  "talkback.requesting_microphone": "talkback.talk_short",
  "talkback.release_to_stop": "talkback.talk_short",
  "door.hold_to_open": "door.open_short",
  "door.open": "door.open_short",
  "door.hold_to_unlock": "door.unlock"
};
function Zs(e, t) {
  const i = c(e, t), s = kn[t];
  return { full: i, visible: s ? c(e, s) : i };
}
function xn(e) {
  return e?.platform === "ring" ? "official_ring" : e?.platform === "mqtt" ? "mqtt" : "other";
}
function Dt(e, t, i) {
  const s = e.entities?.[i];
  return {
    role: t,
    entityId: i,
    entity: e.states[i],
    registry: s,
    provider: xn(s),
    deviceId: s?.device_id ?? void 0
  };
}
function Li(e, t) {
  const i = e.entities?.[t]?.device_id;
  return i ? Object.values(e.entities ?? {}).filter((s) => s.device_id === i && s.disabled_by == null && !!e.states[s.entity_id]).map((s) => s.entity_id).sort() : [];
}
function Qs(e, t, i) {
  const s = Li(e, t).filter((r) => {
    const n = e.states[r], o = e.entities?.[r];
    return !!(n && o && i(r, n, o));
  });
  return s.length === 1 ? s[0] : void 0;
}
const An = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?(Z|[+-]\d{2}:?\d{2})?$/i, Sn = /^-?\d+(?:\.\d+)?$/, Tn = 1e11, Cn = [
  "lastDingTime",
  "lastMotionTime",
  "lastDing",
  "lastMotion"
], Gs = /* @__PURE__ */ new Set(["unknown", "unavailable"]);
function _n(e) {
  const t = Number(e[1]), i = Number(e[2]), s = Number(e[3]), r = Number(e[4]), n = Number(e[5]), o = Number(e[6] ?? 0), a = new Date(Date.UTC(t, i, 0)).getUTCDate();
  return i >= 1 && i <= 12 && s >= 1 && s <= a && r >= 0 && r <= 23 && n >= 0 && n <= 59 && o >= 0 && o <= 59;
}
function F(e) {
  if (typeof e != "string" && typeof e != "number") return;
  const t = String(e).trim();
  if (!t || ["unknown", "unavailable", "none", "null"].includes(t.toLowerCase()))
    return;
  if (Sn.test(t)) {
    const n = Number(t);
    if (!Number.isFinite(n)) return;
    const o = Math.abs(n) < Tn ? n * 1e3 : n;
    return Number.isFinite(new Date(o).getTime()) ? o : void 0;
  }
  const i = t.match(An);
  if (!i || !_n(i)) return;
  const s = t.includes(" ") ? t.replace(" ", "T") : t, r = Date.parse(s);
  return Number.isFinite(r) ? r : void 0;
}
function Xs(e) {
  return F(e?.state);
}
function Ct(e) {
  const t = e.filter((i) => i !== void 0);
  return t.length > 0 ? Math.max(...t) : void 0;
}
function es(e) {
  if (!(!e || Gs.has(e.state)))
    return Ct(
      Cn.map(
        (t) => F(e.attributes[t])
      )
    );
}
function Nt(e, t) {
  const i = e.states[t], s = i && !Gs.has(i.state), r = s ? [Xs(i)] : [];
  if (!t.startsWith("binary_sensor.") || (s && r.push(es(i)), Dt(e, "activity", t).provider !== "mqtt")) return Ct(r);
  for (const o of Li(e, t))
    o === t || !o.startsWith("binary_sensor.") || Dt(e, "activity", o).provider !== "mqtt" || r.push(es(e.states[o]));
  return Ct(r);
}
function Rn(e) {
  const t = Math.abs(e);
  return t < 60 ? { unit: "second", seconds: 1 } : t < 3600 ? { unit: "minute", seconds: 60 } : t < 86400 ? { unit: "hour", seconds: 3600 } : t < 2629746 ? { unit: "day", seconds: 86400 } : t < 31556952 ? { unit: "month", seconds: 2629746 } : { unit: "year", seconds: 31556952 };
}
function En(e, t) {
  const i = Math.trunc(e / t);
  return Object.is(i, -0) ? 0 : i;
}
function Ln(e) {
  const t = e?.locale?.language || e?.language;
  if (t)
    try {
      return Intl.getCanonicalLocales(t.trim().replaceAll("_", "-"))[0] ?? It(e);
    } catch {
    }
  return It(e);
}
function Ys(e, t, i = Date.now(), s = !1) {
  const r = Ln(e), n = (t - i) / 1e3, { unit: o, seconds: a } = Rn(n), d = En(n, a), l = new Intl.RelativeTimeFormat(r, {
    numeric: "auto",
    style: "short"
  }).format(d, o), h = new Intl.RelativeTimeFormat(r, {
    numeric: "auto",
    style: "long"
  }).format(d, o), u = new Intl.DateTimeFormat(r, {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(t);
  return {
    relative: l,
    accessible: c(e, s ? "recording_time.accessible" : "activity.accessible", {
      time: h
    }),
    title: c(e, s ? "recording_time.title" : "activity.title", { time: u })
  };
}
function Pi(e, t) {
  const i = e.entities?.[t];
  return t.startsWith("sensor.") && i?.platform === "ring" && (i.translation_key === "last_recording" || !!i.unique_id?.endsWith("-last_recording"));
}
function Mi(e, t, i = !1) {
  const s = e.entities?.[t];
  if (s?.platform !== "ring" || !s.device_id) return;
  const r = Object.values(e.entities ?? {}).filter((n) => n.device_id === s?.device_id && Pi(e, n.entity_id) && (i || n.disabled_by == null && !!e.states[n.entity_id]));
  return r.length === 1 ? r[0]?.entity_id : void 0;
}
function Js(e, t) {
  if (!(t.activityDisabled || !t.last_activity_entity && !t.recording_entity))
    return t.last_activity_entity || Mi(e, t.recording_entity);
}
const ts = /* @__PURE__ */ new Set(["unknown", "unavailable"]), Pn = Ei;
function Ii(e, t) {
  return e === void 0 || e === "ring" || t === "doorbell" && (e === "press" || e === "single_press" || e === "ding");
}
function Mn(e, t, i, s = Date.now()) {
  if (!i || ts.has(i.state)) return !1;
  if (!t || ts.has(t.state))
    return In(e, i, s);
  if (e.startsWith("binary_sensor.")) {
    if (t.state === "off" && i.state === "on") {
      const d = He(i), l = He(t);
      return ii(i) ? d !== void 0 && Ve(d, s) && (l === void 0 || d > l) : !i.last_updated || Ve(F(i.last_updated), s);
    }
    if (t.state !== "on" || i.state !== "on") return !1;
    const o = He(t), a = He(i);
    return ii(t) || ii(i) ? o !== void 0 && a !== void 0 && a > o && Ve(a, s) : !1;
  }
  if (!e.startsWith("event.") || !Ii(i.attributes.event_type, i.attributes.device_class))
    return !1;
  const r = F(t.state), n = F(i.state);
  return n === void 0 ? !1 : Ve(n, s) && (r === void 0 || n > r);
}
function In(e, t, i) {
  return e.startsWith("binary_sensor.") ? t.state !== "on" ? !1 : Ve(He(t), i) : e.startsWith("event.") && Ii(t.attributes.event_type, t.attributes.device_class) && Ve(F(t.state), i);
}
function Ve(e, t) {
  if (e === void 0) return !1;
  const i = t - e;
  return i >= -5e3 && i <= Pn;
}
function He(e) {
  const t = [
    F(e.attributes.lastDingTime),
    F(e.attributes.lastDing)
  ].filter((i) => i !== void 0);
  return t.length > 0 ? Math.max(...t) : void 0;
}
function ii(e) {
  return e.attributes.lastDingTime !== void 0 || e.attributes.lastDing !== void 0;
}
function Dn(e, t = Date.now()) {
  if (!e) return t;
  const i = e.entity_id.startsWith("event.") ? F(e.state) : He(e) ?? F(e.last_updated);
  return Math.min(i ?? t, t);
}
function $s(e, t, i) {
  return Mn(e, t, i) ? Dn(i) + Ei : void 0;
}
class er {
  constructor(t) {
    this.expired = t;
  }
  cancel() {
    window.clearTimeout(this.timer), this.timer = void 0;
  }
  schedule(t, i = !0) {
    this.cancel();
    const s = (t ?? 0) - Date.now();
    if (!(s <= 0))
      return i && (this.timer = window.setTimeout(this.expired, s)), t;
  }
}
const qn = [
  "video_url",
  "recordingUrl",
  "recording_url"
], Vn = [
  "last_video_id",
  "eventId",
  "event_id"
], Hn = 3e4, Un = {
  ding: "Ding",
  motion: "Motion",
  person: "Person",
  on_demand: "On-demand"
};
function zn(e) {
  const t = e.trim().toLowerCase();
  return t === "" || t.includes("<recording not found>") || t.includes("<transcoding in progress>");
}
function Y(e) {
  if (e)
    for (const t of qn) {
      const i = e.attributes[t];
      if (!(typeof i != "string" || zn(i)))
        return i.trim();
    }
}
function On(e) {
  let t;
  try {
    t = new URL(e, "http://homeassistant.local");
  } catch {
    return;
  }
  const i = /* @__PURE__ */ new Map();
  t.searchParams.forEach((g, w) => {
    i.set(w.toLowerCase(), g);
  });
  const s = i.get("x-amz-date"), r = Number(i.get("x-amz-expires"));
  if (!s || !Number.isFinite(r) || r < 0) return;
  const n = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/i.exec(s);
  if (!n) return;
  const [, o, a, d, l, h, u] = n, m = Date.UTC(
    Number(o),
    Number(a) - 1,
    Number(d),
    Number(l),
    Number(h),
    Number(u)
  );
  return Number.isFinite(m) ? m + r * 1e3 : void 0;
}
function he(e, t = Date.now()) {
  const i = Y(e);
  if (!i) return !1;
  const s = On(i);
  return s === void 0 || s - t > Hn;
}
function et(e) {
  if (!e) return;
  const t = Y(e), i = e.attributes.eventId ?? e.attributes.event_id;
  if (t) return `${String(i ?? "")}:${t}`;
  for (const s of ["last_video_id", "entity_picture"]) {
    const r = e.attributes[s];
    if (typeof r == "string" && r !== "") return `${s}:${r}`;
    if (typeof r == "number" && Number.isFinite(r))
      return `${s}:${r}`;
  }
}
function is(e) {
  return re(e) ?? (e?.last_updated ? `updated:${e.last_updated}` : void 0);
}
function re(e) {
  if (e)
    for (const t of Vn) {
      const i = e.attributes[t];
      if (typeof i == "string" && i.trim() !== "")
        return `${t}:${i.trim()}`;
      if (typeof i == "number" && Number.isFinite(i))
        return `${t}:${String(i)}`;
    }
}
function jn(e) {
  const t = e?.state.trim(), i = e?.attributes.options;
  if (!t || /\s\(transcoded\)$/i.test(t) || !Array.isArray(i))
    return;
  const s = `${t} (Transcoded)`.toLowerCase();
  return i.find(
    (n) => typeof n == "string" && n.toLowerCase() === s
  );
}
function Bn(e) {
  if (typeof e == "string")
    switch (e.trim().toLowerCase().replace(/[\s-]+/g, "_")) {
      case "ding":
      case "ring":
      case "doorbell":
        return "ding";
      case "motion":
        return "motion";
      case "person":
        return "person";
      case "on_demand":
      case "ondemand":
        return "on_demand";
      default:
        return;
    }
}
function Fn(e) {
  for (const t of [
    e.attributes.created_at,
    e.attributes.timestamp,
    e.attributes.event_timestamp,
    e.state
  ]) {
    const i = F(t);
    if (i !== void 0) return i;
  }
}
function Nn(e) {
  if (!e || e.state === "unknown" || e.state === "unavailable")
    return [];
  const t = [], i = Bn(
    e.attributes.category ?? e.attributes.event_type ?? e.attributes.eventType
  ), s = Fn(e);
  if (i && s !== void 0) {
    const o = e.attributes.recording_status;
    t.push({
      category: i,
      timestamp: s,
      recordingReady: typeof o != "string" || o.trim().toLowerCase() === "ready"
    });
  }
  const r = F(
    e.attributes.lastDingTime ?? e.attributes.lastDing
  );
  r !== void 0 && t.push({
    category: "ding",
    timestamp: r,
    recordingReady: !0
  });
  const n = F(
    e.attributes.lastMotionTime ?? e.attributes.lastMotion
  );
  return n !== void 0 && t.push({
    category: e.attributes.personDetected === !0 ? "person" : "motion",
    timestamp: n,
    recordingReady: !0
  }), t;
}
function Kn(e, t) {
  return [.../* @__PURE__ */ new Set([
    t,
    ...Li(e, t)
  ])].flatMap(
    (r) => Nn(e.states[r])
  ).reduce(
    (r, n) => r === void 0 || n.timestamp > r.timestamp ? n : r,
    void 0
  );
}
function Wn(e, t, i, s = !1) {
  if (!t || !i) return;
  const r = Kn(e, t), n = i.attributes.options;
  if (!r || !Array.isArray(n)) return;
  const o = `${Un[r.category]} 1`, a = n.find(
    (h) => typeof h == "string" && h.toLowerCase() === o.toLowerCase()
  ), d = n.find(
    (h) => typeof h == "string" && h.toLowerCase() === `${o} (transcoded)`.toLowerCase()
  ), l = s ? d ?? a : a ?? d;
  if (l)
    return {
      option: l,
      marker: `${r.category}:${String(r.timestamp)}`,
      recordingReady: r.recordingReady
    };
}
function J(e, t) {
  if (!t.startsWith("select.")) return !1;
  const i = Dt(e, "recording", t);
  if (i.provider !== "mqtt") return !1;
  const s = i.registry?.unique_id?.toLowerCase(), r = i.registry?.original_name?.trim().toLowerCase();
  return s?.endsWith("_event_select") === !0 || r === "event select" || "recordingUrl" in (i.entity?.attributes ?? {}) || !!i.deviceId && e.devices?.[i.deviceId]?.manufacturer?.toLowerCase() === "ring" && "eventId" in (i.entity?.attributes ?? {});
}
function ss(e, t) {
  if (!t) return !1;
  const i = e.states[t]?.state;
  return i !== void 0 && i !== "unavailable" && i !== "unknown";
}
function tr(e, t) {
  return t.recording_entity.startsWith("camera.") ? t.recording_entity : ss(e, t.snapshot_entity) ? t.snapshot_entity : ss(e, t.live_entity) ? t.live_entity : t.live_entity || t.snapshot_entity || "";
}
const Zn = 2, Qn = 1;
function R(e) {
  return !e || e.state === "unavailable" || e.state === "unknown";
}
function oe(e) {
  return (Number(e?.attributes.supported_features ?? 0) & Zn) !== 0;
}
function Di(e, t) {
  if (t.startsWith("select.")) return J(e, t);
  if (!t.startsWith("camera.")) return !1;
  const i = e.entities?.[t], s = e.states[t];
  return i?.platform === "ring" && oe(s) ? !1 : Y(s) ? !0 : oe(s) || i?.translation_key === "live_view" ? !1 : i?.platform === "ring" || i?.platform === void 0 || s?.attributes.last_video_id != null;
}
function qi(e, t) {
  return Dt(e, "live", t).provider === "official_ring" && oe(e.states[t]);
}
function qt(e) {
  return (Number(e?.attributes.supported_features ?? 0) & Qn) !== 0;
}
function Gn(e) {
  return !!(Y(e) || e?.attributes.entity_picture);
}
function Xn(e, t) {
  if (!e || !t) return [];
  if (!t.live_entity && !t.recording_entity && !t.snapshot_entity)
    return [{ kind: "snapshot", message: c(e, "config.no_sources") }];
  const i = e.states[t.recording_entity], s = e.states[t.live_entity], r = [];
  t.recording_entity && R(i) ? r.push({
    kind: "recording",
    message: c(e, "warning.unavailable", {
      name: ie(i, t.recording_entity)
    })
  }) : t.recording_entity && !Di(e, t.recording_entity) ? r.push({ kind: "recording", message: c(e, "editor.invalid_recording") }) : t.recording_entity && !Gn(i) && r.push({
    kind: "recording",
    message: c(e, "warning.recording_media")
  }), t.live_entity && R(s) ? r.push({
    kind: "live",
    message: c(e, "warning.unavailable", {
      name: ie(s, t.live_entity)
    })
  }) : t.live_entity && !oe(s) && !t.entity ? r.push({
    kind: "live",
    message: c(e, "warning.live_stream")
  }) : t.live_entity && t.two_way_audio && t.talkback_provider === "ring_view" && !qi(e, t.live_entity) && r.push({
    kind: "talkback",
    message: c(e, "warning.talkback_unsupported")
  });
  const n = !t.dashboard_autoplay && ["snapshot", "newest"].includes(t.preview_source);
  if (t.snapshot_entity) {
    const o = e.states[t.snapshot_entity];
    R(o) && r.push({
      kind: "snapshot",
      message: c(e, "warning.unavailable", {
        name: ie(o, t.snapshot_entity)
      }) + (R(s) ? "" : " " + c(e, "editor.snapshot_fallback"))
    });
  } else n && r.push({
    kind: "snapshot",
    message: c(e, "warning.snapshot_required")
  });
  if (t.last_activity_entity) {
    const o = e.states[t.last_activity_entity];
    R(o) ? r.push({
      kind: "last_activity",
      message: c(e, "warning.unavailable", {
        name: ie(o, t.last_activity_entity)
      })
    }) : Nt(e, t.last_activity_entity) === void 0 && r.push({
      kind: "last_activity",
      message: c(e, "warning.activity_timestamp")
    });
  }
  if (t.doorbell_entity) {
    const o = e.states[t.doorbell_entity];
    R(o) && !(o?.state === "unknown" && t.doorbell_entity.startsWith("event.")) ? r.push({
      kind: "doorbell",
      message: c(e, "warning.unavailable", {
        name: ie(o, t.doorbell_entity)
      })
    }) : Array.isArray(o?.attributes.event_types) && !o.attributes.event_types.some((a) => Ii(a, o.attributes.device_class)) && r.push({
      kind: "doorbell",
      message: c(e, "warning.doorbell_event")
    });
  }
  if (t.door_entity) {
    const o = e.states[t.door_entity];
    R(o) ? r.push({
      kind: "door",
      message: c(e, "warning.unavailable", {
        name: ie(o, t.door_entity)
      })
    }) : t.door_action === "open" && !qt(o) && r.push({
      kind: "door",
      message: c(e, "warning.door_open_unsupported")
    });
  }
  if (t.door_contact_entity) {
    const o = e.states[t.door_contact_entity];
    R(o) && r.push({
      kind: "door_contact",
      message: c(e, "warning.unavailable", {
        name: ie(o, t.door_contact_entity)
      })
    });
  }
  return customElements.get("ha-camera-stream") || r.push({
    kind: "compatibility",
    message: c(e, "warning.compatibility")
  }), r;
}
function ie(e, t) {
  return e?.attributes.friendly_name || t;
}
const me = /* @__PURE__ */ new Set(["reolink", "unifiprotect", "frigate"]);
function Yn(e, t) {
  const i = e.entities, s = i?.[t]?.device_id;
  return !i || i[t]?.disabled_by || !s || e.devices?.[s]?.disabled_by ? [] : ui(e, s).filter((r) => !i[r]?.disabled_by && i[r]?.platform === i[t]?.platform);
}
function lt(e, t) {
  const i = e.entities?.[t]?.platform ?? "", s = me.has(i) ? Yn(e, t) : [], r = s.filter((x) => !!e.states[x]), n = (x) => e.entities?.[x]?.translation_key ?? "", o = s.filter((x) => x.startsWith("camera.")), a = o.filter((x) => oe(e.states[x])), d = r.filter((x) => x.startsWith("image.") && i === "frigate"), l = (x) => x.length === 1 ? x[0] : void 0, h = i === "reolink", u = i === "unifiprotect", m = /^(main|sub|ext)$/.test(n(t)), g = h && m && o.every((x) => /^(main|sub|ext|snapshots_main|snapshots_sub)$/.test(n(x))) && new Set(o.map(n)).size === o.length, w = g ? ["snapshots_main", "snapshots_sub"].map((x) => r.find((L) => L.startsWith("camera.") && n(L) === x)).find(Boolean) : void 0, f = l(r.filter((x) => {
    const L = e.states[x].attributes;
    return h ? (g || o.length === 1) && x.startsWith("binary_sensor.") && n(x) === "visitor" : u && x.startsWith("event.") && L.device_class === "doorbell" && Array.isArray(L.event_types) && L.event_types.includes("ring");
  })), k = (x) => Date.parse(e.states[x]?.state ?? "") || 0, T = d.filter((x) => !!e.states[x]?.attributes.entity_picture && k(x) > 0 && !R(e.states[x])).sort((x, L) => k(L) - k(x))[0];
  return {
    platform: i,
    oneLens: g,
    related: s,
    streams: a,
    images: d,
    snapshot: w,
    doorbell: f,
    latest: o.length === 1 && o[0] === t ? T : void 0,
    fluent: g ? a.find((x) => n(x) === "sub") : void 0
  };
}
const rs = /* @__PURE__ */ new WeakMap();
function ir(e, t) {
  const i = e.connection ?? e.states[t] ?? e, s = rs.get(i) ?? /* @__PURE__ */ new Map();
  rs.set(i, s);
  let r = s.get(t);
  return r || (r = e.callWS(
    { type: "camera/capabilities", entity_id: t }
  ).then((n) => typeof n?.two_way_audio != "boolean" ? void 0 : n.two_way_audio && Array.isArray(n.frontend_stream_types) && n.frontend_stream_types.includes("web_rtc")).finally(() => s.delete(t)), s.set(t, r)), r;
}
class sr {
  read(t, i, s) {
    const r = i.live_entity;
    if (!r || !me.has(t.entities?.[r]?.platform ?? "") || R(t.states[r])) {
      this.id = void 0;
      return;
    }
    const n = t.connection ?? t.entities;
    return (this.scope !== n || this.id !== r) && (this.scope = n, this.id = r, this.answer = void 0, ir(t, r).then((o) => {
      this.id !== r || this.scope !== n || o === void 0 || (this.answer = o, s.requestUpdate());
    }).catch(() => {
    })), this.answer;
  }
}
function O(e, t, i) {
  const s = t.live_entity || t.entity || t.recording_entity || "", r = lt(e, s), n = (w) => w ? e.states[w] ? R(e.states[w]) ? "offline" : "yes" : "unknown" : "no", o = n(t.live_entity), a = t.talkback_provider !== "home_assistant" && qi(e, s), d = o !== "yes" ? o : a ? "yes" : t.talkback_provider === "ring_view" ? "no" : i === void 0 ? "unknown" : i ? "yes" : "no", l = t.history_camera || s, h = l === s ? r : lt(e, l), u = me.has(h.platform) && e.config?.components?.includes("media_source") !== !1 ? "media-source://" + h.platform : void 0, m = t.history_source === !1 ? void 0 : t.history_source || u, g = t.event_image_entity === !1 ? void 0 : t.event_image_entity || h.latest;
  return {
    ...r,
    historyId: l,
    archive: h,
    archiveRoot: u,
    live: o,
    talk: d,
    history: m,
    image: g,
    recording: n(t.recording_entity),
    snapshot: n(t.snapshotDisabled ? void 0 : t.snapshot_entity || t.live_entity),
    doorbell: t.doorbell_entity && e.states[t.doorbell_entity]?.state === "unknown" ? "yes" : n(t.doorbell_entity)
  };
}
function Jn(e, t) {
  if (!t.dashboard_stream || !t.live_entity || t.door_entity || t.two_way_audio) return t;
  const i = t.dashboard_stream === "fluent" ? lt(e, t.live_entity).fluent : t.dashboard_stream;
  if (!i || !i.startsWith("camera.") || i === t.live_entity || !oe(e.states[i]) || R(e.states[i])) return t;
  const s = e.entities?.[i];
  return s?.disabled_by || s?.device_id && e.devices?.[s.device_id]?.disabled_by ? t : {
    ...t,
    live_entity: i,
    history_camera: t.history_camera || t.live_entity,
    snapshot_entity: t.snapshot_entity || t.live_entity
  };
}
var si = "M11,15H13V17H11V15M11,7H13V13H11V7M12,2C6.47,2 2,6.5 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2M12,20A8,8 0 0,1 4,12A8,8 0 0,1 12,4A8,8 0 0,1 20,12A8,8 0 0,1 12,20Z", $n = "M20,11V13H8L13.5,18.5L12.08,19.92L4.16,12L12.08,4.08L13.5,5.5L8,11H20Z", rr = "M10,21H14A2,2 0 0,1 12,23A2,2 0 0,1 10,21M21,19V20H3V19L5,17V11C5,7.9 7.03,5.17 10,4.29C10,4.19 10,4.1 10,4A2,2 0 0,1 12,2A2,2 0 0,1 14,4C14,4.1 14,4.19 14,4.29C16.97,5.17 19,7.9 19,11V17L21,19M17,11A5,5 0 0,0 12,6A5,5 0 0,0 7,11V18H17V11M19.75,3.19L18.33,4.61C20.04,6.3 21,8.6 21,11H23C23,8.07 21.84,5.25 19.75,3.19M1,11H3C3,8.6 3.96,6.3 5.67,4.61L4.25,3.19C2.16,5.25 1,8.07 1,11Z", eo = "M19 3H18V1H16V3H8V1H6V3H5C3.89 3 3 3.9 3 5V19C3 20.11 3.9 21 5 21H19C20.11 21 21 20.11 21 19V5C21 3.9 20.11 3 19 3M19 19H5V9H19V19M19 7H5V5H19V7Z", nr = "M20,4H16.83L15,2H9L7.17,4H4A2,2 0 0,0 2,6V18A2,2 0 0,0 4,20H20A2,2 0 0,0 22,18V6A2,2 0 0,0 20,4M20,18H4V6H8.05L9.88,4H14.12L15.95,6H20V18M12,7A5,5 0 0,0 7,12A5,5 0 0,0 12,17A5,5 0 0,0 17,12A5,5 0 0,0 12,7M12,15A3,3 0 0,1 9,12A3,3 0 0,1 12,9A3,3 0 0,1 15,12A3,3 0 0,1 12,15Z", to = "M20,20H4A2,2 0 0,1 2,18V6A2,2 0 0,1 4,4H20A2,2 0 0,1 22,6V18A2,2 0 0,1 20,20M4,6V18H20V6H4Z", io = "M6.03 12.03L8.03 15.5L5.5 18.68L2 12.62L6.03 12.03M17 18V15.29C17.88 14.9 18.5 14.03 18.5 13C18.5 12.43 18.3 11.9 17.97 11.5L19.94 10.35C20.95 9.76 21.3 8.47 20.71 7.46L19.33 5.06C18.74 4.05 17.45 3.7 16.44 4.28L8.31 9C7.36 9.53 7.03 10.75 7.58 11.71L9.08 14.31C9.63 15.26 10.86 15.59 11.81 15.04L13.69 13.96C13.94 14.55 14.41 15.03 15 15.29V18C15 19.1 15.9 20 17 20H22V18H17Z", ns = "M12 2C6.5 2 2 6.5 2 12S6.5 22 12 22 22 17.5 22 12 17.5 2 12 2M12 20C7.59 20 4 16.41 4 12S7.59 4 12 4 20 7.59 20 12 16.41 20 12 20M16.59 7.58L10 14.17L7.41 11.59L6 13L10 17L18 9L16.59 7.58Z", so = "M8.59,16.58L13.17,12L8.59,7.41L10,6L16,12L10,18L8.59,16.58Z", or = "M19,6.41L17.59,5L12,10.59L6.41,5L5,6.41L10.59,12L5,17.59L6.41,19L12,13.41L17.59,19L19,17.59L13.41,12L19,6.41Z", ar = "M17 3H5C3.89 3 3 3.9 3 5V19C3 20.1 3.89 21 5 21H19C20.1 21 21 20.1 21 19V7L17 3M19 19H5V5H16.17L19 7.83V19M12 12C10.34 12 9 13.34 9 15S10.34 18 12 18 15 16.66 15 15 13.66 12 12 12M6 6H15V10H6V6Z", ro = "M16,11H18V13H16V11M12,3H19C20.11,3 21,3.89 21,5V19H22V21H2V19H10V5C10,3.89 10.89,3 12,3M12,5V19H19V5H12Z", dr = "M12,3C10.89,3 10,3.89 10,5H3V19H2V21H22V19H21V5C21,3.89 20.11,3 19,3H12M12,5H19V19H12V5M5,11H7V13H5V11Z", no = "M14 15C14 16.11 13.11 17 12 17S10 16.11 10 15 10.9 13 12 13 14 13.9 14 15M18 4V20C18 21.1 17.11 22 16 22H8C6.9 22 6 21.11 6 20V4C6 2.9 6.9 2 8 2H16C17.11 2 18 2.9 18 4M10.5 7C10.5 7.83 11.17 8.5 12 8.5S13.5 7.83 13.5 7 12.83 5.5 12 5.5 10.5 6.17 10.5 7M16 10H8V20H16V10Z", Vt = "M12,16A2,2 0 0,1 14,18A2,2 0 0,1 12,20A2,2 0 0,1 10,18A2,2 0 0,1 12,16M12,10A2,2 0 0,1 14,12A2,2 0 0,1 12,14A2,2 0 0,1 10,12A2,2 0 0,1 12,10M12,4A2,2 0 0,1 14,6A2,2 0 0,1 12,8A2,2 0 0,1 10,6A2,2 0 0,1 12,4Z", cr = "M5,20H19V18H5M19,9H15V3H9V9H5L12,16L19,9Z", os = "M20,18H4V8H20M20,6H12L10,4H4C2.89,4 2,4.89 2,6V18A2,2 0 0,0 4,20H20A2,2 0 0,0 22,18V8C22,6.89 21.1,6 20,6Z", oo = "M5,5H10V7H7V10H5V5M14,5H19V10H17V7H14V5M17,14H19V19H14V17H17V14M10,17V19H5V14H7V17H10Z", lr = "M13.5,8H12V13L16.28,15.54L17,14.33L13.5,12.25V8M13,3A9,9 0 0,0 4,12H1L4.96,16.03L9,12H6A7,7 0 0,1 13,5A7,7 0 0,1 20,12A7,7 0 0,1 13,19C11.07,19 9.32,18.21 8.06,16.94L6.64,18.36C8.27,20 10.5,21 13,21A9,9 0 0,0 22,12A9,9 0 0,0 13,3", as = "M12,4V2A10,10 0 0,0 2,12H4A8,8 0 0,1 12,4Z", hr = "M10 13C11.1 13 12 13.89 12 15C12 16.11 11.11 17 10 17S8 16.11 8 15 8.9 13 10 13M18 1C15.24 1 13 3.24 13 6V8H4C2.9 8 2 8.9 2 10V20C2 21.1 2.9 22 4 22H16C17.1 22 18 21.1 18 20V10C18 8.9 17.1 8 16 8H15V6C15 4.34 16.34 3 18 3S21 4.34 21 6V8H23V6C23 3.24 20.76 1 18 1M16 10V20H4V10H16Z", Vi = "M12,2A3,3 0 0,1 15,5V11A3,3 0 0,1 12,14A3,3 0 0,1 9,11V5A3,3 0 0,1 12,2M19,11C19,14.53 16.39,17.44 13,17.93V21H11V17.93C7.61,17.44 5,14.53 5,11H7A5,5 0 0,0 12,16A5,5 0 0,0 17,11H19Z", ur = "M19,11C19,12.19 18.66,13.3 18.1,14.28L16.87,13.05C17.14,12.43 17.3,11.74 17.3,11H19M15,11.16L9,5.18V5A3,3 0 0,1 12,2A3,3 0 0,1 15,5V11L15,11.16M4.27,3L21,19.73L19.73,21L15.54,16.81C14.77,17.27 13.91,17.58 13,17.72V21H11V17.72C7.72,17.23 5,14.41 5,11H6.7C6.7,14 9.24,16.1 12,16.1C12.81,16.1 13.6,15.91 14.31,15.58L12.65,13.92L12,14A3,3 0 0,1 9,11V10.28L3,4.27L4.27,3Z", ao = "M14,3V5H17.59L7.76,14.83L9.17,16.24L19,6.41V10H21V3M19,19H5V5H12V3H5C3.89,3 3,3.9 3,5V19A2,2 0 0,0 5,21H19A2,2 0 0,0 21,19V12H19V19Z", co = "M12,22A10,10 0 0,1 2,12A10,10 0 0,1 12,2C17.5,2 22,6 22,11A6,6 0 0,1 16,17H14.2C13.9,17 13.7,17.2 13.7,17.5C13.7,17.6 13.8,17.7 13.8,17.8C14.2,18.3 14.4,18.9 14.4,19.5C14.5,20.9 13.4,22 12,22M12,4A8,8 0 0,0 4,12A8,8 0 0,0 12,20C12.3,20 12.5,19.8 12.5,19.5C12.5,19.3 12.4,19.2 12.4,19.1C12,18.6 11.8,18.1 11.8,17.5C11.8,16.1 12.9,15 14.3,15H16A4,4 0 0,0 20,11C20,7.1 16.4,4 12,4M6.5,10C7.3,10 8,10.7 8,11.5C8,12.3 7.3,13 6.5,13C5.7,13 5,12.3 5,11.5C5,10.7 5.7,10 6.5,10M9.5,6C10.3,6 11,6.7 11,7.5C11,8.3 10.3,9 9.5,9C8.7,9 8,8.3 8,7.5C8,6.7 8.7,6 9.5,6M14.5,6C15.3,6 16,6.7 16,7.5C16,8.3 15.3,9 14.5,9C13.7,9 13,8.3 13,7.5C13,6.7 13.7,6 14.5,6M17.5,10C18.3,10 19,10.7 19,11.5C19,12.3 18.3,13 17.5,13C16.7,13 16,12.3 16,11.5C16,10.7 16.7,10 17.5,10Z", pr = "M19,11H11V17H19V11M23,19V5C23,3.88 22.1,3 21,3H3A2,2 0 0,0 1,5V19A2,2 0 0,0 3,21H21A2,2 0 0,0 23,19M21,19H3V4.97H21V19Z", Hi = "M19,11H11V17H19V11M17,15H13V13H17V15M21,3H3A2,2 0 0,0 1,5V19A2,2 0 0,0 3,21H21A2,2 0 0,0 23,19V5C23,3.88 22.1,3 21,3M21,19H3V4.97H21V19Z", vi = "M8,5.14V19.14L19,12.14L8,5.14Z", mi = "M4 6H2V20C2 21.1 2.9 22 4 22H18V20H4V6M20 4V16H8V4H20M20 2H8C6.9 2 6 2.9 6 4V16C6 17.1 6.9 18 8 18H20C21.1 18 22 17.1 22 16V4C22 2.9 21.1 2 20 2M12 14.5V5.5L18 10L12 14.5Z", gi = "M12,20C7.59,20 4,16.41 4,12C4,7.59 7.59,4 12,4C16.41,4 20,7.59 20,12C20,16.41 16.41,20 12,20M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2M10,16.5L16,12L10,7.5V16.5Z", lo = "M14.5,13.5H16.5V10.5H14.5M18,14A1,1 0 0,1 17,15H16.25V16.5H14.75V15H14A1,1 0 0,1 13,14V10A1,1 0 0,1 14,9H17A1,1 0 0,1 18,10M11,15H9.5V13H7.5V15H6V9H7.5V11.5H9.5V9H11M19,4H5C3.89,4 3,4.89 3,6V18A2,2 0 0,0 5,20H19A2,2 0 0,0 21,18V6C21,4.89 20.1,4 19,4Z", ho = "M14.5,13.5H16.5V10.5H14.5M18,14C18,14.6 17.6,15 17,15H16.25V16.5H14.75V15H14C13.4,15 13,14.6 13,14V10C13,9.4 13.4,9 14,9H17C17.6,9 18,9.4 18,10M19,4H5A2,2 0 0,0 3,6V18A2,2 0 0,0 5,20H19A2,2 0 0,0 21,18V6A2,2 0 0,0 19,4M11,13.5V15H6V9H7.5V13.5H11Z", uo = "M17.65,6.35C16.2,4.9 14.21,4 12,4A8,8 0 0,0 4,12A8,8 0 0,0 12,20C15.73,20 18.84,17.45 19.73,14H17.65C16.83,16.33 14.61,18 12,18A6,6 0 0,1 6,12A6,6 0 0,1 12,6C13.66,6 15.14,6.69 16.22,7.78L13,11H20V4L17.65,6.35Z", po = "M3,17V19H9V17H3M3,5V7H13V5H3M13,21V19H21V17H13V15H11V21H13M7,9V11H3V13H7V15H9V9H7M21,13V11H11V13H21M15,9H17V7H21V5H17V3H15V9Z", vr = "M15,8V16H5V8H15M16,6H4A1,1 0 0,0 3,7V17A1,1 0 0,0 4,18H16A1,1 0 0,0 17,17V13.5L21,17.5V6.5L17,10.5V7A1,1 0 0,0 16,6Z";
const _t = globalThis, Ui = _t.ShadowRoot && (_t.ShadyCSS === void 0 || _t.ShadyCSS.nativeShadow) && "adoptedStyleSheets" in Document.prototype && "replace" in CSSStyleSheet.prototype, zi = /* @__PURE__ */ Symbol(), ds = /* @__PURE__ */ new WeakMap();
let mr = class {
  constructor(t, i, s) {
    if (this._$cssResult$ = !0, s !== zi) throw Error("CSSResult is not constructable. Use `unsafeCSS` or `css` instead.");
    this.cssText = t, this.t = i;
  }
  get styleSheet() {
    let t = this.o;
    const i = this.t;
    if (Ui && t === void 0) {
      const s = i !== void 0 && i.length === 1;
      s && (t = ds.get(i)), t === void 0 && ((this.o = t = new CSSStyleSheet()).replaceSync(this.cssText), s && ds.set(i, t));
    }
    return t;
  }
  toString() {
    return this.cssText;
  }
};
const vo = (e) => new mr(typeof e == "string" ? e : e + "", void 0, zi), X = (e, ...t) => {
  const i = e.length === 1 ? e[0] : t.reduce((s, r, n) => s + ((o) => {
    if (o._$cssResult$ === !0) return o.cssText;
    if (typeof o == "number") return o;
    throw Error("Value passed to 'css' function must be a 'css' function result: " + o + ". Use 'unsafeCSS' to pass non-literal values, but take care to ensure page security.");
  })(r) + e[n + 1], e[0]);
  return new mr(i, e, zi);
}, mo = (e, t) => {
  if (Ui) e.adoptedStyleSheets = t.map((i) => i instanceof CSSStyleSheet ? i : i.styleSheet);
  else for (const i of t) {
    const s = document.createElement("style"), r = _t.litNonce;
    r !== void 0 && s.setAttribute("nonce", r), s.textContent = i.cssText, e.appendChild(s);
  }
}, cs = Ui ? (e) => e : (e) => e instanceof CSSStyleSheet ? ((t) => {
  let i = "";
  for (const s of t.cssRules) i += s.cssText;
  return vo(i);
})(e) : e;
const { is: go, defineProperty: fo, getOwnPropertyDescriptor: bo, getOwnPropertyNames: yo, getOwnPropertySymbols: wo, getPrototypeOf: ko } = Object, Kt = globalThis, ls = Kt.trustedTypes, xo = ls ? ls.emptyScript : "", Ao = Kt.reactiveElementPolyfillSupport, tt = (e, t) => e, Ht = { toAttribute(e, t) {
  switch (t) {
    case Boolean:
      e = e ? xo : null;
      break;
    case Object:
    case Array:
      e = e == null ? e : JSON.stringify(e);
  }
  return e;
}, fromAttribute(e, t) {
  let i = e;
  switch (t) {
    case Boolean:
      i = e !== null;
      break;
    case Number:
      i = e === null ? null : Number(e);
      break;
    case Object:
    case Array:
      try {
        i = JSON.parse(e);
      } catch {
        i = null;
      }
  }
  return i;
} }, Oi = (e, t) => !go(e, t), hs = { attribute: !0, type: String, converter: Ht, reflect: !1, useDefault: !1, hasChanged: Oi };
Symbol.metadata ??= /* @__PURE__ */ Symbol("metadata"), Kt.litPropertyMetadata ??= /* @__PURE__ */ new WeakMap();
let Pe = class extends HTMLElement {
  static addInitializer(t) {
    this._$Ei(), (this.l ??= []).push(t);
  }
  static get observedAttributes() {
    return this.finalize(), this._$Eh && [...this._$Eh.keys()];
  }
  static createProperty(t, i = hs) {
    if (i.state && (i.attribute = !1), this._$Ei(), this.prototype.hasOwnProperty(t) && ((i = Object.create(i)).wrapped = !0), this.elementProperties.set(t, i), !i.noAccessor) {
      const s = /* @__PURE__ */ Symbol(), r = this.getPropertyDescriptor(t, s, i);
      r !== void 0 && fo(this.prototype, t, r);
    }
  }
  static getPropertyDescriptor(t, i, s) {
    const { get: r, set: n } = bo(this.prototype, t) ?? { get() {
      return this[i];
    }, set(o) {
      this[i] = o;
    } };
    return { get: r, set(o) {
      const a = r?.call(this);
      n?.call(this, o), this.requestUpdate(t, a, s);
    }, configurable: !0, enumerable: !0 };
  }
  static getPropertyOptions(t) {
    return this.elementProperties.get(t) ?? hs;
  }
  static _$Ei() {
    if (this.hasOwnProperty(tt("elementProperties"))) return;
    const t = ko(this);
    t.finalize(), t.l !== void 0 && (this.l = [...t.l]), this.elementProperties = new Map(t.elementProperties);
  }
  static finalize() {
    if (this.hasOwnProperty(tt("finalized"))) return;
    if (this.finalized = !0, this._$Ei(), this.hasOwnProperty(tt("properties"))) {
      const i = this.properties, s = [...yo(i), ...wo(i)];
      for (const r of s) this.createProperty(r, i[r]);
    }
    const t = this[Symbol.metadata];
    if (t !== null) {
      const i = litPropertyMetadata.get(t);
      if (i !== void 0) for (const [s, r] of i) this.elementProperties.set(s, r);
    }
    this._$Eh = /* @__PURE__ */ new Map();
    for (const [i, s] of this.elementProperties) {
      const r = this._$Eu(i, s);
      r !== void 0 && this._$Eh.set(r, i);
    }
    this.elementStyles = this.finalizeStyles(this.styles);
  }
  static finalizeStyles(t) {
    const i = [];
    if (Array.isArray(t)) {
      const s = new Set(t.flat(1 / 0).reverse());
      for (const r of s) i.unshift(cs(r));
    } else t !== void 0 && i.push(cs(t));
    return i;
  }
  static _$Eu(t, i) {
    const s = i.attribute;
    return s === !1 ? void 0 : typeof s == "string" ? s : typeof t == "string" ? t.toLowerCase() : void 0;
  }
  constructor() {
    super(), this._$Ep = void 0, this.isUpdatePending = !1, this.hasUpdated = !1, this._$Em = null, this._$Ev();
  }
  _$Ev() {
    this._$ES = new Promise((t) => this.enableUpdating = t), this._$AL = /* @__PURE__ */ new Map(), this._$E_(), this.requestUpdate(), this.constructor.l?.forEach((t) => t(this));
  }
  addController(t) {
    (this._$EO ??= /* @__PURE__ */ new Set()).add(t), this.renderRoot !== void 0 && this.isConnected && t.hostConnected?.();
  }
  removeController(t) {
    this._$EO?.delete(t);
  }
  _$E_() {
    const t = /* @__PURE__ */ new Map(), i = this.constructor.elementProperties;
    for (const s of i.keys()) this.hasOwnProperty(s) && (t.set(s, this[s]), delete this[s]);
    t.size > 0 && (this._$Ep = t);
  }
  createRenderRoot() {
    const t = this.shadowRoot ?? this.attachShadow(this.constructor.shadowRootOptions);
    return mo(t, this.constructor.elementStyles), t;
  }
  connectedCallback() {
    this.renderRoot ??= this.createRenderRoot(), this.enableUpdating(!0), this._$EO?.forEach((t) => t.hostConnected?.());
  }
  enableUpdating(t) {
  }
  disconnectedCallback() {
    this._$EO?.forEach((t) => t.hostDisconnected?.());
  }
  attributeChangedCallback(t, i, s) {
    this._$AK(t, s);
  }
  _$ET(t, i) {
    const s = this.constructor.elementProperties.get(t), r = this.constructor._$Eu(t, s);
    if (r !== void 0 && s.reflect === !0) {
      const n = (s.converter?.toAttribute !== void 0 ? s.converter : Ht).toAttribute(i, s.type);
      this._$Em = t, n == null ? this.removeAttribute(r) : this.setAttribute(r, n), this._$Em = null;
    }
  }
  _$AK(t, i) {
    const s = this.constructor, r = s._$Eh.get(t);
    if (r !== void 0 && this._$Em !== r) {
      const n = s.getPropertyOptions(r), o = typeof n.converter == "function" ? { fromAttribute: n.converter } : n.converter?.fromAttribute !== void 0 ? n.converter : Ht;
      this._$Em = r;
      const a = o.fromAttribute(i, n.type);
      this[r] = a ?? this._$Ej?.get(r) ?? a, this._$Em = null;
    }
  }
  requestUpdate(t, i, s, r = !1, n) {
    if (t !== void 0) {
      const o = this.constructor;
      if (r === !1 && (n = this[t]), s ??= o.getPropertyOptions(t), !((s.hasChanged ?? Oi)(n, i) || s.useDefault && s.reflect && n === this._$Ej?.get(t) && !this.hasAttribute(o._$Eu(t, s)))) return;
      this.C(t, i, s);
    }
    this.isUpdatePending === !1 && (this._$ES = this._$EP());
  }
  C(t, i, { useDefault: s, reflect: r, wrapped: n }, o) {
    s && !(this._$Ej ??= /* @__PURE__ */ new Map()).has(t) && (this._$Ej.set(t, o ?? i ?? this[t]), n !== !0 || o !== void 0) || (this._$AL.has(t) || (this.hasUpdated || s || (i = void 0), this._$AL.set(t, i)), r === !0 && this._$Em !== t && (this._$Eq ??= /* @__PURE__ */ new Set()).add(t));
  }
  async _$EP() {
    this.isUpdatePending = !0;
    try {
      await this._$ES;
    } catch (i) {
      Promise.reject(i);
    }
    const t = this.scheduleUpdate();
    return t != null && await t, !this.isUpdatePending;
  }
  scheduleUpdate() {
    return this.performUpdate();
  }
  performUpdate() {
    if (!this.isUpdatePending) return;
    if (!this.hasUpdated) {
      if (this.renderRoot ??= this.createRenderRoot(), this._$Ep) {
        for (const [r, n] of this._$Ep) this[r] = n;
        this._$Ep = void 0;
      }
      const s = this.constructor.elementProperties;
      if (s.size > 0) for (const [r, n] of s) {
        const { wrapped: o } = n, a = this[r];
        o !== !0 || this._$AL.has(r) || a === void 0 || this.C(r, void 0, n, a);
      }
    }
    let t = !1;
    const i = this._$AL;
    try {
      t = this.shouldUpdate(i), t ? (this.willUpdate(i), this._$EO?.forEach((s) => s.hostUpdate?.()), this.update(i)) : this._$EM();
    } catch (s) {
      throw t = !1, this._$EM(), s;
    }
    t && this._$AE(i);
  }
  willUpdate(t) {
  }
  _$AE(t) {
    this._$EO?.forEach((i) => i.hostUpdated?.()), this.hasUpdated || (this.hasUpdated = !0, this.firstUpdated(t)), this.updated(t);
  }
  _$EM() {
    this._$AL = /* @__PURE__ */ new Map(), this.isUpdatePending = !1;
  }
  get updateComplete() {
    return this.getUpdateComplete();
  }
  getUpdateComplete() {
    return this._$ES;
  }
  shouldUpdate(t) {
    return !0;
  }
  update(t) {
    this._$Eq &&= this._$Eq.forEach((i) => this._$ET(i, this[i])), this._$EM();
  }
  updated(t) {
  }
  firstUpdated(t) {
  }
};
Pe.elementStyles = [], Pe.shadowRootOptions = { mode: "open" }, Pe[tt("elementProperties")] = /* @__PURE__ */ new Map(), Pe[tt("finalized")] = /* @__PURE__ */ new Map(), Ao?.({ ReactiveElement: Pe }), (Kt.reactiveElementVersions ??= []).push("2.1.2");
const ji = globalThis, us = (e) => e, Ut = ji.trustedTypes, ps = Ut ? Ut.createPolicy("lit-html", { createHTML: (e) => e }) : void 0, gr = "$lit$", le = `lit$${Math.random().toFixed(9).slice(2)}$`, fr = "?" + le, So = `<${fr}>`, _e = document, ht = () => _e.createComment(""), ut = (e) => e === null || typeof e != "object" && typeof e != "function", Bi = Array.isArray, To = (e) => Bi(e) || typeof e?.[Symbol.iterator] == "function", ri = `[ 	
\f\r]`, Ge = /<(?:(!--|\/[^a-zA-Z])|(\/?[a-zA-Z][^>\s]*)|(\/?$))/g, vs = /-->/g, ms = />/g, we = RegExp(`>|${ri}(?:([^\\s"'>=/]+)(${ri}*=${ri}*(?:[^ 	
\f\r"'\`<>=]|("|')|))|$)`, "g"), gs = /'/g, fs = /"/g, br = /^(?:script|style|textarea|title)$/i, Co = (e) => (t, ...i) => ({ _$litType$: e, strings: t, values: i }), v = Co(1), ge = /* @__PURE__ */ Symbol.for("lit-noChange"), p = /* @__PURE__ */ Symbol.for("lit-nothing"), bs = /* @__PURE__ */ new WeakMap(), Se = _e.createTreeWalker(_e, 129);
function yr(e, t) {
  if (!Bi(e) || !e.hasOwnProperty("raw")) throw Error("invalid template strings array");
  return ps !== void 0 ? ps.createHTML(t) : t;
}
const _o = (e, t) => {
  const i = e.length - 1, s = [];
  let r, n = t === 2 ? "<svg>" : t === 3 ? "<math>" : "", o = Ge;
  for (let a = 0; a < i; a++) {
    const d = e[a];
    let l, h, u = -1, m = 0;
    for (; m < d.length && (o.lastIndex = m, h = o.exec(d), h !== null); ) m = o.lastIndex, o === Ge ? h[1] === "!--" ? o = vs : h[1] !== void 0 ? o = ms : h[2] !== void 0 ? (br.test(h[2]) && (r = RegExp("</" + h[2], "g")), o = we) : h[3] !== void 0 && (o = we) : o === we ? h[0] === ">" ? (o = r ?? Ge, u = -1) : h[1] === void 0 ? u = -2 : (u = o.lastIndex - h[2].length, l = h[1], o = h[3] === void 0 ? we : h[3] === '"' ? fs : gs) : o === fs || o === gs ? o = we : o === vs || o === ms ? o = Ge : (o = we, r = void 0);
    const g = o === we && e[a + 1].startsWith("/>") ? " " : "";
    n += o === Ge ? d + So : u >= 0 ? (s.push(l), d.slice(0, u) + gr + d.slice(u) + le + g) : d + le + (u === -2 ? a : g);
  }
  return [yr(e, n + (e[i] || "<?>") + (t === 2 ? "</svg>" : t === 3 ? "</math>" : "")), s];
};
class pt {
  constructor({ strings: t, _$litType$: i }, s) {
    let r;
    this.parts = [];
    let n = 0, o = 0;
    const a = t.length - 1, d = this.parts, [l, h] = _o(t, i);
    if (this.el = pt.createElement(l, s), Se.currentNode = this.el.content, i === 2 || i === 3) {
      const u = this.el.content.firstChild;
      u.replaceWith(...u.childNodes);
    }
    for (; (r = Se.nextNode()) !== null && d.length < a; ) {
      if (r.nodeType === 1) {
        if (r.hasAttributes()) for (const u of r.getAttributeNames()) if (u.endsWith(gr)) {
          const m = h[o++], g = r.getAttribute(u).split(le), w = /([.?@])?(.*)/.exec(m);
          d.push({ type: 1, index: n, name: w[2], strings: g, ctor: w[1] === "." ? Eo : w[1] === "?" ? Lo : w[1] === "@" ? Po : Wt }), r.removeAttribute(u);
        } else u.startsWith(le) && (d.push({ type: 6, index: n }), r.removeAttribute(u));
        if (br.test(r.tagName)) {
          const u = r.textContent.split(le), m = u.length - 1;
          if (m > 0) {
            r.textContent = Ut ? Ut.emptyScript : "";
            for (let g = 0; g < m; g++) r.append(u[g], ht()), Se.nextNode(), d.push({ type: 2, index: ++n });
            r.append(u[m], ht());
          }
        }
      } else if (r.nodeType === 8) if (r.data === fr) d.push({ type: 2, index: n });
      else {
        let u = -1;
        for (; (u = r.data.indexOf(le, u + 1)) !== -1; ) d.push({ type: 7, index: n }), u += le.length - 1;
      }
      n++;
    }
  }
  static createElement(t, i) {
    const s = _e.createElement("template");
    return s.innerHTML = t, s;
  }
}
function je(e, t, i = e, s) {
  if (t === ge) return t;
  let r = s !== void 0 ? i._$Co?.[s] : i._$Cl;
  const n = ut(t) ? void 0 : t._$litDirective$;
  return r?.constructor !== n && (r?._$AO?.(!1), n === void 0 ? r = void 0 : (r = new n(e), r._$AT(e, i, s)), s !== void 0 ? (i._$Co ??= [])[s] = r : i._$Cl = r), r !== void 0 && (t = je(e, r._$AS(e, t.values), r, s)), t;
}
class Ro {
  constructor(t, i) {
    this._$AV = [], this._$AN = void 0, this._$AD = t, this._$AM = i;
  }
  get parentNode() {
    return this._$AM.parentNode;
  }
  get _$AU() {
    return this._$AM._$AU;
  }
  u(t) {
    const { el: { content: i }, parts: s } = this._$AD, r = (t?.creationScope ?? _e).importNode(i, !0);
    Se.currentNode = r;
    let n = Se.nextNode(), o = 0, a = 0, d = s[0];
    for (; d !== void 0; ) {
      if (o === d.index) {
        let l;
        d.type === 2 ? l = new bt(n, n.nextSibling, this, t) : d.type === 1 ? l = new d.ctor(n, d.name, d.strings, this, t) : d.type === 6 && (l = new Mo(n, this, t)), this._$AV.push(l), d = s[++a];
      }
      o !== d?.index && (n = Se.nextNode(), o++);
    }
    return Se.currentNode = _e, r;
  }
  p(t) {
    let i = 0;
    for (const s of this._$AV) s !== void 0 && (s.strings !== void 0 ? (s._$AI(t, s, i), i += s.strings.length - 2) : s._$AI(t[i])), i++;
  }
}
class bt {
  get _$AU() {
    return this._$AM?._$AU ?? this._$Cv;
  }
  constructor(t, i, s, r) {
    this.type = 2, this._$AH = p, this._$AN = void 0, this._$AA = t, this._$AB = i, this._$AM = s, this.options = r, this._$Cv = r?.isConnected ?? !0;
  }
  get parentNode() {
    let t = this._$AA.parentNode;
    const i = this._$AM;
    return i !== void 0 && t?.nodeType === 11 && (t = i.parentNode), t;
  }
  get startNode() {
    return this._$AA;
  }
  get endNode() {
    return this._$AB;
  }
  _$AI(t, i = this) {
    t = je(this, t, i), ut(t) ? t === p || t == null || t === "" ? (this._$AH !== p && this._$AR(), this._$AH = p) : t !== this._$AH && t !== ge && this._(t) : t._$litType$ !== void 0 ? this.$(t) : t.nodeType !== void 0 ? this.T(t) : To(t) ? this.k(t) : this._(t);
  }
  O(t) {
    return this._$AA.parentNode.insertBefore(t, this._$AB);
  }
  T(t) {
    this._$AH !== t && (this._$AR(), this._$AH = this.O(t));
  }
  _(t) {
    this._$AH !== p && ut(this._$AH) ? this._$AA.nextSibling.data = t : this.T(_e.createTextNode(t)), this._$AH = t;
  }
  $(t) {
    const { values: i, _$litType$: s } = t, r = typeof s == "number" ? this._$AC(t) : (s.el === void 0 && (s.el = pt.createElement(yr(s.h, s.h[0]), this.options)), s);
    if (this._$AH?._$AD === r) this._$AH.p(i);
    else {
      const n = new Ro(r, this), o = n.u(this.options);
      n.p(i), this.T(o), this._$AH = n;
    }
  }
  _$AC(t) {
    let i = bs.get(t.strings);
    return i === void 0 && bs.set(t.strings, i = new pt(t)), i;
  }
  k(t) {
    Bi(this._$AH) || (this._$AH = [], this._$AR());
    const i = this._$AH;
    let s, r = 0;
    for (const n of t) r === i.length ? i.push(s = new bt(this.O(ht()), this.O(ht()), this, this.options)) : s = i[r], s._$AI(n), r++;
    r < i.length && (this._$AR(s && s._$AB.nextSibling, r), i.length = r);
  }
  _$AR(t = this._$AA.nextSibling, i) {
    for (this._$AP?.(!1, !0, i); t !== this._$AB; ) {
      const s = us(t).nextSibling;
      us(t).remove(), t = s;
    }
  }
  setConnected(t) {
    this._$AM === void 0 && (this._$Cv = t, this._$AP?.(t));
  }
}
class Wt {
  get tagName() {
    return this.element.tagName;
  }
  get _$AU() {
    return this._$AM._$AU;
  }
  constructor(t, i, s, r, n) {
    this.type = 1, this._$AH = p, this._$AN = void 0, this.element = t, this.name = i, this._$AM = r, this.options = n, s.length > 2 || s[0] !== "" || s[1] !== "" ? (this._$AH = Array(s.length - 1).fill(new String()), this.strings = s) : this._$AH = p;
  }
  _$AI(t, i = this, s, r) {
    const n = this.strings;
    let o = !1;
    if (n === void 0) t = je(this, t, i, 0), o = !ut(t) || t !== this._$AH && t !== ge, o && (this._$AH = t);
    else {
      const a = t;
      let d, l;
      for (t = n[0], d = 0; d < n.length - 1; d++) l = je(this, a[s + d], i, d), l === ge && (l = this._$AH[d]), o ||= !ut(l) || l !== this._$AH[d], l === p ? t = p : t !== p && (t += (l ?? "") + n[d + 1]), this._$AH[d] = l;
    }
    o && !r && this.j(t);
  }
  j(t) {
    t === p ? this.element.removeAttribute(this.name) : this.element.setAttribute(this.name, t ?? "");
  }
}
class Eo extends Wt {
  constructor() {
    super(...arguments), this.type = 3;
  }
  j(t) {
    this.element[this.name] = t === p ? void 0 : t;
  }
}
class Lo extends Wt {
  constructor() {
    super(...arguments), this.type = 4;
  }
  j(t) {
    this.element.toggleAttribute(this.name, !!t && t !== p);
  }
}
class Po extends Wt {
  constructor(t, i, s, r, n) {
    super(t, i, s, r, n), this.type = 5;
  }
  _$AI(t, i = this) {
    if ((t = je(this, t, i, 0) ?? p) === ge) return;
    const s = this._$AH, r = t === p && s !== p || t.capture !== s.capture || t.once !== s.once || t.passive !== s.passive, n = t !== p && (s === p || r);
    r && this.element.removeEventListener(this.name, this, s), n && this.element.addEventListener(this.name, this, t), this._$AH = t;
  }
  handleEvent(t) {
    typeof this._$AH == "function" ? this._$AH.call(this.options?.host ?? this.element, t) : this._$AH.handleEvent(t);
  }
}
class Mo {
  constructor(t, i, s) {
    this.element = t, this.type = 6, this._$AN = void 0, this._$AM = i, this.options = s;
  }
  get _$AU() {
    return this._$AM._$AU;
  }
  _$AI(t) {
    je(this, t);
  }
}
const Io = ji.litHtmlPolyfillSupport;
Io?.(pt, bt), (ji.litHtmlVersions ??= []).push("3.3.3");
const Do = (e, t, i) => {
  const s = i?.renderBefore ?? t;
  let r = s._$litPart$;
  if (r === void 0) {
    const n = i?.renderBefore ?? null;
    s._$litPart$ = r = new bt(t.insertBefore(ht(), n), n, void 0, i ?? {});
  }
  return r._$AI(e), r;
};
const Fi = globalThis;
let G = class extends Pe {
  constructor() {
    super(...arguments), this.renderOptions = { host: this }, this._$Do = void 0;
  }
  createRenderRoot() {
    const t = super.createRenderRoot();
    return this.renderOptions.renderBefore ??= t.firstChild, t;
  }
  update(t) {
    const i = this.render();
    this.hasUpdated || (this.renderOptions.isConnected = this.isConnected), super.update(t), this._$Do = Do(i, this.renderRoot, this.renderOptions);
  }
  connectedCallback() {
    super.connectedCallback(), this._$Do?.setConnected(!0);
  }
  disconnectedCallback() {
    super.disconnectedCallback(), this._$Do?.setConnected(!1);
  }
  render() {
    return ge;
  }
};
G._$litElement$ = !0, G.finalized = !0, Fi.litElementHydrateSupport?.({ LitElement: G });
const qo = Fi.litElementPolyfillSupport;
qo?.({ LitElement: G });
(Fi.litElementVersions ??= []).push("4.2.2");
const Ni = { ATTRIBUTE: 1, CHILD: 2 }, Zt = (e) => (...t) => ({ _$litDirective$: e, values: t });
let Qt = class {
  constructor(t) {
  }
  get _$AU() {
    return this._$AM._$AU;
  }
  _$AT(t, i, s) {
    this._$Ct = t, this._$AM = i, this._$Ci = s;
  }
  _$AS(t, i) {
    return this.update(t, i);
  }
  update(t, i) {
    return this.render(...i);
  }
};
const wr = "important", Vo = " !" + wr, zt = Zt(class extends Qt {
  constructor(e) {
    if (super(e), e.type !== Ni.ATTRIBUTE || e.name !== "style" || e.strings?.length > 2) throw Error("The `styleMap` directive must be used in the `style` attribute and must be the only part in the attribute.");
  }
  render(e) {
    return Object.keys(e).reduce((t, i) => {
      const s = e[i];
      return s == null ? t : t + `${i = i.includes("-") ? i : i.replace(/(?:^(webkit|moz|ms|o)|)(?=[A-Z])/g, "-$&").toLowerCase()}:${s};`;
    }, "");
  }
  update(e, [t]) {
    const { style: i } = e.element;
    if (this.ft === void 0) return this.ft = new Set(Object.keys(t)), this.render(t);
    for (const s of this.ft) t[s] == null && (this.ft.delete(s), s.includes("-") ? i.removeProperty(s) : i[s] = null);
    for (const s in t) {
      const r = t[s];
      if (r != null) {
        this.ft.add(s);
        const n = typeof r == "string" && r.endsWith(Vo);
        s.includes("-") || n ? i.setProperty(s, n ? r.slice(0, -11) : r, n ? wr : "") : i[s] = r;
      }
    }
    return ge;
  }
});
const ae = (e) => (t, i) => {
  i !== void 0 ? i.addInitializer(() => {
    customElements.define(e, t);
  }) : customElements.define(e, t);
};
const Ho = { attribute: !0, type: String, converter: Ht, reflect: !1, hasChanged: Oi }, Uo = (e = Ho, t, i) => {
  const { kind: s, metadata: r } = i;
  let n = globalThis.litPropertyMetadata.get(r);
  if (n === void 0 && globalThis.litPropertyMetadata.set(r, n = /* @__PURE__ */ new Map()), s === "setter" && ((e = Object.create(e)).wrapped = !0), n.set(i.name, e), s === "accessor") {
    const { name: o } = i;
    return { set(a) {
      const d = t.get.call(this);
      t.set.call(this, a), this.requestUpdate(o, d, e, !0, a);
    }, init(a) {
      return a !== void 0 && this.C(o, void 0, e, a), a;
    } };
  }
  if (s === "setter") {
    const { name: o } = i;
    return function(a) {
      const d = this[o];
      t.call(this, a), this.requestUpdate(o, d, e, !0, a);
    };
  }
  throw Error("Unsupported decorator location: " + s);
};
function A(e) {
  return (t, i) => typeof i == "object" ? Uo(e, t, i) : ((s, r, n) => {
    const o = r.hasOwnProperty(n);
    return r.constructor.createProperty(n, s), o ? Object.getOwnPropertyDescriptor(r, n) : void 0;
  })(e, t, i);
}
function b(e) {
  return A({ ...e, state: !0, attribute: !1 });
}
const ys = 1e4;
function kr(e, t) {
  const i = e.entities?.[t];
  return JSON.stringify([t, i?.device_id, i?.unique_id, e.user?.id]);
}
class xr {
  constructor(t) {
    this.host = t, this.loadedAt = 0, this.refresh = !1, this.needsRender = !1, t.addController(this);
  }
  update() {
    this.needsRender = !0, this.host.requestUpdate();
  }
  hostDisconnected() {
    this.cancel(), this.failed = void 0;
  }
  hostConnected() {
    this.scope !== void 0 && this.update();
  }
  reset() {
    this.cancel(), this.shown = void 0, this.failed = void 0, this.scope = void 0, this.connection = void 0, this.refresh = !1, this.needsRender = !1;
  }
  retry(t = !1) {
    t && this.shown && !this.pending && Date.now() - this.loadedAt >= ys && (this.refresh = !0), (this.failed || this.refresh) && (this.failed = void 0, this.update());
  }
  cancel() {
    window.clearTimeout(this.timer), this.timer = void 0, this.pending && (this.pending.onload = this.pending.onerror = null, this.pending.removeAttribute("src"), this.pending = void 0);
  }
  start({ entityId: t, url: i, onLoad: s }) {
    this.refresh = !1;
    const r = new Image();
    this.pending = r, r.className = "poster", r.dataset.entityId = t, r.alt = "", r.setAttribute("aria-hidden", "true"), r.style.visibility = "hidden";
    const n = () => {
      this.pending === r && (this.cancel(), this.failed = i, this.shown = void 0, this.update());
    };
    r.onerror = n, r.onload = async () => {
      if (this.pending === r) {
        try {
          r.decode && r.naturalWidth && await r.decode();
        } catch {
          n();
          return;
        }
        this.pending !== r || !this.host.isConnected || (window.clearTimeout(this.timer), this.timer = void 0, r.onload = r.onerror = null, this.pending = void 0, this.shown = r, this.loadedAt = Date.now(), r.style.visibility = "visible", s(r), this.update());
      }
    }, this.timer = window.setTimeout(n, ys), r.src = i;
  }
  render(t) {
    this.needsRender = !1;
    const { hass: i, entityId: s, feedback: r } = t, n = i.connection?.connected === !1 ? "" : t.url, o = kr(i, s);
    return (o !== this.scope || this.connection !== i.connection || !n) && (this.reset(), this.scope = o, this.connection = i.connection), this.failed !== n && (this.failed = void 0), this.pending && this.pending.getAttribute("src") !== n && this.cancel(), n && !this.failed && !this.pending && this.host.isConnected && (this.refresh || this.shown?.getAttribute("src") !== n) && this.start(t), v`${this.shown ?? this.pending ?? p}
      ${r && !this.shown ? this.status(i) : p}`;
  }
  status(t) {
    if (this.pending) {
      const s = c(t, "history.loading");
      return v`<div class="preview-status" role="status" aria-label=${s}>${customElements.get("ha-spinner") ? v`<ha-spinner size="small"></ha-spinner>` : s}</div>`;
    }
    const i = c(t, "card.preview_unavailable");
    return v`<div class="preview-status unavailable" role="status">${customElements.get("ha-camera-placeholder") ? v`<ha-camera-placeholder role="img" aria-label=${i}></ha-camera-placeholder>` : i}</div>`;
  }
}
const zo = "0.19.0", Re = "data:image/webp;base64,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";
var Oo = Object.defineProperty, jo = Object.getOwnPropertyDescriptor, Gt = (e, t, i, s) => {
  for (var r = s > 1 ? void 0 : s ? jo(t, i) : t, n = e.length - 1, o; n >= 0; n--)
    (o = e[n]) && (r = (s ? o(t, i, r) : o(r)) || r);
  return s && r && Oo(t, i, r), r;
};
const Bo = 3e4;
let Be = class extends G {
  get timestamp() {
    return this.hass && this.entityId ? Nt(this.hass, this.entityId) : this.recordingTime;
  }
  connectedCallback() {
    super.connectedCallback(), this.hasUpdated && this.requestUpdate();
  }
  disconnectedCallback() {
    this.clearRefreshTimer(), super.disconnectedCallback();
  }
  render() {
    const e = this.timestamp;
    if (e === void 0) return p;
    const t = this.entityId ? this.hass && Pi(this.hass, this.entityId) : this.recordingTime !== void 0, i = Ys(this.hass, e, Date.now(), !!t), [s, r] = t ? [] : c(this.hass, "activity.relative").split("{time}"), n = customElements.get("ha-relative-time") ? v`<ha-relative-time .datetime=${new Date(e)} format="short"></ha-relative-time>` : i.relative;
    return v`<span class=${t ? "recording" : p}
      aria-label=${i.accessible} title=${i.title}>${s}${n}${r}</span>`;
  }
  updated() {
    this.clearRefreshTimer(), !(!this.isConnected || this.timestamp === void 0) && (this.refreshTimer = window.setTimeout(() => {
      this.refreshTimer = void 0, this.requestUpdate(), this.dispatchEvent(
        new CustomEvent("ring-view-activity-tick", {
          bubbles: !0,
          composed: !0
        })
      );
    }, Bo));
  }
  clearRefreshTimer() {
    this.refreshTimer !== void 0 && (window.clearTimeout(this.refreshTimer), this.refreshTimer = void 0);
  }
};
Be.styles = X`
    :host([dashboard]) {
      display: block;
      min-width: 0;
      color: rgba(255, 255, 255, 0.84);
      font-size: 12px;
      font-weight: 500;
      line-height: 16px;
      text-shadow: 0 1px 4px rgba(0, 0, 0, 0.82);
    }

    /* Keep a long localized age readable without shrinking the type or
       pushing the mode switch. Short cards retain the one-line ellipsis. */
    @container ring-view-inline (height >= 190px) {
      :host([dashboard]) span {
        display: -webkit-box;
        -webkit-box-orient: vertical;
        -webkit-line-clamp: 2;
        white-space: normal;
        text-wrap: balance;
      }
    }

    span {
      display: block;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  `;
Gt([
  A({ attribute: !1 })
], Be.prototype, "hass", 2);
Gt([
  A({ attribute: "entity-id" })
], Be.prototype, "entityId", 2);
Gt([
  A({ attribute: !1 })
], Be.prototype, "recordingTime", 2);
Be = Gt([
  ae("ring-view-activity-time")
], Be);
const Fo = (e) => e.strings === void 0, No = {}, Ko = (e, t = No) => e._$AH = t;
const it = (e, t) => {
  const i = e._$AN;
  if (i === void 0) return !1;
  for (const s of i) s._$AO?.(t, !1), it(s, t);
  return !0;
}, Ot = (e) => {
  let t, i;
  do {
    if ((t = e._$AM) === void 0) break;
    i = t._$AN, i.delete(e), e = t;
  } while (i?.size === 0);
}, Ar = (e) => {
  for (let t; t = e._$AM; e = t) {
    let i = t._$AN;
    if (i === void 0) t._$AN = i = /* @__PURE__ */ new Set();
    else if (i.has(e)) break;
    i.add(e), Qo(t);
  }
};
function Wo(e) {
  this._$AN !== void 0 ? (Ot(this), this._$AM = e, Ar(this)) : this._$AM = e;
}
function Zo(e, t = !1, i = 0) {
  const s = this._$AH, r = this._$AN;
  if (r !== void 0 && r.size !== 0) if (t) if (Array.isArray(s)) for (let n = i; n < s.length; n++) it(s[n], !1), Ot(s[n]);
  else s != null && (it(s, !1), Ot(s));
  else it(this, e);
}
const Qo = (e) => {
  e.type == Ni.CHILD && (e._$AP ??= Zo, e._$AQ ??= Wo);
};
class Go extends Qt {
  constructor() {
    super(...arguments), this._$AN = void 0;
  }
  _$AT(t, i, s) {
    super._$AT(t, i, s), Ar(this), this.isConnected = t._$AU;
  }
  _$AO(t, i = !0) {
    t !== this.isConnected && (this.isConnected = t, t ? this.reconnected?.() : this.disconnected?.()), i && (it(this, t), Ot(this));
  }
  setValue(t) {
    if (Fo(this._$Ct)) this._$Ct._$AI(t, this);
    else {
      const i = [...this._$Ct._$AH];
      i[this._$Ci] = t, this._$Ct._$AI(i, this, 0);
    }
  }
  disconnected() {
  }
  reconnected() {
  }
}
const ni = /* @__PURE__ */ new WeakMap(), Xo = Zt(class extends Go {
  render(e) {
    return p;
  }
  update(e, [t]) {
    const i = t !== this.G;
    return i && this.rt(void 0), (i || this.lt !== this.ct) && (this.G = t, this.ht = e.options?.host, this.rt(this.ct = e.element)), p;
  }
  rt(e) {
    if (this.G !== void 0) if (this.isConnected || (e = void 0), typeof this.G == "function") {
      const t = this.ht ?? globalThis;
      let i = ni.get(t);
      i === void 0 && (i = /* @__PURE__ */ new WeakMap(), ni.set(t, i)), i.get(this.G) !== void 0 && this.G.call(this.ht, void 0), i.set(this.G, e), e !== void 0 && this.G.call(this.ht, e);
    } else this.G.value = e;
  }
  get lt() {
    return typeof this.G == "function" ? ni.get(this.ht ?? globalThis)?.get(this.G) : this.G?.value;
  }
  disconnected() {
    this.lt === this.ct && this.rt(void 0);
  }
  reconnected() {
    this.rt(this.ct);
  }
});
function N(e) {
  if (!/^\d{14}$/.test(e)) return NaN;
  const t = e.replace(/(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)/, "$1-$2-$3T$4:$5:$6"), i = Date.parse(t + "Z");
  return Number.isFinite(i) && new Date(i).toISOString().startsWith(t) ? i : NaN;
}
function ws(e) {
  if (typeof e == "number") {
    if (e >= 1e9 && e < 1e10) return e * 1e3;
    if (e >= 1e12 && e < 1e13) return e;
  }
  if (typeof e != "string") return;
  const t = /^(\d{4}-\d\d-\d\d)T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.exec(e);
  if (!t) return;
  const i = Date.parse(e);
  if (Number.isFinite(i) && new Date(t[1]).toISOString().startsWith(t[1])) return i;
}
function Yo(e, t) {
  const i = t === "frigate" ? e.frigate?.event : void 0, s = i ?? e, r = ws(s.start_time);
  if (r === void 0)
    return s.start_time !== void 0 || s.end_time !== void 0 || i ? void 0 : t === "unifiprotect" && /^media-source:\/\/unifiprotect\/[\w-]+:event:[\w-]+$/.test(e.media_content_id) ? Jo(e.title) : t === "shelly" ? ea(e.title) : void 0;
  if (s.end_time === null) return;
  const n = ws(s.end_time), o = n !== void 0 ? (n - r) / 1e3 : !i && e.end_time === void 0 ? e.duration : void 0;
  if (!Sr(o)) return;
  const a = i ? e.title?.match(/\[\d+s, (.+)\]$/)?.[1] : void 0;
  return { startMs: r, seconds: o, description: a ?? e.title };
}
function Sr(e) {
  return typeof e == "number" && e > 0 && Number.isSafeInteger(Math.floor(e));
}
function ks(e) {
  if (e < 1) return "<00:01";
  const t = (s) => String(Math.floor(s)).padStart(2, "0"), i = Math.floor(e / 3600);
  return (i ? i + ":" : "") + t(e / 60 % 60) + ":" + t(e % 60);
}
function Jo(e) {
  const t = /^(\S{6,10}) ((?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d) (?:(\d{1,6})h )?(?:([1-5]?\d)m )?(?:([1-5]?\d)s )?(Ring Event|Motion Event|(?:Object|Audio) Detection - .+)$/.exec(e);
  if (!t) return;
  const [, i, s, r, n, o, a] = t;
  if (!i || !s || !a || !$o(i)) return;
  const d = Number(r || 0) * 3600 + Number(n || 0) * 60 + Number(o || 0);
  if (d > 0) return { clock: s, date: i, seconds: d, description: a };
}
function $o(e) {
  const t = /^(\d{4}|\d{1,2})([./-])(\d{1,2})\2(\d{4}|\d{2})$/.exec(e);
  if (!t) return !1;
  const [, i, , s, r] = t, n = (o, a, d) => {
    const l = o.length === 2 ? "20" + o : o;
    return Number.isFinite(N(l + a.padStart(2, "0") + d.padStart(2, "0") + "000000"));
  };
  return !i || !s || !r ? !1 : i.length === 4 ? n(i, s, r) : n(r, i, s) || n(r, s, i);
}
function ea(e) {
  const t = /^(\d{4}-\d\d-\d\d) (\d\d:\d\d:\d\d) - (.+) - (\d+(?:\.\d+)?)s$/.exec(e);
  if (!t) return;
  const [, i, s, r, n] = t;
  if (!s || !i || !r) return;
  const o = N((i + s).replace(/[-:]/g, "")), a = Number(n);
  if (Number.isFinite(o) && Sr(a))
    return { clock: s, date: i, seconds: a, description: r };
}
const ta = 9e3, xs = /* @__PURE__ */ new WeakMap();
function Te(e, t, i, s) {
  if (!i) return "";
  const r = t?.attributes.entity_picture;
  if (i.startsWith("image."))
    return typeof r == "string" && r.startsWith("/api/image_proxy/") ? e.hassUrl(r) : "";
  const n = typeof r == "string" && r.length > 0 ? e.hassUrl(r) : e.hassUrl(`/api/camera_proxy/${encodeURIComponent(i)}`);
  if (!s || /^(data|blob):/i.test(n)) return n;
  const o = n.includes("?") ? "&" : "?";
  return `${n}${o}ring_view_media=${encodeURIComponent(s)}`;
}
async function ia(e, t, i, s) {
  const r = await Tr(e, t), n = r.includes("?") ? "&" : "?";
  return `${r}${n}width=${fi(i)}&height=${fi(s)}`;
}
async function sa(e, t, i) {
  const s = await Tr(e, t), r = s.includes("?") ? "&" : "?";
  return `${s}${r}width=${fi(i)}`;
}
function fi(e) {
  return Math.max(1, Math.ceil(Number.isFinite(e) ? e : 1));
}
async function Tr(e, t) {
  const i = e.connection ?? e, s = JSON.stringify([e.user?.id, e.hassUrl(`/api/camera_proxy/${encodeURIComponent(t)}`)]);
  let r = xs.get(i);
  r || (r = /* @__PURE__ */ new Map(), xs.set(i, r));
  const n = Date.now(), o = r.get(s);
  if (o && o.expiresAt > n) return o.promise;
  const a = e.callWS({
    type: "auth/sign_path",
    path: `/api/camera_proxy/${encodeURIComponent(t)}`
  }).then((d) => {
    if (!d || typeof d.path != "string" || d.path.length === 0)
      throw new Error("Home Assistant did not return a signed camera path.");
    return e.hassUrl(d.path);
  });
  for (const [d, l] of r) l.expiresAt <= n && r.delete(d);
  r.set(s, {
    expiresAt: n + ta,
    promise: a
  });
  try {
    return await a;
  } catch (d) {
    throw r.get(s)?.promise === a && r.delete(s), d;
  }
}
function Xt(e, t) {
  if (!(!t || typeof t != "string" || /[\\\u0000-\u001f]/.test(t)))
    try {
      const i = new URL(e.hassUrl("/"), location.href), s = new URL(t, i);
      return !/^https?:$/.test(s.protocol) || s.origin !== i.origin || s.username || s.password ? void 0 : s.href;
    } catch {
      return;
    }
}
function ra(e, t, i) {
  const s = t.media_content_id;
  if (!s || typeof s != "string" || s.split("/")[2] !== i || !s.startsWith("media-source://")) return [];
  const r = !!t.can_expand;
  if (!r && (!t.can_play || !(/^(video|image|movie|tvshow|episode)$/.test(t.media_class ?? "") || /^(video\/|image\/|application\/(x-mpegurl|vnd.apple.mpegurl))/i.test(t.media_content_type ?? "")))) return [];
  const n = Xt(e, t.thumbnail), o = n && new URL(n).pathname.match(/^\/api\/camera_proxy\/(camera\.[a-z0-9_]+)$/)?.[1], a = i === "frigate" ? t.frigate?.event : void 0, d = !r && t.media_class !== "image" && !/^image\//i.test(t.media_content_type ?? "");
  return [{
    id: s,
    title: t.title || "…",
    folder: r,
    thumbnail: n,
    camera: o || void 0,
    ...d ? { video: d, timing: Yo(t, i) } : {},
    ...a ? { started: a.start_time, ongoing: a.end_time === null } : {}
  }];
}
async function Ce(e, t) {
  const i = await e.callWS({ type: "media_source/browse_media", media_content_id: t });
  if (!i || !("children" in i)) throw new Error("Missing media directory");
  const s = t.split("/")[2];
  return (i.children ?? []).flatMap((r) => ra(e, r, s));
}
async function bi(e, t) {
  if (t.image) return { url: t.image, kind: "image" };
  const i = await e.callWS({
    type: "media_source/resolve_media",
    media_content_id: t.id
  }), s = Xt(e, i.url);
  if (!s) throw new Error("Expected Home Assistant media");
  const r = i.mime_type?.toLowerCase() || "";
  if (r.includes("mpegurl") || /\.m3u8$/i.test(new URL(s).pathname)) return { url: s, kind: "hls" };
  if (r.startsWith("image/")) return { url: s, kind: "image" };
  if (!r.startsWith("video/")) throw new Error("Unsupported media");
  return { url: s, kind: "video" };
}
function na(e, t) {
  const i = O(e, t);
  return t.event_image_entity === !1 ? [] : (t.event_image_entity ? [t.event_image_entity] : i.archive.platform === "frigate" && i.archive.latest ? i.archive.images : []).flatMap((r) => {
    const n = e.states[r];
    if (!n || ["unavailable", "unknown"].includes(n.state)) return [];
    const o = Xt(e, Te(e, n, r));
    return o ? [{
      id: r,
      title: n.attributes.friendly_name || r,
      thumbnail: o,
      image: o,
      date: Number.isFinite(Date.parse(n.state)) ? n.state : void 0
    }] : [];
  }).sort((r, n) => (Date.parse(n.date ?? "") || 0) - (Date.parse(r.date ?? "") || 0));
}
function oa(e, t, i, s) {
  const { historyId: r, archive: n } = O(e, t), o = t.history_camera && r !== t.live_entity ? n.doorbell : t.doorbell_entity, a = o && e.states[o];
  if (!a || a.attributes.event_type !== "ring" || !Number.isFinite(Date.parse(a.state))) return;
  const d = a.attributes.event_id, l = e.entities?.[r], h = e.entities?.[a.entity_id];
  if (h?.platform !== "unifiprotect" || !l?.device_id || h.device_id !== l.device_id || typeof d != "string" || !/^[a-zA-Z0-9_-]+$/.test(d)) return;
  const u = i.filter((g) => g.camera && e.entities?.[g.camera]?.device_id === l.device_id && /^media-source:\/\/unifiprotect\/[\w-]+:browse:[\w-]+$/.test(g.id));
  if (u.length !== 1) return;
  const m = u[0].id.split(":browse:")[0];
  return {
    video: !0,
    id: m + ":event:" + d,
    title: s,
    date: a.state,
    thumbnailId: m + ":eventthumb:" + d
  };
}
function Cr(e, t, i) {
  const { client_id: s, camera_name: r } = e.states[t]?.attributes ?? {}, n = i.map((d) => d.folder && d.id.match(
    /^media-source:\/\/frigate\/([^/]+)\/(?:event-search\/(clips|snapshots)|(recordings))\/*$/
  ) || void 0), o = [...new Set(n.flatMap((d) => d ? [d[1]] : []))], a = typeof r == "string" && /^[a-zA-Z0-9_-]+$/.test(r) && typeof s == "string" && o.includes(s) && n.every(Boolean);
  return { scoped: a, items: i.flatMap((d, l) => {
    const h = n[l];
    if (!h) return [d];
    const [, u, m] = h;
    if (a && u !== s) return [];
    const g = m === "clips" ? "history.clips" : m === "snapshots" ? "history.snapshots" : "history.recordings", w = !a && o.length > 1 ? " · " + c(e, "history.recorder") + " " + (o.indexOf(u) + 1) : "", f = c(e, g) + w;
    if (!a) return [{ ...d, title: f }];
    const k = d.id.replace(/\/+$/, ""), T = m ? "/." + r + "///" + r + "//" : "/" + r + "//";
    return [{ ...d, title: f, id: k + T }];
  }) };
}
function _r(e, t, i) {
  const { historyId: s, archive: r } = O(e, t), n = r.platform === "reolink";
  if (!n && r.platform !== "unifiprotect") return;
  const o = i.filter((a) => !a.folder || !a.camera || !r.related.includes(a.camera) ? !1 : n ? /^media-source:\/\/reolink\/CAM\|[^|]+\|\d+$/.test(a.id) && (a.camera === s || r.oneLens) : /^media-source:\/\/unifiprotect\/[\w-]+:browse:(?!all$)[\w-]+$/.test(a.id));
  return o.length === 1 ? o[0] : void 0;
}
function Rr(e) {
  if (!e.folder || !e.id.startsWith("media-source://reolink/DAY|")) return NaN;
  const t = e.id.split("|").slice(4);
  return t.length !== 3 || !/^\d{4}$/.test(t[0]) || t.slice(1).some((i) => !/^\d{1,2}$/.test(i)) ? NaN : N(t.map((i) => i.padStart(2, "0")).join("") + "000000");
}
function aa(e, t) {
  try {
    const i = new Intl.DateTimeFormat("en-GB", {
      timeZone: t,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23"
    }), s = (n) => {
      const o = Object.fromEntries(i.formatToParts(n).map((a) => [a.type, Number(a.value)]));
      return Date.UTC(o.year, o.month - 1, o.day, o.hour, o.minute, o.second);
    }, r = /* @__PURE__ */ new Set();
    for (const n of [e - 864e5, e + 864e5]) {
      const o = e - (s(n) - n);
      s(o) === e && r.add(o);
    }
    if (r.size === 1) return r.values().next().value;
  } catch {
  }
}
const As = /* @__PURE__ */ new WeakMap();
function da(e, t) {
  if (e.id.startsWith("media-source://frigate/")) {
    const o = e.started;
    return o && o > 0 && Number.isFinite(new Date(o * 1e3).getTime()) ? o * 1e3 : void 0;
  }
  if (!t || !e.id.startsWith("media-source://reolink/FILE|")) return;
  const i = As.get(e);
  if (i?.zone === t) return i.time;
  const s = e.id.split("|");
  if (s.length !== 7) return;
  const r = N(s[5]);
  if (!(r < N(s[6]))) return;
  const n = aa(r, t);
  return As.set(e, { zone: t, time: n }), n;
}
function ca(e, t, i, s) {
  const r = t.id.split("|"), n = i.find((a) => a.id.startsWith("media-source://reolink/CAM|"));
  if (r.length !== 7 || r[0] !== "media-source://reolink/FILE" || !n?.camera || e.entities?.[n.camera]?.platform !== "reolink" || n.id !== "media-source://reolink/CAM|" + r[1] + "|" + r[2] || !Number.isFinite(s) || s < 0) return;
  const o = N(r[5]) + Math.floor(s) * 1e3;
  if (o < N(r[6]))
    return { camera: n.camera, timestamp: new Date(o).toISOString().slice(0, 19) };
}
const ne = Zt(class extends Qt {
  constructor() {
    super(...arguments), this.key = p;
  }
  render(e, t) {
    return this.key = e, t;
  }
  update(e, [t, i]) {
    return t !== this.key && (Ko(e), this.key = t), i;
  }
}), la = "ring-view-media-aspect-ratio", ha = 1e-3;
function Ss(e, t) {
  if (!(!Number.isFinite(e) || !Number.isFinite(t) || e <= 0 || t <= 0))
    return e / t;
}
function ue(e) {
  return e instanceof HTMLVideoElement ? Ss(e.videoWidth, e.videoHeight) : Ss(e.naturalWidth, e.naturalHeight);
}
function vt(e, t) {
  return e === void 0 || t === void 0 ? e === t : Math.abs(e - t) <= ha * Math.max(e, t);
}
function Ki(e, t) {
  return new CustomEvent(la, {
    detail: { aspectRatio: e, mediaKind: t },
    bubbles: !0,
    composed: !0
  });
}
function ua(e) {
  return !window.isSecureContext && e?.config?.webrtc?.hasCameraMicrophoneStream === !0 && typeof e.sendMessage == "function" && typeof e.fireMessage == "function" ? e : void 0;
}
class pa {
  constructor(t, i) {
    this.bridge = t, this.report = i, this.cancelled = !1, this.stopped = (s) => {
      const r = s.detail;
      this.session && r?.session_id === this.session && this.ended(r.code);
    };
  }
  get state() {
    return this.session ? "on" : "connecting";
  }
  async start(t) {
    try {
      const { session_id: i } = await this.bridge.sendMessage({
        type: "webrtc/stream/start",
        payload: { stream_type: "microphone", entity_id: t }
      });
      if (!i || typeof i != "string") throw new Error("Missing microphone session");
      this.session = i;
    } catch (i) {
      this.cancelled || this.ended(i?.code);
      return;
    }
    if (this.cancelled) return this.stop();
    window.addEventListener("webrtc-stream-stopped", this.stopped), this.report("on");
  }
  ended(t) {
    this.session = void 0, this.stop(), this.report(t === "interrupted" ? "interrupted" : t === "microphone_denied" ? "denied" : "failed");
  }
  stop() {
    this.cancelled = !0, window.removeEventListener("webrtc-stream-stopped", this.stopped);
    const t = this.session;
    if (this.session = void 0, t)
      try {
        this.bridge.fireMessage({ type: "webrtc/stream/stop", payload: { session_id: t } });
      } catch {
        this.report("failed");
      }
  }
}
var va = Object.defineProperty, ma = Object.getOwnPropertyDescriptor, H = (e, t, i, s) => {
  for (var r = s > 1 ? void 0 : s ? ma(t, i) : t, n = e.length - 1, o; n >= 0; n--)
    (o = e[n]) && (r = (s ? o(t, i, r) : o(r)) || r);
  return s && r && va(t, i, r), r;
};
const Ts = () => /\b(?:HeadlessChrome|Chrome|Chromium)\//.test(navigator.userAgent), Er = X`
  mask-image:
    radial-gradient(circle at 50% calc(50% - 12px), transparent 37px, black 38px),
    linear-gradient(transparent calc(100% - 64px), black calc(100% - 64px));
`, Cs = ["emptied", "pause", "play", "loadeddata", "playing", "resize", "error"], Ue = "ha-camera-stream", ga = 8e3, _s = "ring-view-native-layout", Rs = "ring-view-webrtc-reconnect";
async function fa(e, t) {
  if (customElements.get(e)) return !0;
  let i;
  try {
    return await Promise.race([
      customElements.whenDefined(e),
      new Promise((s, r) => {
        i = window.setTimeout(() => r(new Error("timeout")), t);
      })
    ]), !!customElements.get(e);
  } catch {
    return !1;
  } finally {
    i !== void 0 && window.clearTimeout(i);
  }
}
async function Yt() {
  if (customElements.get(Ue)) return !0;
  try {
    await (await window.loadCardHelpers?.())?.importMoreInfoControl?.("camera");
  } catch {
  }
  return fa(Ue, ga);
}
let M = class extends G {
  constructor() {
    super(...arguments), this.expandedLive = !1, this.useViewer = !1, this.persistentLive = !1, this.useLocalPlayer = !1, this.controls = !0, this.muted = !0, this.allowExoPlayer = !0, this.fitMode = "cover", this.passiveSurface = !1, this.nativeTalkback = !1, this.streamGeneration = 0, this.appDisconnected = !1, this.holding = !1, this.nativeCapability = !0, this.releaseGeneration = 0, this.nativeAvailable = !!customElements.get(Ue), this.controlsHidden = !1, this.observedMedia = /* @__PURE__ */ new Set(), this.handledStreamEvents = /* @__PURE__ */ new WeakSet(), this.ready = !1, this.clearPlayGuard = () => {
      window.clearTimeout(this.playGuardTimer), this.playGuardTimer = void 0, this.controlsPlayer?.removeAttribute("data-rv-talk-handover");
    }, this.observeRestart = (e) => {
      const t = e.currentTarget;
      !this.ready || !(t instanceof HTMLVideoElement) || t !== this.pictureSource?.video || ((e.type === "emptied" || e.type === "pause") && this.guardTalkHandover(t), e.type !== "pause" && ((e.type === "playing" || e.type === "play" || e.type === "error") && (this.clearPlayGuard(), e.type !== "playing") || (e.type === "loadeddata" && this.playGuardTimer !== void 0 && (window.clearTimeout(this.playGuardTimer), this.playGuardTimer = window.setTimeout(this.clearPlayGuard, 350)), e.type === "emptied" ? t.readyState < HTMLMediaElement.HAVE_CURRENT_DATA && (this.streamType === "web_rtc" || t === this.lastVideo && this.lastVideoSource) && this.setVideoRestarting(t) : t === this.restartingVideo && !t.error && t.videoWidth > 0 && t.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && this.setVideoRestarting())));
    }, this.notifyVideoChange = () => {
      const e = this.pictureSource?.video;
      !this.live && this.restartingVideo && e !== this.restartingVideo && this.setVideoRestarting();
      const t = e?.srcObject;
      e === this.lastVideo && t === this.lastVideoSource || (this.lastVideoSource = t, this.lastVideo = e, this.dispatchEvent(new CustomEvent("native-video-changed")));
    }, this.displayReady = (e) => {
      const t = e.currentTarget;
      !this.live || !t.videoWidth || t.error || t.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || !t.srcObject || t.srcObject !== this.live.player.pictureSource?.video.srcObject || (this.setVideoRestarting(), this.reportMediaAspectRatio(t), this.handleReady(), this.live.player.reportTalkback());
    }, this.syncDisplay = () => {
      const e = this.live?.player, t = this.renderRoot.querySelector("video");
      if (!e || !t) return;
      if (e.streamType && e.streamType !== "web_rtc") {
        this.setVideoRestarting(), this.releaseLive(), this.useLocalPlayer = !0;
        return;
      }
      const i = e.pictureSource?.video;
      i?.srcObject && t.srcObject !== i.srcObject && (this.ready && this.setVideoRestarting(t), i.muted = !0, t.srcObject = i.srcObject), this.notifyVideoChange();
    }, this.handleViewerStatus = (e) => {
      this.notifyVideoChange();
      const t = e.detail;
      if (!t) return;
      const i = !!(t.connecting || t.disconnected || t.unavailable);
      if (this.appBridge && this.nativeTalkback && (i || t.type) && this.appDisconnected !== i && (this.appDisconnected = i, i && this.stopTalking(), this.reportTalkback()), this.ready && (i || t.type)) {
        const s = t.unavailable ? "unavailable" : t.disconnected ? "disconnected" : t.connecting ? "reconnecting" : "connected";
        this.dispatchEvent(new CustomEvent("native-connection", { detail: s }));
      }
      this.useViewer && t.type && !i && this.handleReady();
    }, this.handleCameraCapabilities = (e) => {
      this.nativeTalkback && (this.nativeCapability = e.detail?.capabilities?.two_way_audio === !0, this.nativeCapability || this.stopTalking(), this.reportTalkback());
    }, this.handleStreamType = (e) => {
      this.streamType = e.detail?.type, this.dispatchEvent(new CustomEvent("native-stream-type", { detail: { type: this.streamType } })), this.notifyVideoChange(), this.nativeTalkback && (this.streamType !== "web_rtc" && this.stopTalking(), this.reportTalkback());
    }, this.handleMicrophone = (e) => {
      if (!this.nativeTalkback || this.appBridge) return;
      const t = e.composedPath()[0];
      typeof t.toggleMicrophone != "function" || !t.microphoneState || !this.isConnected || !t.isConnected || (this.microphone = t, (!this.holding || document.hidden) && this.micInUse() && this.stopTalking(), this.reportTalkback());
    }, this.handleDisconnect = () => {
      this.stopTalking(), this.dispatchEvent(new Event("native-live-resume"));
    }, this.unobserveMedia = (e) => {
      if (e instanceof HTMLVideoElement)
        for (const t of Cs)
          e.removeEventListener(t, this.observeRestart);
      e.removeEventListener("load", this.handleObservedMediaDimensions), e.removeEventListener("loadedmetadata", this.handleObservedMediaDimensions), e.removeEventListener("loadeddata", this.handleObservedMediaDimensions), e.removeEventListener("resize", this.handleObservedMediaDimensions), e.removeEventListener("error", this.handleObservedMediaDimensions);
    }, this.handleSurfaceClick = (e) => {
      if (this.useViewer || !this.passiveSurface || e.detail === 0) return;
      const t = (this.eventHost ?? this).getBoundingClientRect(), i = this.controls ? 64 : 0;
      e.clientY >= t.bottom - i || (e.preventDefault(), e.stopImmediatePropagation());
    }, this.handleNativeLoad = (e) => {
      e instanceof CustomEvent && this.handleReady();
    }, this.handleStreams = (e) => {
      if (this.handledStreamEvents.has(e)) return;
      this.handledStreamEvents.add(e);
      const t = e.detail;
      this.dispatchEvent(
        new CustomEvent("native-media-capabilities", {
          detail: {
            hasAudio: t?.hasAudio,
            hasVideo: t?.hasVideo
          },
          bubbles: !0,
          composed: !0
        })
      ), t?.hasVideo === !0 && this.handleReady(), this.eventRoot && this.detectReadyMedia(this.eventRoot);
    }, this.handleShadowLoad = (e) => {
      e.target instanceof HTMLImageElement && this.detectReadyMedia(this.eventRoot);
    }, this.handleObservedMediaDimensions = (e) => {
      (e.currentTarget instanceof HTMLImageElement || e.currentTarget instanceof HTMLVideoElement) && this.observedMedia.has(e.currentTarget) && this.detectReadyMedia(this.eventRoot);
    }, this.handleReady = () => {
      this.ready || (this.ready = !0, this.nativeTalkback && this.reportTalkback(), this.dispatchEvent(
        new CustomEvent("native-media-ready", { bubbles: !0, composed: !0 })
      ));
    };
  }
  get pictureSource() {
    if (this.live) {
      const r = this.live.player.pictureSource;
      if (!r) return;
      const n = r.video;
      return { video: n, park: () => {
        if (!this.live?.park(n)) return !1;
        const o = this.renderRoot.querySelector("video");
        return o && (n.muted = o.muted, n.volume = o.volume, o.srcObject = null), this.releaseLive(!0), !0;
      } };
    }
    const e = this.eventHost;
    if (!e) return;
    let t;
    if ("videoElement" in e)
      t = e.videoElement;
    else {
      const r = [...this.observedMedia].filter((n) => n instanceof HTMLVideoElement && n.isConnected && !n.hidden && !n.getRootNode().host?.matches(".hidden, [hidden]"));
      r.length === 1 && (t = r[0]);
    }
    if (!t?.isConnected) return;
    const i = t.getRootNode().host?.localName === "ha-mjpeg-player", s = typeof e.requestPictureInPicture == "function" ? () => e.requestPictureInPicture() : void 0;
    if (!(i && !s))
      return { video: t, request: s, mjpeg: i };
  }
  setVideoRestarting(e) {
    if (this.restartingVideo !== e) {
      if (this.clearRestartVideo(), this.restartingVideo = e, e && Ts() && e.setAttribute("data-rv-restarting", ""), e && this.live) {
        const t = this.live.player.pictureSource?.video.poster;
        t?.startsWith("data:image/") && (e.poster = t);
      }
      this.dispatchEvent(new CustomEvent("native-video-restarting", { detail: !!e }));
    }
  }
  clearRestartVideo() {
    const e = this.restartingVideo;
    e && (e.removeAttribute("data-rv-restarting"), e.parentNode === this.renderRoot && e.removeAttribute("poster"), this.restartingVideo = void 0);
  }
  // HA sets paused on emptied, including while replacing a WebRTC stream
  // to add the first microphone sender. Let HA resume its own video. If
  // autoplay fails, the real Play control must still become accessible.
  guardTalkHandover(e) {
    !this.controlsPlayer || !this.holding || !this.micInUse() || this.streamType !== "web_rtc" || this.playGuardTimer !== void 0 || e.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA || (this.controlsPlayer.setAttribute("data-rv-talk-handover", ""), this.playGuardTimer = window.setTimeout(this.clearPlayGuard, 6e3));
  }
  connectedCallback() {
    super.connectedCallback(), this.loadNativeComponent();
  }
  disconnectedCallback() {
    this.stopTalking(), this.unwatchConnection(), this.releaseLive(), this.detachEventListeners(), this.unwatchControls(), this.replaceChildren(), super.disconnectedCallback();
  }
  render() {
    return !this.nativeAvailable || !this.stateObj ? p : this.persistentLive && !this.useLocalPlayer && $i() ? v`<video autoplay playsinline disablepictureinpicture
        style="display:block;width:100%;height:100%;object-fit:${this.fitMode}"
        .muted=${this.muted} ?controls=${this.controls}
        @click=${this.handleSurfaceClick}
        @loadeddata=${this.displayReady} @playing=${this.displayReady} @resize=${this.displayReady}></video>` : this.useViewer ? ne(this.streamGeneration, v`
        <ha-camera-player fill
          .stateObj=${this.stateObj}
          .allowExoPlayer=${this.allowExoPlayer}
          @camera-stream-status-changed=${this.handleViewerStatus}
          @camera-capabilities-changed=${this.handleCameraCapabilities}
          @stream-type-changed=${this.handleStreamType}
          @microphone-changed=${this.handleMicrophone}
        ></ha-camera-player>
      `) : ne(this.streamGeneration, v`
      <ha-camera-stream
        .stateObj=${this.stateObj}
        .controls=${this.controls}
        .muted=${this.muted}
        .allowExoPlayer=${this.allowExoPlayer}
        .aspectRatio=${this.aspectRatio}
        .fitMode=${this.fitMode}
        .mjpegVideo=${!!(document.pictureInPictureEnabled && typeof customElements.get(Ue)?.prototype.requestPictureInPicture == "function")}
        @camera-stream-status-changed=${this.handleViewerStatus}
        @camera-capabilities-changed=${this.handleCameraCapabilities}
        @stream-type-changed=${this.handleStreamType}
        @microphone-changed=${this.handleMicrophone}
      ></ha-camera-stream>
    `);
  }
  releaseLive(e = !1) {
    this.liveListeners?.abort(), this.liveListeners = void 0, e || this.live?.close(), this.live = void 0;
    const t = this.renderRoot.querySelector("video");
    t && (t.srcObject = null);
  }
  attachLive(e) {
    if (!this.stateObj) return;
    if (!this.live) {
      this.live = Ri.acquire(this.stateObj.entity_id, this.connection);
      const i = this.live.player;
      this.liveListeners = new AbortController();
      const s = { signal: this.liveListeners.signal };
      for (const r of ["native-video-changed", "native-media-ready", "ring-view-media-aspect-ratio"])
        i.addEventListener(r, this.syncDisplay, s);
      i.addEventListener("native-video-restarting", (r) => {
        const n = this.renderRoot.querySelector("video");
        n && r.detail && this.setVideoRestarting(n);
      }, s);
      for (const r of ["native-stream-type", "native-live-resume", "native-media-error", "native-media-capabilities", "ring-talkback-state", "native-connection"])
        i.addEventListener(r, (n) => {
          this.dispatchEvent(new CustomEvent(r, { detail: n.detail }));
        }, s);
    }
    const t = this.live.player;
    t.nativeTalkback = this.nativeTalkback, t.appBridge = this.appBridge, t.stateObj = this.stateObj, t.connection = this.connection, t.isConnected || e.append(t), this.syncDisplay();
  }
  micInUse() {
    const e = this.microphone?.microphoneState;
    return e === "on" || e === "connecting";
  }
  talkbackState() {
    const e = this.appBridge ? this.appMic?.state : this.microphone?.microphoneState;
    let t = this.micError;
    return !window.isSecureContext && !this.appBridge ? t = "talkback.https_required" : this.nativeCapability ? e === "denied" ? t = "talkback.permission_denied" : this.streamType && this.streamType !== "web_rtc" && (t = "talkback.webrtc_required") : t = "talkback.native_unavailable", {
      ready: this.ready && this.streamType === "web_rtc" && !t && (!this.appBridge || !this.appDisconnected && this.connection?.connected !== !1),
      requesting: e === "connecting",
      talking: e === "on" && this.holding,
      reason: t
    };
  }
  reportTalkback() {
    this.dispatchEvent(new CustomEvent("ring-talkback-state", { detail: this.talkbackState() }));
  }
  startTalking() {
    if (this.live) return this.live.player.startTalking();
    if (!this.nativeTalkback || !this.isConnected || document.hidden || this.holding || this.micInUse() || !this.talkbackState().ready) return;
    if (this.appBridge) {
      if (!this.stateObj || this.appMic) return;
      this.holding = !0;
      const i = new pa(this.appBridge, (s) => {
        if (i === this.appMic) {
          if (s !== "on")
            this.appMic = void 0, this.holding = !1, this.micError = s === "denied" ? "talkback.permission_denied" : s === "failed" ? "talkback.microphone_busy" : void 0;
          else if (!this.isConnected || document.hidden || !this.holding)
            return this.stopTalking();
          this.reportTalkback();
        }
      });
      this.appMic = i, i.start(this.stateObj.entity_id), this.reportTalkback();
      return;
    }
    const e = this.renderRoot.querySelector("ha-camera-player, ha-camera-stream");
    if (!e?.toggleMicrophone) return;
    this.holding = !0;
    const t = this.releaseGeneration;
    this.microphone = void 0, e.toggleMicrophone().catch(() => {
      !this.isConnected || t !== this.releaseGeneration || (this.micError = "talkback.microphone_busy", this.stopTalking(), this.reportTalkback());
    }), this.microphone || this.disableNativeMicrophone();
  }
  disableNativeMicrophone() {
    this.holding = !1, this.microphone = void 0, this.micError = "talkback.native_unavailable", this.streamGeneration++, this.reportTalkback();
  }
  stopTalking() {
    if (this.live) return this.live.player.stopTalking();
    if (this.holding = !1, this.releaseGeneration++, this.appMic && (this.appMic.stop(), this.appMic = void 0, this.reportTalkback()), this.micInUse()) {
      const e = this.microphone;
      e.toggleMicrophone().catch(() => {
        this.isConnected && this.microphone === e && this.disableNativeMicrophone();
      });
    }
  }
  unwatchConnection() {
    this.watchedConnection?.removeEventListener?.("disconnected", this.handleDisconnect), this.watchedConnection = void 0;
  }
  updated(e) {
    if (!this.isConnected) return;
    const t = e.get("stateObj");
    this.appMic && (!this.nativeTalkback || e.has("appBridge") || t && t.entity_id !== this.stateObj?.entity_id) && this.stopTalking(), e.has("appBridge") && this.nativeTalkback && !this.live && this.reportTalkback();
    const i = this.persistentLive && !this.useLocalPlayer && $i();
    if (i && this.renderRoot.querySelector("video")) {
      this.attachLive(i);
      return;
    }
    if (this.live && this.releaseLive(), this.nativeTalkback && this.connection !== this.watchedConnection) {
      const r = !!this.watchedConnection;
      this.unwatchConnection(), this.watchedConnection = this.connection, this.connection?.addEventListener?.("disconnected", this.handleDisconnect), (r || this.connection?.connected === !1) && this.handleDisconnect();
    }
    if (!this.nativeAvailable) return;
    if (this.useViewer) {
      const r = this.renderRoot.querySelector("ha-camera-player");
      r && this.bindViewer(r);
      return;
    }
    const s = this.renderRoot.querySelector(Ue);
    s && this.attachEventListeners(s);
  }
  async bindViewer(e) {
    if (await e.updateComplete, !this.isConnected || e !== this.renderRoot.querySelector("ha-camera-player")) return;
    const t = e.shadowRoot?.querySelector(Ue);
    if (t) {
      this.watchControls(e), this.attachEventListeners(t);
      return;
    }
    this.stopTalking(), this.unwatchControls(), this.useViewer = !1, this.dispatchEvent(new CustomEvent("native-viewer", { detail: !1 })), this.requestUpdate();
  }
  showStreamInfo() {
    this.controlsPlayer?.shadowRoot?.querySelector(`.player > ${M.badgeSelector}`)?.click();
  }
  watchControls(e) {
    if (e === this.controlsPlayer) return;
    this.unwatchControls();
    const t = e.shadowRoot;
    if (!t) return;
    this.controlsPlayer = e;
    const i = document.createElement("style");
    i.textContent = `
      :host([data-rv-talk-handover]) .player > ha-icon-button.control.pinned.play {
        display: none;
      }
      .player:not(.fullscreen) > ${M.badgeSelector} {
        visibility: hidden;
        pointer-events: none;
      }
    `, t.append(i);
    let s = !1, r = null;
    const n = () => {
      if (this.controlsPlayer !== e || !e.isConnected) return;
      const d = this.getBoundingClientRect(), l = r?.getBoundingClientRect();
      this.dispatchEvent(new CustomEvent("native-controls-layout", {
        detail: l ? {
          room: l.left - d.left - 16,
          next: l.bottom - d.top + 6
        } : null
      }));
    }, o = window.ResizeObserver ? new ResizeObserver(n) : void 0;
    this.releaseControls = () => {
      o?.disconnect(), i.remove(), s && this.dispatchEvent(new CustomEvent("native-info-available", { detail: !1 })), this.dispatchEvent(new CustomEvent("native-controls-layout", { detail: null }));
    };
    const a = () => {
      if (this.controlsPlayer !== e || !e.isConnected) return;
      const d = t.querySelector(".player");
      this.setControlsHidden(!!(d?.classList.contains("idle") && d.querySelector(".overlay")));
      const l = d?.querySelector(`:scope > ${M.badgeSelector}`);
      s !== !!l && (s = !!l, this.dispatchEvent(new CustomEvent("native-info-available", { detail: s })));
      const h = l?.nextElementSibling ?? null;
      r !== h && (o?.disconnect(), r = h, r && o?.observe(r), o?.observe(e), n());
    };
    this.controlsObserver = new MutationObserver(a), this.controlsObserver.observe(t, {
      attributes: !0,
      attributeFilter: ["class"],
      childList: !0,
      subtree: !0
    }), a();
  }
  setControlsHidden(e) {
    this.controlsHidden !== e && (this.controlsHidden = e, this.dispatchEvent(new CustomEvent("native-controls-hidden", { detail: e })));
  }
  unwatchControls() {
    this.clearPlayGuard(), this.controlsObserver?.disconnect(), this.controlsObserver = void 0, this.releaseControls?.(), this.releaseControls = void 0, this.controlsPlayer = void 0, this.setControlsHidden(!1);
  }
  async loadNativeComponent() {
    const e = this.expandedLive && !this.muted && this.fitMode === "contain";
    e && (this.nativeAvailable = !1);
    const t = await Yt();
    if (this.isConnected) {
      if (!t) {
        this.dispatchFailure("component-unavailable");
        return;
      }
      if (e) {
        if (!customElements.get("ha-camera-player")) {
          let s;
          try {
            await Promise.race([
              window.loadCardHelpers?.().then(async (r) => {
                r.importMoreInfoControl && (await r.importMoreInfoControl("camera"), await customElements.whenDefined("ha-camera-player"));
              }),
              new Promise((r) => {
                s = window.setTimeout(r, 3e3);
              })
            ]);
          } catch {
          } finally {
            window.clearTimeout(s);
          }
        }
        if (!this.isConnected) return;
        const i = customElements.get("ha-camera-player");
        this.useViewer = !!(i && typeof i.prototype.toggleMicrophone == "function"), this.useViewer && this.dispatchEvent(new CustomEvent("native-viewer", { detail: !0 }));
      }
      this.nativeAvailable = !0, await this.updateComplete;
    }
  }
  attachEventListeners(e) {
    const t = e.shadowRoot;
    if (e.style.setProperty("--ring-view-native-fit-mode", this.fitMode), e === this.eventHost && t === this.eventRoot) {
      t && this.prepareNativeRoot(t), this.detectReadyMedia(t ?? void 0);
      return;
    }
    this.detachEventListeners(), this.eventHost = e, e.addEventListener("click", this.handleSurfaceClick, !0), e.addEventListener("load", this.handleNativeLoad, !0), e.addEventListener("streams", this.handleStreams, !0), t && (this.eventRoot = t, t.addEventListener("streams", this.handleStreams, !0), t.addEventListener("load", this.handleShadowLoad, !0), this.mediaObserver = new MutationObserver(() => {
      this.prepareNativeRoot(t), this.detectReadyMedia(t);
    }), this.mediaObserver.observe(t, { childList: !0, subtree: !0 }), this.prepareNativeRoot(t), this.detectReadyMedia(t));
  }
  observeNativeMedia(e) {
    const t = [e], i = /* @__PURE__ */ new Set();
    for (; t.length > 0; ) {
      const s = t.pop();
      i.has(s) || (i.add(s), s.host.localName === "ha-web-rtc-player" && this.prepareReconnectIndicator(s), this.mediaObserver?.observe(s, { childList: !0, subtree: !0 }), s.querySelectorAll("*").forEach((r) => {
        if ((r instanceof HTMLImageElement || r instanceof HTMLVideoElement) && !this.observedMedia.has(r)) {
          if (this.observedMedia.add(r), r instanceof HTMLVideoElement)
            for (const n of Cs)
              r.addEventListener(n, this.observeRestart);
          r.addEventListener("load", this.handleObservedMediaDimensions), r.addEventListener("loadedmetadata", this.handleObservedMediaDimensions), r.addEventListener("loadeddata", this.handleObservedMediaDimensions), r.addEventListener("resize", this.handleObservedMediaDimensions), r.addEventListener("error", this.handleObservedMediaDimensions);
        }
        r.shadowRoot && t.push(r.shadowRoot);
      }));
    }
  }
  prepareReconnectIndicator(e) {
    if (e.getElementById(Rs)) return;
    const t = document.createElement("style");
    t.id = Rs, t.textContent = `
      video#remote-stream:not(:fullscreen) + .reconnecting:has(> ha-spinner) {
        display: none !important;
      }
    `, Ts() && (t.textContent += `
        video#remote-stream[controls]:not(:fullscreen):is([data-rv-restarting], :has(+ .reconnecting > ha-spinner))::-webkit-media-controls {
          ${Er.cssText}
        }
      `), e.append(t);
  }
  prepareNativeRoot(e) {
    if (this.useViewer || e.getElementById(_s)) return;
    const t = document.createElement("style");
    t.id = _s, t.textContent = `
      :host {
        display: block;
        width: 100%;
        height: 100%;
        min-width: 0;
        min-height: 0;
        overflow: hidden;
      }

      img,
      ha-mjpeg-player,
      ha-hls-player,
      ha-web-rtc-player {
        display: block;
        width: 100% !important;
        height: 100% !important;
        min-width: 0;
        min-height: 0;
        object-fit: var(--ring-view-native-fit-mode, cover) !important;
      }

      ha-web-rtc-player {
        --video-max-height: 100%;
      }
    `, e.append(t);
  }
  detachEventListeners() {
    this.clearPlayGuard(), this.mediaObserver?.disconnect(), this.mediaObserver = void 0, this.observedMedia.forEach(this.unobserveMedia), this.observedMedia.clear(), this.lastAspectRatio = void 0, this.eventHost?.removeEventListener("click", this.handleSurfaceClick, !0), this.eventHost?.removeEventListener("load", this.handleNativeLoad, !0), this.eventHost?.removeEventListener(
      "streams",
      this.handleStreams,
      !0
    ), this.eventHost = void 0, this.clearRestartVideo(), this.lastVideo = void 0, this.lastVideoSource = void 0, this.eventRoot?.removeEventListener(
      "streams",
      this.handleStreams,
      !0
    ), this.eventRoot?.removeEventListener("load", this.handleShadowLoad, !0), this.eventRoot = void 0;
  }
  detectReadyMedia(e) {
    if (!e) return;
    this.observeNativeMedia(e);
    const t = [], i = [];
    this.observedMedia.forEach((o) => {
      if (!o.isConnected) {
        this.unobserveMedia(o), this.observedMedia.delete(o);
        return;
      }
      !this.useViewer && o instanceof HTMLImageElement && o.complete && o.naturalWidth > 0 && this.handleReady(), ue(o) !== void 0 && (o instanceof HTMLVideoElement ? o.error || i.push(o) : t.push(o));
    }), this.notifyVideoChange();
    const s = this.eventHost, r = s?.videoElement, n = s?.pictureSize;
    if (n && n.width > 0 && n.height > 0 && Number.isFinite(n.width / n.height))
      this.reportRatio(n.width / n.height, r ? "video" : "image");
    else {
      const o = r && i.includes(r) ? r : i.at(-1) ?? t.at(-1);
      o && this.reportMediaAspectRatio(o);
    }
    this.useViewer && (this.pictureSource?.video.readyState ?? 0) >= 2 && this.handleReady();
  }
  reportMediaAspectRatio(e) {
    const t = ue(e);
    this.reportRatio(t, e instanceof HTMLVideoElement ? "video" : "image");
  }
  reportRatio(e, t) {
    e === void 0 || this.lastAspectRatio?.kind === t && vt(this.lastAspectRatio.ratio, e) || (this.lastAspectRatio = { ratio: e, kind: t }, this.dispatchEvent(Ki(e, t)));
  }
  dispatchFailure(e) {
    this.dispatchEvent(
      new CustomEvent("native-media-error", {
        detail: e,
        bubbles: !0,
        composed: !0
      })
    );
  }
};
M.styles = X`
    :host {
      display: block;
      width: 100%;
      height: 100%;
      min-width: 0;
      min-height: 0;
      overflow: hidden;
      background: transparent;
    }

    video[data-rv-restarting][controls]:not(:fullscreen)::-webkit-media-controls {
      ${Er}
    }

    ha-camera-player,
    ha-camera-stream {
      display: block;
      width: 100%;
      height: 100%;
    }
  `;
M.badgeSelector = ".overlay > .row:first-child > ha-camera-stream-badge";
H([
  A({ attribute: !1 })
], M.prototype, "expandedLive", 2);
H([
  A({ attribute: !1 })
], M.prototype, "persistentLive", 2);
H([
  b()
], M.prototype, "useLocalPlayer", 2);
H([
  A({ attribute: !1 })
], M.prototype, "stateObj", 2);
H([
  A({ type: Boolean })
], M.prototype, "controls", 2);
H([
  A({ type: Boolean })
], M.prototype, "muted", 2);
H([
  A({ type: Boolean, attribute: "allow-exoplayer" })
], M.prototype, "allowExoPlayer", 2);
H([
  A({ type: Number, attribute: !1 })
], M.prototype, "aspectRatio", 2);
H([
  A({ attribute: !1 })
], M.prototype, "fitMode", 2);
H([
  A({ type: Boolean, attribute: "passive-surface" })
], M.prototype, "passiveSurface", 2);
H([
  A({ type: Boolean })
], M.prototype, "nativeTalkback", 2);
H([
  A({ attribute: !1 })
], M.prototype, "connection", 2);
H([
  b()
], M.prototype, "streamGeneration", 2);
H([
  A({ attribute: !1 })
], M.prototype, "appBridge", 2);
H([
  b()
], M.prototype, "nativeAvailable", 2);
M = H([
  ae("ring-view-native-camera-adapter")
], M);
async function ba(e, t) {
  const i = await bi(e, t);
  if (i.kind === "hls" && !customElements.get("ha-hls-player") && (await Yt(), !customElements.get("ha-hls-player") && !document.createElement("video").canPlayType("application/vnd.apple.mpegurl")))
    throw new Error("HLS unavailable");
  return i;
}
function ya(e, t, i, s, r) {
  let n;
  const o = (d) => {
    n?.abort(), d && (n = new AbortController(), d.shadowRoot?.addEventListener("error", (l) => {
      d.isConnected && l.target instanceof HTMLVideoElement && r();
    }, { capture: !0, signal: n.signal }));
  }, a = async (d) => {
    const l = d.currentTarget;
    d.detail?.hasVideo || d.detail?.hasAudio || (await l.updateComplete, l.isConnected && l.shadowRoot?.querySelector("ha-alert") && r());
  };
  return v`<ha-hls-player ${Xo(o)} class="archive-hls" .url=${e} .muted=${t}
    style=${i ? "" : "visibility:hidden"} ?controls=${i} fit-mode="contain" playsinline autoplay
    @streams=${a} @load=${s} @error=${r}></ha-hls-player>`;
}
const Me = "media-source://reolink/";
function Lr(e, t, i) {
  const s = e.id.match(/^media-source:\/\/reolink\/CAM\|([^|]+)\|(\d+)$/);
  if (!s) return;
  const r = Me + "RES|" + s[1] + "|" + s[2] + "|", n = t.filter((d) => d.folder && d.id.startsWith(r)), a = (i === "sub" || i === "snapshots_sub" || !i ? ["sub", "main"] : ["main", "sub"]).map((d) => n.find((l) => l.id === r + d)).find(Boolean);
  return a ? { choices: n, preferred: a } : void 0;
}
async function wa(e, t, i) {
  const [s, r, n, o, , a, d] = t.id.split("|");
  if (s !== Me + "FILE" || !r || !n || o !== "sub" && o !== "main" || !a || !d || !(N(a) < N(d))) return t;
  const l = Me + "CAM|" + r + "|" + n, h = o === "sub" ? "main" : "sub", u = r + "|" + n + "|" + h + "|";
  try {
    const g = (await Ce(e, l)).find((T) => T.folder && T.id === Me + "RES|" + u.slice(0, -1));
    if (!g || !i()) return t;
    const f = (await Ce(e, g.id)).find((T) => T.folder && T.id.startsWith(Me + "DAY|" + u) && T.id.split("|").slice(4).map((x) => x.padStart(2, "0")).join("") === a.slice(0, 8));
    if (!f || !i()) return t;
    const k = (await Ce(e, f.id)).filter((T) => T.video && T.id.startsWith(Me + "FILE|" + u) && T.id.split("|").length === 7 && T.id.endsWith("|" + a + "|" + d));
    if (k.length === 1) return k[0];
  } catch {
  }
  return t;
}
function Pr(e, t) {
  if (!t.live_entity || t.recording_entity || t.recordingDisabled || typeof t.history_source == "string") return;
  const { archiveRoot: i, historyId: s, archive: r } = O(e, t);
  if (!(!i || !e.states[s] || !r.related.includes(s)))
    return { history: i, historyId: s, archive: r };
}
async function ka(e, t, i) {
  const [, s, r] = t.id.split("|"), n = "media-source://reolink/", o = (u) => n + u + "|" + s + "|" + r + "|";
  let a = await e(t.id);
  const d = Lr(t, a, i)?.preferred;
  d && (a = await e(d.id));
  const l = d?.id.split("|")[3] ?? "main", h = a.flatMap((u) => {
    if (!u.folder || !u.id.startsWith(o("DAY") + l + "|")) return [];
    const m = Rr(u);
    return Number.isFinite(m) ? [{ folder: u, time: m }] : [];
  }).sort((u, m) => m.time - u.time);
  for (const { folder: u } of h.slice(0, 2)) {
    const m = await e(u.id);
    let g, w = -1 / 0;
    for (const f of m) {
      if (!f.video || !f.id.startsWith(o("FILE") + l + "|")) continue;
      const k = f.id.split("|");
      if (k.length !== 7) continue;
      const T = N(k[5]);
      T > w && T < N(k[6]) && (g = f, w = T);
    }
    if (g) return g;
  }
}
async function Mr(e, t, i) {
  const s = Pr(e, t);
  if (!s) return;
  const { history: r, historyId: n, archive: o } = s, a = async (f) => {
    if (i?.aborted) throw new Error("Cancelled");
    return Ce(e, f);
  }, d = await a(r);
  if (o.platform === "frigate") {
    const f = Cr(e, n, d);
    if (!f.scoped) return;
    const k = f.items.find((_) => _.id.includes("/event-search/clips/"));
    if (!k) return;
    const T = e.states[n].attributes, x = r + "/" + T.client_id + "/event/clips/" + T.camera_name + "/", L = (await a(k.id)).filter((_) => _.video && !_.ongoing && _.id.startsWith(x)), y = (_) => _.started ?? (Number(_.id.slice(x.length).split("-")[0]) || 0);
    return L.sort((_, U) => y(U) - y(_))[0];
  }
  const l = _r(e, t, d);
  if (!l) return;
  if (o.platform === "reolink")
    return ka(a, l, e.entities?.[n]?.translation_key);
  const h = await a(l.id), u = ["all", "motion"].map((f) => h.find((k) => k.folder && k.id === l.id + ":" + f)).find(Boolean);
  if (!u) return;
  const m = await a(u.id), g = [30, 7, 1].map((f) => m.find((k) => k.folder && k.id === u.id + ":recent:" + f)).find(Boolean);
  if (!g) return;
  const w = l.id.split(":browse:")[0] + ":event:";
  return (await a(g.id)).find((f) => f.video && f.id.startsWith(w));
}
const Es = /* @__PURE__ */ new WeakMap(), xa = 6e4;
function Aa(e, t, i) {
  const s = e.connection ?? e.entities ?? e, r = Es.get(s) ?? /* @__PURE__ */ new Map();
  Es.set(s, r);
  const n = Date.now(), o = r.get(i);
  if (o && o.until > n) return o;
  for (const [h, u] of r) u.until <= n && r.delete(h);
  const a = new AbortController(), d = Promise.race([
    Mr(e, t, a.signal),
    new Promise((h) => {
      const u = window.setTimeout(() => {
        a.abort(), h(void 0);
      }, 15e3);
      a.signal.addEventListener("abort", () => window.clearTimeout(u), { once: !0 });
    })
  ]).catch(() => {
  }).finally(() => a.abort()), l = { until: n + xa, result: d };
  return r.set(i, l), l;
}
class Wi {
  constructor(t, i) {
    this.host = t, this.refreshView = i, this.token = 0, t.addController(this);
  }
  hostConnected() {
    document.addEventListener("visibilitychange", this.refreshView);
  }
  hostDisconnected() {
    document.removeEventListener("visibilitychange", this.refreshView), this.clear();
  }
  clear() {
    this.token++, window.clearTimeout(this.timer), this.key = this.item = this.scope = void 0;
  }
  watch(t, i) {
    const s = t && i && !document.hidden && t.connection?.connected !== !1 && Pr(t, i);
    if (!s || !t || !i) {
      this.scope && (this.clear(), this.host.requestUpdate());
      return;
    }
    const r = t.states[s.historyId].attributes, n = JSON.stringify([
      s.history,
      s.historyId,
      r.client_id,
      r.camera_name,
      t.entities?.[s.historyId]?.device_id,
      s.archive.related,
      s.archive.oneLens,
      t.entities?.[s.historyId]?.translation_key
    ]), o = t.connection ?? t.entities ?? t;
    if (n === this.key && this.scope === o) return;
    window.clearTimeout(this.timer), this.item && (this.key || this.scope !== o) && (this.item = void 0, this.host.requestUpdate()), this.key = n, this.scope = o;
    const a = ++this.token, d = Aa(t, i, n);
    d.result.then((l) => {
      a === this.token && (this.item?.id !== l?.id && (this.item = l, this.host.requestUpdate()), this.timer = window.setTimeout(() => {
        this.key = void 0, this.refreshView();
      }, Math.max(100, d.until - Date.now())));
    });
  }
}
const Fe = Zt(class extends Qt {
  constructor(e) {
    if (super(e), e.type !== Ni.ATTRIBUTE || e.name !== "class" || e.strings?.length > 2) throw Error("`classMap()` can only be used in the `class` attribute and must be the only part in the attribute.");
  }
  render(e) {
    return " " + Object.keys(e).filter((t) => e[t]).join(" ") + " ";
  }
  update(e, [t]) {
    if (this.st === void 0) {
      this.st = /* @__PURE__ */ new Set(), e.strings !== void 0 && (this.nt = new Set(e.strings.join(" ").split(/\s/).filter((s) => s !== "")));
      for (const s in t) t[s] && !this.nt?.has(s) && this.st.add(s);
      return this.render(t);
    }
    const i = e.element.classList;
    for (const s of this.st) s in t || (i.remove(s), this.st.delete(s));
    for (const s in t) {
      const r = !!t[s];
      r === this.st.has(s) || this.nt?.has(s) || (r ? (i.add(s), this.st.add(s)) : (i.remove(s), this.st.delete(s)));
    }
    return ge;
  }
});
function Ir(e, t, i) {
  return !!e.door_entity && e.door_control_location !== (t ? "viewer_only" : "dashboard_only") && (i || e.door_control_visibility === "all_views");
}
function Dr(e) {
  return e.door_action === "open" ? dr : hr;
}
function qr(e, t, i) {
  if (!i.talk && !i.door) return p;
  const s = (n, o) => {
    if (!o) return p;
    const a = typeof o == "boolean" ? void 0 : o, d = t.door_action === "open", l = Zs(e, a?.label ?? (n ? "talkback.hold_to_talk" : t.door_hold_to_activate ? d ? "door.hold_to_open" : "door.hold_to_unlock" : d ? "door.open" : "door.unlock")), h = a?.contact === "unknown" ? c(e, "door.contact_unknown") : void 0, u = h ? l.full + ". " + h : l.full, m = Fe({
      "visitor-action": !0,
      "camera-control": !0,
      "talk-action": n,
      "door-action": !n,
      active: !!a?.active,
      holding: !!a?.holding,
      working: !!a?.working,
      success: !!a?.success,
      error: !!a?.error,
      "contact-open": a?.contact === "open",
      "contact-unknown": !!h
    }), g = a?.path ?? (n ? a?.active ? Vi : ur : Dr(t)), w = v`<svg viewBox="0 0 24 24" aria-hidden="true"><path d=${g}></path></svg>
      ${t.show_action_button_labels ? n ? v`<span>${c(e, "talkback.talk_short")}</span>` : v`<span class="door-action-copy"><span>${l.visible}</span>${h ? v`<span class="door-contact-state">${h}</span>` : p}</span>` : p}`;
    if (!a) return v`<span class=${m} title=${u}>${w}</span>`;
    const f = a.handlers;
    return v`<button type="button" class=${m} title=${u} aria-label=${u}
      aria-pressed=${n ? String(!!a.active) : p} aria-busy=${n ? p : String(!!a.working)}
      aria-describedby=${a.feedback ? "ring-view-door-feedback" : p} ?disabled=${a.disabled}
      @contextmenu=${(k) => k.preventDefault()} @click=${f.click}
      @pointerdown=${f.down} @pointerup=${f.end} @pointercancel=${f.end} @lostpointercapture=${f.end}
      @keydown=${f.keyDown} @keyup=${f.keyUp} @blur=${f.blur}>${w}</button>`;
  }, r = i.preview ? void 0 : i.hover;
  return v`<div class="visitor-controls" aria-hidden=${i.preview ? "true" : p}
    ?data-native=${!i.preview && i.native} ?data-idle=${!i.preview && i.idle}
    ?data-resume=${!i.preview && i.resume} @pointerenter=${r} @pointerleave=${r}>
    <div class=${Fe({
    "visitor-action-dock": !0,
    "door-only": !i.talk,
    "talk-only": !i.door,
    "icon-only": !t.show_action_button_labels
  })}
      role=${i.preview ? p : "group"}
      aria-label=${i.preview ? p : c(e, "door.actions")}>
      ${s(!0, i.talk)}${s(!1, i.door)}
    </div></div>`;
}
const Sa = [
  "timestamp",
  "capture_timestamp",
  "captured_at",
  "recorded_at",
  "last_recording_at",
  "recording_timestamp"
];
function Ta(e) {
  const t = F(e);
  return t !== void 0 && t > 0 ? t : void 0;
}
function jt(e) {
  if (e)
    for (const t of Sa) {
      const i = Ta(e.attributes[t]);
      if (i !== void 0) return i;
    }
}
function Ca(e) {
  return re(e) ?? et(e);
}
function _a(e, t, i) {
  if (t.preview_source !== "newest" || !t.snapshot_entity || !t.recording_entity.startsWith("camera.")) return;
  const s = e.states[t.recording_entity], r = re(s);
  if (!r?.startsWith("last_video_id:") || R(s) || !Y(s))
    return;
  const n = Mi(e, t.recording_entity), o = n ? Xs(e.states[n]) : void 0;
  if (!(o === void 0 || o <= 0 || o > Date.now() + 5e3))
    return i && (i.marker === r || i.timestamp === o) ? i : { marker: r, timestamp: o };
}
function se(e, t) {
  return tr(e, t);
}
function Ra(e, t, i, s) {
  const r = t.recording_entity, n = t.snapshot_entity;
  if (!n) return se(e, t);
  const o = e.states[r], a = e.states[n], d = !R(o), l = !R(a);
  if (d && !l)
    return se(e, t);
  if (l && !d) return n;
  if (d && l) {
    const h = jt(o) ?? (s?.marker === re(o) ? s?.timestamp : void 0), u = jt(a);
    if (h !== void 0 && u !== void 0)
      return h !== u ? u > h ? n : se(e, t) : t.preview_fallback === "snapshot" ? n : se(e, t);
    if (i !== void 0)
      return i === "snapshot" ? n : se(e, t);
  }
  return t.preview_fallback === "snapshot" ? n : se(e, t);
}
function Ea(e, t, i, s, r) {
  switch (t.preview_source) {
    case "event": {
      const n = O(e, t).image;
      return n && !R(e.states[n]) && e.states[n]?.attributes.entity_picture ? n : t.live_entity || t.snapshot_entity || se(e, t);
    }
    case "live":
      return t.live_entity;
    case "snapshot":
      return t.snapshot_entity ?? se(e, t);
    case "newest":
      return Ra(e, t, s, r);
    case "default":
      return i === "live" ? t.live_entity : se(e, t);
    default:
      return se(e, t);
  }
}
const La = "/media/ring-view";
function yt(e) {
  const t = e.trim().replace(/\/{2,}/g, "/");
  return t.length > 1 ? t.replace(/\/+$/, "") : t;
}
function Vr(e) {
  if (typeof e != "string" || e.trim() === "") return "required";
  const t = yt(e);
  if (!t.startsWith("/")) return "absolute";
  if (t === "/") return "root";
  if (/[\u0000-\u001f\u007f]/.test(t) || t.includes("{{") || t.includes("}}") || t.split("/").some((i) => i === "." || i === ".."))
    return "unsafe";
}
function Pa(e) {
  const t = yt(e);
  if (t === "/config/www" || t.startsWith("/config/www/"))
    return "public";
  if (!(t === "/media" || t.startsWith("/media/")))
    return "custom";
}
function Ma(e, t) {
  if (!t.snapshotDisabled)
    return t.snapshot_entity && !R(e.states[t.snapshot_entity]) ? t.snapshot_entity : R(e.states[t.live_entity]) ? void 0 : t.live_entity;
}
function oi(e, t) {
  return jt(e.states[t]);
}
function Ia(e, t) {
  if (yi(e, t))
    return Qs(e, t, (i, s, r) => i.startsWith("button.") && r.platform === "mqtt" && s.state !== "unavailable" && (r.unique_id ? r.unique_id.endsWith("_take_snapshot") : r.original_name ? r.original_name === "Take Snapshot" : i.endsWith("_take_snapshot")));
}
function yi(e, t) {
  const i = e.entities?.[t];
  return i?.platform !== "mqtt" || !i.device_id ? !1 : e.devices?.[i.device_id]?.manufacturer?.trim().toLowerCase() === "ring" || /^[a-f\d]{12}_snapshot$/i.test(i.unique_id ?? "") || !!Qs(e, t, (s, r, n) => s.startsWith("select.") && n.platform === "mqtt" && ("recordingUrl" in r.attributes || !!n.unique_id?.endsWith("_event_select")));
}
function Da(e, t) {
  const i = t.live_entity || t.recording_entity;
  return (t.name || ie(e.states[i], i.split(".", 2)[1] || "ring-camera")).normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/-{2,}/g, "-").replace(/^-+|-+$/g, "") || "ring-camera";
}
function Ee(e, t) {
  return e.find((i) => i.type === t)?.value ?? "00";
}
function qa(e, t) {
  const i = Number.isFinite(e.getTime()) ? e : /* @__PURE__ */ new Date(0), s = {
    timeZone: t,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23"
  };
  let r;
  try {
    r = new Intl.DateTimeFormat("en-CA", s).formatToParts(i);
  } catch {
    delete s.timeZone, r = new Intl.DateTimeFormat("en-CA", s).formatToParts(i);
  }
  const n = String(i.getMilliseconds()).padStart(3, "0");
  return [
    `${Ee(r, "year")}-${Ee(r, "month")}-${Ee(r, "day")}`,
    `${Ee(r, "hour")}-${Ee(r, "minute")}-${Ee(r, "second")}-${n}`
  ].join("_");
}
function xt(e, t, i = /* @__PURE__ */ new Date()) {
  const s = yt(t.snapshot_directory), r = qa(i, e.config?.time_zone);
  return `${s}/${Da(e, t)}_${r}.jpg`;
}
function Ls(e) {
  const t = yt(e);
  if (!(Vr(t) || !/^\/media(?:\/|$)/.test(t) || /[?#%\\]|\/\//.test(t)))
    return "media-source://media_source/local" + t.slice(6);
}
async function Va(e, t, i, s, r) {
  if (!e.fetchWithAuth || e.user?.is_admin !== !0) throw new Error("Permission denied");
  const n = new FormData();
  n.append("media_content_id", t), n.append("file", i, s);
  const o = await e.fetchWithAuth("/api/media_source/local_source/upload", {
    method: "POST",
    body: n,
    signal: r
  });
  if ([401, 403].includes(o.status)) throw new Error("Permission denied");
  if (!o.ok || !(await o.json())?.media_content_id) throw new Error("Cannot write image to file");
}
const Zi = "custom:ring-view", wi = "ring-view", Ha = "Ring View", P = {
  opening_view: "last_recording",
  recording_selection: "newest",
  fullscreen_autoplay_recording: !0,
  recording_muted: !1,
  live_muted: !1,
  two_way_audio: !1,
  talkback_provider: "auto",
  door_action: "unlock",
  door_control_visibility: "live_only",
  door_control_location: "dashboard_and_viewer",
  door_hold_to_activate: !0,
  dashboard_control_layout: "overlay",
  dashboard_recording_muted: !0,
  dashboard_live_muted: !0,
  show_name: !1,
  show_action_button_labels: !0,
  show_pip_button: !0,
  preview_source: "last_recording",
  preview_fallback: "last_recording",
  show_snapshot_button: !1,
  snapshot_directory: La,
  aspect_ratio: "auto",
  fit_mode: "contain"
}, Ps = /* @__PURE__ */ new Set(["last_recording", "live"]), Ua = /* @__PURE__ */ new Set(["newest", "selected"]), za = /* @__PURE__ */ new Set([
  "last_recording",
  "live",
  "default",
  "snapshot",
  "newest",
  "event"
]), Oa = /* @__PURE__ */ new Set(["last_recording", "snapshot"]), ja = /* @__PURE__ */ new Set(["auto", "16:9", "4:3", "1:1"]), Ba = /* @__PURE__ */ new Set(["cover", "contain"]), Fa = /* @__PURE__ */ new Set(["unlock", "open"]), Na = /* @__PURE__ */ new Set(["live_only", "all_views"]), Ka = /* @__PURE__ */ new Set([
  "viewer_only",
  "dashboard_only",
  "dashboard_and_viewer"
]), Wa = /* @__PURE__ */ new Set(["open_viewer", "interactive"]), Za = /* @__PURE__ */ new Set(["on_demand", "last_recording", "live"]), Qa = ["event.", "binary_sensor."];
function At(e, t, i) {
  if (typeof e != "string" || !/^camera\.[a-z0-9_]+$/.test(e))
    throw new Error(
      c(i, "config.entity_required", {
        label: c(i, t)
      })
    );
}
function Ga(e, t) {
  if (typeof e != "string" || !/^(camera|select)\.[a-z0-9_]+$/.test(e))
    throw new Error(c(t, "config.recording_source_required"));
}
function Xa(e, t = !1, i) {
  if (!e || typeof e != "object")
    throw new Error(c(i, "config.invalid"));
  if ((!t || e.recording_entity !== "") && Ga(e.recording_entity, i), e.history_camera !== void 0 && At(e.history_camera, "config.live_entity", i), e.history_source !== void 0 && e.history_source !== !1 && (typeof e.history_source != "string" || !/^media-source:\/\/[a-z0-9_]+(?:\/[^\r\n]*)?$/.test(e.history_source)))
    throw new Error(c(i, "history.invalid"));
  if (e.event_image_entity !== void 0 && e.event_image_entity !== !1 && !/^image\.[a-z0-9_]+$/.test(e.event_image_entity)) throw new Error(c(i, "history.invalid"));
  if (e.dashboard_stream !== void 0 && e.dashboard_stream !== "fluent" && At(e.dashboard_stream, "config.live_entity", i), (!t || e.live_entity !== "") && At(e.live_entity, "config.live_entity", i), e.name !== void 0 && typeof e.name != "string") throw new Error(c(i, "config.invalid"));
  for (const s of [
    "two_way_audio",
    "show_name",
    "show_snapshot_button",
    "show_pip_button",
    "show_action_button_labels",
    "door_hold_to_activate",
    "live_muted",
    "recording_muted",
    "dashboard_live_muted",
    "dashboard_recording_muted",
    "remember_last_mode",
    "autoplay_recording"
  ])
    if (e[s] !== void 0 && typeof e[s] != "boolean")
      throw new Error(`${s} — ${c(i, "config.boolean")}`);
  if (e.snapshot_entity !== void 0 && e.snapshot_entity !== "" && At(e.snapshot_entity, "config.snapshot_entity", i), e.last_activity_entity !== void 0 && e.last_activity_entity !== "" && (typeof e.last_activity_entity != "string" || !/^[a-z0-9_]+\.[a-z0-9_]+$/i.test(e.last_activity_entity)))
    throw new Error(c(i, "config.last_activity_entity"));
  if (e.talkback_provider !== void 0 && !["auto", "home_assistant", "ring_view"].includes(e.talkback_provider))
    throw new Error(c(i, "config.talkback_provider"));
  if (e.opening_view !== void 0 && e.opening_view !== "last_used" && e.opening_view !== "last_used_or_live" && !Ps.has(e.opening_view))
    throw new Error(c(i, "config.opening_view"));
  for (const s of ["dashboard_autoplay", "fullscreen_autoplay_recording"])
    if (e[s] !== void 0 && typeof e[s] != "boolean")
      throw new Error(c(i, `config.${s}`));
  if (e.default_mode !== void 0 && !Ps.has(e.default_mode))
    throw new Error(c(i, "config.default_mode"));
  if (e.recording_selection !== void 0 && !Ua.has(e.recording_selection))
    throw new Error(c(i, "config.recording_selection"));
  if (e.preview_source !== void 0 && !za.has(e.preview_source))
    throw new Error(c(i, "config.preview_source"));
  if (e.preview_fallback !== void 0 && !Oa.has(e.preview_fallback))
    throw new Error(c(i, "config.preview_fallback"));
  if (e.snapshot_directory !== void 0) {
    const s = Vr(e.snapshot_directory);
    if (s)
      throw new Error(
        c(i, `config.snapshot_directory_${s}`)
      );
  }
  if (e.aspect_ratio !== void 0 && !ja.has(e.aspect_ratio))
    throw new Error(c(i, "config.aspect_ratio"));
  if (e.fit_mode !== void 0 && !Ba.has(e.fit_mode))
    throw new Error(c(i, "config.fit_mode"));
  if (e.doorbell_entity !== void 0 && e.doorbell_entity !== "" && (typeof e.doorbell_entity != "string" || !/^[a-z_]+\.[a-z0-9_]+$/.test(e.doorbell_entity) || !Qa.some((s) => e.doorbell_entity.startsWith(s))))
    throw new Error(c(i, "config.doorbell_entity"));
  if (e.door_entity !== void 0 && e.door_entity !== "" && (typeof e.door_entity != "string" || !/^lock\.[a-z0-9_]+$/.test(e.door_entity)))
    throw new Error(c(i, "config.door_entity"));
  if (e.door_contact_entity !== void 0 && e.door_contact_entity !== "" && (typeof e.door_contact_entity != "string" || !/^binary_sensor\.[a-z0-9_]+$/.test(e.door_contact_entity)))
    throw new Error(c(i, "config.door_contact_entity"));
  if (e.door_action !== void 0 && !Fa.has(e.door_action))
    throw new Error(c(i, "config.door_action"));
  if (e.door_control_visibility !== void 0 && !Na.has(e.door_control_visibility))
    throw new Error(c(i, "config.door_control_visibility"));
  if (e.door_control_location !== void 0 && !Ka.has(e.door_control_location))
    throw new Error(c(i, "config.door_control_location"));
  if (e.dashboard_behavior !== void 0 && !Wa.has(e.dashboard_behavior))
    throw new Error(c(i, "config.dashboard_behavior"));
  if (e.dashboard_start !== void 0 && !Za.has(e.dashboard_start))
    throw new Error(c(i, "config.dashboard_start"));
  if (e.dashboard_controls !== void 0 && typeof e.dashboard_controls != "boolean")
    throw new Error(c(i, "config.dashboard_controls"));
  if (e.dashboard_control_layout !== void 0 && !["overlay", "toolbar", "bottom"].includes(e.dashboard_control_layout))
    throw new Error(c(i, "config.dashboard_control_layout"));
  if (e.dashboard_tap_action !== void 0 && !["fullscreen", "play"].includes(e.dashboard_tap_action))
    throw new Error(c(i, "config.dashboard_tap_action"));
}
function xe(e) {
  return e.dashboard_controls || e.dashboard_tap_action === "play" || e.dashboard_autoplay;
}
const Hr = [
  "default_mode",
  "remember_last_mode",
  "autoplay_recording",
  "dashboard_behavior",
  "dashboard_start"
], Ya = /* @__PURE__ */ new Set([
  ...Hr,
  "preview",
  "appearance",
  "viewer",
  "performance",
  "show_mode_icon"
]);
function mt(e, t = !1, i) {
  Xa(e, t, i);
  const s = e.dashboard_behavior === "interactive", r = e.dashboard_controls !== void 0 || e.dashboard_tap_action !== void 0, n = s ? e.dashboard_start : void 0, o = n === "on_demand" ? void 0 : n, a = e.dashboard_autoplay ?? o !== void 0, d = e.remember_last_mode ? e.default_mode === "live" ? "last_used_or_live" : "last_used" : e.default_mode ?? P.opening_view, l = e.opening_view ?? (a && o ? o : d), h = e.dashboard_behavior === void 0 && (r || e.opening_view !== void 0 || e.dashboard_autoplay !== void 0), u = e.door_entity && !h && Hr.some((m) => e[m] !== void 0);
  return {
    type: e.type ?? Zi,
    recording_entity: e.recording_entity,
    recording_selection: e.recording_selection ?? P.recording_selection,
    live_entity: e.live_entity,
    dashboard_stream: e.dashboard_stream,
    history_camera: e.history_camera,
    history_source: e.history_source,
    event_image_entity: e.event_image_entity,
    snapshot_entity: e.snapshot_entity || void 0,
    last_activity_entity: e.last_activity_entity || void 0,
    name: e.name,
    opening_view: l,
    dashboard_autoplay: a,
    fullscreen_autoplay_recording: e.fullscreen_autoplay_recording ?? e.autoplay_recording ?? P.fullscreen_autoplay_recording,
    recording_muted: e.recording_muted ?? P.recording_muted,
    live_muted: e.live_muted ?? P.live_muted,
    two_way_audio: e.two_way_audio ?? P.two_way_audio,
    talkback_provider: e.talkback_provider ?? P.talkback_provider,
    doorbell_entity: e.doorbell_entity || void 0,
    door_entity: e.door_entity || void 0,
    door_contact_entity: e.door_contact_entity || void 0,
    door_action: e.door_action ?? P.door_action,
    door_control_visibility: e.door_control_visibility ?? P.door_control_visibility,
    door_control_location: e.door_control_location ?? (u ? "viewer_only" : P.door_control_location),
    door_hold_to_activate: e.door_hold_to_activate ?? P.door_hold_to_activate,
    dashboard_controls: e.dashboard_controls ?? s,
    dashboard_control_layout: e.dashboard_control_layout ?? P.dashboard_control_layout,
    dashboard_tap_action: e.dashboard_tap_action ?? (s ? "play" : "fullscreen"),
    dashboard_recording_muted: e.dashboard_recording_muted ?? P.dashboard_recording_muted,
    dashboard_live_muted: e.dashboard_live_muted ?? P.dashboard_live_muted,
    show_name: e.show_name ?? P.show_name,
    show_action_button_labels: e.show_action_button_labels ?? P.show_action_button_labels,
    show_pip_button: e.show_pip_button ?? P.show_pip_button,
    preview_source: s && !r ? "default" : e.preview_source ?? P.preview_source,
    preview_fallback: e.preview_fallback ?? P.preview_fallback,
    show_snapshot_button: e.show_snapshot_button ?? P.show_snapshot_button,
    snapshot_directory: yt(
      e.snapshot_directory ?? P.snapshot_directory
    ),
    aspect_ratio: e.aspect_ratio ?? P.aspect_ratio,
    fit_mode: e.fit_mode ?? P.fit_mode,
    grid_options: e.grid_options
  };
}
function Ms(e, t) {
  return Object.fromEntries(Object.entries(e).filter(([i]) => !Ya.has(i) && !Object.hasOwn(t, i)));
}
function Is(e) {
  const { recording_entity: t, live_entity: i } = e, s = mt({ recording_entity: t, live_entity: i }, !0);
  return Object.fromEntries(Object.entries(e).filter(([r, n]) => r === "type" || r === "recording_entity" || r === "live_entity" ? !0 : n === void 0 || n === s[r] ? !1 : r === "recording_selection" ? t.startsWith("select.") : r.startsWith("door_") ? !!e.door_entity : !0));
}
function ki(e) {
  switch (e) {
    case "16:9":
      return 16 / 9;
    case "4:3":
      return 4 / 3;
    case "1:1":
      return 1;
    default:
      return;
  }
}
function Ur(e, t) {
  const i = t !== void 0 && Number.isFinite(t) && t > 0 ? t : void 0;
  return e === "auto" ? i?.toString() ?? "16 / 9" : e.replace(":", " / ");
}
function Ie(e, t, i) {
  if (!t || !i) return !1;
  if (t === i) return !0;
  const s = (o) => e.entities?.[o]?.device_id;
  if (s(t) && s(t) === s(i)) return !0;
  const r = (o) => {
    const a = e.devices?.[s(o) ?? ""], d = [...a?.connections ?? [], ...a?.identifiers ?? []].filter(([h]) => ["mac", "ring", "mqtt"].includes(h)).map(([, h]) => h), l = e.entities?.[o]?.unique_id?.match(/^([a-f\d]{12})_/i);
    return l && d.push(l[1]), d.map((h) => h.replace(/[:-]/g, "").toLowerCase()).filter((h) => /^[a-f\d]{12}$/.test(h));
  }, n = r(t);
  return n.length > 0 && r(i).some((o) => n.includes(o));
}
const B = [
  "live_entity",
  "recording_entity",
  "snapshot_entity",
  "last_activity_entity",
  "doorbell_entity"
], Ne = (e) => !!(e.live_entity && e.recording_entity), Q = (e) => !e.live_entity && !e.recording_entity, z = (e) => e.entity || e.recording_entity || e.live_entity || e.snapshot_entity || "";
function zr(e, t) {
  const i = e.entities?.[t];
  return !i?.disabled_by && !(i?.device_id && e.devices?.[i.device_id]?.disabled_by);
}
function gt(e, t) {
  return !e.states[t] || !zr(e, t) ? !1 : t.startsWith("camera.") ? !0 : J(e, t);
}
function Or(e, t) {
  return Object.keys(e.entities ?? {}).filter((i) => /^(camera|select|event|binary_sensor)\./.test(i) && zr(e, i) && Ie(e, t, i));
}
const Ds = /* @__PURE__ */ new WeakMap();
function xi(e, t, i) {
  const s = t.entities;
  if (e.entities !== s || e.devices !== t.devices) return !0;
  const r = (o) => e.states[o] !== t.states[o];
  if (r(i.entity)) return !0;
  if (!s) return !1;
  let n = Ds.get(s);
  (!n || n.devices !== t.devices) && (n = { devices: t.devices, ids: /* @__PURE__ */ new Map() }, Ds.set(s, n));
  for (const o of [i.entity, i.recording_entity]) {
    if (o && me.has(s[o]?.platform ?? "")) {
      if (lt(t, o).related.some(r)) return !0;
      continue;
    }
    if (!o || !["ring", "mqtt", "generic"].includes(s[o]?.platform ?? "")) continue;
    let a = n.ids.get(o);
    if (a || (a = Or(t, o), n.ids.set(o, a)), a.some(r)) return !0;
  }
  return !1;
}
function Bt(e, t, i) {
  if (!e) return t.startsWith("select.") ? { recording_entity: t } : { snapshot_entity: t };
  const s = e.entities?.[t], r = e.states[t]?.attributes, n = (y) => e.entities?.[y]?.platform, o = i?.entity === t, a = (y) => oe(e.states[y]) || e.entities?.[y]?.translation_key === "live_view" || o && i.live_entity === y && R(e.states[y]), d = s?.platform === "ring", l = J(e, t), h = {};
  if (t.startsWith("select.") ? h.recording_entity = t : a(t) ? h.live_entity = t : d || Y(e.states[t]) || r?.last_video_id != null || o && i.recording_entity === t && R(e.states[t]) ? h.recording_entity = t : h.snapshot_entity = t, me.has(s?.platform ?? "")) {
    const y = lt(e, t);
    return h.live_entity && y.snapshot && (h.snapshot_entity = y.snapshot), y.doorbell && (h.doorbell_entity = y.doorbell), h;
  }
  if (!d && !l && !["mqtt", "generic"].includes(s?.platform ?? "")) return h;
  const u = Or(e, t).filter((y) => e.states[y] || o && (y === i.live_entity || y === i.recording_entity) && y.startsWith("camera.")), m = (y) => {
    const _ = u.filter(y);
    return _.length === 1 ? _[0] : void 0;
  }, g = u.filter((y) => y.startsWith("camera.")), w = m((y) => y.startsWith("select.") && gt(e, y)), f = s?.device_id && e.devices?.[s.device_id]?.manufacturer?.toLowerCase() === "ring";
  if (!d && !l && !w && !f && !g.some((y) => n(y) === "ring")) return h;
  const k = (y, _) => m((U) => U.startsWith("camera.") && n(U) === y && a(U) === _), T = (y) => n(y) === "ring" && R(e.states[y]) && !a(y) && !e.entities?.[y]?.translation_key && !Y(e.states[y]) && e.states[y]?.attributes.last_video_id == null && !(o && i.recording_entity === y);
  if (T(t)) return { snapshot_entity: t };
  const x = g.filter((y) => n(y) === "ring" && !a(y) && !T(y));
  if (["ring", "generic"].some((y) => g.filter((_) => n(_) === y && a(_)).length > 1) || x.length > 1) return h;
  h.live_entity ??= k("ring", !0) ?? k("generic", !0), h.recording_entity ??= x[0] ?? w, h.snapshot_entity ??= k("mqtt", !1);
  const L = m((y) => y.startsWith("binary_sensor.") && n(y) === "mqtt" && ("lastDingTime" in e.states[y].attributes || "lastDing" in e.states[y].attributes || e.entities?.[y]?.unique_id?.endsWith("_ding") === !0));
  return h.doorbell_entity = m((y) => {
    if (!y.startsWith("event.") || n(y) !== "ring") return !1;
    const _ = e.states[y].attributes;
    return e.entities?.[y]?.translation_key === "ding" || _.device_class === "doorbell" || Array.isArray(_.event_types) && _.event_types.includes("ring");
  }) ?? L, h.recording_entity?.startsWith("select.") && (h.last_activity_entity = m((y) => y.startsWith("binary_sensor.") && n(y) === "mqtt" && ("lastMotionTime" in e.states[y].attributes || "lastMotion" in e.states[y].attributes)) ?? L), h;
}
function qs(e, t) {
  return t.startsWith("select.") && !!e?.entities?.[t] && !R(e.states[t]) && !J(e, t);
}
function ce(e, t, i) {
  if (!e || typeof e != "object" || !("entity" in e)) return mt(e, !1, t);
  const { entity: s, ...r } = e;
  if (typeof s != "string" || !/^(camera|select)\.[a-z0-9_]+$/.test(s) || qs(t, s))
    throw new Error(c(t, "editor.choose_camera"));
  const n = Bt(t, s, i), o = e.recording_entity;
  if (typeof o == "string" && qs(t, o))
    throw new Error(c(t, "editor.invalid_recording"));
  o !== void 0 && o !== n.recording_entity && e.last_activity_entity === void 0 && (n.last_activity_entity = typeof o == "string" && o.startsWith("select.") && t && J(t, o) ? Bt(t, o).last_activity_entity : void 0);
  for (const l of B) {
    const h = e[l];
    if (h === !1) delete n[l];
    else if (h !== void 0) {
      if (typeof h != "string" || !h) throw new Error(c(t, "config.invalid"));
      n[l] = h;
    }
  }
  if (!n.live_entity && !n.recording_entity && !n.snapshot_entity) {
    if (e.snapshot_entity === !1 && e.recording_entity === !1 && e.live_entity === !1)
      throw new Error(c(t, "config.no_sources"));
    s.startsWith("camera.") && e.snapshot_entity !== !1 && (n.snapshot_entity = s);
  }
  const a = {
    ...r,
    live_entity: n.live_entity ?? "",
    recording_entity: n.recording_entity ?? "",
    snapshot_entity: n.snapshot_entity,
    doorbell_entity: n.doorbell_entity,
    last_activity_entity: n.last_activity_entity
  };
  a.recording_entity.startsWith("select.") && !a.last_activity_entity && (a.recording_selection = "selected");
  const d = mt(a, !0, t);
  return d.entity = s, e.recording_entity === !1 && (d.recordingDisabled = !0), d.snapshotDisabled = e.snapshot_entity === !1, d.activityDisabled = e.last_activity_entity === !1, Ne(d) || (d.opening_view = d.recording_entity ? "last_recording" : "live"), !d.live_entity && d.preview_source === "live" && (d.preview_source = "last_recording"), !d.recording_entity && ["last_recording", "newest"].includes(d.preview_source) && (d.preview_source = d.snapshot_entity ? "snapshot" : "live"), !d.snapshot_entity && ["snapshot", "newest"].includes(d.preview_source) && (d.preview_source = "default"), Q(d) && (d.dashboard_autoplay = !1, d.dashboard_controls = !1, d.dashboard_tap_action = "fullscreen", d.show_pip_button = !1, d.preview_source = "snapshot"), d;
}
function Ja(e) {
  if (!("entity" in e)) {
    const r = mt(e);
    return { ...Ms(e, r), ...Is(r) };
  }
  const t = { ...e, recording_entity: "", live_entity: "" };
  delete t.snapshot_entity, delete t.doorbell_entity, delete t.last_activity_entity;
  const i = mt(t, !0), s = { ...Ms(t, i), ...Is(i), entity: e.entity };
  for (const r of B)
    e[r] === void 0 ? delete s[r] : s[r] = e[r];
  return e.recording_selection === "selected" && (s.recording_selection = "selected"), s;
}
function $a(e) {
  return e === "live" ? v`<span class="mode-icon mode-icon-live" aria-hidden="true"></span>` : v`
    <svg class="mode-icon mode-icon-recording" viewBox="0 0 24 24" aria-hidden="true">
      <path d=${lr}></path>
    </svg>
  `;
}
function jr(e, t) {
  return c(
    t,
    e === "live" ? "common.live" : "common.last_recording"
  );
}
const Br = X`
  .picture-return, .picture-badge {
    position: absolute;
    display: flex;
    align-items: center;
    justify-content: center;
    color: #fff;
    background: rgba(0, 0, 0, 0.48);
  }

  .picture-return {
    inset: 0;
    width: 100%;
    border: 0;
    gap: 8px;
    padding: 12px;
    font: inherit;
    cursor: pointer;
  }

  .picture-return:focus-visible {
    outline: 3px solid var(--ring-view-focus-color);
    outline-offset: -4px;
  }

  .picture-badge {
    inset: var(--ha-space-2, 8px) var(--ha-space-2, 8px) auto auto;
    box-sizing: border-box;
    border-radius: var(--ha-border-radius-circle, 50%);
    background-color: rgba(0, 0, 0, 0.45);
    width: 42px;
    height: 42px;
    pointer-events: none;
  }

  .picture-return svg, .picture-badge svg {
    width: 22px;
    height: 22px;
    flex-shrink: 0;
    fill: currentColor;
  }
`, Fr = X`
  .header-copy {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    row-gap: 4px;
    min-width: 0;
  }

  .camera-identity {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    justify-self: start;
    box-sizing: border-box;
    min-width: 0;
    max-width: 100%;
    text-align: start;
    pointer-events: none;
  }

  .camera-identity :is(.name, h2) {
    font-size: var(--ha-font-size-l, 16px);
    line-height: 20px;
    font-weight: 500;
  }

  .media-badge, .status-note, .ring-alert,
  :host([inline]) :where(.blocking-state:not(.playback-error)) .state-title,
  .playback-error .state-title {
    display: inline-flex;
    align-items: center;
    justify-self: start;
    gap: var(--ha-space-1, 4px);
    box-sizing: border-box;
    min-width: 0;
    max-width: 100%;
    min-height: 28px;
    padding-inline: var(--ha-space-2, 8px);
    border: 1px solid rgba(255, 255, 255, 0.15);
    border-radius: var(--ha-border-radius-pill, 9999px);
    background-color: rgba(0, 0, 0, 0.45);
    color: var(--ha-color-white, #fff);
    font-size: var(--ha-font-size-s, 12px);
    font-weight: var(--ha-font-weight-medium, 500);
    line-height: 1;
    pointer-events: none;
  }

  .media-badge { height: 28px; white-space: nowrap; }

  /* One line stays at native height. Longer feedback can wrap. */
  .status-note, .ring-alert {
    padding-block: 4px;
    line-height: max(16px, 1.3em);
    overflow-wrap: anywhere;
    border-radius: 14px;
  }

  @media (hover: hover) {
    ring-view-activity-time { pointer-events: auto; }
  }

  @media (forced-colors: active) {
    .media-badge { border: 1px solid CanvasText; }
  }
`, Nr = X`
  /* HA frontend 20261125.5: ha-camera-player .control, ha-icon-button
     and plain neutral ha-button. Keep a single real button for pointer
     capture, accessible labels and holds. Only the painted face is inset.
     The shipped HA controls compute to backdrop-filter: none. Keep the
     camera image sharp behind the fill and its inner hover layer. */
  .camera-control {
    --camera-inset: 3px;
    --camera-radius: var(--ha-border-radius-pill, 999px);
    --camera-highlight: transparent;
  }
  .icon-button.camera-control { --camera-inset: max(0px, 50% - 21px); }
  .icon-button.camera-control, .icon-only .visitor-action {
    --camera-radius: var(--ha-border-radius-circle, 50%);
  }
  .viewer-header .icon-button svg, .camera-control svg { width: 22px; height: 22px; }
  .camera-control::before {
    content: "";
    position: absolute;
    pointer-events: none;
    z-index: 0;
    inset: var(--camera-inset);
    border-radius: var(--camera-radius);
  }
  @media (forced-colors: none) {
    .camera-control:where(:not(:disabled, .active, .working, .success, .error, .contact-open)) {
      color: var(--ha-color-white, #fff);
    }
    .camera-control::before {
      background-color: rgba(0, 0, 0, 0.45);
      background-image: linear-gradient(var(--camera-highlight), var(--camera-highlight));
    }
    @media (hover: hover) {
      .camera-control:hover:not(:disabled, .active, .working, .success, .error, .contact-open, .holding, :active) {
        --camera-highlight: color-mix(in srgb, currentColor 10%, transparent);
      }
    }
    .camera-control:focus-visible::before {
      box-shadow: none;
      outline: var(--wa-focus-ring, 2px solid var(--primary-color, var(--ring-view-focus-color)));
      outline-offset: -5px;
    }
  }

`, Kr = X`
  .preview-status {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    background: var(--ha-card-background, var(--card-background-color, #fff));
    color: var(--secondary-text-color);
    pointer-events: none;
  }

  .preview-status.unavailable {
    background: var(--ha-color-fill-neutral-normal-resting, var(--secondary-background-color, #eee));
  }
`, ed = X`
  ${Kr}

  .preview > img.poster {
    position: absolute;
    inset: 0;
  }

  ${Nr}

  ha-card > .history {
    position: absolute;
    top: calc(var(--ha-space-2, 8px) - 1px);
    inset-inline-end: calc(var(--ha-space-2, 8px) - 1px);
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    border: 0;
    border-radius: 50%;
    padding: 0;
    color: white;
    background: transparent;
    cursor: pointer;
  }
  ha-card > .history svg { position: relative; fill: currentColor; }

  :host {
    --ring-view-focus-color: rgba(255, 255, 255, 0.92);
    display: block;
    min-width: 0;
    height: 100%;
  }

  ha-card {
    display: block;
    position: relative;
    height: 100%;
    min-height: 120px;
    min-width: 0;
    overflow: hidden;
    border-radius: var(--ha-card-border-radius, 12px);
    background: var(--ha-card-background, var(--card-background-color, #fff));
    box-shadow: var(--ha-card-box-shadow, none);
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }

  ha-card.interactive {
    cursor: default;
  }

  ha-card.safe-preview:has(+ .preview-tools) { height: auto; }
  .preview-tools {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    padding-block-start: var(--ha-space-3, 12px);
    gap: var(--ha-space-2, 8px);
  }

  ha-card.safe-preview {
    cursor: default;
  }

  .inline-shell {
    position: relative;
    isolation: isolate;
    width: 100%;
    height: 100%;
    min-height: 120px;
    aspect-ratio: var(--ring-view-aspect-ratio, 16 / 9);
    overflow: hidden;
  }

  :host([layout="grid"]):not([intrinsic-grid-height]) .inline-shell {
    aspect-ratio: auto;
  }

  :host([layout="grid"][intrinsic-grid-height]),
  :host([layout="grid"][intrinsic-grid-height]) ha-card,
  :host([layout="grid"][intrinsic-grid-height]) .inline-shell {
    height: auto;
  }

  .preview {
    container-type: inline-size;
    position: relative;
    display: block;
    width: 100%;
    height: 100%;
    min-height: 120px;
    aspect-ratio: var(--ring-view-aspect-ratio, 16 / 9);
    overflow: hidden;
    outline: none;
  }

  :host([layout="grid"]):not([intrinsic-grid-height]) .preview {
    aspect-ratio: auto;
  }

  :host([layout="grid"][intrinsic-grid-height]) .preview {
    height: auto;
  }

  /* Reserve the toolbar outside the picture's aspect ratio. A fixed grid
     instead includes it in the height allocated by Home Assistant. */
  [data-toolbar] {
    --viewer-header-height: 64px;
    /* Let ha-card paint the rounded corners once. Black behind a clipped
       toolbar shows through the antialiased edge, including in the editor. */
    background: transparent;
    box-sizing: content-box;
    padding-block: var(--toolbar-before, var(--viewer-header-height)) var(--toolbar-after, 0px);
    height: auto;
  }
  [data-toolbar="bottom"] {
    --toolbar-before: 0px;
    --toolbar-after: var(--viewer-header-height);
  }
  :host([layout="grid"]:not([intrinsic-grid-height])) [data-toolbar] {
    box-sizing: border-box;
    aspect-ratio: auto;
    height: 100%;
  }
  [data-toolbar] > ring-view-dialog {
    position: absolute;
    inset: 0;
  }
  .preview[data-toolbar] > :is(img, .placeholder) {
    position: absolute;
    inset: var(--toolbar-before, var(--viewer-header-height)) 0 var(--toolbar-after, 0px);
    height: calc(100% - var(--viewer-header-height));
  }

  .preview:has(.camera-identity) .header-copy::before {
    content: "";
    position: absolute;
    inset: -12px -48px -16px -16px;
    background: radial-gradient(ellipse at 30% 25%, #0008, transparent 75%);
    pointer-events: none;
    z-index: -1;
  }
  .preview .header-copy { isolation: isolate; }

  .preview:focus-visible {
    outline: 3px solid var(--ring-view-focus-color);
    outline-offset: -3px;
  }

  .preview:active::after {
    content: "";
    position: absolute;
    inset: 0;
    background: rgba(255, 255, 255, 0.08);
    pointer-events: none;
  }

  img {
    width: 100%;
    height: 100%;
    object-fit: var(--ring-view-fit-mode, cover);
    display: block;
    background: #000;
  }

  .placeholder {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    padding: 24px;
    box-sizing: border-box;
    color: rgba(255, 255, 255, 0.88);
    background: linear-gradient(145deg, #202a31, #11171b);
    text-align: center;
    font-size: 14px;
  }

  ${Fr}

  .header-copy {
    position: absolute;
    inset: calc(var(--ha-space-2, 8px) + 3px) auto auto calc(var(--ha-space-2, 8px) + clamp(0px, 50cqw - 164px, 4px));
    max-width: calc(100% - 76px);
  }

  .name {
    min-width: 0;
    padding: 0;
    overflow: hidden;
    color: var(--ha-picture-card-text-color, #fff);
    background: none;
    font-size: var(--ha-font-size-l, 16px);
    font-weight: 500;
    line-height: 20px;
    text-overflow: ellipsis;
    text-shadow: 0 1px 4px rgba(0, 0, 0, 0.82);
    white-space: nowrap;
    pointer-events: none;
  }

  ${Br}

  .ring-alert {
    position: absolute;
    inset: 50% auto auto 50%;
    transform: translate(-50%, -50%);
    width: max-content;
    max-width: calc(100% - 16px);
    backdrop-filter: blur(8px);
    -webkit-backdrop-filter: blur(8px);
  }

  .ring-alert svg {
    width: 16px;
    height: 16px;
    flex: none;
    fill: currentColor;
  }

  @media (prefers-reduced-motion: reduce) {
    .preview:active::after {
      display: none;
    }
  }
`, Wr = X`
  ${Kr}
  ${Br}

  :host([inline]) .dialog[inert] {
    opacity: 0;
    pointer-events: none;
  }

  :host([inline]) .picture-return {
    background: #000;
  }

  :host {
    --ring-view-control-size: 44px;
    --ring-view-primary-size: 48px;
    --ring-view-action-color: var(--primary-color, #03a9f4);
    --ring-view-action-text: var(--text-primary-color, #fff);
    --ring-view-control-surface: rgba(0, 0, 0, 0.3);
    --ring-view-control-lift-top: rgba(255, 255, 255, 0.08);
    --ring-view-control-lift-bottom: rgba(255, 255, 255, 0.045);
    --ring-view-action-surface: rgba(0, 0, 0, 0.48);
    --ring-view-message-surface: rgba(10, 10, 10, 0.78);
    --ring-view-focus-color: rgba(255, 255, 255, 0.92);
    --ring-view-live-color: #ff3b30;
    --ring-view-ring-color: #ffb020;
    --ring-view-success-color: #50d890;
    --ring-view-error-color: #ff6b6b;
    position: fixed;
    inset: 0;
    z-index: 999;
    display: none;
    min-width: 0;
    color: var(--primary-text-color, #212121);
    font-family: var(--ha-font-family-body, Roboto, sans-serif);
  }

  :host([open]) {
    display: block;
  }

  /* A loaded poster and HA's own controls can set visibility:visible.
     Clip the entire composited layer while leaving its video connected. */
  :host([minimized]) {
    visibility: hidden;
    opacity: 0;
    clip-path: inset(100%);
    pointer-events: none;
  }

  .dialog:focus {
    outline: none;
  }

  .backdrop {
    position: absolute;
    inset: 0;
    background: rgba(0, 0, 0, 0.58);
    backdrop-filter: blur(2px);
    -webkit-backdrop-filter: blur(2px);
  }

  .dialog {
    position: absolute;
    inset: 50% auto auto 50%;
    display: flex;
    width: min(
      1180px,
      calc(100vw - 32px),
      var(--ring-view-dialog-height-limited-width, 1180px)
    );
    max-height: calc(100dvh - 32px);
    min-width: 0;
    overflow: hidden;
    border: 1px solid rgba(255, 255, 255, 0.16);
    border-radius: var(--ha-dialog-border-radius, var(--ha-card-border-radius, 20px));
    background: #000;
    box-shadow: var(--ha-dialog-box-shadow, 0 24px 72px rgba(0, 0, 0, 0.48));
    transform: translate(-50%, -50%);
  }

  .header {
    position: absolute;
    inset: 0 0 auto;
    z-index: 5;
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
    align-items: start;
    min-height: 72px;
    padding: 14px 16px 18px 20px;
    box-sizing: border-box;
    gap: 12px;
    background: linear-gradient(rgba(0, 0, 0, 0.7), transparent);
    pointer-events: none;
  }

  ${Fr}

  .header-copy {
    grid-column: 1;
    grid-row: 1;
    container: viewer-title / inline-size;
    position: relative;
    max-width: 100%;
  }

  .media-badge > span {
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .media-badge[data-status]::before {
    content: "";
    width: 8px;
    height: 8px;
    flex: none;
    border-radius: 50%;
    background: rgba(255, 255, 255, 0.8);
  }

  .media-badge[data-status="live"]::before { background: var(--ha-color-green-60, #00ac49); }
  .media-badge[data-status="disconnected"]::before { background: var(--ha-color-red-60, #ff6259); }

  @media (prefers-reduced-motion: no-preference) {
    .media-badge:is([data-status="connecting"], [data-status="reconnecting"], [data-status="loading"])::before {
      animation: badge-pulse 1.2s ease-in-out infinite;
    }
  }

  @keyframes badge-pulse {
    50% { opacity: 0.3; }
  }

  h2 {
    /* Keep glyph rasterization stable when live media changes compositing. */
    transform: translateZ(0);
    min-width: 0;
    margin: 0;
    max-width: 100%;
    overflow: hidden;
    color: #fff;
    font-size: var(--ha-font-size-xl, 20px);
    font-weight: 500;
    line-height: 28px;
    text-overflow: ellipsis;
    text-shadow: 0 1px 4px rgba(0, 0, 0, 0.72);
    white-space: nowrap;
  }

  .header-actions {
    grid-column: 3;
    grid-row: 1;
    display: flex;
    align-items: center;
    justify-self: end;
    min-height: var(--ring-view-control-size);
    gap: 8px;
    overflow: visible;
    background: transparent;
    pointer-events: auto;
  }

  .camera-actions {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .camera-title {
    min-width: 0;
    width: 100%;
    box-sizing: border-box;
  }
  /* A ring is a transient status. Keep it outside the normal layout so
     neither the timestamp nor any interactive target moves on a Ding. */
  .ring-indicator {
    position: absolute;
    display: grid;
    place-items: center;
    box-sizing: border-box;
    width: 42px;
    height: 42px;
    border-radius: 50%;
    color: #ffbd54;
    background: rgba(0, 0, 0, .45);
    background-clip: padding-box;
    border: 1px solid rgba(255, 255, 255, .15);
    pointer-events: none;
  }

  .ring-indicator svg {
    width: 22px;
    height: 22px;
    animation: ring-once 550ms ease-out 1;
  }

  button {
    font: inherit;
  }

  .icon-button {
    position: relative;
    width: var(--ring-view-control-size);
    height: var(--ring-view-control-size);
    display: inline-grid;
    place-items: center;
    flex: 0 0 auto;
    padding: 0;
    border: 0;
    border-radius: 50%;
    color: #fff;
    background: transparent;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
    transition: color 140ms ease, opacity 140ms ease;
  }

  .viewer-header .icon-button::before,
  .mode-button::before {
    content: "";
    position: absolute;
    inset: 4px;
    z-index: 0;
    border-radius: 50%;
    background: transparent;
    transition: background 140ms ease, box-shadow 140ms ease, transform 100ms ease;
  }

  .icon-button > svg,
  .mode-button > svg,
  .mode-button > .mode-icon-live {
    position: relative;
    z-index: 1;
  }

  @media (hover: hover) {
    .mode-button:hover:where(:enabled:not([aria-selected="true"]))::before {
      background: color-mix(in srgb, currentColor 10%, transparent);
    }
  }

  .viewer-header .icon-button:active::before,
  .mode-button:active::before {
    background: var(--ha-color-fill-neutral-normal-active, rgba(255, 255, 255, 0.18));
  }

  .icon-button:disabled {
    color: rgba(255, 255, 255, 0.38);
    cursor: default;
  }

  .snapshot-action[aria-busy="true"] svg {
    animation: spin 0.85s linear infinite;
  }

  .icon-button:focus-visible,
  .mode-button:focus-visible,
  .action-button:focus-visible {
    outline: none;
  }

  svg {
    width: 24px;
    height: 24px;
    fill: currentColor;
  }

  .body {
    position: relative;
    display: block;
    flex: 1 1 auto;
    min-height: 0;
    overflow: hidden;
    background: #000;
  }

  /* The switch's layout box holds two full touch targets. Paint the
     84 × 42 px pill inside that box in every header, including previews. */
  .mode-switch {
    position: relative;
    grid-column: 2;
    grid-row: 1;
    display: flex;
    align-items: center;
    justify-self: center;
    min-height: var(--ring-view-control-size);
    gap: 0;
    overflow: visible;
    border-radius: 28px;
    pointer-events: auto;
  }

  .mode-switch::before {
    content: "";
    position: absolute;
    box-sizing: border-box;
    inset: var(--face-inset) calc(2 * var(--face-inset));
    border-radius: inherit;
    background: var(--switch-surface, rgba(0, 0, 0, 0.45));
    pointer-events: none;
  }

  .mode-button {
    position: relative;
    display: inline-grid;
    width: var(--ring-view-control-size);
    height: var(--ring-view-control-size);
    flex: 0 0 auto;
    padding: 0;
    place-items: center;
    border: 0;
    border-radius: 50%;
    color: #fff;
    background: transparent;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }

  /* Each 42 px half has a 3 px margin around the 36 px face. Offset
     the icon by the same amount as its face when the hit target grows. */
  .mode-button::before {
    inset: calc(3px + var(--face-inset));
  }
  .mode-button.recording::before {
    inset-inline: calc(3px + 2 * var(--face-inset)) 3px;
  }
  .mode-button.live::before {
    inset-inline: 3px calc(3px + 2 * var(--face-inset));
  }
  .mode-button.recording > svg {
    inset-inline-start: var(--face-inset);
  }
  .mode-button.live > .mode-icon-live {
    inset-inline-end: var(--face-inset);
  }

  /* Selection changes the fill. Only keyboard focus draws a ring. */
  .mode-button[aria-selected="true"]::before {
    background: var(--switch-selected-surface, rgba(255, 255, 255, 0.17));
    box-shadow: var(--switch-selected-shadow, none);
  }

  .icon-button:focus-visible::before,
  .mode-button:focus-visible::before {
    box-shadow: 0 0 0 3px var(--ring-view-focus-color);
  }

  .mode-button svg {
    width: 20px;
    height: 20px;
  }

  .mode-button .mode-icon-live {
    width: 17px;
    height: 17px;
    border-radius: 50%;
    background: var(--ring-view-live-color);
    box-shadow: none;
  }

  .media-frame {
    position: relative;
    width: 100%;
    min-width: 0;
    min-height: min(56.25vw, 360px);
    max-height: calc(100dvh - 32px);
    aspect-ratio: var(--ring-view-aspect-ratio, 16 / 9);
    overflow: hidden;
    background: #000;
  }

  .poster,
  ring-view-native-camera-adapter,
  ring-view-ring-webrtc-player,
  .archive-hls,
  .video-fallback {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    display: block;
    object-fit: var(--ring-view-fit-mode, cover);
  }

  .poster,
  .video-fallback {
    background: #000;
  }

  ring-view-native-camera-adapter {
    background: transparent;
  }

  ring-view-native-camera-adapter.pending,
  ring-view-ring-webrtc-player.pending {
    opacity: 0.01;
  }

  .video-fallback.pending {
    opacity: 0;
  }

  .initial-start-surface {
    position: absolute;
    inset: 0;
    z-index: 1;
    width: 100%;
    height: 100%;
    padding: 0;
    border: 0;
    background: transparent;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }

  /* Keep the native timeline and volume controls clickable. */
  .expand-surface[data-transport] {
    bottom: 64px;
    height: calc(100% - 64px);
  }

  .initial-start-surface:active {
    background: rgba(255, 255, 255, 0.07);
  }

  .initial-start-surface:focus-visible {
    outline: 3px solid var(--ring-view-focus-color);
    outline-offset: -4px;
  }

  .visitor-controls {
    position: absolute;
    z-index: 7;
    inset: auto 16px 72px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    pointer-events: none;
  }

  .visitor-action-dock {
    display: flex;
    height: var(--ring-view-primary-size);
    max-width: 100%;
    align-items: center;
    justify-content: center;
    gap: max(2px, calc(var(--ha-space-2, 8px) - 6px));
    padding: 0;
    overflow: visible;
    border: 0;
    border-radius: 0;
    color: #fff;
    background: transparent;
    box-shadow: none;
    pointer-events: none;
  }

  .visitor-action {
    position: relative;
    box-sizing: border-box;
    height: var(--ring-view-primary-size);
    min-height: var(--ring-view-primary-size);
    display: inline-flex;
    min-width: var(--ring-view-primary-size);
    align-items: center;
    justify-content: center;
    --action-gap: 8px;
    gap: var(--action-gap);
    padding: 0 16px;
    overflow: hidden;
    border: 0;
    border-radius: 999px;
    color: #fff;
    background: transparent;
    font-size: 15px;
    font-weight: 600;
    line-height: 20px;
    white-space: nowrap;
    cursor: pointer;
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
    -webkit-tap-highlight-color: transparent;
    pointer-events: auto;
    transition: color 140ms ease, opacity 140ms ease, transform 100ms ease;
  }

  .visitor-action > * {
    position: relative;
    z-index: 2;
  }

  .visitor-action > span {
    min-width: 0;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .visitor-action:focus-visible {
    z-index: 2;
    outline: none;
  }

  .visitor-action:disabled {
    color: rgba(255, 255, 255, 0.4);
    cursor: default;
  }

  .visitor-action svg {
    flex: 0 0 auto;
  }

  .talk-action.active {
    color: var(--ring-view-action-text);
  }

  .visitor-action.talk-action.active::before,
  .visitor-action.door-action.working::before {
    background: var(--ring-view-action-color);
  }

  .visitor-action-dock.icon-only .visitor-action {
    width: var(--ring-view-primary-size);
    min-width: var(--ring-view-primary-size);
    max-width: var(--ring-view-primary-size);
    gap: 0;
    padding: 0;
  }

  .door-action-copy {
    display: inline-flex;
    min-width: 0;
    flex-direction: column;
    align-items: flex-start;
    overflow: hidden;
  }

  .door-action-copy > span {
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .door-contact-state {
    color: rgba(255, 255, 255, 0.58);
    font-size: 10px;
    font-weight: 500;
    line-height: 12px;
  }

  .door-action.contact-open {
    color: var(--ring-view-ring-color);
  }

  .door-action.contact-open::before {
    background: rgba(255, 176, 32, 0.2);
  }

  .door-action.contact-open:disabled {
    color: #fff;
  }

  .door-action::after {
    content: "";
    position: absolute;
    top: 4px;
    bottom: 4px;
    left: 4px;
    right: 4px;
    z-index: 1;
    width: auto;
    border-radius: calc((var(--ring-view-primary-size) - 8px) / 2);
    background: var(--ring-view-action-color);
    clip-path: inset(0 100% 0 0);
    pointer-events: none;
  }

  .door-action.holding::after {
    animation: door-hold 1600ms linear forwards;
  }

  .door-action.holding {
    text-shadow: 0 1px 3px rgba(0, 0, 0, 0.85);
  }

  .door-action.working {
    color: var(--ring-view-action-text);
  }

  .door-action.working svg {
    animation: spin 0.85s linear infinite;
  }

  .door-action.success {
    color: var(--ring-view-success-color);
  }

  .door-action.success::before {
    background: rgba(38, 145, 91, 0.24);
  }

  .door-action.error {
    color: #fff;
  }

  .door-action.error::before {
    background: rgba(199, 51, 51, 0.62);
  }

  .state-layer {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    padding: 24px;
    box-sizing: border-box;
    color: #fff;
    background: rgba(0, 0, 0, 0.28);
    text-align: center;
    z-index: 2;
  }

  .state-card {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
    width: min(440px, 100%);
  }

  .doorbell-alert-layer {
    z-index: 6;
    background: transparent;
    pointer-events: none;
  }

  .doorbell-alert-layer .state-actions {
    pointer-events: auto;
  }

  .state-title {
    font-size: 16px;
    font-weight: 600;
    line-height: 22px;
  }

  .state-detail {
    color: rgba(255, 255, 255, 0.78);
    font-size: 13px;
    line-height: 19px;
  }

  .state-actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 8px;
  }

  .action-button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: var(--ha-space-2, 8px);
    min-height: var(--ring-view-control-size);
    padding: 0 16px;
    border: 0;
    border-radius: var(--ha-border-radius-pill, 9999px);
    color: #fff;
    background: transparent;
    font-size: var(--ha-font-size-m, 14px);
    font-weight: var(--ha-font-weight-medium, 500);
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
    position: relative;
    isolation: isolate;
  }
  .action-button.camera-control::before { z-index: -1; }
  .action-button svg { flex: none; width: 22px; height: 22px; }
  .action-button:active::before { background-color: #0009; }

  .play-layer {
    background: rgba(0, 0, 0, 0.18);
  }

  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
  }

  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }

  @keyframes door-hold {
    from {
      clip-path: inset(0 100% 0 0);
    }
    to {
      clip-path: inset(0);
    }
  }

  @keyframes ring-once {
    0%,
    100% {
      transform: rotate(0);
    }
    25% {
      transform: rotate(10deg);
    }
    55% {
      transform: rotate(-9deg);
    }
    80% {
      transform: rotate(4deg);
    }
  }

  @media (max-width: 600px) {
    :host {
      --ring-view-control-size: 48px;
    }

    .dialog {
      inset: 0;
      width: 100vw;
      height: 100dvh;
      max-height: none;
      border-radius: 0;
      transform: none;
      border: 0;
    }

    .header {
      --ring-view-camera-action-offset: 0px;
      display: block;
      min-height: calc(64px + env(safe-area-inset-top));
      padding: calc(10px + env(safe-area-inset-top))
        calc(10px + env(safe-area-inset-right)) 14px
        calc(16px + env(safe-area-inset-left));
    }

    .header.camera-actions-one {
      --ring-view-camera-action-offset: calc(var(--ring-view-control-size) + 8px);
    }

    .header.camera-actions-two {
      --ring-view-camera-action-offset: calc(2 * var(--ring-view-control-size) + 16px);
    }

    .header-copy {
      position: absolute;
      top: calc(12px + env(safe-area-inset-top));
      right: calc(
        176px + var(--ring-view-camera-action-offset)
        + env(safe-area-inset-right)
      );
      left: calc(16px + env(safe-area-inset-left));
    }

    .header-actions {
      position: absolute;
      top: calc(10px + env(safe-area-inset-top));
      right: calc(10px + env(safe-area-inset-right));
      display: flex;
      min-height: var(--ring-view-control-size);
      gap: 8px;
      background: transparent;
    }

    .camera-actions {
      display: flex;
    }

    .body {
      width: 100%;
      height: 100%;
    }

    /* Only the camera viewer needs centering. The Recordings dialog
       already sizes its slotted player with flexbox. */
    .body > .media-frame {
      top: 50%;
      min-height: 180px;
      max-height: none;
      transform: translateY(-50%);
    }

    .visitor-controls {
      right: max(8px, env(safe-area-inset-right));
      bottom: max(64px, calc(56px + env(safe-area-inset-bottom)));
      left: max(8px, env(safe-area-inset-left));
    }

    .visitor-action {
      --action-gap: 7px;
      font-size: 14px;
    }
  }

  @media (max-width: 600px) and (orientation: portrait) {
    :host(:not([inline])) {
      --ring-view-control-lift-top: rgba(255, 255, 255, 0.14);
      --ring-view-control-lift-bottom: rgba(255, 255, 255, 0.09);
    }

  }

  @media (max-height: 500px) and (orientation: landscape) {
    .dialog {
      inset: 0;
      width: 100vw;
      height: 100dvh;
      max-height: none;
      border: 0;
      border-radius: 0;
      transform: none;
    }

    .header {
      min-height: calc(64px + env(safe-area-inset-top));
      padding: calc(10px + env(safe-area-inset-top))
        calc(10px + env(safe-area-inset-right)) 14px
        calc(16px + env(safe-area-inset-left));
    }

    .body {
      position: relative;
      flex: 1 1 auto;
      width: 100%;
      height: 100%;
      overflow: hidden;
    }

    .body > .media-frame {
      top: 0;
      height: 100%;
      min-height: 0;
      max-height: none;
      aspect-ratio: auto;
      transform: none;
    }

    .visitor-controls {
      right: max(8px, env(safe-area-inset-right));
      bottom: max(72px, calc(64px + env(safe-area-inset-bottom)));
      left: max(8px, env(safe-area-inset-left));
    }
  }

  @media (max-width: 340px) {
    .visitor-action {
      --action-gap: 6px;
      font-size: 13px;
    }
  }

  @media (max-width: 319px) {
    .visitor-action {
      min-width: var(--ring-view-primary-size);
      padding-inline: 8px;
    }

    .visitor-action > span {
      display: none;
    }

    .talk-action,
    .door-action {
      width: var(--ring-view-primary-size);
      min-width: var(--ring-view-primary-size);
      max-width: var(--ring-view-primary-size);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .talk-action.active {
      transform: none;
    }

    .ring-indicator svg {
      animation: none;
    }

    .icon-button,
    .icon-button::before,
    .mode-button::before,
    .visitor-action,
    .visitor-action::before {
      transition: none;
    }

    .door-action.holding::after,
    .door-action.working svg,
    .snapshot-action[aria-busy="true"] svg {
      animation: none;
    }

    .door-action.holding::after {
      width: auto;
      animation: none;
      clip-path: inset(0);
    }
  }

  @media (forced-colors: active) {
    .mode-switch {
      forced-color-adjust: none;
      color: ButtonText;
    }
    .mode-switch::before,
    .ring-indicator,
    .camera-control,
    .chrome-action,
    .status-note,
    .action-button {
      border: 1px solid ButtonText;
      color: ButtonText;
      background: ButtonFace;
      forced-color-adjust: none;
    }

    .icon-button:focus-visible::before,
    .mode-button:focus-visible::before,
    .visitor-action:focus-visible::before {
      box-shadow: 0 0 0 3px Highlight;
    }

    .icon-button:focus-visible,
    .mode-button:focus-visible,
    .action-button:focus-visible,
    .visitor-action:focus-visible {
      outline: 3px solid Highlight;
      outline-offset: -4px;
      forced-color-adjust: none;
    }

    .mode-switch .mode-button[aria-selected="true"] {
      color: HighlightText;
      --switch-selected-shadow: none;
    }

    .visitor-action.talk-action.active,
    .visitor-action.door-action.working {
      color: HighlightText;
    }

    .mode-button[aria-selected="true"]::before,
    .visitor-action.talk-action.active::before,
    .visitor-action.door-action.working::before,
    .door-action.holding::after {
      background: Highlight;
      forced-color-adjust: none;
    }

    .mode-button .mode-icon-live {
      background: LinkText;
      forced-color-adjust: none;
    }

    .ring-indicator {
      color: LinkText;
      forced-color-adjust: none;
    }
  }

  :host([inline]) {
    position: relative;
    inset: auto;
    z-index: auto;
    display: block;
    width: 100%;
    height: 100%;
    min-height: 120px;
  }

  :host([inline]) .dialog {
    background: transparent;
    position: relative;
    inset: auto;
    width: 100%;
    height: 100%;
    max-height: none;
    border: 0;
    border-radius: 0;
    box-shadow: none;
    transform: none;
  }

  :host([inline]) .body {
    background: transparent;
    width: 100%;
    height: 100%;
    container-name: ring-view-inline;
    container-type: size;
  }

  /* Let the HA card paint through the rounded corners while loading.
     Stacked black surfaces leave a fine dark line at fractional heights. */
  .media-frame:has(> .preview-status) {
    background: transparent;
  }

  :host([inline]) .media-frame {
    top: auto;
    width: 100%;
    height: 100%;
    min-height: 120px;
    max-height: none;
    transform: none;
  }

  /* Use the same 42px circles, 22px icons and visible spacing in both
     toolbars. The touch targets can grow without moving the icons. */
  :host([inline]) .header, .viewer-header {
    --face-inset: max(0px, (var(--ring-view-control-size) - 42px) / 2);
    --target-inset: max(0px, var(--ha-space-2, 8px) - var(--face-inset));
    --camera-gap: max(2px, calc(var(--ha-space-2, 8px) + 42px - var(--ring-view-control-size)));
  }

  :host([inline]) .header {
    --ring-view-header-actions-width: var(--ring-view-control-size);
    display: grid;
    grid-template-columns:
      minmax(0, 1fr) auto
      minmax(var(--ring-view-header-actions-width), 1fr);
    min-height: 64px;
    gap: var(--ha-space-2, 8px);
    padding: var(--target-inset) var(--target-inset) 14px;
    background: transparent;
  }

  /* Crossfade the two vertical fades without darkening their overlap.
     The longer fade protects the name and age on bright recordings. */
  :host([inline]) .header::before,
  :host([inline]) .header::after {
    content: "";
    position: absolute;
    inset: 0 0 auto;
    z-index: -1;
    pointer-events: none;
    height: 67px;
    background: linear-gradient(rgb(0 0 0 / 55%), transparent);
  }
  :host([inline]) .header::before {
    mask-image: linear-gradient(to right, transparent 90px, black 164px);
  }
  :host([inline]) .header::after {
    height: 82px;
    background: linear-gradient(#000c, transparent);
    mask-image: linear-gradient(to right, black 90px, transparent 164px);
    mix-blend-mode: plus-lighter;
  }

  :host([inline]) button {
    scroll-margin-block-start: calc(var(--header-height, 0px) + var(--safe-area-inset-top, 0px));
  }

  :host([inline]) .header.without-controls {
    grid-template-columns: minmax(0, 1fr) 0 auto;
  }

  :host([inline]) .header.camera-actions-one {
    --ring-view-header-actions-width: calc(
      2 * var(--ring-view-control-size) + var(--camera-gap)
    );
  }

  :host([inline]) .header.camera-actions-two {
    --ring-view-header-actions-width: calc(
      3 * var(--ring-view-control-size) + 2 * var(--camera-gap)
    );
  }

  :host([inline]) .header.camera-actions-three {
    --ring-view-header-actions-width: calc(4 * var(--ring-view-control-size) + 3 * var(--camera-gap));
  }
  :host([inline]) .header-copy {
    position: relative;
    inset: auto;
    /* Center the original 20 + 16 px text block on the 42 px face.
       Reserve the subtitle height even in Live to keep the name fixed. */
    margin-block-start: calc(var(--face-inset) + 3px);
    margin-inline-start: calc(var(--face-inset) + clamp(0px, 50cqw - 164px, 4px));
  }

  /* Center the icon and the painted face on the same hit target, even
     when the target changes from 44 to 48 px or PiP moves down a row. */
  :host([inline]) .header .icon-button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    box-sizing: border-box;
    line-height: 0;
  }
  :host([inline]) .header .icon-button > svg {
    display: block;
    flex: none;
    margin: 0;
  }

  :host([inline]) .header .header-actions {
    position: relative;
    inset: auto;
    display: flex;
    width: auto;
    min-height: var(--ring-view-control-size);
    flex-direction: row;
    gap: var(--camera-gap);
    background: transparent;
    transform: none;
  }

  :host([inline]) .camera-actions {
    display: flex;
    gap: var(--camera-gap);
  }

  :host([inline]) .visitor-controls {
    right: 8px;
    bottom: calc(var(--ha-space-2, 8px) - 3px);
    left: 8px;
  }

  /* Match the native viewer's raised row. On shorter cards keep the
     targets below a centered 28px status and above the audio controls. */
  @container ring-view-inline (320px <= width < 540px) and (height >= 220px) {
    :host([inline]) .visitor-controls:has(.visitor-action-dock:not(.icon-only, .door-only, .talk-only)) {
      bottom: clamp(48px, 50cqh - 66px, 58px);
    }
  }

  :host([inline]) .state-layer.with-visitor-controls {
    padding: 64px 16px;
  }

  :host([inline]) .state-layer.with-visitor-controls .state-card {
    width: auto;
    max-width: 100%;
    flex-direction: row;
    justify-content: center;
    gap: 10px;
  }

  :host([inline]) .doorbell-alert-layer.with-visitor-controls .state-card {
    flex-direction: column;
    gap: 8px;
  }

  /* Reserve the exact utility width. Keep the tabs centered until the
     actions need more room, then let the title column yield first. */
  :host .header.has-pip {
    display: grid;
    grid-template-columns: minmax(0, 1fr) max-content minmax(max-content, 1fr);
    gap: 8px;
  }

  :host .header.has-pip .header-copy {
    position: relative;
    inset: auto;
  }

  /* A fixed centre track keeps the switch in place through loading, errors,
     snapshots becoming available and changes between Live and recordings. */
  :host([inline]) .header:has(.mode-switch) {
    grid-template-columns: minmax(0, 1fr) max-content minmax(0, 1fr);
  }
  :host([inline]) .header .camera-actions { position: relative; }
  @container ring-view-inline (width < 340px) {
    :host([inline]) .header { --ring-view-control-size: 44px; }
  }
  @container ring-view-inline (width < 320px) {
    :host([inline]) .header:has(.mode-switch) {
      --ring-view-control-size: min(44px, calc((100cqw - 20px) / 6));
      --camera-gap: 2px;
      --target-inset: 4px;
      gap: 4px;
    }
  }

  /* Keep History and Expand anchored. A fourth action wraps first,
     then a third. Absolute positioning keeps the title on the top row. */
  @container ring-view-inline (width < 520px) {
    :host([inline]) .header.camera-actions-three:has(.mode-switch) .pip-action {
      position: absolute;
      inset: calc(100% + var(--camera-gap)) auto auto calc(100% + var(--camera-gap));
    }
  }
  @container ring-view-inline (width < 430px) {
    :host([inline]) .header.camera-actions-two:has(.mode-switch) .camera-actions > :last-child {
      position: absolute;
      inset: calc(100% + var(--camera-gap)) auto auto calc(100% + var(--camera-gap));
    }
    :host([inline]) .header.camera-actions-three:has(.mode-switch) .snapshot-camera {
      position: absolute;
      inset: calc(100% + var(--camera-gap)) auto auto 0;
    }
  }
  @container viewer-title (width < 52px) {
    .header-copy .camera-identity {
      position: absolute;
      inset: calc(var(--ring-view-control-size) + 4px) auto auto 0;
      width: max-content;
      max-width: 144px;
    }
  }

  /* Use the free slot below Expand, next to stacked PiP, or before the
     camera controls on wider cards. The face centers are 50px apart. */
  :host([inline]) .header .ring-indicator {
    top: calc(50% + 29px);
    right: var(--face-inset);
  }
  @container ring-view-inline (320px <= width < 430px) and (height >= 190px) {
    :host([inline]) .header.camera-actions-two .ring-indicator {
      right: calc(50px + var(--face-inset));
    }
  }
  @container ring-view-inline (width >= 340px) {
    :host([inline]) .header:not(.camera-actions-one, .camera-actions-two, .camera-actions-three) .ring-indicator {
      top: calc(50% - 21px);
      right: calc(50px + var(--face-inset));
    }
  }
  @container ring-view-inline (width >= 440px) {
    :host([inline]) .header.camera-actions-one .ring-indicator {
      top: calc(50% - 21px);
      right: calc(100px + var(--face-inset));
    }
  }
  @container ring-view-inline (width >= 540px) {
    :host([inline]) .header.camera-actions-two .ring-indicator {
      top: calc(50% - 21px);
      right: calc(150px + var(--face-inset));
    }
  }

  /* Match painted bounds, not only the 24px SVG view boxes. The camera
     path spans y=2..20. Its centre sits one unit above the other glyphs. */
  .snapshot-camera svg {
    transform: translateY(1px);
  }

  .viewer-header .icon-button::before { inset: var(--face-inset); }

  @media (forced-colors: active) {
    :host .header.has-pip .pip-action[aria-pressed="true"] {
      background: Highlight;
      color: HighlightText;
    }
  }

  @container ring-view-inline (width < 520px) {
    :host([inline]) .header.camera-actions-three:has(.mode-switch) .ring-indicator {
      right: calc(50px + var(--face-inset));
    }
  }
  @container ring-view-inline (width < 430px) {
    :host([inline]) .header.camera-actions-three:has(.mode-switch) .ring-indicator {
      right: calc(100% + var(--camera-gap) + var(--face-inset));
    }
  }
  @container ring-view-inline (width < 320px) or (height < 190px) {
    :host([inline]) .header.camera-actions-two:has(.mode-switch) .ring-indicator {
      right: calc(100% + var(--camera-gap) + var(--face-inset));
    }
  }

  @container ring-view-inline (max-width: 319px) {
    :host([inline]) .visitor-action {
      width: var(--ring-view-primary-size);
      min-width: var(--ring-view-primary-size);
      max-width: var(--ring-view-primary-size);
      gap: 0;
      padding-inline: 8px;
    }

    :host([inline]) .visitor-action > span {
      display: none;
    }
  }

  @container ring-view-inline (max-height: 220px) {
    :host([inline]) .blocking-state:not(.playback-error) {
      place-items: center;
      padding: 54px 8px 0;
    }

    :host([inline]) .blocking-state .state-card {
      gap: 6px;
    }

    :host([inline]) .blocking-state:not(.playback-error) .action-button {
      min-height: 40px;
      padding-inline: 14px;
    }

    :host([inline]) .body:has(.state-layer.with-visitor-controls) .visitor-controls {
      visibility: hidden;
      pointer-events: none;
    }
  }

  /* Expanded playback has its own toolbar. Size the media independently
     from the two equal side tracks so PiP can arrive without moving tabs. */
  :host(:not([inline])) .dialog {
    --viewer-header-height: 68px;
    flex-direction: column;
    container: viewer / inline-size;
  }

  :host(:not([inline])) .media-frame {
    min-height: 0;
    max-height: calc(100dvh - 34px - var(--viewer-header-height));
  }

  :host(:not([inline])) ring-view-history > .media-frame {
    flex: 1;
    max-height: none;
    aspect-ratio: auto;
    --ring-view-fit-mode: contain;
  }
  /* Keep the native dialog surface behind the spinner and failed clips.
     The player controls need a darker tint over a light dialog than video. */
  ring-view-history > .media-frame > .playback-error,
  .clip-status {
    background: var(--ha-dialog-surface-background, var(--card-background-color, #fff));
  }
  @media (forced-colors: none) {
    ring-view-history .playback-error .state-title,
    ring-view-history .playback-error .camera-control::before {
      background-color: rgba(0, 0, 0, 0.65);
    }
  }
  .clip-status {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: var(--ha-space-3, 12px);
    color: var(--primary-text-color);
  }
  @media (min-width: 601px) and (min-height: 501px) {
    :host(:not([inline])) .history-dialog {
      box-sizing: border-box;
      width: min(95vw, var(--ha-dialog-width-md, 580px));
      background: var(--ha-dialog-surface-background, var(--card-background-color, #fff));
      color: var(--primary-text-color);
      border-color: var(--divider-color);
    }
    :host(:not([inline])) .history-dialog:has(ring-view-history[playing]) {
      width: min(95vw, var(--ha-dialog-width-lg, 1024px));
    }
  }

  .viewer-header {
    --ring-view-focus-color: var(--primary-color, #039be5);
    --toolbar-surface: var(--ha-dialog-surface-background, var(--card-background-color, #fff));
    --toolbar-inset: max(var(--target-inset), env(safe-area-inset-left), env(safe-area-inset-right));
    position: relative;
    z-index: 10;
    display: grid;
    grid-template-columns: minmax(0, 1fr) max-content minmax(0, 1fr);
    gap: 8px;
    align-items: center;
    box-sizing: border-box;
    flex: none;
    height: var(--viewer-header-height);
    padding-inline: var(--toolbar-inset);
    background: var(--toolbar-surface);
    color: var(--primary-text-color, #212121);
  }

  .viewer-heading, .viewer-actions {
    display: flex;
    align-items: center;
    min-width: 0;
    gap: 8px;
  }

  .viewer-actions {
    grid-column: 3;
    justify-content: flex-end;
    gap: var(--camera-gap);
  }

  :host([inline]) .dashboard-toolbar {
    background: transparent;
    display: flex;
    flex-direction: column;
    height: 100%;
    container: dashboard / inline-size;
  }
  :host([inline]) .dashboard-toolbar .body { height: auto; }
  .dashboard-toolbar .viewer-header {
    background: transparent;
    --toolbar-surface: var(--ha-card-background, var(--card-background-color, #fff));
    --toolbar-inset: var(--target-inset);
    grid-template-columns: minmax(0, 1fr) max-content minmax(0, 1fr);
  }
  .viewer-header:not([data-doorbell]):not(:has(.mode-switch)) {
    grid-template-columns: minmax(0, 1fr) 0 max-content;
  }
  /* Use the card edge as the reference, independent of the hit target inset. */
  .dashboard-toolbar .viewer-heading {
    padding-inline-start: max(0px, var(--ha-space-3, 12px) - var(--toolbar-inset));
  }

  /* Mirror HA's dialog navigation inset, 48px button and title gap.
     Adjust only the heading so both tracks stay the same width. */
  :host(:not([inline])) .viewer-heading {
    --navigation-inset: var(--ha-space-1, 4px);
    margin-inline-start: calc(max(var(--navigation-inset), env(safe-area-inset-left), env(safe-area-inset-right)) - var(--toolbar-inset));
    gap: var(--ha-space-1, 4px);
  }
  @media (min-width: 450px) and (min-height: 500px) {
    :host(:not([inline])) .viewer-heading { --navigation-inset: var(--ha-space-2, 8px); }
  }
  .viewer-heading .close {
    flex: none;
    width: var(--ha-space-12, 48px);
    height: var(--ha-space-12, 48px);
    --ha-icon-button-size: var(--ha-space-12, 48px);
    --face-inset: 3px;
  }
  .viewer-heading :is(ring-view-activity-time, .toolbar-status) {
    display: block;
    font-size: var(--ha-font-size-s, 12px);
    font-weight: var(--ha-font-weight-medium, 500);
    line-height: 16px;
    color: var(--secondary-text-color, #757575);
    text-shadow: none;
  }
  .toolbar-status {
    padding: 0;
    border: 0;
    background: none;
    text-align: inherit;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    max-width: 100%;
    pointer-events: none;
  }
  button.toolbar-status {
    cursor: pointer;
    pointer-events: auto;
  }
  button.toolbar-status:hover { text-decoration: underline; }
  .toolbar-status:is([data-status="live"], [data-status="disconnected"])::before {
    content: "";
    display: inline-block;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    margin-inline-end: 4px;
    background: var(--ha-color-green-60, #00ac49);
  }
  .toolbar-status[data-status="disconnected"]::before { background: var(--ha-color-red-60, #ff6259); }
  .viewer-heading .ring-indicator {
    position: static;
    flex: none;
  }
  /* Compact the gaps around the two remaining actions on the smallest cards. */
  @container dashboard (width < 340px) {
    .dashboard-toolbar .viewer-header {
      --ring-view-control-size: 44px;
      gap: 4px;
    }
    .dashboard-toolbar .viewer-heading { gap: 0; }
    .dashboard-toolbar .viewer-heading .ring-indicator { width: 28px; height: 28px; }
  }
  @container dashboard (width < 320px) {
    .dashboard-toolbar .viewer-header {
      --ring-view-control-size: min(44px, calc((100cqw - 20px) / 6));
      --toolbar-inset: 4px;
      --camera-gap: 2px;
      gap: 4px;
    }
  }

  .viewer-header .ring-indicator {
    background: #45494d;
    background: color-mix(in srgb, var(--toolbar-surface) 24%, #090e13);
  }

  .viewer-heading h2 {
    /* HA more-info .title .main inside ha-dialog-header. */
    color: var(--primary-text-color, inherit);
    font-size: var(--ha-font-size-xl, 20px);
    font-weight: var(--ha-font-weight-medium, 500);
    line-height: var(--ha-line-height-condensed, 1.2);
    text-shadow: none;
  }

  .viewer-header .mode-switch {
    --switch-surface: color-mix(in srgb, currentColor 8%, transparent);
    --switch-selected-surface: color-mix(in srgb, var(--toolbar-surface) 75%, white);
    --switch-selected-shadow: 0 1px 5px #0002;
  }

  .viewer-header .icon-button, .viewer-header .mode-button {
    color: inherit;
    background: transparent;
    -webkit-backdrop-filter: none;
    backdrop-filter: none;
  }

  .viewer-header .icon-button:disabled { opacity: 0.4; }
  @media (hover: hover) {
    /* Preview icons are non-interactive spans. Exclude disabled player
       buttons while keeping the same hover surface in the editor. */
    .viewer-header .icon-button:not(:disabled):hover::before {
      background: color-mix(in srgb, currentColor 10%, transparent);
    }
  }
  .viewer-header :is(.more, .overflow)[aria-expanded="true"]::before {
    background: color-mix(in srgb, currentColor 9%, transparent);
  }

  .viewer-header ha-svg-icon { --mdc-icon-size: 24px; pointer-events: none; }

  .video-status {
    flex-wrap: wrap;
    position: absolute;
    top: var(--ha-space-2, 8px);
    left: var(--ha-space-2, 8px);
    max-width: calc(100% - 32px);
    z-index: 4;
    display: flex;
    align-items: flex-start;
    gap: 6px;
    pointer-events: none;
  }

  /* Keep transient feedback clear of HA's zoom and minimap controls. */
  .video-status[data-native] {
    top: var(--controls-next-row, 56px);
  }
  .video-status[data-native]:has(.status-note[data-speaking]) {
    top: var(--controls-center, 22px);
    transform: translateY(-50%);
    max-width: var(--controls-room, calc(100% - 16px));
  }

  .status-note {
    width: max-content;
    max-width: min(100%, 340px);
    text-align: start;
  }

  @media (forced-colors: none) {
    .status-note:is([data-tone="error"], [data-tone="warning"]) {
      background-color: rgba(0, 0, 0, 0.68);
    }
  }

  .status-note svg { flex: none; width: 16px; height: 16px; fill: currentColor; }
  .status-note[data-tone="error"] svg { color: #ff8179; }
  .status-note[data-tone="warning"] svg { color: #ffd273; }
  /* Match ha-camera-stream-badge. Only the dashboard moves its status
     to the center. Never intercept gestures intended for the video. */
  .dashboard-status {
    position: absolute;
    inset: 0;
    z-index: 4;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    place-items: center;
    padding-inline: var(--ha-space-2, 8px);
    pointer-events: none;
  }

  .dashboard-status > :is(.media-badge, .status-note),
  :host([inline]) :where(.blocking-state:not(.playback-error)) .state-title,
  .playback-error .state-title {
    justify-self: center;
    text-align: center;
    background-color: rgba(0, 0, 0, 0.45);
    backdrop-filter: blur(8px);
    -webkit-backdrop-filter: blur(8px);
    font-size: var(--ha-font-size-s, 12px);
    line-height: 1;
    border-radius: var(--ha-border-radius-pill, 9999px);
  }

  .playback-error .state-title {
    font-weight: var(--ha-font-weight-medium, 500);
    line-height: 1.3;
    overflow-wrap: anywhere;
  }

  .dashboard-status .status-note::before,
  :host([inline]) :where(.blocking-state:not(.playback-error)) .state-title::before,
  .playback-error .state-title::before {
    content: "";
    width: 8px;
    height: 8px;
    flex: none;
    border-radius: var(--ha-border-radius-circle, 50%);
    background-color: rgba(255, 255, 255, 0.8);
  }
  .dashboard-status [data-tone="error"]::before,
  .playback-error .state-title::before {
    background-color: var(--ha-color-red-60, #ff6259);
  }
  .dashboard-status [data-tone="warning"]::before {
    background-color: rgba(255, 255, 255, 0.5);
  }

  @media (prefers-reduced-motion: no-preference) {
    .dashboard-status [data-status="live"] {
      animation: inline-live-fade 250ms 1200ms ease-out forwards;
    }
  }
  @keyframes inline-live-fade { to { opacity: 0; } }

  /* Keep the retry action below the badge. Short cards need the whole
     remaining space below the toolbar for both elements. */
  @container ring-view-inline (height >= 180px) {
    :host([inline]) .blocking-state:not(.playback-error) {
      padding: 0 12px;
      grid-template-columns: minmax(0, 1fr);
      grid-template-rows: calc(50% - 14px) auto;
      align-items: start;
    }
    :host([inline]) .blocking-state:not(.playback-error) .state-card {
      grid-row: 2;
      gap: 8px;
    }
  }
  @container ring-view-inline (height < 140px) {
    :host([inline]) .body:has(.dashboard-status) .visitor-controls {
      visibility: hidden;
      pointer-events: none;
    }
    :host([inline]) .blocking-state .state-card {
      flex-direction: row;
      justify-content: center;
    }
  }
  @container ring-view-inline (height < 280px) {
    :host([inline]) .blocking-state .state-detail { display: none; }
  }

  /* Retry must never sit under a door control. Reserve the actual rows
     that share the picture. A toolbar outside it needs no extra space. */
  .body:has(.playback-error) .visitor-controls {
    bottom: var(--ha-space-2, 8px);
  }
  .body:has(.visitor-controls) .playback-error {
    --error-footer: calc(var(--ring-view-primary-size) + 2 * var(--ha-space-2, 8px));
  }
  .body:has(> .header) .playback-error {
    --error-header: calc(var(--ring-view-control-size) + var(--ha-space-2, 8px));
  }
  .body .playback-error {
    grid-template: minmax(0, 1fr) / minmax(0, 1fr);
    padding: var(--error-header, 0px) var(--ha-space-2, 8px) var(--error-footer, 0px);
  }
  .body .playback-error .state-card {
    max-height: 100%;
    overflow: auto;
  }
  @container ring-view-inline (height < 210px) {
    .body:has(.visitor-controls) .playback-error .state-card {
      flex-direction: row;
      justify-content: center;
    }
  }
  /* A very short overlay only fits one row below the header. Reserve
     the end of that row for the existing icon-only door control. */
  @container ring-view-inline (height < 176px) {
    .body:has(> .header):has(.visitor-controls) .playback-error.blocking-state {
      padding-bottom: 0;
      padding-inline-end: var(--error-footer);
    }
    .body:has(> .header):has(.playback-error) .visitor-controls {
      inset-inline-start: auto;
    }
    .body:has(> .header):has(.playback-error) .visitor-action {
      width: var(--ring-view-primary-size);
      padding-inline: var(--ha-space-2, 8px);
    }
    .body:has(> .header):has(.playback-error) .visitor-action > span { display: none; }
  }

  ${Nr}

  .visitor-controls[data-native] {
    bottom: 58px;
    transition: opacity var(--ha-animation-duration-normal, 200ms) ease-in-out;
  }
  @container viewer (width >= 320px) {
    .visitor-controls[data-native]:has(.icon-only) {
      bottom: calc(var(--ha-space-2, 8px) - 3px);
    }
  }
  /* A single Talk button fits between HA's audio and PiP/fullscreen
     groups on phones. Reserve two 40px controls and the player gaps
     on each side so large text cannot cover the native hit targets. */
  @container viewer (width >= 360px) {
    .visitor-controls[data-native]:has(.talk-only) {
      bottom: calc(var(--ha-space-2, 8px) - 3px);
      inset-inline: calc(80px + 3 * var(--ha-space-2, 8px));
    }
  }
  @container viewer (width >= 540px) {
    .visitor-controls[data-native] { bottom: calc(var(--ha-space-2, 8px) - 3px); }
  }
  /* Keep the middle of short video frames clear for the player's Resume button. */
  :host(:not([inline])) .visitor-controls[data-resume] { bottom: var(--ha-space-2, 8px); }
  .visitor-controls[data-idle]:not(:has(:focus-visible)),
  .status-note[data-idle] { opacity: 0; }
  .visitor-controls[data-idle]:not(:has(:focus-visible)) .visitor-action { pointer-events: none; }
  @media (hover: hover) {
    /* Moving over our sibling buttons makes HA see pointerleave. */
    .media-frame .visitor-controls[data-idle]:hover { opacity: 1; }
    .media-frame .visitor-controls[data-idle]:hover .visitor-action { pointer-events: auto; }
    .media-frame:has(.visitor-controls:hover) .status-note[data-idle] { opacity: 1; }
  }
  .media-frame:has(.visitor-controls :focus-visible) .status-note[data-idle] { opacity: 1; }
  @media (prefers-reduced-motion: reduce) {
    .visitor-controls[data-native] { transition: none; }
  }

  .action-button.camera-control { --camera-inset: max(0px, 50% - 21px) 0; }

  .snapshot-preview, .snapshot-hint {
    margin: 0 10px;
    padding: 9px 0;
    font-size: 13px;
    color: var(--secondary-text-color, #757575);
    line-height: 18px;
  }
  .snapshot-preview {
    display: flex;
    align-items: center;
    gap: 10px;
    border-bottom: 1px solid var(--divider-color, #8884);
    font-weight: 500;
  }
  .snapshot-preview img, .snapshot-preview canvas {
    width: 36px;
    height: 26px;
    flex: none;
    border-radius: 5px;
    object-fit: cover;
  }
  .snapshot-hint {
    max-width: 240px;
    overflow-wrap: anywhere;
    border-top: 1px solid var(--divider-color, #8884);
  }

  .menu-dismiss { position: absolute; inset: 0; z-index: 9; }

  #viewer-menu {
    position: absolute;
    right: var(--menu-right, var(--toolbar-inset));
    top: calc(100% - 4px);
    width: max-content;
    min-width: min(224px, 84cqw);
    max-width: calc(100% - 2 * var(--toolbar-inset));
    max-height: min(100dvh - var(--viewer-header-height) - 24px, 60dvh);
    overflow: auto;
    overscroll-behavior: contain;
    padding: 4px;
    border-radius: var(--ha-border-radius-md, 12px);
    background: var(--toolbar-surface);
    box-shadow: 0 2px 6px #0003, 0 8px 26px #0002;
    box-sizing: border-box;
  }

  :host([inline]) #viewer-menu {
    --menu-right: 6px;
    --menu-top: 4px;
    min-width: min(230px, 100% - var(--menu-right) - 6px);
    --toolbar-surface: var(--ha-dialog-surface-background, var(--card-background-color, #fff));
    color: var(--primary-text-color, #212121);
    top: var(--menu-top);
    max-height: calc(100% - var(--menu-top) - 4px);
    right: var(--menu-right);
    max-width: calc(100% - var(--menu-right) - 6px);
    z-index: 11;
  }
  :host([inline]) #viewer-menu[data-beside],
  :host([inline]) [data-bottom-toolbar] #viewer-menu {
    max-height: calc(100% - 8px);
    top: auto;
    bottom: 4px;
  }
  :host([inline]) #viewer-menu button { color: inherit; }
  :host([inline]) #viewer-menu button:hover { color: inherit; }
  #viewer-menu button {
    display: flex;
    align-items: center;
    text-align: start;
    overflow-wrap: anywhere;
    width: 100%;
    min-height: 48px;
    padding: 10px 14px;
    gap: 14px;
    border: 0;
    border-radius: 8px;
    background: transparent;
    color: inherit;
    font-size: 14px;
    cursor: pointer;
  }

  #viewer-menu button:disabled { opacity: 0.5; cursor: default; }
  #viewer-menu button:enabled:hover, #viewer-menu button:focus-visible {
    background: color-mix(in srgb, currentColor 9%, transparent);
  }
  #viewer-menu button:focus-visible { outline: 2px solid var(--ring-view-focus-color); outline-offset: -2px; }
  #viewer-menu :is(svg, ha-svg-icon) { flex-shrink: 0; }
  #viewer-menu :is(svg, ha-svg-icon) { color: var(--secondary-text-color, #757575); }

  @media (max-width: 600px), (max-height: 500px) and (orientation: landscape) {
    :host(:not([inline])) .dialog {
      --viewer-header-height: calc(64px + env(safe-area-inset-top));
    }
    :host(:not([inline])) .viewer-header { padding-top: env(safe-area-inset-top); }
    :host(:not([inline])) .body { height: auto; flex: 1 1 0; }
    :host(:not([inline])) .media-frame { max-height: 100%; }
  }

  @media (max-height: 500px) and (orientation: landscape) {
    :host(:not([inline])) .dialog {
      --viewer-header-height: calc(50px + env(safe-area-inset-top));
    }
  }

  @container viewer (width < 340px) {
    .viewer-header:has(h2) {
      height: calc(var(--viewer-header-height) + 44px);
      padding-bottom: 44px;
    }
    .viewer-heading .camera-title {
      position: absolute;
      inset: auto 12px 4px;
      width: auto;
      text-align: center;
    }
    .viewer-heading h2 { font-size: 17px; }
    .viewer-heading button.toolbar-status { margin-inline: auto; }
  }

  /* Reserve the second row even between rings. Never cover HA's zoom
     overview or reset control, including on phones in landscape. */
  @container viewer (width < 454px) {
    .viewer-header[data-doorbell]:has(h2) {
      height: calc(var(--viewer-header-height) + 48px);
      padding-bottom: 48px;
    }
    .viewer-header[data-doorbell] .viewer-heading .camera-title {
      position: absolute;
      inset: auto 60px 4px;
      width: auto;
      text-align: center;
    }
    .viewer-header[data-doorbell] button.toolbar-status { margin-inline: auto; }
    .viewer-header[data-doorbell] .ring-indicator {
      position: absolute;
      right: calc(var(--toolbar-inset) + var(--face-inset));
      bottom: 4px;
    }
  }

  @media (forced-colors: active) {
    #viewer-menu { border: 1px solid CanvasText; }
  }
`;
var td = Object.defineProperty, id = Object.getOwnPropertyDescriptor, $ = (e, t, i, s) => {
  for (var r = s > 1 ? void 0 : s ? id(t, i) : t, n = e.length - 1, o; n >= 0; n--)
    (o = e[n]) && (r = (s ? o(t, i, r) : o(r)) || r);
  return s && r && td(t, i, r), r;
};
function pe(e) {
  return v`<svg viewBox="0 0 24 24" aria-hidden="true"><path d=${e}></path></svg>`;
}
function Ft(e, t, i) {
  const s = i.kind === "snapshot", r = !i.preview && i.kind === "pip" ? i : void 0, n = `icon-button ${t ? "camera-control" : "chrome-action"} ${s ? "more snapshot-camera" : "pip-action"}`, o = c(e, s ? "snapshot.options" : r?.waiting ? "viewer.pip_waiting" : r?.active ? "viewer.pip_exit" : "viewer.pip_enter"), a = pe(s ? nr : r?.active ? Hi : pr);
  return i.preview ? v`<span aria-hidden="true" class=${n} title=${o}>${a}</span>` : i.kind === "snapshot" ? v`<button type="button" class=${n}
    title=${o} aria-label=${o} aria-haspopup="menu" aria-expanded=${String(i.open)}
    aria-controls="viewer-menu" @click=${i.toggle} @keydown=${i.keyDown}>${a}</button>` : v`<button type="button" class=${n} title=${o} aria-label=${o}
    aria-pressed=${String(i.active)} ?disabled=${i.waiting}
    aria-disabled=${String(i.waiting || i.busy)}
    @pointerdown=${(d) => {
    d.button === 0 && !i.waiting && i.prepare();
  }}
    @click=${i.toggle}>${a}</button>`;
}
function Zr(e, t, i, s) {
  const r = (n, o) => {
    const a = jr(n, e);
    return v`<button id="ring-view-tab-${o}" class="mode-button ${o}"
      type="button" role="tab" aria-label=${a} title=${a}
      aria-selected=${String(t === n)} tabindex=${i && t === n ? "0" : "-1"}
      @click=${i ? () => i(n) : void 0} @keydown=${s}>
      ${$a(n)}
    </button>`;
  };
  return v`<div class="mode-switch" role="tablist" aria-label=${c(e, "viewer.camera_view")}>
    ${r("last_recording", "recording")}${r("live", "live")}
  </div>`;
}
function ft(e) {
  if (e?.dashboard_controls) {
    if (e.dashboard_control_layout === "toolbar") return "top";
    if (e.dashboard_control_layout === "bottom") return "bottom";
  }
}
function sd(e, t, i) {
  if (!(!e || i < 2)) {
    if (e < (t ? 430 : 290)) return "all";
    if (i === 3 && e < (t ? 530 : 340)) return "extras";
  }
}
class Qr {
  constructor(t) {
    this.host = t, this.width = 0, this.height = 0, t.addController(this);
  }
  overflow(t, i, s, r, n) {
    const o = Number(s) + Number(r) + Number(n);
    if (t === "toolbar") return sd(this.width, i, o);
    if (!(!i || !this.width || o < 2)) {
      if (t === "overlay")
        return !s && this.height < 190 && this.width < 430 ? "all" : void 0;
      if (this.width < 320) return "all";
      if (o === 3 && this.width < 430) return "extras";
    }
  }
  hostUpdated() {
    const t = this.host.shadowRoot?.querySelector(".viewer-header, .header")?.parentElement ?? void 0;
    this.toolbar === t || typeof ResizeObserver > "u" || (this.hostDisconnected(), t && (this.toolbar = t, this.observer = new ResizeObserver(([i]) => {
      if (!i || i.target !== this.toolbar || !i.contentRect.width) return;
      const s = Math.floor(i.contentRect.width), r = Math.floor(i.contentRect.height);
      s === this.width && r === this.height || (this.height = r, this.width = s, this.host.requestUpdate());
    }), this.observer.observe(t)));
  }
  hostDisconnected() {
    this.observer?.disconnect(), this.toolbar = void 0, this.width = this.height = 0;
  }
}
function rd(e, t, i) {
  const s = c(e, t.label);
  if (!i) return v`<span class="toolbar-status" data-status=${t.state}>${s}</span>`;
  const r = Ws(e, "ui.components.camera-player.show_details", "viewer.stream_details");
  return v`<button type="button" class="toolbar-status" data-status=${t.state}
    title=${r} aria-label=${s + ", " + r} @click=${i}>${s}</button>`;
}
function Gr(e, t, i) {
  const s = "icon-button history " + (t ? "camera-control" : "chrome-action"), r = c(e, "history.title");
  return i ? i === "preview" ? v`<span aria-hidden="true" class=${s} title=${r}>${pe(mi)}</span>` : v`<button type="button" class=${s} title=${r}
        aria-label=${r} @click=${i}>${pe(mi)}</button>` : p;
}
function Xr({
  hass: e,
  title: t,
  activityId: i,
  recordingTime: s,
  status: r,
  details: n,
  bell: o,
  snapshot: a,
  pip: d,
  modes: l,
  expand: h,
  close: u,
  doorbell: m,
  overlay: g,
  history: w,
  overflow: f,
  more: k,
  menu: T
}) {
  const x = !!i || s !== void 0, L = Gr(e, g, w), y = f ? 1 : +(a !== p) + +(d !== p) + +!!w, _ = c(e, "viewer.expand_aria"), U = h ? v`<button class="icon-button ${g ? "camera-control" : "chrome-action"} expand"
    type="button" aria-label=${_} title=${_} @click=${h}>${pe(oo)}</button>` : p, wt = "icon-button overflow " + (g ? "camera-control" : "chrome-action"), Z = c(e, "viewer.more_actions"), Ze = f ? k ? v`<button type="button" class=${wt} title=${Z}
        aria-label=${Z} aria-haspopup="menu" aria-expanded=${String(k.open)} aria-controls="viewer-menu"
        @click=${k.toggle} @keydown=${k.keyDown}>${pe(Vt)}</button>` : v`<span aria-hidden="true" class=${wt} title=${Z}>${pe(Vt)}</span>` : p;
  return g ? v`<header class=${Fe({
    header: !0,
    "without-controls": !h,
    "has-pip": d !== p,
    "camera-actions-one": y === 1,
    "camera-actions-two": y === 2,
    "camera-actions-three": y === 3
  })}>
    ${t || x ? v`<div class="header-copy"><div class="camera-identity">
      ${t ? v`<h2 id="ring-view-dialog-title" title=${t}>${t}</h2>` : p}
      ${x ? v`<ring-view-activity-time dashboard .hass=${e}
        .entityId=${i} .recordingTime=${s}></ring-view-activity-time>` : p}
    </div></div>` : p}
    <div class="header-actions">
      ${o}
      ${!f && y ? v`<div class="camera-actions">${L}${a}${d}</div>` : p}
      ${U}${Ze}
    </div>
    ${l}
  </header>` : v`
    <header class="viewer-header" ?data-doorbell=${m}>
      <div class="viewer-heading">
        ${u ? customElements.get("ha-icon-button") ? v`<ha-icon-button class="chrome-action close" .path=${or}
              .label=${c(e, "viewer.close_aria")} @click=${u}></ha-icon-button>` : v`<button type="button" class="icon-button chrome-action close"
          aria-label=${c(e, "viewer.close_aria")}
          title=${Ws(e, "ui.common.close", "common.close")}
          @click=${u}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 5L19 19M19 5L5 19" fill="none" stroke="currentColor"
              stroke-width="2" stroke-linecap="round"></path>
          </svg>
        </button>` : o}
        ${t || r || x ? v`<div class="camera-title">
          ${t ? v`<h2 id="ring-view-dialog-title" title=${t}>${t}</h2>` : p}
          ${r ? rd(e, r, n) : x ? v`<ring-view-activity-time .hass=${e}
                .entityId=${i} .recordingTime=${s}></ring-view-activity-time>` : p}
        </div>` : p}
        ${u ? o : p}
      </div>
      ${l}
      <div class="viewer-actions">
        ${f ? p : L}${f === "all" ? p : a}${f ? p : d}${U}${Ze}
      </div>
      ${T}
    </header>
  `;
}
function Yr(e, t) {
  const i = c(e, "ring.alert");
  return v`<span class="ring-indicator" role="status" aria-live="polite" aria-label=${i} title=${i}>
    ${ne(t, pe(rr))}
    <span class="sr-only">${i}</span>
  </span>`;
}
function Jr(e, t, i) {
  return v`<div class=${Fe({
    "state-layer": !0,
    "doorbell-alert-layer": !0,
    "with-visitor-controls": t
  })} role="status" aria-live="polite">
    <div class="state-card"><div class="state-actions">
      <button class="action-button camera-control primary" type="button" @click=${i}>
        ${pe(vr)}<span>${c(e, "ring.open_live")}</span>
      </button>
    </div></div>
  </div>`;
}
function Ai(e, t, i, s) {
  const r = !Q(t) && (i || t.dashboard_controls), n = O(e, t, s), o = r && t.two_way_audio && n.talk !== "no" && n.talk !== "offline", a = r && Ir(t, !i, !0), d = r && !!t.live_entity && n.snapshot !== "no" && t.show_snapshot_button;
  return { talk: o, snapshot: d, door: a, liveDoor: a && t.door_control_visibility === "live_only" };
}
let K = class extends G {
  constructor() {
    super(...arguments), this.expanded = !1, this.toolbarSize = new Qr(this), this.talkProbe = new sr(), this.latest = new Wi(this, () => this.watchLatest()), this.keyDown = (e) => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
      e.preventDefault(), e.stopPropagation();
      const t = e.key === "ArrowRight" || e.key === "End";
      this.select?.(t ? "live" : "last_recording"), this.renderRoot.querySelector(t ? ".mode-button.live" : ".mode-button.recording")?.focus();
    };
  }
  watchLatest() {
    this.latest.watch(this.isConnected && (this.expanded || this.config?.dashboard_controls) ? this.hass : void 0, this.config);
  }
  updated() {
    this.watchLatest();
    const e = this.renderRoot.querySelector("dialog");
    e?.isConnected && !e.open && e.showModal();
  }
  render() {
    const { config: e, hass: t, mode: i, expanded: s } = this, r = !Q(e) && (s || e.dashboard_controls), n = s ? void 0 : ft(e), o = i === "live", a = Ai(t, e, s, this.talkProbe.read(t, e, this)), d = o && a.talk, l = a.door && (o || !a.liveDoor), h = !s && !n, u = {
      hass: t,
      modes: r && (Ne(e) || this.latest.item) ? Zr(t, i, this.select, this.keyDown) : p,
      bell: this.ringingUntil ? Yr(t, this.ringingUntil) : p,
      snapshot: o && a.snapshot ? Ft(t, h, { preview: !0, kind: "snapshot" }) : p,
      pip: r && e.show_pip_button ? Ft(t, h, { preview: !0, kind: "pip" }) : p
    }, m = O(t, e).history, g = m || s || r || e.show_name || this.activityId || this.ringingUntil ? Xr({
      overflow: this.toolbarSize.overflow(
        h ? "overlay" : s ? "viewer" : "toolbar",
        u.modes !== p,
        !!m,
        u.snapshot !== p,
        u.pip !== p
      ),
      ...u,
      overlay: h,
      history: m ? "preview" : void 0,
      title: s || e.show_name ? this.cameraName : void 0,
      activityId: o ? void 0 : this.activityId,
      expand: !s && r ? this.toggleViewer ?? (() => {
      }) : void 0,
      close: s ? this.toggleViewer : void 0,
      doorbell: s && (!!e.doorbell_entity || !!this.ringingUntil)
    }) : p, w = v`<div class="body">
      ${s ? v`<img class="poster" src=${this.poster || p} alt=${this.cameraName} @error=${this.posterError}>` : n ? p : g}
      ${this.ringingUntil && e.live_entity && !o ? Jr(t, d || l, () => this.select?.("live")) : p}
      ${qr(t, e, { preview: !0, talk: d, door: l })}
    </div>`;
    return n ? v`<div class="dashboard-toolbar">
      ${n === "top" ? g : p}
      ${w}
      ${n === "bottom" ? g : p}
    </div>` : !s || !this.toggleViewer ? w : v`<dialog class="dialog" aria-label=${c(t, "editor.preview_fullscreen")}
      @cancel=${(f) => {
      f.preventDefault(), this.toggleViewer?.();
    }}
      @keydown=${(f) => f.stopPropagation()}>
      ${g}
      ${w}
    </dialog>`;
  }
};
K.styles = [Wr, X`
    :host, :host([inline]) { display: block; position: absolute; inset: 0; z-index: auto; }
    :host([inline]) .body { background: transparent; }
    dialog.dialog {
      --ring-view-dialog-height-limited-width: calc((100dvh - 34px - var(--viewer-header-height)) * var(--ring-view-aspect-ratio, 16 / 9));
      position: fixed; box-sizing: border-box; padding: 0; margin: 0; max-width: 100vw;
    }
    dialog.dialog::backdrop { background: rgba(0, 0, 0, 0.58); }
    dialog .body { aspect-ratio: var(--ring-view-aspect-ratio, 16 / 9); }
  `];
$([
  A({ attribute: !1 })
], K.prototype, "hass", 2);
$([
  A({ attribute: !1 })
], K.prototype, "config", 2);
$([
  A({ attribute: !1 })
], K.prototype, "mode", 2);
$([
  A({ attribute: !1 })
], K.prototype, "cameraName", 2);
$([
  A({ attribute: !1 })
], K.prototype, "activityId", 2);
$([
  A({ attribute: !1 })
], K.prototype, "poster", 2);
$([
  A({ attribute: !1 })
], K.prototype, "posterError", 2);
$([
  A({ attribute: !1 })
], K.prototype, "expanded", 2);
$([
  A({ attribute: !1 })
], K.prototype, "ringingUntil", 2);
$([
  A({ attribute: !1 })
], K.prototype, "select", 2);
$([
  A({ attribute: !1 })
], K.prototype, "toggleViewer", 2);
K = $([
  ae("ring-view-preview-controls")
], K);
const nd = "ring-view:mode:";
function $r(e) {
  return `${nd}${e.recording_entity}|${e.live_entity}`;
}
function ke(e) {
  if (e.opening_view === "live" || e.opening_view === "last_recording") return e.opening_view;
  const t = e.opening_view === "last_used_or_live" ? "live" : "last_recording";
  try {
    const i = window.localStorage.getItem($r(e));
    return i === "live" || i === "last_recording" ? i : t;
  } catch {
    return t;
  }
}
function od(e, t) {
  if (!(e.opening_view !== "last_used" && e.opening_view !== "last_used_or_live"))
    try {
      window.localStorage.setItem($r(e), t);
    } catch {
    }
}
function ai(e, t, i = Date.now()) {
  const s = It(e), r = e.config?.time_zone;
  let n;
  const o = new Intl.DateTimeFormat(s, { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" }), a = new Intl.DateTimeFormat(s, { timeZone: "UTC", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
  let d;
  if (r && t.some((h) => h.timing && "startMs" in h.timing))
    try {
      d = {
        date: new Intl.DateTimeFormat(s, { timeZone: r, dateStyle: "short" }),
        time: new Intl.DateTimeFormat(s, { timeZone: r, timeStyle: "medium", hourCycle: "h23" })
      };
    } catch {
    }
  const l = t.map((h) => {
    const u = Rr(h);
    if (Number.isFinite(u)) {
      if (n === void 0)
        try {
          const g = new Intl.DateTimeFormat("en-CA", { timeZone: r, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(i), w = (f) => g.find((k) => k.type === f)?.value ?? "";
          n = N(w("year") + w("month") + w("day") + "000000");
        } catch {
          n = NaN;
        }
      const m = n === u ? c(e, "history.today") : n - u === 864e5 ? c(e, "history.yesterday") : new Date(n).getUTCFullYear() === new Date(u).getUTCFullYear() ? o.format(u) : new Date(u).toLocaleDateString(s, { timeZone: "UTC", dateStyle: "long" });
      return { item: h, label: m, order: u, day: !0 };
    }
    if (h.video && h.id.startsWith("media-source://reolink/FILE|")) {
      const m = h.id.split("|"), g = N(m[5] ?? ""), w = N(m[6] ?? "");
      if (m.length === 7 && w > g)
        return { item: h, label: a.format(g), detail: ks((w - g) / 1e3), order: g };
    }
    if (h.video && !h.ongoing && h.timing) {
      const m = h.timing, g = ks(m.seconds);
      if ("clock" in m)
        return { item: h, label: m.clock, detail: g, supporting: m.date + " · " + m.description };
      if (d) {
        const { startMs: w, description: f } = m;
        return {
          item: h,
          label: d.time.format(w),
          detail: g,
          supporting: [d.date.format(w), f].filter(Boolean).join(" · "),
          order: w
        };
      }
    }
    return { item: h, label: h.title, order: h.started === void 0 ? void 0 : h.started * 1e3 };
  });
  return l.every((h) => Number.isFinite(h.order) && h.day === l[0]?.day) ? l.sort((h, u) => u.order - h.order) : l;
}
var ad = Object.defineProperty, dd = Object.getOwnPropertyDescriptor, Ke = (e, t, i, s) => {
  for (var r = s > 1 ? void 0 : s ? dd(t, i) : t, n = e.length - 1, o; n >= 0; n--)
    (o = e[n]) && (r = (s ? o(t, i, r) : o(r)) || r);
  return s && r && ad(t, i, r), r;
};
const st = /* @__PURE__ */ new Set();
let Rt = 0;
function cd() {
  for (; Rt < 3 && st.size; ) {
    const e = st.values().next().value;
    st.delete(e), e();
  }
}
let fe = class extends G {
  constructor() {
    super(...arguments), this.url = "", this.compact = !1, this.start = () => {
      const e = Xt(this.hass, this.url);
      if (!e || !this.isConnected) return;
      const { pathname: t, search: i } = new URL(e);
      if (t.startsWith("//")) return;
      const s = t + i;
      if (!this.compact && customElements.get("ha-media-browser-thumbnail")) {
        this.nativePath = s;
        return;
      }
      if (!this.hass.fetchWithAuth) return;
      if (Rt >= 3) {
        st.add(this.start);
        return;
      }
      const r = this.request = new AbortController();
      Rt++, this.fetchImage(s, r.signal).finally(() => {
        Rt--, cd();
      });
    };
  }
  connectedCallback() {
    super.connectedCallback(), this.hasUpdated && this.watch();
  }
  disconnectedCallback() {
    this.reset(), super.disconnectedCallback();
  }
  willUpdate(e) {
    (e.has("url") || e.has("compact")) && this.watch();
  }
  reset() {
    this.observer?.disconnect(), st.delete(this.start), this.request?.abort(), this.source && URL.revokeObjectURL(this.source), this.removeAttribute("loaded"), this.source = this.nativePath = void 0;
  }
  watch() {
    if (this.reset(), !(!this.isConnected || !this.url)) {
      if (typeof IntersectionObserver > "u") return this.start();
      this.observer = new IntersectionObserver((e) => {
        !e.some((t) => t.isIntersecting) || !this.isConnected || (this.observer?.disconnect(), this.start());
      }), this.observer.observe(this);
    }
  }
  async fetchImage(e, t) {
    try {
      const i = await this.hass.fetchWithAuth(e, { signal: t });
      if (!i.ok || t.aborted) return;
      const s = await i.blob();
      !t.aborted && s.type.startsWith("image/") && (this.source = URL.createObjectURL(s));
    } catch {
    }
  }
  render() {
    return this.nativePath ? v`<ha-media-browser-thumbnail .url=${this.nativePath}></ha-media-browser-thumbnail>` : this.source ? v`<img alt="" src=${this.source}
      @load=${this.imageLoaded} @error=${this.reset}>` : p;
  }
  imageLoaded(e) {
    const t = e.currentTarget;
    this.isConnected && t.currentSrc === this.source && t.naturalWidth && this.setAttribute("loaded", "");
  }
};
fe.styles = X`
    :host {display:block;position:absolute;inset:0;--ha-media-browser-thumbnail-fit:cover}
    img {display:block;width:100%;height:100%;object-fit:cover}
  `;
Ke([
  A({ attribute: !1 })
], fe.prototype, "hass", 2);
Ke([
  A({ attribute: !1 })
], fe.prototype, "url", 2);
Ke([
  A({ attribute: !1 })
], fe.prototype, "compact", 2);
Ke([
  b()
], fe.prototype, "source", 2);
Ke([
  b()
], fe.prototype, "nativePath", 2);
fe = Ke([
  ae("ring-view-history-thumbnail")
], fe);
var ld = Object.defineProperty, hd = Object.getOwnPropertyDescriptor, D = (e, t, i, s) => {
  for (var r = s > 1 ? void 0 : s ? hd(t, i) : t, n = e.length - 1, o; n >= 0; n--)
    (o = e[n]) && (r = (s ? o(t, i, r) : o(r)) || r);
  return s && r && ld(t, i, r), r;
};
const Xe = 24, Le = (e) => v`<svg aria-hidden="true" viewBox="0 0 24 24"><path d=${e}></path></svg>`;
let I = class extends G {
  constructor() {
    super(...arguments), this.fromDashboard = !1, this.nativeDialog = !1, this.parents = [], this.qualities = [], this.path = [], this.list = [], this.loading = !0, this.failed = !1, this.query = "", this.count = Xe, this.generation = 0, this.scoped = !1, this.all = !1, this.scrollPosition = 0, this.t = (e) => c(this.hass, e), this.back = () => {
      if (this.cancel(), this.failed = !1, this.selection)
        this.selection.video && this.dispatchEvent(new Event("history-return")), this.selection = void 0, this.playback = void 0, this.list.length || this.load(), this.updateComplete.then(() => this.renderRoot.querySelector(".library")?.scrollTo?.(0, this.scrollPosition));
      else if (this.path.length) {
        this.path = this.path.slice(0, -1);
        const e = this.parents.pop();
        this.list = e.list, this.query = e.query, this.count = e.count, this.updateComplete.then(() => this.renderRoot.querySelector(".library")?.scrollTo?.(0, e.top));
      } else if (this.all) {
        this.switchScope();
        return;
      } else {
        this.exit();
        return;
      }
      this.focusBack();
    }, this.tile = (e) => v`<button class="item image" type="button" @click=${() => this.open(e)}>
    <span class="thumb">${Le(e.folder ? os : gi)}
      ${this.thumbnail(e)}</span>
    <span class="name">${e.title}</span>
    ${e.date ? v`<time datetime=${e.date}>${customElements.get("ha-relative-time") ? v`<ha-relative-time .datetime=${e.date}></ha-relative-time>` : new Date(e.date).toLocaleString(this.hass.language)}</time>` : p}
  </button>`, this.row = ({ item: e, label: t, detail: i, day: s, supporting: r }) => {
      const n = customElements.get("ha-list-item-button"), o = v`<span slot="headline" class="name">${t}</span>`, a = r ? v`<span slot="supporting-text">${r}</span>` : p, d = s ? eo : e.folder ? os : gi, l = v`<span slot="start" class="graphic" aria-hidden="true">
        ${customElements.get("ha-svg-icon") ? v`<ha-svg-icon .path=${d}></ha-svg-icon>` : Le(d)}
        ${s ? p : this.thumbnail(e, !0)}
      </span>${n || !r ? v`${o}${a}` : v`<span class="row-text">${o}${a}</span>`}${e.folder || i ? v`<span slot="end" class="meta">${e.folder ? Le(so) : i}</span>` : p}`, h = i ? [`${this.t("history.start_time")} ${t}`, r, `${this.t("history.duration")} ${i}`].filter(Boolean).join(", ") : p;
      return n ? v`<ha-list-item-button class="item" aria-label=${h} title=${e.title}
          @click=${() => this.open(e)}>${l}</ha-list-item-button>` : v`<button class="item row" type="button" aria-label=${h} title=${e.title}
          @click=${() => this.open(e)}>${l}</button>`;
    }, this.switchScope = () => {
      this.all = !this.all, this.reloadRoot();
    }, this.selectOption = (e) => {
      if (this.selection) {
        e === "download" && this.snapshots?.download?.(), e === "save" && this.snapshots?.save?.();
        return;
      }
      if (e === "scope") return this.switchScope();
      e === this.quality?.id || !this.qualities.some((t) => t.id === e) || (this.requestedQuality = e, this.reloadRoot());
    }, this.filter = (e) => {
      this.query = e.currentTarget.value, this.count = Xe, this.renderRoot.querySelector(".library")?.scrollTo?.(0, 0);
    }, this.showMore = async () => {
      const e = this.renderRoot.querySelectorAll(".library .item").length;
      this.count += Xe, await this.updateComplete, this.renderRoot.querySelectorAll(".library .item")[e]?.focus();
    }, this.close = () => this.dispatchEvent(new Event("history-close"));
  }
  route() {
    return this.channel ? [this.channel, ...this.quality ? [this.quality] : [], ...this.path] : this.path;
  }
  firstUpdated() {
    this.focusBack(), queueMicrotask(() => {
      this.isConnected && this.load();
    });
  }
  disconnectedCallback() {
    this.cancel(), super.disconnectedCallback();
  }
  cancel() {
    ++this.generation, window.clearTimeout(this.timer), this.loading = !1;
  }
  cycleFocus(e) {
    const t = Array.from(this.renderRoot.querySelectorAll(
      "button:not([disabled]), ha-icon-button, ha-button:not([disabled]), summary, ha-list-item-button, ha-input-search, input"
    )).filter((s) => s.getClientRects().length);
    t.push(...this.querySelectorAll("video[controls], ha-hls-player[controls], ha-button, button"));
    const i = this.shadowRoot?.activeElement ?? this.querySelector(":focus");
    (!i || (e.shiftKey ? i === t[0] : i === t.at(-1))) && (e.preventDefault(), (e.shiftKey ? t.at(-1) : t[0])?.focus());
  }
  async focusBack() {
    await this.updateComplete, this.renderRoot.querySelector(".back")?.focus({ preventScroll: !0 });
  }
  async load() {
    this.cancel();
    const e = this.generation;
    this.failed = !1, this.loading = !0, this.playback = void 0, this.timer = window.setTimeout(() => {
      this.cancel(), this.failed = !0;
    }, 2e4);
    try {
      if (this.selection) {
        const t = await bi(this.hass, this.selection);
        if (t.kind !== "image") throw new Error("Expected image");
        e === this.generation && (this.playback = t);
      } else {
        const { history: t, historyId: i, archive: s } = O(this.hass, this.config), r = this.path.at(-1)?.id ?? t;
        if (!r) throw new Error("No source");
        let n = await Ce(this.hass, r);
        if (e !== this.generation) return;
        const o = !this.path.length;
        o && (this.channel = this.quality = void 0, this.qualities = [], this.scoped = !1);
        const a = o && !this.all && !this.config.history_source;
        if (o && t === "media-source://frigate") {
          const h = Cr(this.hass, a ? i : "", n);
          this.scoped = h.scoped, n = h.items;
        }
        const d = t === "media-source://unifiprotect" ? oa(this.hass, this.config, n, this.t("history.ring")) : void 0, l = a && (s.platform === "reolink" || s.platform === "unifiprotect") ? _r(this.hass, this.config, n) : void 0;
        if (l)
          try {
            const h = await Ce(this.hass, l.id);
            if (e !== this.generation) return;
            this.channel = l, this.scoped = !0, n = h;
            const u = Lr(l, h, this.hass.entities?.[i]?.translation_key);
            if (u) {
              const m = u.choices.find((g) => g.id === this.requestedQuality) ?? u.preferred;
              try {
                const g = await Ce(this.hass, m.id);
                if (e !== this.generation) return;
                this.qualities = u.choices, this.quality = m, n = g;
              } catch {
                if (e !== this.generation) return;
              }
            }
          } catch {
            if (e !== this.generation) return;
          }
        this.list = d ? [d, ...n] : n, d && bi(this.hass, { id: d.thumbnailId, title: d.title }).then((h) => {
          e === this.generation && h.kind === "image" && (this.list = [{ ...d, thumbnail: h.url }, ...n]);
        }).catch(() => {
        });
      }
    } catch {
      e === this.generation && (this.failed = !0);
    } finally {
      e === this.generation && (window.clearTimeout(this.timer), this.loading = !1);
    }
  }
  open(e) {
    if (e.folder)
      this.parents.push({
        list: this.list,
        query: this.query,
        count: this.count,
        top: this.renderRoot.querySelector(".library")?.scrollTop ?? 0
      }), this.path = [...this.path, e], this.list = [], this.count = Xe, this.query = "";
    else if (this.scrollPosition = this.renderRoot.querySelector(".library")?.scrollTop ?? 0, this.selection = e, e.video) {
      this.dispatchEvent(new CustomEvent("history-play", { detail: { item: e, path: this.route() } })), this.focusBack();
      return;
    }
    this.load(), this.focusBack();
  }
  image(e) {
    const t = this.generation;
    return v`<div class="playback">${ne(e, v`<img src=${e.url} alt=${this.selection?.title || ""}
      @error=${() => {
      t === this.generation && (this.failed = !0);
    }}>`)}</div>`;
  }
  thumbnail(e, t = !1) {
    return e.thumbnail ? ne(e.thumbnail, v`<ring-view-history-thumbnail
      .hass=${this.hass} .compact=${t} .url=${e.thumbnail}></ring-view-history-thumbnail>`) : p;
  }
  columnLabels() {
    const e = v`<span slot="start" class="graphic"></span>
      <span slot="headline" class="name">${this.t("history.start_time")}</span>
      <span slot="end">${this.t("history.duration")}</span>`;
    return customElements.get("ha-row-item") && customElements.get("ha-list-item-button") ? v`<ha-row-item class="columns" aria-hidden="true">${e}</ha-row-item>` : v`<div class="columns row" aria-hidden="true">${e}</div>`;
  }
  reloadRoot() {
    this.list = [], this.query = "", this.count = Xe, this.load(), this.focusBack();
  }
  menuActive(e) {
    if (this.renderRoot.querySelector("ha-dropdown")?.open) return !0;
    const t = this.renderRoot.querySelector("details[open]");
    return t && e.key === "Escape" ? (e.preventDefault(), e.stopPropagation(), t.open = !1, t.querySelector("summary")?.focus(), !0) : !1;
  }
  options(e) {
    const t = this.t("viewer.more_actions"), i = [];
    return this.selection?.video ? (this.snapshots?.download && i.push({ value: "download", icon: cr, text: this.t("snapshot.download") }), this.snapshots?.save && i.push({ value: "save", icon: ar, text: this.t("snapshot.save_named") })) : !this.selection && !this.path.length && (this.scoped || this.all) && (i.push({ value: "scope", icon: io, text: this.t(this.all ? "history.folders" : "history.all") }), !this.all && this.qualities.length > 1 && i.push(...this.qualities.map((s) => ({
      value: s.id,
      text: s.title,
      icon: s.id.endsWith("|sub") ? ho : lo,
      selected: s === this.quality
    })))), i.length ? customElements.get("ha-dropdown") && customElements.get("ha-dropdown-item") ? v`<ha-dropdown slot=${e} placement="bottom-end"
        @wa-select=${(s) => this.selectOption(s.detail.item.value)}>
        <ha-icon-button slot="trigger" class="options" .path=${Vt} .label=${t}></ha-icon-button>
        ${i.map((s, r) => v`${r === 1 && !this.selection ? v`<hr>` : p}
          <ha-dropdown-item .value=${s.value} aria-current=${s.selected ? "true" : p}>
            <ha-svg-icon slot="icon" .path=${s.icon}></ha-svg-icon>${s.text}
          </ha-dropdown-item>`)}
      </ha-dropdown>` : v`<details slot=${e} @focusout=${(s) => {
      const r = s.currentTarget;
      s.relatedTarget && !r.contains(s.relatedTarget) && (r.open = !1);
    }}><summary class="options" aria-label=${t}>${Le(Vt)}</summary>
      <div class="choices">${i.map((s, r) => v`${r === 1 && !this.selection ? v`<hr>` : p}
        <button type="button" aria-current=${s.selected ? "true" : p}
        @click=${(n) => {
      n.currentTarget.closest("details").open = !1, this.selectOption(s.value);
    }}>${Le(s.icon)}${s.text}</button>`)}</div>
    </details>` : p;
  }
  search() {
    const e = this.t("history.search");
    return customElements.get("ha-input-search") ? v`<ha-input-search aria-label=${e} .placeholder=${e} .value=${this.query}
          @input=${this.filter} @wa-clear=${this.filter}></ha-input-search>` : v`<input type="search" aria-label=${e} placeholder=${e} .value=${this.query} @input=${this.filter}>`;
  }
  rows(e) {
    const t = e.map(this.row);
    return customElements.get("ha-list-base") && customElements.get("ha-list-item-button") ? v`<ha-list-base>${t}</ha-list-base>` : t;
  }
  moreButton() {
    const e = this.t("history.more");
    return v`<div class="show-more">
      ${customElements.get("ha-button") ? v`<ha-button appearance="plain" @click=${this.showMore}>${e}</ha-button>` : v`<button type="button" @click=${this.showMore}>${e}</button>`}
    </div>`;
  }
  library() {
    const e = this.path.length || this.all ? [] : na(this.hass, this.config), t = this.query.toLowerCase().trim(), i = ai(this.hass, this.list), s = t ? i.filter((l) => [l.label, l.supporting, l.detail, l.item.title].join(" ").toLowerCase().includes(t)) : i, r = this.list.length > 0 && this.list.every((l) => !l.folder && !l.video && l.thumbnail), n = s.slice(0, this.count), o = i.length >= 10 && i.some(({ item: l, label: h, detail: u, supporting: m }) => m || l.folder || !l.video || !u && !/^\d{1,2}:\d{2}(?::\d{2})?(?:\s+\d+:\d{2}:\d{2})?$/.test(h.trim())), a = !this.loading && !this.failed, d = a && s.length > 0 && i.every((l) => !!l.detail);
    return v`${a && o ? this.search() : p}
      <div class="rows">
        ${d ? this.columnLabels() : p}
        <div class="library" aria-busy=${String(this.loading)}>
          ${e.length ? v`<h3>${this.t("history.latest")}</h3><div class="grid">${e.map(this.tile)}</div>` : p}
          ${this.loading ? this.spinner() : this.failed ? this.failure() : v`
            ${s.length ? r ? v`<div class="grid">${n.map((l) => this.tile(l.item))}</div>` : this.rows(n) : v`<p class="message" role="status">${this.t(t ? "history.no_results" : "history.empty")}</p>`}
            ${s.length > this.count ? this.moreButton() : p}
          `}
        </div>
      </div>`;
  }
  spinner() {
    return v`<div class="message" role="status">${customElements.get("ha-spinner") ? v`<ha-spinner></ha-spinner>` : this.t("history.loading")}</div>`;
  }
  failure() {
    return v`<div class="message" role="alert">${this.t("history.failed")}
      <ha-button @click=${() => {
      this.load();
    }}>${this.t("history.retry")}</ha-button></div>`;
  }
  control(e, t, i, s = !1) {
    const r = this.nativeDialog ? s ? "headerNavigationIcon" : "headerActionItems" : s ? "navigationIcon" : "actionItems", n = s ? "back" : "exit";
    return customElements.get("ha-icon-button") ? v`<ha-icon-button class=${n} slot=${r} .path=${e} .label=${t} @click=${i}></ha-icon-button>` : v`<button type="button" class=${n} slot=${r} aria-label=${t} @click=${i}>${Le(e)}</button>`;
  }
  updated() {
    this.toggleAttribute("playing", !!this.selection);
  }
  render() {
    const e = this.selection ?? this.path.at(-1), t = e && ai(this.hass, [e])[0], i = this.selection?.video && this.path.at(-1), s = i && ai(this.hass, [i])[0], r = t && s && s.day && t.detail ? s.label + " · " + t.label : t?.supporting ? t.item.title : t?.label ?? this.t("history.recordings"), n = this.hass.states[O(this.hass, this.config).historyId], o = this.path.find((u) => u.camera), a = o?.camera ? this.hass.states[o.camera]?.attributes.friendly_name || o.title : this.all ? this.t("history.all") : this.scoped ? n?.attributes.friendly_name || this.channel?.title : void 0, d = this.control($n, this.t(e || this.all ? "history.back" : this.fromDashboard ? "history.dashboard" : "history.exit"), this.back, !0), l = this.control(or, this.t("viewer.close_aria"), this.close), h = this.selection?.video ? v`<slot></slot>` : this.selection ? this.failed ? this.failure() : this.playback ? this.image(this.playback) : this.spinner() : this.library();
    return this.nativeDialog ? v`<ha-dialog open flexcontent .headerTitle=${r} .headerSubtitle=${a}
        width=${this.selection ? "large" : "medium"}
        @closed=${(u) => {
      u.target === u.currentTarget && u.target.isConnected && this.close();
    }}>
        ${d}${this.options("headerActionItems")}${l}${h}
      </ha-dialog>` : v`<ha-dialog-header>
      ${d}<span slot="title" title=${r}>${r}</span>
      ${a ? v`<span slot="subtitle">${a}</span>` : p}
      ${this.options("actionItems")}${l}
    </ha-dialog-header>${h}`;
  }
};
I.styles = X`
    :host {
      --library-height:min(72dvh, 560px);
      display:flex; flex-direction:column; min-height:0; width:100%;
      color:var(--primary-text-color);
    }
    :host([playing]) { --library-height:min(86dvh,900px); }
    ha-dialog { --dialog-content-padding:0; }
    @media (min-width:451px) and (min-height:501px) {
      ha-dialog { --ha-dialog-min-height:var(--library-height); --ha-dialog-max-height:var(--library-height); }
    }
    :host { height:var(--library-height); }
    @media (max-width:600px), (max-height:500px) {
      :host { height:100%; }
    }
    ha-dialog-header { flex:none; }
    ha-dialog-header:not(:defined) {display:flex; align-items:center; gap:var(--ha-space-3,12px); padding:var(--ha-space-3,12px)}
    [slot=title], [slot=subtitle] { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    [slot=title] { flex:1; }
    [slot=subtitle], .meta, .graphic, time { color:var(--secondary-text-color); }
    .rows {display:flex;flex-direction:column;flex:1;min-height:0;}
    .library { flex:1; min-height:0; overflow:auto; overscroll-behavior:contain; padding-block-end:var(--ha-space-3,12px); }
    h3 { font:var(--ha-font-body-m,inherit); margin:0 0 var(--ha-space-3,12px); }
    .grid { display:grid; gap:var(--ha-space-3,12px); grid-template-columns:repeat(auto-fill,minmax(min(150px,100%),1fr)); margin-block-end:var(--ha-space-4,16px); }
    button, input, summary {font:inherit; color:inherit; background:none; border:none; cursor:pointer;}
    input, ha-input-search {flex:none; margin:0 var(--ha-space-4,16px) var(--ha-space-3,12px);}
    input {cursor:text; background:var(--secondary-background-color);padding:var(--ha-space-3,12px);}
    .row, .choices button {display:flex;align-items:center;text-align:start;width:100%;min-height:48px;
      gap:var(--ha-space-4,16px);padding:var(--ha-space-2,8px) var(--ha-space-3,12px);}
    /* HA rows already include their own horizontal inset. Keep the grid gutter. */
    h3, .grid {margin-inline:var(--ha-space-3,12px);}
    .row {box-sizing:border-box;min-height:var(--ha-row-item-min-height,48px);padding-inline:var(--ha-space-4,16px);}
    /* Match ha-data-table's fixed header without nesting a second virtual scroller.
       The HA list keeps keyboard navigation and the dialog owns scroll restoration. */
    .columns {
      flex:none; --ha-row-item-min-height:56px;
      border-block-end:1px solid var(--divider-color);
    }
    .columns span {
      color:var(--primary-text-color);
      font-size:var(--ha-font-size-s,0.875rem);
      font-weight:var(--ha-font-weight-medium,500);
    }
    .columns + .library {--ha-row-item-min-height:var(--data-table-row-height,52px);font-variant-numeric:tabular-nums;}
    .columns + .library :is(.item + .item, .show-more) {border-block-start:var(--data-table-row-border-width,1px) solid var(--divider-color);}
    /* The scroller supplies the bottom inset. Grids already have an end margin. */
    .show-more {display:flex;justify-content:center;padding-inline:var(--ha-space-4,16px);}
    :not(.grid) + .show-more {padding-block-start:var(--ha-space-3,12px);}
    .show-more > * {scroll-margin-block:var(--ha-space-3,12px);}
    .show-more button {min-height:var(--ha-button-height,40px);padding-inline:var(--ha-space-4,16px);color:var(--primary-color);}
    .columns + .library .meta {color:var(--primary-text-color);}
    button.row:hover, .choices button:hover {background:var(--secondary-background-color);}
    .row .name, .row-text { flex:1; min-width:0; }
    .row-text { display:flex; flex-direction:column; }
    .row-text [slot=supporting-text] {
      color:var(--secondary-text-color); font-size:var(--ha-font-size-s,12px);
      overflow:hidden; white-space:nowrap; text-overflow:ellipsis;
    }
    .graphic, .meta { display:grid; place-items:center; position:relative; }
    .graphic {width:24px;flex:none;justify-items:start;}
    /* Keep one start column for mixed results. An empty preview costs no space. */
    .rows:has(.graphic ring-view-history-thumbnail[loaded]) .graphic {width:56px;}
    .graphic:has([loaded]) > :is(svg,ha-svg-icon) {visibility:hidden;}
    .graphic ring-view-history-thumbnail {visibility:hidden;}
    .graphic ring-view-history-thumbnail[loaded] {visibility:visible;inset-block:auto;aspect-ratio:16/9;width:100%;align-self:center;}
    .image {text-align:start; display:flex; flex-direction:column; min-width:0; gap:var(--ha-space-1,4px); padding:0;}
    .thumb {position:relative; width:100%; aspect-ratio:16/9; overflow:hidden; display:grid; place-items:center;
      border-radius:var(--ha-border-radius-md,var(--ha-card-border-radius)); background:var(--secondary-background-color);}
    .image:hover .thumb {outline:2px solid var(--primary-color);outline-offset:-2px}
    .name {overflow-wrap:anywhere}
    time {font-size:var(--ha-font-size-s)}
    svg {width:24px; height:24px;fill:currentColor;}
    summary {display:grid;place-items:center;min-height:44px;min-width:44px;list-style:none}
    summary::-webkit-details-marker {display:none}
    .choices {position:absolute;z-index:2;inset-inline-end:var(--ha-space-3,12px);width:max-content;
      max-height:60dvh;overflow:auto;background:var(--card-background-color,#fff);box-shadow:var(--ha-card-box-shadow,0 2px 8px #0003);}
    .library[aria-busy=true] {padding-block-end:0;display:flex;flex-direction:column;}
    .library[aria-busy=true] .message {flex:1;min-height:0;}
    hr {border:none;border-block-start:1px solid var(--divider-color);}
    [aria-current=true] {color:var(--primary-color);}
    [aria-current=true] ha-svg-icon {color:currentColor;}
    .message {display:flex; align-items:center; justify-content:center; flex-wrap:wrap; gap:var(--ha-space-3,12px);padding:var(--ha-space-3,12px);}
    .message {box-sizing:border-box;min-height:100%;margin:0}
    .grid + .message {min-height:0}

    slot {display:contents;}
    .playback {position:relative;background:black;min-height:0; flex:1; display:flex; flex-direction:column}
    .playback > img {min-height:0;overflow:hidden; width:100%; object-fit:contain; background:black; flex:1;}
  `;
D([
  A({ attribute: !1 })
], I.prototype, "hass", 2);
D([
  A({ attribute: !1 })
], I.prototype, "config", 2);
D([
  A({ attribute: !1 })
], I.prototype, "exit", 2);
D([
  A({ attribute: !1 })
], I.prototype, "fromDashboard", 2);
D([
  A({ attribute: !1 })
], I.prototype, "nativeDialog", 2);
D([
  b()
], I.prototype, "quality", 2);
D([
  b()
], I.prototype, "qualities", 2);
D([
  A({ attribute: !1 })
], I.prototype, "snapshots", 2);
D([
  b()
], I.prototype, "path", 2);
D([
  b()
], I.prototype, "list", 2);
D([
  b()
], I.prototype, "selection", 2);
D([
  b()
], I.prototype, "playback", 2);
D([
  b()
], I.prototype, "loading", 2);
D([
  b()
], I.prototype, "failed", 2);
D([
  b()
], I.prototype, "query", 2);
D([
  b()
], I.prototype, "count", 2);
D([
  b()
], I.prototype, "scoped", 2);
D([
  b()
], I.prototype, "all", 2);
I = D([
  ae("ring-view-history")
], I);
const ud = {
  unavailable: "viewer.badge_unavailable",
  live: "viewer.badge_disconnected",
  recording: "viewer.recording_unavailable_short"
};
function di(e, {
  kind: t,
  retry: i,
  detail: s,
  alternate: r
}) {
  const n = t === "unavailable";
  return v`
    <div class="state-layer blocking-state playback-error ${n ? "unavailable-state" : "error-state"}">
      <div class="state-card">
        <div class="state-title" data-status=${n ? "unavailable" : "disconnected"}
          role=${n ? "status" : "alert"} aria-atomic="true"
          aria-describedby=${s ? "playback-detail" : p}>${c(e, ud[t])}</div>
        ${s ? v`<div id="playback-detail" class="state-detail">${s}</div>` : p}
        <div class="state-actions">
          <button class="action-button camera-control primary" type="button" @click=${i}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d=${uo}></path></svg>
            <span>${c(e, "common.retry")}</span>
          </button>
          ${r}
        </div>
      </div>
    </div>
  `;
}
class pd {
  constructor(t, i, s, r, n) {
    this.host = t, this.eligible = i, this.unavailable = s, this.resume = r, this.timedOut = n, this.tryResume = () => {
      if (!this.waiting || !this.eligible()) return;
      const o = this.host.hass?.connection;
      this.connection !== o && (this.connection?.removeEventListener?.("ready", this.ready), this.connection = o, o?.addEventListener?.("ready", this.ready)), !(document.hidden || o?.connected === !1 || this.host.config?.two_way_audio && !o || this.unavailable()) && (this.clear(), this.phase = "attempting", this.resume());
    }, this.ready = () => {
      queueMicrotask(this.tryResume);
    };
  }
  get waiting() {
    return this.phase === "waiting";
  }
  get attempting() {
    return this.phase === "attempting";
  }
  get waitingForCamera() {
    return this.timer !== void 0;
  }
  wait(t = !1) {
    this.phase = "waiting", !(!t || this.waitingForCamera) && (this.timer = window.setTimeout(() => {
      this.clear(), this.timedOut();
    }, 3e4), this.host.requestUpdate());
  }
  clear() {
    this.waitingForCamera && (window.clearTimeout(this.timer), this.timer = void 0, this.host.requestUpdate()), this.phase = void 0, this.connection?.removeEventListener?.("ready", this.ready), this.connection = void 0;
  }
}
const en = 7e4, vd = 1250;
class md {
  constructor(t) {
    this.current = t, this.waitingForClipUrl = !1, this.started = /* @__PURE__ */ new WeakSet();
  }
  resetClip(t = !1) {
    this.waitingForClipUrl = !1, this.activeClip = void 0, t && (this.supersededClipUrl = void 0);
  }
  stale(t) {
    return this.supersededClipUrl ? Y(t) === this.supersededClipUrl ? !0 : (he(t) && (this.supersededClipUrl = void 0), !1) : !1;
  }
  source(t, i, s, r, n) {
    const o = re(s), a = `${t}:${i}:${o ?? ""}`;
    let d = Y(s);
    return o && this.activeClip?.key === a && r && this.started.has(r) ? d = this.activeClip.url : d && !this.waitingForClipUrl && n && (this.activeClip = { key: a, url: d, event: o }), { clipKey: a, fallbackUrl: d };
  }
  // An Event Select can publish a new ID while still advertising the previous URL.
  transition(t) {
    const i = this.activeClip, s = this.current();
    if (!this.waitingForClipUrl && !i?.event || !s) return;
    const r = s.states[t];
    if (R(r) || !(J(s, t) || s.entities?.[t]?.platform === "ring")) return;
    const n = re(r);
    if (!(!this.waitingForClipUrl && (!n || n === i?.event))) {
      if (n && he(r) && Y(r) !== (this.supersededClipUrl ?? i?.url))
        return this.supersededClipUrl = void 0, "restart";
      if (!this.waitingForClipUrl)
        return this.supersededClipUrl = i?.url, "wait";
    }
  }
  select(t, i, s, r, n) {
    const o = et(t.states[i]), a = this.waitForRecordingUpdate(i, s, r, o), d = this.pendingRecordingUpdate;
    return Promise.resolve().then(() => {
      if (d === this.pendingRecordingUpdate)
        return t.callService("select", "select_option", { option: s }, { entity_id: i });
    }).then(() => {
      !n || d !== this.pendingRecordingUpdate || (d.settleTimer = window.setTimeout(() => {
        const l = this.current()?.states[i];
        d === this.pendingRecordingUpdate && l?.state.trim() === s && he(l) && et(l) === o && this.finish("unchanged");
      }, vd));
    }).catch(() => {
      d === this.pendingRecordingUpdate && this.finish("failed");
    }), a;
  }
  waitForRecordingUpdate(t, i, s, r) {
    return this.finish("cancelled"), new Promise((n) => {
      const o = window.setTimeout(() => {
        this.finish("timeout");
      }, en), a = this.current()?.states[t];
      this.pendingRecordingUpdate = {
        entityId: t,
        baseline: r,
        option: i,
        requireNewEvent: s,
        timer: o,
        resolve: n,
        url: Y(a),
        event: re(a)
      };
    });
  }
  observeUpdate() {
    const t = this.pendingRecordingUpdate;
    if (!t) return;
    const i = this.current()?.states[t.entityId], s = et(i);
    i?.state.trim() === t.option && s !== void 0 && s !== t.baseline && Y(i) !== t.url && (!t.event || !t.requireNewEvent || re(i) && re(i) !== t.event) && he(i) && this.finish("updated");
  }
  finish(t) {
    const i = this.pendingRecordingUpdate;
    i && (this.pendingRecordingUpdate = void 0, window.clearTimeout(i.timer), i.settleTimer !== void 0 && window.clearTimeout(i.settleTimer), i.resolve(t));
  }
}
const gd = 1600, ci = /* @__PURE__ */ new WeakMap(), St = new EventTarget(), fd = 2e3, bd = 3e3;
class yd {
  constructor(t, i, s) {
    this.host = t, this.restoreBlocked = i, this.doorWaitingForLiveVideo = s, this.refresh = () => {
      this.host.config?.door_entity && this.host.requestUpdate();
    }, this._status = "idle", this.doorKeyboardPressed = !1, this.doorActionToken = 0, this.pointerDown = (r) => {
      !this.host.config?.door_hold_to_activate || r.button !== 0 || !r.isPrimary || this.doorPointerId !== void 0 || this.disabled() || (r.preventDefault(), r.currentTarget?.setPointerCapture?.(r.pointerId), this.doorPointerId = r.pointerId, this.beginDoorHold());
    }, this.pointerEnd = (r) => {
      this.doorPointerId === r.pointerId && (this.doorPointerId = void 0, this.cancelHold());
    }, this.keyDown = (r) => {
      !this.host.config?.door_hold_to_activate || ![" ", "Enter"].includes(r.key) || r.repeat || this.doorKeyboardPressed || this.disabled() || (r.preventDefault(), this.doorKeyboardPressed = !0, this.beginDoorHold());
    }, this.keyUp = (r) => {
      ![" ", "Enter"].includes(r.key) || !this.doorKeyboardPressed || (r.preventDefault(), this.doorKeyboardPressed = !1, this.cancelHold());
    }, this.blur = () => {
      this.doorKeyboardPressed && this.cancelHold();
    }, this.click = () => {
      this.host.config?.door_hold_to_activate || this.disabled() || this.executeDoorAction();
    };
  }
  connect() {
    St.addEventListener("change", this.refresh);
  }
  disconnect() {
    St.removeEventListener("change", this.refresh);
  }
  get status() {
    return this._status;
  }
  set status(t) {
    this._status !== t && (this._status = t, this.host.requestUpdate());
  }
  entity() {
    const t = this.host.config?.door_entity;
    return t ? this.host.hass?.states[t] : void 0;
  }
  contactState() {
    const t = this.host.config?.door_contact_entity;
    if (!t) return;
    const i = this.host.hass?.states[t]?.state;
    return i === "on" || i === "open" ? "open" : i === "off" || i === "closed" ? "closed" : "unknown";
  }
  pending() {
    const t = this.host.hass;
    return !!(t && this.host.config?.door_entity && ci.get(t.connection ?? t.callService ?? t)?.has(this.host.config.door_entity));
  }
  disabled() {
    const t = this.entity();
    return !this.host.config?.door_entity || this.restoreBlocked() || this.host.hass?.connection?.connected === !1 || this.contactState() === "open" || R(t) || t?.state === "jammed" || this.pending() || this.status === "working" || this.status === "success" || this.doorWaitingForLiveVideo() ? !0 : this.host.config.door_action === "open" ? !qt(t) || ["open", "opening"].includes(t?.state ?? "") : ["unlocked", "unlocking", "open", "opening"].includes(t?.state ?? "");
  }
  labelKey() {
    const t = this.entity();
    return this.contactState() === "open" ? "door.contact_open" : R(t) ? "door.unavailable" : t?.state === "jammed" ? "door.jammed" : this.host.config?.door_action === "open" && !qt(t) ? "door.open_unsupported" : this.doorWaitingForLiveVideo() ? this.host.config?.door_action === "open" ? "door.open_when_ready" : "door.unlock_when_ready" : this.pending() || this.status === "working" || this.host.config?.door_action === "unlock" && t?.state === "unlocking" || this.host.config?.door_action === "open" && t?.state === "opening" ? this.host.config?.door_action === "open" ? "door.opening" : "door.unlocking" : this.host.config?.door_action === "open" && t?.state === "open" ? "door.opened" : this.host.config?.door_action === "unlock" && ["unlocked", "open"].includes(t?.state ?? "") ? "door.unlocked" : this.status === "success" ? this.host.config?.door_action === "open" ? "door.open_sent" : "door.unlock_sent" : this.host.config?.door_hold_to_activate ? this.host.config.door_action === "open" ? "door.hold_to_open" : "door.hold_to_unlock" : this.host.config?.door_action === "open" ? "door.open" : "door.unlock";
  }
  beginDoorHold() {
    this.doorHoldTimer !== void 0 || this.disabled() || (this.clearDoorFeedback(), this.status = "holding", this.doorHoldTimer = window.setTimeout(() => {
      this.doorHoldTimer = void 0, this.doorPointerId = void 0, this.doorKeyboardPressed = !1, this.executeDoorAction();
    }, gd));
  }
  cancelHold() {
    this.doorHoldTimer !== void 0 && (window.clearTimeout(this.doorHoldTimer), this.doorHoldTimer = void 0), this.doorPointerId = void 0, this.doorKeyboardPressed = !1, this.status === "holding" && (this.status = "idle");
  }
  async executeDoorAction() {
    const t = this.host.hass, i = this.host.config?.door_entity, s = this.host.config?.door_action;
    if (!t || !i || !s || this.disabled() || document.hidden) {
      this.cancelHold();
      return;
    }
    this.cancelHold(), this.clearDoorFeedback(), this.status = "working";
    const r = ++this.doorActionToken, n = t.connection ?? t.callService ?? t, o = ci.get(n) ?? /* @__PURE__ */ new Set();
    ci.set(n, o), o.add(i), St.dispatchEvent(new Event("change"));
    let a, d = !1;
    try {
      if (!t.callService) throw new Error("Home Assistant service API unavailable");
      if (await Promise.race([
        t.callService("lock", s, { entity_id: i }),
        new Promise((h, u) => {
          a = window.setTimeout(() => {
            d = !0, u(new Error("Door response timed out"));
          }, 3e4);
        })
      ]), r !== this.doorActionToken || !this.host.open) return;
      const l = c(
        this.host.hass,
        s === "open" ? "door.open_sent" : "door.unlock_sent"
      );
      this.status = "success", this.host.setViewerFeedback("door", l, "status"), this.doorFeedbackTimer = window.setTimeout(() => {
        r === this.doorActionToken && (this.doorFeedbackTimer = void 0, this.host.clearViewerFeedback("door"), this.status = "idle");
      }, fd);
    } catch {
      if (r !== this.doorActionToken || !this.host.open) return;
      const l = c(
        this.host.hass,
        d ? "door.unconfirmed" : s === "open" ? "door.open_failed" : "door.unlock_failed"
      );
      this.status = "error", this.host.setViewerFeedback("door", l, "error"), this.doorFeedbackTimer = window.setTimeout(() => {
        r === this.doorActionToken && (this.doorFeedbackTimer = void 0, this.host.clearViewerFeedback("door"), this.status = "idle");
      }, bd);
    } finally {
      window.clearTimeout(a), o.delete(i), St.dispatchEvent(new Event("change"));
    }
  }
  clearDoorFeedback() {
    this.doorFeedbackTimer !== void 0 && (window.clearTimeout(this.doorFeedbackTimer), this.doorFeedbackTimer = void 0), this.host.clearViewerFeedback("door"), ["success", "error"].includes(this.status) && (this.status = "idle");
  }
  reset() {
    this.cancelHold(), this.clearDoorFeedback(), this.doorActionToken += 1, this.status = "idle";
  }
}
function wd(e) {
  if (!e) return !1;
  try {
    const t = new URL(e, document.baseURI);
    return /^https?:$/.test(t.protocol) && t.origin !== location.origin;
  } catch {
    return !1;
  }
}
function Si(e) {
  return e.isConnected && !e.error && !e.seeking && e.readyState >= 2 && e.videoWidth > 0 && e.videoHeight > 0;
}
function Ti(e, t) {
  if (!Si(e)) return;
  const i = document.createElement("canvas");
  i.width = t, i.height = Math.max(1, Math.round(t * e.videoHeight / e.videoWidth));
  try {
    const s = i.getContext("2d");
    return !s || !i.toBlob ? void 0 : (s.drawImage(e, 0, 0, i.width, i.height), s.getImageData(0, 0, 1, 1).data[3] ? i : "pending");
  } catch {
    return;
  }
}
const Vs = ["loadeddata", "canplay", "playing", "pause", "seeked", "seeking", "emptied", "error", "resize"];
class kd {
  constructor(t) {
    this.changed = t, this.visible = !1, this.check = (i, s = !1) => {
      const r = this.video, n = this.source !== r?.currentSrc || this.stream !== r?.srcObject || i?.type === "emptied";
      n && (this.cancelProbe(), this.source = r?.currentSrc, this.stream = r?.srcObject, this.readable = void 0);
      const o = !!r && Si(r) && i?.type !== "emptied";
      if (o && (this.readable === void 0 || this.readable === "pending" && (i || s))) {
        const d = Ti(r, 1);
        this.readable = d === "pending" ? "pending" : !!d, this.readable === "pending" && !s ? this.retryOnPresentation(r) : this.cancelProbe();
      }
      const a = o && this.readable === !0;
      (a !== this.visible || n && a) && (this.visible = a, this.changed());
    };
  }
  bind(t) {
    if (t !== this.video) {
      this.cancelProbe();
      for (const i of Vs) this.video?.removeEventListener(i, this.check);
      this.video = t, this.readable = void 0;
      for (const i of Vs) t?.addEventListener(i, this.check);
    }
    this.check();
  }
  cancelProbe() {
    this.nextFrame !== void 0 && (this.video?.cancelVideoFrameCallback?.(this.nextFrame), this.nextFrame = void 0);
  }
  // Some decoders fire all readiness events before presenting a frame.
  // Request one retry, never a loop. Pause and seek also work without this API.
  retryOnPresentation(t) {
    if (this.nextFrame !== void 0 || !t.requestVideoFrameCallback) return;
    const i = t.requestVideoFrameCallback(() => {
      this.nextFrame !== i || this.video !== t || (this.nextFrame = void 0, this.readable === "pending" && this.check(void 0, !0));
    });
    this.nextFrame = i;
  }
  current() {
    const t = this.video;
    return this.visible && t && Si(t) && t.currentSrc === this.source && t.srcObject === this.stream ? t : void 0;
  }
  preview() {
    const t = this.current();
    if (!t) return;
    const i = Ti(t, 96);
    if (i === "pending") {
      this.readable = "pending", this.retryOnPresentation(t), this.check();
      return;
    }
    return i || this.block(), i;
  }
  block() {
    this.cancelProbe(), this.readable = !1, this.check();
  }
}
function xd(e) {
  const t = Ti(e, e.videoWidth);
  return !t || t === "pending" ? Promise.resolve(null) : new Promise((i) => t.toBlob(i, "image/jpeg", 0.95));
}
const Ad = 2e3, Sd = 3e3, li = 15e3;
function Hs(e) {
  const t = e instanceof Error ? e.message.toLowerCase() : String(e).toLowerCase();
  return /timeout|timed out/.test(t) ? "snapshot.timeout" : /unauthorized|forbidden|permission denied/.test(t) ? "snapshot.permission_failed" : /cannot write|can't write|no access to path|read-only|readonly/.test(t) ? "snapshot.write_failed" : /connection|websocket|service api unavailable/.test(t) ? "snapshot.connection_failed" : /no image|could not provide|not supported|snapshot unavailable/.test(t) ? "snapshot.camera_failed" : /refresh control unavailable/.test(t) ? "snapshot.refresh_unavailable" : "snapshot.failed";
}
class Td {
  constructor(t, i, s) {
    this.host = t, this.live = i, this.dismissMenu = s, this.frame = new kd(() => {
      this.dismissMenu(!1), this.host.requestUpdate();
    }), this.downloadFrame = () => this.captureFrame(!1), this.saveFrame = () => this.captureFrame(!0), this._status = "idle", this.snapshotActionToken = 0, this.downloadImage = async () => {
      this.dismissMenu();
      const r = this.host.hass, n = this.entityId();
      if (!this.host.open || !this.live() || !this.host.config?.show_snapshot_button || this.download || !r?.fetchWithAuth || !n || this.status === "working") return;
      this.host.clearViewerFeedback("download");
      const o = new AbortController();
      this.download = o;
      let a;
      try {
        if (yi(r, n) && !await this.refreshSnapshot(r, n, this.snapshotActionToken) || this.download !== o || !this.host.open) return;
        a = window.setTimeout(() => o.abort(), 15e3);
        const d = await r.fetchWithAuth(`/api/camera_proxy/${encodeURIComponent(n)}`, {
          signal: o.signal,
          cache: "no-store"
        });
        if (!d.ok) throw new Error("Snapshot unavailable");
        const l = await d.blob();
        if (this.download !== o || !this.host.open) return;
        if (o.signal.aborted || !l.size || !/^image\/(jpeg|png|webp)$/i.test(l.type))
          throw new Error("Invalid snapshot response");
        const h = l.type === "image/jpeg" ? "jpg" : l.type.slice(6);
        this.saveImage(l, xt(r, this.host.config).split("/").pop().replace(/jpg$/, h));
      } catch {
        if (this.download !== o || !this.host.open) return;
        this.downloadError("snapshot.download_failed");
      } finally {
        window.clearTimeout(a), this.download === o && (this.download = void 0);
      }
    }, this.capture = async () => {
      this.dismissMenu();
      const r = this.host.hass, n = this.host.config, o = this.entityId();
      if (!r || !n || !o || !this.host.open || !this.live() || !n.show_snapshot_button || this.download || this.status === "working")
        return;
      this.clearSnapshotFeedback(), this.status = "working";
      const a = ++this.snapshotActionToken;
      try {
        if (r.connection?.connected === !1 || !r.callService)
          throw new Error("Home Assistant service API unavailable");
        if (yi(r, o) && !await this.refreshSnapshot(r, o, a) || !this.host.open || a !== this.snapshotActionToken || this.entityId() !== o) return;
        await r.callService(
          "camera",
          "snapshot",
          { filename: xt(r, n) },
          { entity_id: o }
        ), this.finishSnapshot(a);
      } catch (d) {
        this.finishSnapshot(a, Hs(d));
      }
    };
  }
  recordingSaveProblem() {
    const { hass: t, config: i } = this.host;
    if (!t?.user?.is_admin) return "snapshot.admin_required";
    if (!t.fetchWithAuth || t.config?.components?.includes("media_source") === !1 || !i || !Ls(i.snapshot_directory)) return "snapshot.media_required";
    if (t.connection?.connected === !1) return "snapshot.connection_failed";
  }
  async captureFrame(t) {
    const { config: i, hass: s } = this.host, r = this.frame.current();
    if (!r || !this.host.open || this.live() || !s || !i?.show_snapshot_button || i.snapshotDisabled || this.download || this.status === "working" || t && this.recordingSaveProblem()) return;
    this.dismissMenu(), this.clearSnapshotFeedback(), this.host.clearViewerFeedback("download");
    const n = new AbortController();
    this.download = n, t && (this.status = "working");
    const o = ++this.snapshotActionToken, a = r.currentSrc, d = r.srcObject, l = () => this.download === n && this.host.open && !this.live() && r === this.frame.current() && a === r.currentSrc && d === r.srcObject, h = window.setTimeout(() => n.abort(), li);
    try {
      const u = Math.round(r.currentTime * 1e3), m = xt(s, i).split("/").pop().replace(/\.jpg$/i, `_frame_${u}ms.jpg`), g = await xd(r);
      if (!l()) return;
      if (!g?.size || g.type !== "image/jpeg" || n.signal.aborted) throw new Error();
      if (!t) return this.saveImage(g, m);
      const w = Ls(i.snapshot_directory);
      if (!w || this.recordingSaveProblem()) throw new Error("Permission denied");
      await Va(this.host.hass, w, g, m, n.signal), l() && this.finishSnapshot(o);
    } catch (u) {
      if (!l()) return;
      const m = n.signal.aborted ? "snapshot.timeout" : Hs(u), g = m === "snapshot.failed" ? "snapshot.frame_failed" : m;
      t ? this.finishSnapshot(o, g) : this.downloadError(g), u instanceof DOMException && u.name === "SecurityError" && this.frame.block();
    } finally {
      window.clearTimeout(h), this.download === n && (this.download = void 0, this.status === "working" && (this.status = "idle"));
    }
  }
  get status() {
    return this._status;
  }
  set status(t) {
    this._status !== t && (this._status = t, this.host.requestUpdate());
  }
  get download() {
    return this._download;
  }
  set download(t) {
    this._download !== t && (this._download = t, this.host.requestUpdate());
  }
  saveImage(t, i) {
    const s = document.createElement("a"), r = URL.createObjectURL(t);
    try {
      s.download = i, s.href = r, document.body.append(s), s.click();
    } finally {
      s.remove(), window.setTimeout(() => URL.revokeObjectURL(r), 1e3);
    }
  }
  downloadError(t) {
    this.host.setViewerFeedback("download", c(this.host.hass, t), "error"), window.clearTimeout(this.downloadFeedbackTimer), this.downloadFeedbackTimer = window.setTimeout(() => this.host.clearViewerFeedback("download"), 4e3);
  }
  entityId() {
    return this.host.hass && this.host.config ? Ma(this.host.hass, this.host.config) : void 0;
  }
  async savePastFrame(t) {
    const { hass: i, config: s } = this.host;
    if (!i?.callService || !s?.show_snapshot_button || s.snapshotDisabled || !this.host.open || this.live() || this.download || this.status === "working") return;
    this.dismissMenu(), this.clearSnapshotFeedback(), this.status = "working";
    const r = ++this.snapshotActionToken;
    if (!t) return this.finishSnapshot(r, "snapshot.frame_failed");
    try {
      await i.callService("reolink", "snapshot_past", {
        timestamp: t.timestamp,
        filename: xt(i, s)
      }, { entity_id: t.camera }), this.finishSnapshot(r);
    } catch {
      this.finishSnapshot(r, "snapshot.frame_failed");
    }
  }
  async refreshSnapshot(t, i, s) {
    const r = Ia(t, i);
    if (!r || !t.callService) throw new Error("Ring-MQTT snapshot refresh control unavailable");
    const n = oi(t, i), o = this.waitForSnapshotUpdate(i, n);
    let a;
    try {
      const [, d] = await Promise.race([
        Promise.all([t.callService("button", "press", {}, { entity_id: r }), o]),
        new Promise((h, u) => {
          a = window.setTimeout(() => u(new Error("Snapshot refresh timed out")), li);
        })
      ]);
      if (s !== this.snapshotActionToken || !this.host.open || d === "cancelled") return !1;
      const l = this.host.hass && oi(this.host.hass, i);
      if (d !== "updated" || l === void 0 || n !== void 0 && l <= n)
        throw new Error("Snapshot refresh timed out");
      if (this.entityId() !== i) throw new Error("Snapshot source changed");
      return !0;
    } finally {
      window.clearTimeout(a), s === this.snapshotActionToken && this.finishPendingSnapshotUpdate("cancelled");
    }
  }
  finishSnapshot(t, i) {
    if (t !== this.snapshotActionToken || !this.host.open) return;
    const s = c(this.host.hass, i ?? "snapshot.saved");
    this.status = i ? "error" : "success", this.message = s, this.host.setViewerFeedback("snapshot", s, i ? "error" : "status"), this.snapshotFeedbackTimer = window.setTimeout(() => {
      t === this.snapshotActionToken && (this.snapshotFeedbackTimer = void 0, this.clearSnapshotFeedback());
    }, i ? Sd : Ad);
  }
  clearSnapshotFeedback() {
    this.snapshotFeedbackTimer !== void 0 && (window.clearTimeout(this.snapshotFeedbackTimer), this.snapshotFeedbackTimer = void 0), this.message = void 0, this.host.clearViewerFeedback("snapshot"), ["success", "error"].includes(this.status) && (this.status = "idle");
  }
  reset() {
    this.frame.bind(void 0), this.dismissMenu(!1), this.download?.abort(), this.download = void 0, window.clearTimeout(this.downloadFeedbackTimer), this.host.clearViewerFeedback("download"), this.finishPendingSnapshotUpdate("cancelled"), this.clearSnapshotFeedback(), this.snapshotActionToken += 1, this.status = "idle";
  }
  waitForSnapshotUpdate(t, i) {
    return this.finishPendingSnapshotUpdate("cancelled"), new Promise((s) => {
      const r = window.setTimeout(() => {
        this.finishPendingSnapshotUpdate("timeout");
      }, li);
      this.pendingSnapshotUpdate = { entityId: t, baseline: i, timer: r, resolve: s };
    });
  }
  observeUpdate() {
    const t = this.pendingSnapshotUpdate;
    if (!t || !this.host.hass) return;
    const i = oi(this.host.hass, t.entityId);
    i !== void 0 && (t.baseline === void 0 || i > t.baseline) && this.finishPendingSnapshotUpdate("updated");
  }
  finishPendingSnapshotUpdate(t) {
    const i = this.pendingSnapshotUpdate;
    i && (this.pendingSnapshotUpdate = void 0, window.clearTimeout(i.timer), i.resolve(t));
  }
}
const Cd = (e) => e ?? p;
var _d = Object.defineProperty, Rd = Object.getOwnPropertyDescriptor, W = (e, t, i, s) => {
  for (var r = s > 1 ? void 0 : s ? Rd(t, i) : t, n = e.length - 1, o; n >= 0; n--)
    (o = e[n]) && (r = (s ? o(t, i, r) : o(r)) || r);
  return s && r && _d(t, i, r), r;
};
const Ed = 3e3;
function Ld(e, t) {
  if (t instanceof DOMException) {
    if (t.name === "NotAllowedError") return c(e, "talkback.permission_denied");
    if (t.name === "NotFoundError") return c(e, "talkback.no_microphone");
    if (t.name === "NotReadableError") return c(e, "talkback.microphone_busy");
  }
  return t instanceof Error ? t.message : String(t);
}
let V = class extends G {
  constructor() {
    super(...arguments), this.entityId = "", this.muted = !1, this.fitMode = "cover", this.externalControls = !1, this.microphoneState = "not-requested", this.connectionState = "starting", this.statusMessage = "", this.statusKind = "status", this.actualMuted = !1, this.playbackBlocked = !1, this.readyDispatched = !1, this.connectionToken = 0, this.startAttempted = !1, this.pendingLocalCandidates = [], this.pendingRemoteCandidates = [], this.microphoneGeneration = 0, this.playbackRequestPending = !1, this.startQueued = !1, this.keyboardPressed = !1, this.externalPressed = !1, this.pressToken = 0, this.stopTalking = () => {
      const e = this.externalPressed;
      this.externalPressed = !1, e && (this.pressToken += 1);
      const t = this.localStream?.getAudioTracks()[0];
      t && (t.enabled = !1), this.microphoneState === "active" && (this.microphoneState = "ready", this.showStatusMessage(""));
    }, this.startTalking = () => {
      if (this.externalPressed || this.connectionState !== "connected" || !this.readyDispatched || this.playbackBlocked)
        return;
      this.externalPressed = !0;
      const e = ++this.pressToken;
      this.startTalkingForPress(e);
    }, this.ensureMicrophone = async () => {
      if (this.connectionState !== "connected" || !this.audioSender)
        return !1;
      if (["ready", "active"].includes(this.microphoneState))
        return !0;
      if (this.microphoneRequest)
        return this.microphoneRequest;
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia)
        return this.microphoneState = "unsupported", this.showStatusMessage(c(this.hass, "talkback.https_required"), "error"), !1;
      const e = this.connectionToken, t = this.microphoneGeneration, i = () => e !== this.connectionToken || t !== this.microphoneGeneration;
      this.microphoneState = "requesting", this.showStatusMessage("");
      const s = (async () => {
        let r;
        try {
          if (r = await navigator.mediaDevices.getUserMedia({
            audio: {
              channelCount: 1,
              echoCancellation: !0,
              noiseSuppression: !0,
              autoGainControl: !0
            },
            video: !1
          }), i() || !this.audioSender)
            return r.getTracks().forEach((o) => o.stop()), !1;
          const n = r.getAudioTracks()[0];
          if (!n) throw new Error(c(this.hass, "talkback.no_microphone"));
          if (n.enabled = !1, n.addEventListener("ended", () => {
            i() || this.localStream !== r || (this.cancelActivePress(), this.localStream = void 0, this.microphoneState = "failed", this.showStatusMessage(c(this.hass, "talkback.microphone_ended"), "error"));
          }), this.attachingStream = r, await this.audioSender.replaceTrack(n), i()) return !1;
          if (n.readyState === "ended") throw new Error(c(this.hass, "talkback.microphone_ended"));
          return this.localStream?.getTracks().forEach((o) => o.stop()), this.localStream = r, this.microphoneState = "ready", this.showStatusMessage(""), !0;
        } catch (n) {
          return i() || (r?.getTracks().forEach((o) => o.stop()), this.microphoneState = "failed", this.showStatusMessage(Ld(this.hass, n), "error")), !1;
        } finally {
          this.attachingStream === r && (this.attachingStream = void 0);
        }
      })();
      this.microphoneRequest = s;
      try {
        return await s;
      } finally {
        this.microphoneRequest === s && (this.microphoneRequest = void 0);
      }
    }, this.handleTalkPointerDown = (e) => {
      if (e.button !== 0 || !e.isPrimary || this.isTalkPressed()) return;
      e.preventDefault(), e.currentTarget?.setPointerCapture?.(e.pointerId), this.activePointerId = e.pointerId;
      const t = ++this.pressToken;
      this.startTalkingForPress(t);
    }, this.handleTalkPointerEnd = (e) => {
      this.activePointerId === e.pointerId && (this.activePointerId = void 0, this.pressToken += 1, this.stopTalking());
    }, this.handleTalkKeyDown = (e) => {
      if ((e.key === " " || e.key === "Enter") && !e.repeat && !this.isTalkPressed()) {
        e.preventDefault(), this.keyboardPressed = !0;
        const t = ++this.pressToken;
        this.startTalkingForPress(t);
      }
    }, this.handleTalkKeyUp = (e) => {
      (e.key === " " || e.key === "Enter") && this.keyboardPressed && (e.preventDefault(), this.keyboardPressed = !1, this.pressToken += 1, this.stopTalking());
    }, this.handleWindowBlur = () => this.cancelActivePress(), this.handlePageHide = () => {
      this.clearStatusMessageTimeout(), this.requestLiveResume();
    }, this.handleVisibilityChange = () => {
      document.hidden && this.cancelActivePress();
    }, this.resumePlayback = () => {
      const e = this.renderRoot.querySelector("video");
      if (!e || this.playbackRequestPending) return;
      const t = this.connectionToken;
      this.playbackRequestPending = !0, e.play().catch((i) => {
        t === this.connectionToken && this.handlePlaybackRejection(i);
      }).finally(() => {
        t === this.connectionToken && (this.playbackRequestPending = !1);
      });
    }, this.handlePlaying = () => {
      if (!this.peerConnection || !this.isConnected) return;
      const e = this.renderRoot.querySelector("video");
      e && this.reportVideoAspectRatio(e);
      const t = this.playbackBlocked;
      this.shadowRoot?.activeElement?.classList.contains("playback-resume") && this.renderRoot.querySelector("video")?.focus(), this.playbackBlocked = !1, !(this.readyDispatched && !t) && (this.readyDispatched = !0, this.dispatchEvent(
        new CustomEvent("ring-webrtc-ready", { bubbles: !0, composed: !0 })
      ));
    }, this.handleVideoDimensions = (e) => {
      e.currentTarget instanceof HTMLVideoElement && e.currentTarget === this.renderRoot.querySelector("video") && this.reportVideoAspectRatio(e.currentTarget);
    }, this.requestLiveResume = () => {
      this.connectionToken += 1, this.disposeSession(), this.dispatchEvent(new CustomEvent("ring-webrtc-resume", {
        bubbles: !0,
        composed: !0
      }));
    };
  }
  connectedCallback() {
    super.connectedCallback(), window.addEventListener("blur", this.handleWindowBlur), window.addEventListener("pagehide", this.handlePageHide), document.addEventListener("visibilitychange", this.handleVisibilityChange);
  }
  disconnectedCallback() {
    window.removeEventListener("blur", this.handleWindowBlur), window.removeEventListener("pagehide", this.handlePageHide), document.removeEventListener("visibilitychange", this.handleVisibilityChange), this.clearStatusMessageTimeout(), this.connectionToken += 1, this.disposeSession(), super.disconnectedCallback();
  }
  willUpdate(e) {
    e.has("muted") && (this.actualMuted = this.muted);
  }
  updated(e) {
    if (e.has("muted")) {
      const r = this.renderRoot.querySelector("video");
      r && (r.muted = this.actualMuted);
    }
    if (this.signalingConnection && this.hass?.connection !== this.signalingConnection) {
      this.requestLiveResume();
      return;
    }
    const t = e;
    (t.has("microphoneState") || t.has("connectionState") || t.has("readyDispatched") || t.has("playbackBlocked") || e.has("externalControls")) && this.dispatchTalkbackState();
    const i = e.has("entityId") && this.startedEntityId !== this.entityId, s = e.has("hass") && !this.startAttempted && !!this.hass;
    i && this.startAttempted ? this.queueSessionStart(!0) : (i || s) && this.hass && this.entityId && this.queueSessionStart(!1);
  }
  queueSessionStart(e) {
    this.startQueued || (this.startQueued = !0, queueMicrotask(() => {
      this.startQueued = !1, this.isConnected && (e ? this.restartSession() : this.startSession());
    }));
  }
  render() {
    const e = this.microphoneState === "active", t = this.microphoneState === "requesting", i = this.connectionState === "connected", s = `--ring-view-talkback-fit-mode: ${this.fitMode}`, r = Zs(
      this.hass,
      t ? "talkback.requesting_microphone" : e ? "talkback.release_to_stop" : "talkback.hold_to_talk"
    );
    return v`
      <video
        style=${s}
        autoplay
        playsinline
        controls
        poster=${Cd(this.poster)}
        .muted=${this.actualMuted}
        @loadedmetadata=${this.handleVideoDimensions}
        @resize=${this.handleVideoDimensions}
        @playing=${this.handlePlaying}
      ></video>
      ${this.playbackBlocked ? v`
        <button class="playback-resume" type="button" tabindex="0" @click=${this.resumePlayback}>
          ${this.icon(vi)}
          <span>${c(this.hass, "viewer.resume_live")}</span>
        </button>
      ` : p}
      ${!this.externalControls && i && this.readyDispatched && !this.playbackBlocked ? v`<div class="talkback-controls">
        <button
          class=${Fe({ "talk-button": !0, active: e })}
          type="button"
          aria-label=${r.full}
          title=${r.full}
          aria-pressed=${String(e)}
          @contextmenu=${(n) => n.preventDefault()}
          @pointerdown=${this.handleTalkPointerDown}
          @pointerup=${this.handleTalkPointerEnd}
          @pointercancel=${this.handleTalkPointerEnd}
          @lostpointercapture=${this.handleTalkPointerEnd}
          @keydown=${this.handleTalkKeyDown}
          @keyup=${this.handleTalkKeyUp}
        >
          ${this.icon(e ? Vi : ur)}
          <span>${r.visible}</span>
        </button>
      </div>` : p}
      ${!this.externalControls && this.statusMessage && !this.playbackBlocked ? v`<div
            class="session-status"
            role=${this.statusKind === "error" ? "alert" : "status"}
            aria-live=${this.statusKind === "error" ? "assertive" : "polite"}
          >
            ${this.statusMessage}
          </div>` : p}
    `;
  }
  get videoElement() {
    return this.renderRoot.querySelector("video");
  }
  // PiP can outlive the visible controls. Release even a muted track, and
  // invalidate a permission prompt that might finish after the transition.
  releaseMicrophone() {
    this.cancelActivePress(), this.microphoneGeneration++, this.microphoneRequest = void 0, this.stopLocalTracks(), this.microphoneState = "not-requested";
  }
  stopLocalTracks() {
    this.attachingStream?.getTracks().forEach((e) => e.stop()), this.attachingStream = void 0, this.localStream?.getTracks().forEach((e) => e.stop()), this.localStream = void 0;
  }
  async restartSession() {
    const e = ++this.connectionToken;
    await this.disposeSession(), !(e !== this.connectionToken || !this.isConnected) && (this.startAttempted = !1, await this.startSession());
  }
  async startSession() {
    if (this.startAttempted || !this.hass || !this.entityId) return;
    if (!this.hass.connection || typeof RTCPeerConnection > "u") {
      this.dispatchFailure(c(this.hass, "talkback.webrtc_unavailable"));
      return;
    }
    this.startAttempted = !0, this.startedEntityId = this.entityId;
    const e = ++this.connectionToken, t = this.hass.connection;
    if (t.connected === !1) {
      this.requestLiveResume();
      return;
    }
    this.signalingConnection = t, t.addEventListener?.("disconnected", this.requestLiveResume), this.connectionState = "starting", this.microphoneState = "not-requested", this.showStatusMessage(c(this.hass, "talkback.connecting")), this.readyDispatched = !1, this.playbackBlocked = !1, this.pendingLocalCandidates = [], this.pendingRemoteCandidates = [], this.sessionId = void 0;
    try {
      const i = await this.hass.callWS({
        type: "camera/webrtc/get_client_config",
        entity_id: this.entityId
      });
      if (e !== this.connectionToken) return;
      const s = new RTCPeerConnection(i.configuration ?? {});
      this.peerConnection = s, this.remoteStream = new MediaStream(), i.dataChannel && s.createDataChannel(i.dataChannel), s.ontrack = (o) => this.handleRemoteTrack(o, e), s.onicecandidate = (o) => {
        o.candidate?.candidate && this.handleLocalCandidate(o.candidate, e);
      }, s.onconnectionstatechange = () => this.handleConnectionState(e);
      const r = s.addTransceiver("audio", {
        direction: "sendrecv"
      });
      this.audioSender = r.sender, s.addTransceiver("video", { direction: "recvonly" });
      const n = await s.createOffer();
      if (await s.setLocalDescription(n), e !== this.connectionToken || !s.localDescription?.sdp) return;
      this.unsubscribePromise = Promise.resolve(
        t.subscribeMessage(
          (o) => {
            this.handleSignalMessage(o, e);
          },
          {
            type: "camera/webrtc/offer",
            entity_id: this.entityId,
            offer: s.localDescription.sdp
          },
          {
            // A camera offer belongs to this peer only. HA's ordinary event
            // subscriptions auto-resubscribe, but replaying this offer would
            // give a previously negotiated peer a different Ring session.
            resubscribe: !1,
            preCheck: () => e === this.connectionToken && this.isConnected
          }
        )
      ), await this.unsubscribePromise;
    } catch (i) {
      e === this.connectionToken && this.fail(i instanceof Error ? i.message : String(i));
    }
  }
  async startTalkingForPress(e) {
    if (this.connectionState !== "connected" || !await this.ensureMicrophone() || e !== this.pressToken || !this.isTalkPressed() || document.hidden)
      return;
    const i = this.localStream?.getAudioTracks()[0];
    i && (i.enabled = !0, this.microphoneState = "active", this.showStatusMessage(""));
  }
  isTalkPressed() {
    return this.activePointerId !== void 0 || this.keyboardPressed || this.externalPressed;
  }
  cancelActivePress() {
    this.activePointerId = void 0, this.keyboardPressed = !1, this.externalPressed = !1, this.pressToken += 1, this.stopTalking();
  }
  async handleSignalMessage(e, t) {
    if (!(t !== this.connectionToken || !this.peerConnection))
      try {
        if (e.type === "session") {
          if (this.sessionId && this.sessionId !== e.session_id) {
            this.requestLiveResume();
            return;
          }
          this.sessionId = e.session_id, await this.flushLocalCandidates(t);
        } else if (e.type === "answer")
          !this.peerConnection.remoteDescription && this.peerConnection.signalingState !== "closed" && (await this.peerConnection.setRemoteDescription({ type: "answer", sdp: e.answer }), await this.flushRemoteCandidates(t));
        else if (e.type === "candidate") {
          const i = e.candidate.sdpMid != null || e.candidate.sdpMLineIndex != null ? e.candidate : { ...e.candidate, sdpMid: "0" };
          this.peerConnection.remoteDescription ? await this.peerConnection.addIceCandidate(i) : this.pendingRemoteCandidates.push(i);
        } else e.type === "error" && this.fail(e.message || e.code || c(this.hass, "viewer.live_failed"));
      } catch (i) {
        t === this.connectionToken && this.fail(i instanceof Error ? i.message : String(i));
      }
  }
  async handleLocalCandidate(e, t) {
    if (t !== this.connectionToken) return;
    const i = e.toJSON();
    if (!this.sessionId) {
      this.pendingLocalCandidates.push(i);
      return;
    }
    try {
      await this.sendCandidate(i, t);
    } catch (s) {
      t === this.connectionToken && this.fail(s instanceof Error ? s.message : String(s));
    }
  }
  async sendCandidate(e, t) {
    t !== this.connectionToken || !this.sessionId || !this.hass || await this.hass.callWS({
      type: "camera/webrtc/candidate",
      entity_id: this.entityId,
      session_id: this.sessionId,
      candidate: e
    });
  }
  async flushLocalCandidates(e) {
    const t = this.pendingLocalCandidates.splice(0);
    for (const i of t) await this.sendCandidate(i, e);
  }
  async flushRemoteCandidates(e) {
    const t = this.pendingRemoteCandidates.splice(0);
    for (const i of t) {
      if (e !== this.connectionToken || !this.peerConnection) return;
      await this.peerConnection.addIceCandidate(i);
    }
  }
  handleRemoteTrack(e, t) {
    if (t !== this.connectionToken || !this.remoteStream) return;
    this.remoteStream.getTracks().includes(e.track) || this.remoteStream.addTrack(e.track), e.track.kind === "audio" && this.dispatchEvent(
      new CustomEvent("ring-webrtc-capabilities", {
        detail: { hasAudio: !0, hasVideo: !0 },
        bubbles: !0,
        composed: !0
      })
    );
    const i = this.renderRoot.querySelector("video");
    i && (i.srcObject !== this.remoteStream && (i.srcObject = this.remoteStream), e.track.kind === "video" && i.play().catch(() => this.retryPlaybackMuted(i, t)));
  }
  retryPlaybackMuted(e, t) {
    t === this.connectionToken && (this.actualMuted = !0, e.muted = !0, this.showStatusMessage(c(this.hass, "talkback.playback_muted")), queueMicrotask(() => {
      t !== this.connectionToken || !e.isConnected || e.play().catch((i) => {
        t === this.connectionToken && this.handlePlaybackRejection(i);
      });
    }));
  }
  handlePlaybackRejection(e) {
    if (e instanceof DOMException && ["NotAllowedError", "AbortError"].includes(e.name)) {
      this.cancelActivePress(), this.playbackBlocked = !0, this.showStatusMessage(""), this.dispatchEvent(new CustomEvent("ring-webrtc-playback-blocked", {
        bubbles: !0,
        composed: !0
      }));
      return;
    }
    this.fail(c(this.hass, "viewer.live_failed"));
  }
  reportVideoAspectRatio(e) {
    const t = ue(e);
    t === void 0 || vt(this.lastAspectRatio, t) || (this.lastAspectRatio = t, this.dispatchEvent(Ki(t)));
  }
  handleConnectionState(e) {
    e !== this.connectionToken || !this.peerConnection || (this.connectionState = this.peerConnection.connectionState, this.connectionState === "connected" ? this.showStatusMessage("") : this.connectionState === "disconnected" ? (this.cancelActivePress(), this.dispatchTalkbackState(), this.externalControls || this.showStatusMessage(c(this.hass, "talkback.temporarily_disconnected"))) : this.connectionState === "failed" && this.fail(c(this.hass, "viewer.live_failed")));
  }
  fail(e) {
    const t = ++this.connectionToken;
    this.disposeSession(), !(t !== this.connectionToken || !this.isConnected) && (this.connectionState = "failed", this.showStatusMessage(e, "error"), this.dispatchFailure(e));
  }
  showStatusMessage(e, t = "status") {
    this.clearStatusMessageTimeout(), this.statusMessage = e, this.statusKind = t, this.dispatchEvent(
      new CustomEvent("ring-webrtc-status", {
        detail: { message: e, kind: t },
        bubbles: !0,
        composed: !0
      })
    ), e && (this.statusMessageTimeout = window.setTimeout(() => {
      this.statusMessageTimeout = void 0, this.showStatusMessage("");
    }, Ed));
  }
  dispatchTalkbackState() {
    const e = {
      disconnected: this.connectionState === "disconnected" || this.readyDispatched && this.connectionState !== "connected",
      reason: window.isSecureContext === !1 ? "talkback.https_required" : void 0,
      ready: window.isSecureContext !== !1 && this.connectionState === "connected" && this.readyDispatched && !this.playbackBlocked,
      requesting: this.microphoneState === "requesting",
      talking: this.microphoneState === "active"
    };
    this.dispatchEvent(
      new CustomEvent("ring-talkback-state", {
        detail: e,
        bubbles: !0,
        composed: !0
      })
    );
  }
  clearStatusMessageTimeout() {
    this.statusMessageTimeout !== void 0 && (window.clearTimeout(this.statusMessageTimeout), this.statusMessageTimeout = void 0);
  }
  dispatchFailure(e) {
    this.dispatchEvent(
      new CustomEvent("ring-webrtc-error", {
        detail: { message: e },
        bubbles: !0,
        composed: !0
      })
    );
  }
  async disposeSession() {
    this.cancelActivePress();
    const e = this.signalingConnection;
    this.signalingConnection = void 0, e && queueMicrotask(() => {
      e.removeEventListener?.("disconnected", this.requestLiveResume);
    }), this.microphoneRequest = void 0, this.playbackRequestPending = !1, this.readyDispatched = !1, this.playbackBlocked = !1;
    const t = this.unsubscribePromise;
    this.unsubscribePromise = void 0, this.peerConnection && (this.peerConnection.ontrack = null, this.peerConnection.onicecandidate = null, this.peerConnection.onconnectionstatechange = null, this.peerConnection.close(), this.peerConnection = void 0), this.stopLocalTracks(), this.remoteStream?.getTracks().forEach((s) => s.stop()), this.remoteStream = void 0, this.audioSender = void 0, this.sessionId = void 0, this.pendingLocalCandidates = [], this.pendingRemoteCandidates = [];
    const i = this.renderRoot.querySelector("video");
    if (i && (i.pause(), i.srcObject = null, i.removeAttribute("src"), i.load()), t)
      try {
        await (await t)();
      } catch {
      }
  }
  icon(e) {
    return v`<svg viewBox="0 0 24 24" aria-hidden="true"><path d=${e}></path></svg>`;
  }
};
V.styles = X`
    :host {
      --action-icon-size: 23px;
      position: absolute;
      inset: 0;
      display: block;
      width: 100%;
      height: 100%;
      min-width: 0;
      min-height: 0;
      overflow: hidden;
      background: #000;
    }

    video {
      display: block;
      width: 100%;
      height: 100%;
      object-fit: var(--ring-view-talkback-fit-mode, cover);
      background: #000;
    }

    .talkback-controls {
      position: absolute;
      z-index: 4;
      inset: auto 16px 10px;
      display: flex;
      justify-content: center;
      pointer-events: none;
    }

    button {
      display: inline-flex;
      min-height: 46px;
      align-items: center;
      justify-content: center;
      gap: 8px;
      padding: 9px 16px;
      border: 1px solid rgba(255, 255, 255, 0.45);
      border-radius: 999px;
      color: #fff;
      background: rgba(18, 18, 18, 0.78);
      box-shadow: 0 4px 18px rgba(0, 0, 0, 0.35);
      font: inherit;
      font-size: 14px;
      font-weight: 600;
      white-space: nowrap;
      cursor: pointer;
      pointer-events: auto;
      touch-action: none;
      user-select: none;
      -webkit-user-select: none;
      -webkit-tap-highlight-color: transparent;
    }

    button:hover {
      background: rgba(36, 36, 36, 0.9);
    }

    button:focus-visible {
      outline: 3px solid var(--ring-view-focus-color, rgba(255, 255, 255, 0.92));
      outline-offset: 3px;
    }

    button.talk-button {
      height: 48px;
    }

    .talk-button > span {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    button.talk-button.active {
      color: var(--text-primary-color, #fff);
      border-color: var(--primary-color, #03a9f4);
      background: var(--primary-color, #03a9f4);
    }

    svg {
      width: var(--action-icon-size);
      height: var(--action-icon-size);
      flex: 0 0 auto;
      fill: currentColor;
    }

    .session-status {
      position: absolute;
      z-index: 4;
      inset: 50% auto auto 50%;
      max-width: min(560px, calc(100% - 32px));
      padding: 6px 10px;
      box-sizing: border-box;
      overflow: hidden;
      border-radius: 999px;
      color: rgba(255, 255, 255, 0.92);
      background: rgba(0, 0, 0, 0.66);
      font-size: 12px;
      line-height: 16px;
      text-align: center;
      transform: translate(-50%, -50%);
      white-space: normal;
      pointer-events: none;
    }

    .playback-resume {
      position: absolute;
      z-index: 4;
      top: 50%;
      left: 50%;
      max-width: calc(100% - 32px);
      transform: translate(-50%, -50%);
      white-space: normal;
      min-height: 44px;
      border: 0;
      border-radius: 999px;
      background: rgba(0, 0, 0, 0.48);
      box-shadow: none;
      touch-action: manipulation;
    }

    .playback-resume:hover {
      background: rgba(0, 0, 0, 0.64);
    }

    .playback-resume:focus-visible {
      outline-color: var(--ring-view-focus-color, rgba(255, 255, 255, 0.92));
    }

    @media (max-width: 600px) {
      .talkback-controls {
        inset-inline: max(12px, env(safe-area-inset-right))
          max(12px, env(safe-area-inset-left));
        bottom: 8px;
      }
    }

    @media (max-height: 500px) and (orientation: landscape) {
      .talkback-controls {
        bottom: max(8px, env(safe-area-inset-bottom));
      }
    }

  `;
W([
  A({ attribute: !1 })
], V.prototype, "hass", 2);
W([
  A({ attribute: !1 })
], V.prototype, "entityId", 2);
W([
  A({ type: Boolean })
], V.prototype, "muted", 2);
W([
  A({ attribute: !1 })
], V.prototype, "fitMode", 2);
W([
  A({ attribute: !1 })
], V.prototype, "poster", 2);
W([
  A({ type: Boolean })
], V.prototype, "externalControls", 2);
W([
  b()
], V.prototype, "microphoneState", 2);
W([
  b()
], V.prototype, "connectionState", 2);
W([
  b()
], V.prototype, "statusMessage", 2);
W([
  b()
], V.prototype, "statusKind", 2);
W([
  b()
], V.prototype, "actualMuted", 2);
W([
  b()
], V.prototype, "playbackBlocked", 2);
W([
  b()
], V.prototype, "readyDispatched", 2);
V = W([
  ae("ring-view-ring-webrtc-player")
], V);
async function Pd(e, t) {
  return !customElements.get("ha-camera-stream") && !await Yt() || typeof customElements.get("ha-camera-stream")?.prototype.toggleMicrophone != "function" ? !1 : await ir(e, t) === !0;
}
function tn(e, t, i) {
  return i !== "home_assistant" && qi(e, t);
}
async function Md(e, t, i) {
  const s = tn(e, t, i) ? "ring_view" : "none";
  if (i === "ring_view") return s;
  let r;
  try {
    return await Promise.race([
      Pd(e, t),
      new Promise((o) => {
        r = window.setTimeout(() => o(!1), 2500);
      })
    ]) ? "home_assistant" : s;
  } catch {
    return s;
  } finally {
    window.clearTimeout(r);
  }
}
class Et extends Error {
}
class Us {
  constructor(t, i) {
    this.image = t, this.video = document.createElement("video"), this.prompted = !1;
    const s = this.video;
    s.muted = s.defaultMuted = s.playsInline = !0, s.disableRemotePlayback = !0, s.setAttribute("aria-hidden", "true"), s.style.cssText = "position:absolute;top:0;left:0;width:1px;height:1px;opacity:0;pointer-events:none", s.addEventListener("leavepictureinpicture", () => this.stop()), i.append(s);
  }
  static imageFor(t) {
    if (!(/iPhone|iPad|iPod/.test(navigator.userAgent) || navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1) || typeof HTMLCanvasElement.prototype.captureStream != "function") return;
    const i = t.getRootNode();
    if (!(i instanceof ShadowRoot) || i.host.localName !== "ha-mjpeg-player") return;
    const s = i.querySelector("img");
    return s?.naturalWidth && s.naturalHeight ? s : void 0;
  }
  start() {
    if (this.stream) return this.stream;
    const t = this.image, i = document.createElement("canvas"), s = Math.min(1, 1280 / Math.max(t.naturalWidth, t.naturalHeight));
    i.width = Math.max(1, Math.round(t.naturalWidth * s)), i.height = Math.max(1, Math.round(t.naturalHeight * s));
    const r = i.getContext("2d");
    if (!r) throw new Error("Canvas unavailable");
    const n = () => r.drawImage(t, 0, 0, i.width, i.height);
    n();
    const o = this.stream = i.captureStream(15);
    return this.video.srcObject = o, this.drawTimer = window.setInterval(() => {
      if (!t.isConnected || !this.video.isConnected) return this.stop();
      try {
        n();
      } catch {
      }
    }, 1e3 / 15), this.expire(), o;
  }
  expire() {
    window.clearTimeout(this.expiry), this.expiry = window.setTimeout(() => this.stop(), 1e4);
  }
  prepare() {
    if (!this.stream)
      try {
        this.start(), this.video.play().catch(() => {
        });
      } catch {
        this.stop();
      }
  }
  async request() {
    const t = this.video;
    try {
      const i = this.start(), s = t.readyState >= 1 && t.videoWidth > 0 && !t.paused;
      if (!s) {
        if (await t.play(), this.stream !== i || !t.isConnected) return;
        if (!this.prompted && navigator.userActivation?.isActive === !1) throw new Et();
      }
      try {
        await t.requestPictureInPicture();
      } catch (r) {
        throw !s && !this.prompted && r instanceof DOMException && r.name === "NotAllowedError" ? new Et() : r;
      }
      window.clearTimeout(this.expiry);
    } catch (i) {
      throw i instanceof Et && this.stream ? (this.prompted = !0, this.expire()) : this.stop(), i;
    }
  }
  stop() {
    window.clearInterval(this.drawTimer), window.clearTimeout(this.expiry), this.stream?.getTracks().forEach((t) => t.stop()), this.stream = void 0, this.prompted = !1, this.video.srcObject && (this.video.srcObject = null);
  }
  dispose() {
    this.stop(), this.video.remove();
  }
}
function Je(e) {
  return e.getRootNode().pictureInPictureElement === e || document.pictureInPictureElement === e;
}
async function hi(e) {
  Je(e) && await document.exitPictureInPicture();
}
function Ci() {
  return !!(document.pictureInPictureEnabled && typeof document.exitPictureInPicture == "function" && typeof HTMLVideoElement.prototype.requestPictureInPicture == "function");
}
const zs = [
  "loadedmetadata",
  "loadeddata",
  "canplay",
  "playing",
  "resize",
  "emptied",
  "error"
];
class Id {
  constructor(t, i, s, r) {
    this.changed = t, this.onEnter = i, this.onLeave = s, this.onFailure = r, this.entered = !1, this.available = !1, this.waiting = !1, this.refresh = () => {
      const n = this.source?.video, o = !!(n?.isConnected && !n.error && !n.disablePictureInPicture && document.pictureInPictureEnabled && typeof document.exitPictureInPicture == "function" && typeof n.requestPictureInPicture == "function" && (this.source?.mjpeg || n.readyState >= 1 && n.videoWidth > 0)), a = !!(!o && n?.isConnected && !n.error && !n.disablePictureInPicture && !n.readyState && typeof n.requestPictureInPicture == "function" && Ci());
      o === this.available && a === this.waiting || (this.waiting = a, this.available = o, this.changed());
    }, this.enter = () => {
      this.entered || (this.entered = !0, this.onEnter(), this.changed());
    }, this.leave = () => this.end(!1);
  }
  get active() {
    return this.entered;
  }
  get visible() {
    return this.available || this.active;
  }
  // Native menu items are not exposed to page scripts. Limit this heuristic
  // to a real, PiP-capable desktop Chromium video with its own controls.
  // HA can wrap a normal video in its own request method. A parked stream
  // is different: its visible mirror has native PiP disabled.
  get nativeMenu() {
    const t = this.source;
    return !!(this.available && t?.video.controls && !t.mjpeg && !t.park && /(?:Chrome|Chromium)\//.test(navigator.userAgent) && !/Android|Mobile/.test(navigator.userAgent));
  }
  get waitingForVideo() {
    return this.waiting;
  }
  get busy() {
    return this.operation !== void 0;
  }
  prepareRecording() {
    !this.busy && !this.active && this.visible && this.recordingPicture?.prepare();
  }
  bind(t, i) {
    const s = t?.mjpeg && i && !t.video.disablePictureInPicture ? Us.imageFor(t.video) : void 0;
    if (s && s === this.recordingPicture?.image) {
      this.refresh();
      return;
    }
    const r = s && i ? new Us(s, i) : void 0;
    r && (t = { video: r.video, mjpeg: !0, request: () => r.request() });
    const n = t?.video;
    if (this.source?.video !== n) {
      this.reset(!!n), this.recordingPicture = r, n?.addEventListener("enterpictureinpicture", this.enter), n?.addEventListener("leavepictureinpicture", this.leave);
      for (const o of zs)
        n?.addEventListener(o, this.refresh);
    }
    this.source = t, this.refresh(), n && !this.entered && Je(n) && this.enter();
  }
  end(t) {
    this.entered && (this.entered = !1, this.onLeave(t), this.changed());
  }
  handoff(t, i, s) {
    if (this.source && Je(this.source.video) && this.source.park?.()) {
      this.reset(!1, !0);
      return;
    }
    this.dashboard?.handoff(t, i, s) && (this.dashboard = void 0);
  }
  async toggle(t = !1) {
    this.refresh();
    const i = this.source;
    if (!i || !this.visible || this.busy) return;
    const s = i.video, r = this.operation = {};
    this.changed();
    try {
      const n = t && !i.park && !i.mjpeg ? an(s) : void 0;
      if (this.dashboard)
        this.dashboard.close();
      else if (this.active)
        await hi(s), this.operation === r && !Je(s) && this.leave();
      else if (n) {
        const o = await n.requestWindow({
          width: 360,
          height: Math.round(360 * s.videoHeight / s.videoWidth)
        });
        if (this.operation !== r || o.closed || !s.isConnected) {
          o.close();
          return;
        }
        try {
          this.dashboard = new cn(o, s, () => {
            this.dashboard = void 0, this.leave();
          }), this.enter();
        } catch (a) {
          throw o.close(), a;
        }
      } else
        i.request ? await i.request() : await s.requestPictureInPicture(), this.operation !== r ? this.source?.video !== s && await hi(s) : Je(s) && this.enter();
    } catch (n) {
      this.operation === r && this.onFailure(n);
    } finally {
      this.operation === r && (this.operation = void 0, this.changed());
    }
  }
  reset(t = !1, i = !1) {
    const s = this.source?.video;
    if (s) {
      this.source = void 0, this.operation = void 0, this.available = !1, this.waiting = !1, s.removeEventListener("enterpictureinpicture", this.enter), s.removeEventListener("leavepictureinpicture", this.leave);
      for (const r of zs)
        s.removeEventListener(r, this.refresh);
      i || hi(s).catch(() => {
      }), this.recordingPicture?.dispose(), this.recordingPicture = void 0, this.end(!t), this.dashboard?.close(), this.dashboard = void 0, this.changed();
    }
  }
}
class Dd {
  constructor() {
    this.generation = 0;
  }
  next() {
    return this.clearTimeout(), this.generation += 1, this.generation;
  }
  current() {
    return this.generation;
  }
  scheduleTimeout(t, i) {
    this.clearTimeout();
    const s = this.generation;
    this.timeoutId = window.setTimeout(() => {
      s === this.generation && t();
    }, i);
  }
  clearTimeout() {
    this.timeoutId !== void 0 && (window.clearTimeout(this.timeoutId), this.timeoutId = void 0);
  }
  dispose() {
    this.clearTimeout(), this.generation += 1;
  }
}
var qd = Object.defineProperty, Vd = Object.getOwnPropertyDescriptor, C = (e, t, i, s) => {
  for (var r = s > 1 ? void 0 : s ? Vd(t, i) : t, n = e.length - 1, o; n >= 0; n--)
    (o = e[n]) && (r = (s ? o(t, i, r) : o(r)) || r);
  return s && r && qd(t, i, r), r;
};
const Hd = 20, Ud = 2500;
let S = class extends G {
  constructor() {
    super(...arguments), this.open = !1, this.inline = !1, this.minimized = !1, this.managedPicture = !1, this.unscopedRestore = !1, this.doorRestoreBlocked = !1, this.ringing = !1, this.dashboardPreview = new xr(this), this.mode = "last_recording", this.nativeViewer = !1, this.nativeInfoAvailable = !1, this.nativeControlsHidden = !1, this.visitorHovered = !1, this.nativeRestarting = !1, this.liveConnection = "connected", this.mediaStatus = "idle", this.session = 0, this.suspended = !1, this.browsing = !1, this.historyFromDashboard = !1, this.playFromHistory = (e) => {
      !this.browsing || !this.open || (this.historyPlayback = {
        path: e.detail.path,
        mode: this.mode,
        clip: this.selectedClip,
        started: this.recordingStarted,
        liveMuted: this.liveMuted
      }, this.browsing = !1, this.suspended = document.hidden, this.mode = "last_recording", this.recordingStarted = !0, this.selectedClip = e.detail.item, this.resetMediaAttempt(), this.startMedia());
    }, this.backToRecordings = () => {
      const e = this.historyPlayback;
      e && (this.openHistory(), this.browsing && (this.historyPlayback = void 0, this.mode = e.mode, this.selectedClip = e.clip, this.recordingStarted = e.started, this.liveMuted = e.liveMuted, this.resetMediaAttempt()));
    }, this.openHistory = () => {
      if (!(!this.open || this.browsing || this.pip.active || this.pip.busy)) {
        if (this.inline) return this.requestExpanded(!0);
        this.browsing = !0, this.dismissMenu(!1), this.snapshots.reset(), this.resetVisitorActions(), this.recovery.clear(), this.pip.reset(), this.suspendViewer(), this.releaseInlineLive(), this.statusAnnouncement = "";
      }
    }, this.exitHistory = () => {
      if (!(!this.open || !this.browsing)) {
        if (this.historyFromDashboard) return this.close();
        this.browsing = !1, this.suspended = document.hidden, this.startMedia(), this.updateComplete.then(() => this.renderRoot.querySelector(".history, .overflow")?.focus());
      }
    }, this.recordingMuted = !1, this.recordingStarted = !0, this.liveMuted = !0, this.recordingVideoFailed = !1, this.recordingPreparationActive = !1, this.retryCount = 0, this.statusAnnouncement = "", this.activeTalkback = "none", this.talkbackReady = !1, this.talkbackRequesting = !1, this.talkbackTalking = !1, this.feedbackBySource = {}, this.inlineStarted = !0, this.toolbarSize = new Qr(this), this.viewRevision = 0, this.actions = this.createActionHost(), this.door = new yd(
      this.actions,
      () => this.doorRestoreBlocked,
      () => this.doorWaitingForLiveVideo()
    ), this.snapshots = new Td(
      this.actions,
      () => this.mode === "live",
      (e) => this.dismissMenu(e)
    ), this.recovery = new pd(
      this.actions,
      () => this.open && this.isConnected && this.mode === "live" && this.mediaStatus === "awaiting-resume" && !this.pageUnloading,
      () => this.mediaUnavailable(),
      () => {
        this.liveMuted = !0, this.statusAnnouncement = c(this.hass, "viewer.connecting_live"), this.startMedia();
      },
      () => {
        this.mediaUnavailable() ? this.setPlaybackError() : this.waitForLiveResume();
      }
    ), this.playback = new md(() => this.hass), this.lifecycle = new Dd(), this.ringAlert = new er(() => this.setRingingUntil()), this.automaticLiveRetry = !0, this.pageUnloading = !1, this.recordingRefreshAttempted = !1, this.recordingTranscodeFallbackAttempted = !1, this.recordingRefreshToken = 0, this.inlineVisible = !1, this.inlineActive = !1, this.pip = new Id(
      () => this.invalidateView(),
      () => {
        this.door.cancelHold(), this.cancelTalkPress(), this.renderRoot.querySelector("ring-view-ring-webrtc-player")?.releaseMicrophone(), this.clearViewerFeedback("pip"), this.minimizeForPicture();
      },
      (e) => this.leavePicture(e),
      (e) => {
        const t = e instanceof Et, i = c(this.hass, t ? "viewer.pip_tap_again" : "viewer.pip_failed");
        this.setViewerFeedback("pip", i, t ? "status" : "error"), window.clearTimeout(this.pipFeedbackTimer), this.pipFeedbackTimer = window.setTimeout(() => this.clearViewerFeedback("pip"), 3e3);
      }
    ), this.saveHistoryFrame = () => {
      const e = this.recordingVideo();
      return this.snapshots.savePastFrame(e && e.readyState >= 2 && !e.seeking ? this.historyFrame(e.currentTime) : void 0);
    }, this.syncPictureSource = () => {
      if (this.historyPlayback || !this.open || !this.isConnected || this.mediaStatus !== "ready") {
        this.pip.reset();
        return;
      }
      const e = this.renderRoot.querySelector("ring-view-native-camera-adapter"), t = this.renderRoot.querySelector(".video-fallback") ?? this.renderRoot.querySelector("ha-hls-player")?.videoElement ?? this.renderRoot.querySelector("ring-view-ring-webrtc-player")?.videoElement;
      this.pip.bind(
        e?.pictureSource ?? (t ? { video: t } : void 0),
        this.showControls && this.mode === "last_recording" && this.config?.show_pip_button ? this.renderRoot : void 0
      );
    }, this.latest = new Wi(this, () => this.watchLatest()), this.placeMenu = () => {
      if (!this.menuOpen) return;
      const e = this.renderRoot.querySelector("#viewer-menu"), t = e?.closest(".body, .viewer-header"), i = this.menuTrigger();
      if (!e || !t || !i || !t.clientWidth || !t.clientHeight) return;
      const s = t.getBoundingClientRect(), r = i.getBoundingClientRect();
      if (!s.width || !s.height || !r.width) return;
      const n = t.clientWidth / s.width;
      e.style.removeProperty("--menu-right");
      const o = Math.round((s.right - r.right) * n), a = t.clientWidth - e.offsetWidth - 6;
      let d = Math.max(4, Math.min(o, a)), l = !1;
      if (this.overlayControls) {
        const h = s.right - d / n, u = [r, ...Array.from(
          t.querySelectorAll(".pip-action, .ring-indicator"),
          (g) => g.getBoundingClientRect()
        ).filter((g) => g.width && g.left < h)], m = Math.ceil((Math.max(...u.map((g) => g.bottom)) - s.top) * t.clientHeight / s.height) + 4;
        l = t.clientHeight - m - 4 < e.scrollHeight, l && (d = Math.ceil((s.right - Math.min(...u.map((g) => g.left))) * n) + 4), e.style.setProperty("--menu-top", m + "px");
      }
      e.toggleAttribute("data-beside", l), e.style.setProperty("--menu-right", d + "px");
    }, this.toggleMenu = () => this.openMenu("snapshot"), this.toggleOverflow = () => this.openMenu("more"), this.handleMenuTrigger = (e) => {
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      e.preventDefault();
      const t = e.currentTarget.matches(".overflow") ? "more" : "snapshot";
      this.menuKind !== t && this.openMenu(t), this.updateComplete.then(() => this.menuItems().at(e.key === "ArrowUp" ? -1 : 0)?.focus());
    }, this.handleMenuKeys = (e) => {
      const t = this.menuItems(), i = t.indexOf(e.target), s = e.key === "Home" ? 0 : e.key === "End" ? -1 : e.key === "ArrowDown" ? (i + 1) % t.length : e.key === "ArrowUp" ? i - 1 : void 0;
      s !== void 0 && (e.preventDefault(), t.at(s)?.focus());
    }, this.togglePicture = () => {
      this.dismissMenu(), this.syncPictureSource(), this.pip.toggle(this.inline && this.mode === "live");
    }, this.handleVisitorHover = (e) => {
      this.nativeViewer && e.pointerType === "mouse" && (this.visitorHovered = e.type === "pointerenter");
    }, this.handleTalkbackState = (e) => {
      e.currentTarget === this.talkbackPlayer() && (e.detail.ready || this.cancelTalkPress(), this.activeTalkback === "ring_view" && this.setLiveConnection(e.detail.disconnected ? "disconnected" : "connected"), this.talkbackReason = e.detail.reason, this.talkbackReady = e.detail.ready, this.talkbackRequesting = e.detail.requesting, this.talkbackTalking = e.detail.talking);
    }, this.handleTalkPointerDown = (e) => {
      e.button !== 0 || !e.isPrimary || this.talkPointerId !== void 0 || this.talkKey !== void 0 || !this.talkbackReady || (e.preventDefault(), e.currentTarget?.setPointerCapture?.(e.pointerId), this.talkPointerId = e.pointerId, this.invalidateView(), this.talkbackPlayer()?.startTalking());
    }, this.handleTalkPointerEnd = (e) => {
      this.talkPointerId === e.pointerId && this.cancelTalkPress();
    }, this.handleTalkKeyDown = (e) => {
      ![" ", "Enter"].includes(e.key) || e.repeat || this.talkKey !== void 0 || this.talkPointerId !== void 0 || !this.talkbackReady || (e.preventDefault(), this.talkKey = e.code || e.key, this.invalidateView(), this.talkbackPlayer()?.startTalking());
    }, this.handleTalkKeyUp = (e) => {
      this.talkKey === (e.code || e.key) && (e.preventDefault(), this.cancelTalkPress());
    }, this.handleTalkButtonBlur = () => {
      this.talkKey !== void 0 && this.cancelTalkPress();
    }, this.handlePosterLoad = (e) => {
      !(e.currentTarget instanceof HTMLImageElement) || e.currentTarget !== this.renderRoot.querySelector(".media-frame > .poster") || e.currentTarget.dataset.entityId !== this.activePosterEntityId() || (this.loadedPoster = e.currentTarget.getAttribute("src") ?? void 0, this.applyAutoAspectRatio(ue(e.currentTarget), "poster"));
    }, this.handlePosterError = (e) => {
      e.currentTarget === this.renderRoot.querySelector(".media-frame > .poster") && (this.loadedPoster = void 0);
    }, this.handleControlsLayout = (e) => {
      const t = this.renderRoot.querySelector("ring-view-native-camera-adapter");
      if (this.inline || !t || e.currentTarget !== t || !this.acceptsMediaEvent(e)) return;
      if (!e.detail) return this.clearControlsLayout();
      const i = t.parentElement, { room: s, next: r } = e.detail, n = s < 114;
      i.style.setProperty("--controls-center", (n ? r + 14 : 22) + "px"), i.style.setProperty("--controls-room", n ? "calc(100% - 16px)" : s + "px"), i.style.setProperty("--controls-next-row", r + "px");
    }, this.handleNativeInfo = (e) => {
      !this.inline && e.currentTarget === this.renderRoot.querySelector("ring-view-native-camera-adapter") && (this.nativeInfoAvailable = e.detail);
    }, this.showStreamInfo = () => {
      this.renderRoot.querySelector("ring-view-native-camera-adapter")?.showStreamInfo();
    }, this.handleNativeControls = (e) => {
      this.nativeViewer && this.acceptsMediaEvent(e) && e.currentTarget === this.renderRoot.querySelector("ring-view-native-camera-adapter") && (this.nativeControlsHidden = e.detail);
    }, this.handleNativeViewer = (e) => {
      !this.inline && this.mode === "live" && this.acceptsMediaEvent(e) && e.currentTarget === this.renderRoot.querySelector("ring-view-native-camera-adapter") && (this.nativeViewer = e.detail, this.nativeControlsHidden = !1);
    }, this.handleNativeConnection = (e) => {
      this.mode === "live" && this.acceptsMediaEvent(e) && e.currentTarget === this.renderRoot.querySelector("ring-view-native-camera-adapter") && this.setLiveConnection(e.detail);
    }, this.handleNativeRestart = (e) => {
      this.mode === "live" && this.mediaStatus === "ready" && this.acceptsMediaEvent(e) && e.currentTarget === this.renderRoot.querySelector("ring-view-native-camera-adapter") && (this.nativeRestarting = e.detail, e.detail && this.doorWaitingForLiveVideo() && this.door.cancelHold());
    }, this.handleMediaReady = (e) => {
      this.acceptsMediaEvent(e) && (this.recovery.clear(), this.lifecycle.clearTimeout(), this.mediaStatus = "ready", this.syncPictureSource(), this.statusAnnouncement = this.mode === "live" ? this.liveAudioStatus() : this.recordingMuted ? c(this.hass, "viewer.recording_loaded_muted") : c(this.hass, "viewer.recording_loaded_audio"));
    }, this.handleMediaCapabilities = (e) => {
      this.mode !== "live" || typeof e.detail?.hasAudio != "boolean" || this.liveMuted && e.detail.hasAudio === !1 || (this.liveHasAudio = this.liveHasAudio === !0 || e.detail.hasAudio, this.mediaStatus === "ready" && this.liveHasAudio ? this.statusAnnouncement = c(this.hass, "viewer.live_connected_audio") : this.mediaStatus === "ready" && this.liveHasAudio === !1 && (this.statusAnnouncement = c(this.hass, "viewer.live_connected_no_audio")));
    }, this.handleRecordingVideoError = (e) => {
      if (this.mode !== "last_recording" || !this.acceptsMediaEvent(e)) return;
      if (this.selectedClip) return this.failMedia();
      const t = this.hass && J(this.hass, this.activeEntityId()), i = e?.currentTarget, s = this.hass?.entities?.[this.activeEntityId()]?.platform === "ring" && this.activeEntityId().startsWith("camera.") && this.mediaStatus === "pending" && i instanceof HTMLVideoElement && !this.playback.started.has(i) && i.error?.code !== 1 && i.error?.code !== 3, r = t ? this.activeEntity()?.state : et(this.activeEntity());
      if ((t || s) && r !== void 0 && he(this.activeEntity()) && this.recordingPlaybackRetriedSource !== r) {
        this.recordingPlaybackRetriedSource = r, this.lifecycle.dispose(), this.recordingVideoFailed = !1, this.statusAnnouncement = c(this.hass, "viewer.loading_recording"), this.startMedia();
        return;
      }
      if (t) {
        const n = jn(this.activeEntity());
        if (n !== void 0 && !this.recordingTranscodeFallbackAttempted) {
          this.recordingTranscodeFallbackAttempted = !0, this.recordingRefreshAttempted = !0, this.recordingVideoFailed = !0, this.refreshRingMqttRecording(n);
          return;
        }
        this.recordingVideoFailed = !0, this.statusAnnouncement = c(this.hass, "viewer.refreshing_recording"), this.startMedia();
        return;
      }
      if (this.activeEntityId().startsWith("select.")) {
        this.failRecordingPreparation("viewer.recording_playback_failed");
        return;
      }
      this.recordingVideoFailed = !0, this.statusAnnouncement = c(this.hass, "viewer.trying_ha"), this.startMedia();
    }, this.handleRecordingCanPlay = (e) => {
      const t = e.currentTarget, i = this.session;
      !(t instanceof HTMLVideoElement) || this.playback.started.has(t) || !this.isCurrentRecording(t, i) || (this.enforceNormalRecordingRate(t), this.playback.started.add(t), this.playRecording(t, i));
    }, this.handleRecordingPlay = (e) => {
      const t = e.currentTarget;
      !(t instanceof HTMLVideoElement) || !this.isCurrentRecording(t, this.session) || (this.enforceNormalRecordingRate(t), t.controls = this.showControls, this.statusAnnouncement = c(
        this.hass,
        this.recordingMuted ? "viewer.recording_loaded_muted" : "viewer.recording_loaded_audio"
      ));
    }, this.handleRecordingRateChange = (e) => {
      const t = e.currentTarget;
      !(t instanceof HTMLVideoElement) || !this.isCurrentRecording(t, this.session) || this.enforceNormalRecordingRate(t);
    }, this.handleRecordingVolumeChange = (e) => {
      const t = e.currentTarget;
      !(t instanceof HTMLVideoElement) || !this.isCurrentRecording(t, this.session) || (this.recordingMuted = t.muted);
    }, this.handleRecordingPause = (e) => {
      const t = e.currentTarget;
      !(t instanceof HTMLVideoElement) || !this.isCurrentRecording(t, this.session) || (t.controls = this.showControls);
    }, this.handleRecordingEnded = (e) => {
      const t = e.currentTarget;
      !(t instanceof HTMLVideoElement) || !this.isCurrentRecording(t, this.session) || (t.controls = this.showControls);
    }, this.handleMediaError = (e) => {
      !this.acceptsMediaEvent(e) || e.detail !== "component-unavailable" || (this.recovery.clear(), this.lifecycle.clearTimeout(), this.mediaStatus = "compatibility", this.statusAnnouncement = c(this.hass, "viewer.native_unavailable_title"));
    }, this.handleRingWebRtcError = (e) => {
      !this.acceptsMediaEvent(e) || this.mode !== "live" || !this.config?.two_way_audio || this.failMedia();
    }, this.handleRingWebRtcStatus = (e) => {
      !this.acceptsMediaEvent(e) || e.currentTarget !== this.renderRoot.querySelector("ring-view-ring-webrtc-player") || this.mode !== "live" || !this.config?.two_way_audio || (e.detail.message && e.detail.message !== c(this.hass, "talkback.connecting") && e.detail.message !== c(this.hass, "talkback.temporarily_disconnected") ? this.setViewerFeedback(
        "session",
        e.detail.message,
        e.detail.kind
      ) : this.clearViewerFeedback("session"));
    }, this.handleLiveResumeRequired = (e) => {
      !this.acceptsMediaEvent(e) || this.mode !== "live" || (this.liveConnection = this.hass?.connection?.connected === !1 ? "disconnected" : "connected", this.waitForLiveResume());
    }, this.resumeLive = () => {
      !this.open || this.mode !== "live" || this.mediaStatus !== "awaiting-resume" || (this.inline && this.claimInlineLive(!0), this.recovery.clear(), this.resetMediaAttempt(), this.startMedia(), this.updateComplete.then(() => this.focusInitialControl()));
    }, this.handlePlaybackBlocked = (e) => {
      !this.acceptsMediaEvent(e) || this.mode !== "live" || (this.lifecycle.clearTimeout(), this.mediaStatus = "playback-blocked", this.statusAnnouncement = c(this.hass, "viewer.resume_live"));
    }, this.retry = () => {
      this.recovery.clear(), this.resetMediaAttempt(), this.startMedia(!!this.selectedClip && !this.historyPlayback);
    }, this.startRecording = () => {
      this.mode !== "last_recording" || this.recordingStarted || (this.inlineStarted = !0, this.recordingStarted = !0, this.startMedia());
    }, this.startInlineLive = () => {
      !this.inline || this.mode !== "live" || this.inlineStarted || (this.inlineStarted = !0, this.startMedia());
    }, this.openMoreInfo = () => {
      this.dispatchEvent(
        new CustomEvent("hass-more-info", {
          detail: { entityId: this.activeEntityId() },
          bubbles: !0,
          composed: !0
        })
      );
    }, this.handleBackdrop = (e) => {
      if (this.menuOpen) return this.dismissMenu();
      e.target === e.currentTarget && this.close();
    }, this.expand = () => this.requestExpanded(!1), this.handleKeyDown = (e) => {
      if (this.browsing || this.historyPlayback) {
        const n = this.renderRoot.querySelector("ring-view-history");
        if (e.defaultPrevented || n?.menuActive(e)) return;
        e.key === "Tab" && !n?.nativeDialog && n?.cycleFocus(e), e.key === "Escape" && !document.fullscreenElement && (e.preventDefault(), e.stopPropagation(), n?.back());
        return;
      }
      if (this.menuOpen && (e.key === "Escape" || e.key === "Tab")) {
        e.preventDefault(), e.stopPropagation(), this.dismissMenu();
        return;
      }
      if (this.inline) return;
      if (e.key === "Escape") {
        if (document.fullscreenElement) return;
        e.preventDefault(), e.stopPropagation(), this.close();
        return;
      }
      if (e.key !== "Tab") return;
      const t = this.focusableElements();
      if (t.length === 0) return;
      const i = t[0], s = t[t.length - 1];
      let r = this.shadowRoot?.activeElement;
      for (; r?.shadowRoot?.activeElement && !t.includes(r); )
        r = r.shadowRoot.activeElement;
      e.shiftKey && (r === i || r?.classList.contains("dialog")) ? (e.preventDefault(), s.focus()) : !e.shiftKey && r === s && (e.preventDefault(), i.focus());
    }, this.handleTabKeyDown = (e) => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
      e.preventDefault();
      const t = e.key === "ArrowLeft" || e.key === "Home" ? "last_recording" : "live";
      this.selectMode(t), this.updateComplete.then(() => {
        const i = t === "live" ? ".mode-button.live" : ".mode-button.recording";
        this.renderRoot.querySelector(i)?.focus();
      });
    }, this.handleStreamInfoClosed = (e) => {
      if (e.detail?.dialog !== "dialog-camera-stream-info") return;
      const t = this.session, i = Ae() === this.returnUrl;
      window.setTimeout(() => {
        if (t !== this.session || !this.isConnected || !this.open || this.inline || this.minimized || this.browsing || this.pageUnloading || this.mode !== "live" || !this.config || history.state?.dialog !== qe || history.state.refreshUrl !== void 0) return;
        const s = ze(), r = Ae();
        !(i && r === this.returnUrl) && (!Oe(s, this.config) || s.mode !== this.mode || s.cardId !== this.cardId || Pt(r) !== this.returnUrl) || this.syncUrl();
      }, 0);
    }, this.handleWindowBlur = () => {
      this.dismissMenu(!1), this.door.cancelHold(), this.cancelTalkPress();
    }, this.handlePageHide = () => {
      if (this.pageUnloading = !0, this.pip.reset(), this.cancelRecordingPreparation(!0), this.resetVisitorActions(), this.snapshots.reset(), this.inline) {
        this.suspendInline();
        return;
      }
      !this.open || this.mode !== "live" || (this.renderRoot.querySelector("ring-view-ring-webrtc-player")?.stopTalking(), this.waitForLiveResume());
    }, this.handlePageShow = (e) => {
      const t = this.pageUnloading;
      if (this.pageUnloading = !1, this.inline) {
        this.updateInlineActivity();
        return;
      }
      t && e.persisted && this.open && this.mode === "live" && this.prepareAutomaticLiveResume();
    }, this.handleVisibilityChange = () => {
      if (this.open) {
        if (this.inline) {
          this.updateInlineActivity();
          return;
        }
        if (document.hidden && (this.door.cancelHold(), this.cancelTalkPress()), !this.pip.active) {
          if (this.recovery.waiting) {
            this.recovery.tryResume();
            return;
          }
          if (document.hidden && this.recovery.attempting) {
            this.waitForLiveResume();
            return;
          }
          this.mediaStatus !== "awaiting-resume" && (!this.suspended && this.mode === "live" && this.activeTalkback === "ring_view" || (document.hidden ? this.suspendViewer() : this.suspended && (this.suspended = !1, this.startMedia())));
        }
      }
    };
  }
  get showControls() {
    return !this.inline || !!this.config?.dashboard_controls;
  }
  get liveDisconnected() {
    return this.liveConnection !== "connected";
  }
  get menuOpen() {
    return !!this.menuKind;
  }
  invalidateView() {
    this.viewRevision += 1;
  }
  createActionHost() {
    const e = this;
    return {
      get hass() {
        return e.hass;
      },
      get config() {
        return e.config;
      },
      get open() {
        return e.open;
      },
      requestUpdate: () => this.invalidateView(),
      setViewerFeedback: (t, i, s) => this.setViewerFeedback(t, i, s),
      clearViewerFeedback: (t) => this.clearViewerFeedback(t)
    };
  }
  showDialog(e) {
    if (this.hass) {
      if (e.resumePicture && this.minimizedFor(e.config)) {
        this.setMinimized(!1), this.returnUrl = e.returnUrl, this.syncUrl(), this.updateComplete.then(() => this.focusInitialControl());
        return;
      }
      if (e.restored && this.isOpenFor(e)) {
        this.adoptRestoredDialog(e), this.syncUrl();
        return;
      }
      if (this.open && this.finishClose(!1, !1), this.inline = !1, this.config = e.config, this.notificationCamera = e.notificationCamera, this.cardId = e.restored && !e.notificationCamera ? e.cardId : ln(e.config), this.unscopedRestore = !!(e.restored && e.cardId === void 0), this.doorRestoreBlocked = !!(e.restored && e.cardId !== void 0 && Fs(e.cardId) !== ee(e.config)), this.checkRestoreAccess(), this.resetAutoAspectRatio(), this.opener = e.opener, this.returnUrl = e.returnUrl ?? Pt(Ae()), this.selectedClip = e.mode === "last_recording" && !this.config.recording_entity ? e.archiveClip : void 0, this.mode = Ne(this.config) || this.selectedClip ? e.mode : this.config.recording_entity ? "last_recording" : "live", this.liveMuted = e.restored && this.mode === "live" ? !0 : this.config.live_muted, this.recordingStarted = this.mode === "live" || this.config.fullscreen_autoplay_recording, this.resetMediaAttempt(), this.automaticLiveRetry = !e.restored, this.pageUnloading = !1, this.suspended = !1, this.statusAnnouncement = "", this.resetVisitorActions(), this.snapshots.reset(), this.lastDoorbellEntity = this.config.doorbell_entity ? this.hass.states[this.config.doorbell_entity] : void 0, this.setRingingUntil(e.ringingUntil), this.open = !0, pn(this), this.syncUrl(), this.attachGlobalListeners(), this.historyFromDashboard = !!e.openHistory, e.openHistory && O(this.hass, this.config).history) {
        this.openHistory();
        return;
      }
      e.restored && this.mode === "live" ? this.prepareAutomaticLiveResume() : this.startMedia(), this.updateComplete.then(() => this.focusInitialControl());
    }
  }
  showInline(e) {
    if (this.hass) {
      if (this.inline && this.open && this.config === e.config) {
        this.setRingingUntil(e.ringingUntil);
        return;
      }
      this.open && this.finishClose(!1, !1), this.inline = !0, this.notificationCamera = void 0, this.doorRestoreBlocked = this.unscopedRestore = !1, this.config = e.config, this.resetAutoAspectRatio(e.aspectRatio), this.historyPlayback = void 0, this.selectedClip = void 0, this.mode = e.start === "live" ? "live" : e.start === "last_recording" ? "last_recording" : e.mode, this.liveMuted = this.config.dashboard_live_muted, this.inlineStarted = e.start !== "on_demand", this.recordingStarted = this.mode === "live" || this.inlineStarted, this.resetMediaAttempt(), this.automaticLiveRetry = !0, this.pageUnloading = !1, this.suspended = !this.inlineActive, this.statusAnnouncement = "", this.resetVisitorActions(), this.snapshots.reset(), this.lastDoorbellEntity = this.config.doorbell_entity ? this.hass.states[this.config.doorbell_entity] : void 0, this.setRingingUntil(e.ringingUntil), this.open = !0, this.attachGlobalListeners(), this.inlineStarted && this.inlineActive && this.startMedia();
    }
  }
  setInlineVisible(e) {
    e && !this.inlineVisible && this.dashboardPreview.retry(!0), this.inlineVisible = e, this.updateInlineActivity();
  }
  stopInline() {
    this.inline && this.finishClose(!1, !1);
  }
  checkRestoreAccess() {
    if (this.notificationCamera && this.config) {
      const e = Ks(this.notificationCamera);
      (e.length !== 1 || ee(e[0]) !== ee(this.config)) && (this.doorRestoreBlocked = !0, this.door.cancelHold(), this.open && e.length > 1 && this.closeDialog());
    }
    this.unscopedRestore && this.config && un(this.config) && (this.doorRestoreBlocked = !0, this.door.cancelHold());
  }
  isOpenFor(e) {
    return !!(this.open && this.config && this.config.live_entity === e.config.live_entity && this.config.recording_entity === e.config.recording_entity && (this.unscopedRestore || ee(this.config) === ee(e.config)) && this.mode === e.mode);
  }
  adoptRestoredDialog(e) {
    e.opener && (this.opener = e.opener), e.ringingUntil !== void 0 && e.ringingUntil > Date.now() && (this.ringingUntil === void 0 || e.ringingUntil > this.ringingUntil) && this.setRingingUntil(e.ringingUntil);
  }
  closeDialog() {
    return this.minimized && this.pip.active || this.finishClose(), !0;
  }
  close() {
    this.finishClose();
  }
  connectedCallback() {
    super.connectedCallback(), this.door.connect();
  }
  disconnectedCallback() {
    if (this.door.disconnect(), this.inline && this.mode === "live" && this.pip.active && !this.pageUnloading) {
      const e = this.activeEntity();
      e && !R(e) && this.pip.handoff(e, this.hass?.connection, c(this.hass, "viewer.connecting_live"));
    }
    this.finishClose(!1, !1), super.disconnectedCallback();
  }
  minimizedFor(e) {
    return this.minimized && this.open && !!this.config && ee(this.config) === ee(e);
  }
  returnPicture() {
    (this.inline || this.minimized) && this.pip.active && this.pip.toggle();
  }
  setMinimized(e) {
    this.minimized !== e && (e && this.dismissMenu(!1), this.minimized = e, document.dispatchEvent(new Event("ring-view-picture-changed")));
  }
  minimizeForPicture() {
    this.inline || !this.open || this.minimized || (this.managedPicture = history.state?.dialog === qe, this.setMinimized(!0), this.returnUrl && this.config && Oe(ze(), this.config) && $e(this.returnUrl, null), this.managedPicture && this.notifyDialogClosed(), this.opener?.isConnected && this.opener.focus({ preventScroll: !0 }));
  }
  leavePicture(e) {
    if (this.open) {
      if (this.inline) {
        !this.pageUnloading && this.mediaStatus === "ready" && this.updateInlineActivity();
        return;
      }
      if (!(!this.minimized || !this.config)) {
        if (e || this.pageUnloading || document.hidden || !this.isConnected || this.mediaStatus !== "ready" || Ae() !== this.returnUrl || history.state?.dialog && history.state.dialog !== qe) {
          this.finishClose(!1, !1);
          return;
        }
        this.managedPicture ? Ye(this.opener?.isConnected ? this.opener : this, {
          config: this.config,
          mode: this.mode,
          opener: this.opener,
          resumePicture: !0
        }) : (this.setMinimized(!1), this.syncUrl(), this.updateComplete.then(() => this.focusInitialControl()));
      }
    }
  }
  syncRecordingFrame() {
    const e = this.open && this.isConnected && this.mode === "last_recording" && this.showControls && this.config?.show_snapshot_button && !this.config.snapshotDisabled && this.mediaStatus === "ready" && this.recordingStarted && !this.suspended;
    this.snapshots.frame.bind(e ? this.recordingVideo() : void 0);
  }
  recordingVideo() {
    return this.renderRoot.querySelector(".video-fallback") ?? this.renderRoot.querySelector("ha-hls-player")?.videoElement ?? this.renderRoot.querySelector("ring-view-native-camera-adapter")?.pictureSource?.video;
  }
  historyFrame(e = 0) {
    if (this.historyPlayback && this.selectedClip && this.hass?.callService)
      return ca(this.hass, this.selectedClip, this.historyPlayback.path, e);
  }
  shouldShowPictureAction() {
    return !this.showControls || this.nativeViewer || !this.config?.show_pip_button ? !1 : this.inline ? this.pip.visible || this.mediaStatus !== "error" && Ci() : this.mediaStatus === "ready" ? this.pip.visible || this.pip.waitingForVideo : (this.mediaStatus === "pending" || this.mediaStatus === "retrying" || this.mediaStatus === "playback-blocked" || this.recordingPreparationActive) && Ci();
  }
  get showSnapshotMenu() {
    return !this.showControls || !this.config?.show_snapshot_button || this.config.snapshotDisabled ? !1 : this.mode === "live" ? !!this.config.live_entity : this.mediaStatus === "ready" && !!(this.snapshots.frame.current() || this.historyFrame());
  }
  get overlayControls() {
    return this.inline && !ft(this.config);
  }
  renderSnapshotTrigger() {
    return Ft(this.hass, this.overlayControls, {
      kind: "snapshot",
      open: this.menuKind === "snapshot",
      toggle: this.toggleMenu,
      keyDown: this.handleMenuTrigger
    });
  }
  renderOverflow(e, t, i) {
    const s = this.mediaStatus !== "ready" || !this.pip.visible, r = s ? c(this.hass, "viewer.pip_waiting") : p;
    return v`
      ${e ? v`<button role="menuitem" type="button" @click=${() => {
      this.dismissMenu(), this.openHistory();
    }}>${this.icon(mi)}<span>${c(this.hass, "history.title")}</span></button>` : p}
      ${i}
      ${t ? v`<button role="menuitem" type="button" ?disabled=${s || this.pip.busy}
        title=${r} aria-description=${r}
        @pointerdown=${(n) => {
      !s && n.button === 0 && this.pip.prepareRecording();
    }}
        @click=${this.togglePicture}>
        ${this.icon(pr)}
        <span>${c(this.hass, s ? "viewer.pip_label" : "viewer.pip_enter")}</span>
      </button>` : p}`;
  }
  renderActionMenu(e, t = !1, i = !1) {
    const s = this.menuKind === "more";
    if (s ? !e : !this.showSnapshotMenu) return p;
    const r = s && (e !== "all" || !this.showSnapshotMenu) ? void 0 : this.renderSnapshotItems(s);
    return v`<div role="menu" id="viewer-menu"
      aria-label=${c(this.hass, s ? "viewer.more_actions" : "snapshot.options")}
      aria-describedby=${r?.hint ? "snapshot-hint" : p}
      ?hidden=${!this.menuOpen} @keydown=${this.handleMenuKeys}>
      ${s ? this.renderOverflow(t, i, r?.content) : r?.content}
    </div>`;
  }
  renderSnapshotItems(e) {
    const t = this.mode === "last_recording", i = t ? void 0 : this.snapshots.entityId(), s = this.hass?.connection?.connected !== !1, r = t ? void 0 : s ? i ? void 0 : "snapshot.unavailable" : "snapshot.connection_failed", n = t ? this.snapshots.recordingSaveProblem() : this.hass?.callService ? void 0 : "snapshot.connection_failed", o = !t && !this.hass?.fetchWithAuth, a = r ?? n ?? (o ? "snapshot.download_unavailable" : void 0), d = this.snapshots.status === "working", l = !!r || d || !!this.snapshots.download, h = !e && this.menuOpen && i ? Te(this.hass, this.hass.states[i], i) : void 0, u = e ? "snapshot.save_named" : "snapshot.save_ha", m = this.snapshots.message ?? c(
      this.hass,
      d ? "snapshot.saving" : r ?? n ?? u
    );
    return { hint: a, content: v`
      ${e ? p : v`<div class="snapshot-preview" role="presentation">
        ${t ? this.framePreview ?? p : h ? ne(h, v`<img alt="" src=${h} @error=${(g) => {
      g.currentTarget.hidden = !0;
    }}>`) : p}
        <span>${c(this.hass, t ? "snapshot.recording" : "snapshot.live")}</span>
      </div>`}
      ${t && !this.snapshots.frame.current() ? p : v`<button type="button" role="menuitem" class="download-action"
        ?disabled=${l || o}
        @click=${t ? this.snapshots.downloadFrame : this.snapshots.downloadImage}>
        ${this.icon(cr)}
        <span>${c(this.hass, this.snapshots.download && !d ? "snapshot.downloading" : "snapshot.download")}</span>
      </button>`}
      <button type="button" role="menuitem" class="snapshot-action"
        aria-label=${m} aria-busy=${String(d)} ?disabled=${l || !!n}
        @click=${t ? this.snapshots.saveFrame : this.snapshots.capture}>
        ${this.icon(d ? as : ar)}
        <span>${c(this.hass, d ? "snapshot.saving" : u)}</span>
      </button>
      ${a ? v`<div class="snapshot-hint" id="snapshot-hint">${c(this.hass, a)}</div>` : p}
    ` };
  }
  watchLatest() {
    const e = this.isConnected && this.open && this.showControls && !this.browsing && !this.historyPlayback && (!this.inline || this.inlineActive);
    this.latest.watch(e ? this.hass : void 0, this.config);
  }
  get hasModes() {
    return this.historyPlayback ? !1 : Ne(this.config) || !!(this.latest.item || this.selectedClip);
  }
  updated() {
    if (this.watchLatest(), this.syncRecordingFrame(), !this.menuOpen) return;
    const e = this.renderRoot.querySelector("#viewer-menu");
    !e || !this.menuTrigger() ? (this.dismissMenu(!1), this.focusInitialControl()) : (this.placeMenu(), !this.menuResize && typeof ResizeObserver < "u" && (this.menuResize = new ResizeObserver(this.placeMenu), this.menuResize.observe(e.parentElement.closest(".body, .viewer-header"))));
  }
  menuTrigger() {
    return this.renderRoot.querySelector(this.menuKind === "more" ? ".overflow" : ".snapshot-camera");
  }
  menuItems() {
    return Array.from(this.renderRoot.querySelectorAll("#viewer-menu button:not(:disabled)"));
  }
  dismissMenu(e = !0) {
    if (this.framePreview = void 0, !this.menuOpen) return;
    const t = this.menuTrigger();
    this.menuKind = void 0, this.menuResize?.disconnect(), this.menuResize = void 0, e && t?.focus({ preventScroll: !0 });
  }
  openMenu(e) {
    if (this.menuKind === e) return this.dismissMenu();
    e === "snapshot" && this.mode === "last_recording" && (this.framePreview = this.snapshots.frame.preview(), !this.framePreview) || (this.door.cancelHold(), this.cancelTalkPress(), this.menuKind = e, this.updateComplete.then(() => {
      this.menuOpen && (this.renderRoot.querySelector("#viewer-menu")?.scrollTo?.(0, 0), this.menuItems()[0]?.focus({ preventScroll: !0 }));
    }));
  }
  renderPictureAction() {
    return Ft(this.hass, this.overlayControls, {
      kind: "pip",
      waiting: this.mediaStatus !== "ready" || !this.pip.visible,
      active: this.pip.active,
      busy: this.pip.busy,
      prepare: () => this.pip.prepareRecording(),
      toggle: this.togglePicture
    });
  }
  shouldUpdate(e) {
    const t = e.get("hass");
    return !t || !this.hass || !this.config || e.size !== 1 ? !0 : this.dashboardPreview.needsRender || this.connectedToHa !== this.hass.connection?.connected || this.recovery.waiting || this.liveDisconnected || this.door.status === "holding" || _i(t, this.hass, this.config);
  }
  willUpdate(e) {
    if (this.connectedToHa = this.hass?.connection?.connected, this.browsing) {
      e.has("hass") && this.detectDoorbellEvent(e.get("hass"));
      return;
    }
    if (this.mediaStatus !== "ready" ? this.pip.reset() : this.syncPictureSource(), !this.open || !this.config) return;
    if (this.overlayControls ? this.updateLiveConfirmation() : this.inlineLiveSession !== void 0 && this.clearLiveConfirmation(), e.has("hass")) {
      if (this.snapshots.observeUpdate(), this.playback.observeUpdate(), this.detectDoorbellEvent(e.get("hass")), this.prepareNewestRingMqttRecording()) return;
      this.observeClipTransition();
    }
    if (this.door.status === "holding" && this.door.disabled() && this.door.cancelHold(), !e.has("hass")) return;
    const t = this.activeEntity();
    if (!this.selectedClip && R(t) && this.mediaStatus !== "error") {
      if (this.mode === "live" && !this.inline && !this.suspended && (this.recovery.waiting || this.liveDisconnected || this.backendStarting() || this.hass?.connection?.connected === !1)) {
        this.waitForCamera(), this.recovery.tryResume();
        return;
      }
      if (this.recovery.clear(), this.pip.reset(), !this.open) return;
      this.lifecycle.dispose(), this.releaseInlineLive(), this.session = this.lifecycle.current(), this.setPlaybackError();
    }
    this.recovery.tryResume();
  }
  render() {
    return (!this.inline || this.selectedClip || this.browsing || !this.hass || !this.open && this.isConnected) && this.dashboardPreview.reset(), !this.open || !this.hass || !this.config ? p : this.browsing || this.historyPlayback ? this.renderLibrary() : this.renderViewer();
  }
  clipSnapshots() {
    if (!this.historyPlayback || !this.showSnapshotMenu || this.snapshots.status === "working" || this.snapshots.download) return;
    const e = this.snapshots.frame.current();
    return {
      download: e ? this.snapshots.downloadFrame : void 0,
      save: this.historyFrame() ? this.saveHistoryFrame : e && !this.snapshots.recordingSaveProblem() ? this.snapshots.saveFrame : void 0
    };
  }
  renderLibrary() {
    const e = !!customElements.get("ha-dialog"), t = v`<ring-view-history .hass=${this.hass} .config=${this.config}
      .snapshots=${this.clipSnapshots()} @history-play=${this.playFromHistory} @history-return=${this.backToRecordings}
      .nativeDialog=${e} .exit=${this.exitHistory} .fromDashboard=${this.historyFromDashboard}
      @keydown=${{ capture: !0, handleEvent: this.handleKeyDown }}
      @history-close=${() => this.close()}>
      ${this.historyPlayback ? this.renderMedia(this.renderFeedback()) : p}
    </ring-view-history>`;
    return e ? t : v`
      <div class="backdrop" @pointerdown=${this.handleBackdrop}></div>
      <section role="dialog" aria-modal="true" class="dialog history-dialog" tabindex="-1"
        aria-label=${c(this.hass, "history.recordings")}>${t}</section>`;
  }
  renderViewer() {
    if (!this.hass || !this.config) return p;
    const e = this.dialogTitle(), t = !this.inline || this.config.show_name, i = this.mode === "last_recording" ? Js(this.hass, this.config) : void 0, s = this.overlayControls, r = !this.selectedClip && Q(this.config) ? void 0 : this.playbackStatus(), n = this.inline && (this.ringing && (this.mode !== "live" || !this.inlineStarted) || r?.state === "reconnecting" || r?.state === "disconnected" || this.mediaStatus === "awaiting-resume" || this.mediaStatus === "playback-blocked") ? p : this.renderFeedback(), o = this.mode === "last_recording" && this.selectedClip && !this.config.activityDisabled && !i ? da(this.selectedClip, this.hass.config?.time_zone) : void 0, a = i && Nt(this.hass, i) !== void 0, d = ki(this.config.aspect_ratio) ?? this.autoAspectRatio ?? 16 / 9, l = this.mode === "live" && customElements.get("ha-camera-stream-badge") && r && (r.state !== "live" || this.streamProtocol) && ["live", "connecting", "disconnected"].includes(r.state) && r.label !== "viewer.badge_unavailable", h = s && r ? l ? v`<ha-camera-stream-badge inert aria-hidden="true" .status=${{
      type: r.state === "live" ? this.streamProtocol : void 0,
      connecting: r.state === "connecting",
      disconnected: r.state === "disconnected"
    }}></ha-camera-stream-badge>` : v`<span class="media-badge" data-status=${r.state} aria-hidden="true"
          ><span>${c(this.hass, r.label)}</span></span>` : p, u = {
      "--ring-view-aspect-ratio": Ur(
        this.config.aspect_ratio,
        this.autoAspectRatio
      ),
      "--ring-view-dialog-height-limited-width": `calc((100dvh - 34px - var(--viewer-header-height, 0px)) * ${d})`,
      "--ring-view-fit-mode": this.config.fit_mode
    }, m = this.inline && this.pip.active;
    let g = this.shouldShowPictureAction();
    const w = this.inline ? ft(this.config) : void 0, f = !this.pip.active && !this.pip.busy && O(this.hass, this.config).history, k = (L) => this.toolbarSize.overflow(
      s ? "overlay" : w ? "toolbar" : "viewer",
      this.showControls && this.hasModes,
      !!f,
      this.showSnapshotMenu,
      L
    );
    let T = k(g);
    T && g && this.pip.nativeMenu && (g = !1, T = k(!1));
    const x = f || !s || this.showControls || t || a || o !== void 0 || this.ringing ? Xr({
      overflow: T,
      more: {
        open: this.menuKind === "more",
        toggle: this.toggleOverflow,
        keyDown: this.handleMenuTrigger
      },
      overlay: s,
      hass: this.hass,
      title: t ? e : void 0,
      activityId: a ? i : void 0,
      recordingTime: o,
      status: r,
      details: this.nativeViewer && this.nativeInfoAvailable ? this.showStreamInfo : void 0,
      bell: this.renderRingIndicator(),
      doorbell: !this.inline && (!!this.config.doorbell_entity || this.ringing),
      snapshot: this.showSnapshotMenu ? this.renderSnapshotTrigger() : p,
      menu: this.inline ? p : this.renderActionMenu(T, !!f, g),
      pip: g ? this.renderPictureAction() : p,
      modes: this.showControls ? this.renderModeSwitch() : p,
      expand: this.inline && this.showControls ? this.expand : void 0,
      close: this.inline ? void 0 : this.close,
      history: f ? this.openHistory : void 0
    }) : p;
    return v`
      ${this.inline || this.minimized ? p : v`<div class="backdrop" @pointerdown=${this.handleBackdrop}></div>`}
      <section
        class=${w ? "dialog dashboard-toolbar" : "dialog"}
        ?data-bottom-toolbar=${w === "bottom"}
        tabindex=${this.inline ? p : "-1"}
        ?inert=${this.minimized || m}
        aria-hidden=${this.minimized || m ? "true" : p}
        style=${zt(u)}
        role=${this.inline ? "region" : "dialog"}
        aria-modal=${this.inline || this.minimized ? p : "true"}
        aria-labelledby=${t ? "ring-view-dialog-title" : p}
        aria-label=${t ? p : c(this.hass, "viewer.camera_view")}
        @keydown=${this.handleKeyDown}
        @pointerdown=${(L) => {
      this.menuOpen && !L.target.closest("#viewer-menu, .more, .overflow, .menu-dismiss") && this.dismissMenu(!1);
    }}
      >
        ${!this.inline || w === "top" ? x : p}
        <div class="body">
          ${this.renderMedia(n)}
          ${this.inline && (n !== p || h !== p) ? v`<div class="dashboard-status">${n !== p ? n : h}</div>` : p}
          ${s ? x : p}
          ${this.inline ? this.renderVisitorActions() : p}
          ${this.inline ? this.renderActionMenu(T, !!f, g) : p}
          ${this.menuOpen ? v`<div class="menu-dismiss" @click=${() => this.dismissMenu()}></div>` : p}
        </div>
        ${w === "bottom" ? x : p}
        <div class="sr-only" aria-live="polite" aria-atomic="true">
          ${r?.announcement ? c(this.hass, r.announcement) : this.mediaStatus === "error" || this.mediaUnavailable() ? p : this.inline && this.talkbackTalking && n === p ? c(this.hass, "talkback.talking") : this.statusAnnouncement}
        </div>
      </section>
      ${m ? v`
        <button type="button" class="picture-return" @click=${this.returnPicture}>
          ${this.icon(Hi)}
          <span>${c(this.hass, "viewer.pip_return")}</span>
        </button>` : p}
    `;
  }
  // A new connection (including recovery) gets one confirmation. Ordinary
  // hass updates, microphone changes and feedback must not restart it.
  updateLiveConfirmation() {
    const t = this.liveVideoReady() && this.inlineStarted ? this.session : void 0;
    t === this.inlineLiveSession && !(this.talkbackTalking && this.inlineLiveTimer !== void 0) || (this.clearLiveConfirmation(), this.inlineLiveSession = t, !(t === void 0 || this.talkbackTalking) && (this.inlineLiveTimer = window.setTimeout(() => {
      this.inlineLiveTimer = void 0, this.invalidateView();
    }, 1450)));
  }
  clearLiveConfirmation() {
    window.clearTimeout(this.inlineLiveTimer), this.inlineLiveTimer = void 0, this.inlineLiveSession = void 0;
  }
  // Keep the compact visual label independent of detailed audio, recording
  // preparation and recovery announcements in the single polite live region.
  playbackStatus() {
    if (this.recovery.waitingForCamera) return { state: "reconnecting", label: "viewer.badge_reconnecting" };
    if (!(this.suspended || this.inline && !this.inlineStarted || this.ringing && this.mode !== "live" || this.mediaUnavailable() || this.mediaStatus === "error" || this.mediaStatus === "awaiting-resume")) {
      if (this.mode === "last_recording")
        return this.mediaStatus !== "pending" ? void 0 : {
          state: "loading",
          label: "viewer.badge_loading",
          announcement: this.recordingPreparationActive ? void 0 : "viewer.loading_recording"
        };
      if (this.mediaStatus === "ready" && this.liveConnection === "unavailable")
        return { state: "disconnected", label: "viewer.badge_unavailable" };
      if (this.liveConnection === "disconnected" && ["pending", "ready"].includes(this.mediaStatus))
        return {
          state: "disconnected",
          label: "viewer.badge_disconnected",
          announcement: this.mediaStatus === "ready" ? "talkback.temporarily_disconnected" : void 0
        };
      if (this.mediaStatus === "retrying" || this.mediaStatus === "ready" && (this.nativeRestarting || this.liveConnection === "reconnecting") || this.mediaStatus === "pending" && this.retryCount > 0)
        return { state: "reconnecting", label: "viewer.badge_reconnecting", announcement: "viewer.retrying_live" };
      if (this.mediaStatus === "pending")
        return { state: "connecting", label: "viewer.badge_connecting", announcement: "viewer.connecting_live" };
      if (!(this.overlayControls && this.inlineLiveTimer === void 0) && this.mediaStatus === "ready")
        return {
          state: "live",
          label: "common.live"
        };
    }
  }
  renderRingIndicator() {
    return this.ringing ? Yr(this.hass, this.ringingUntil) : p;
  }
  renderModeSwitch() {
    return this.hasModes ? Zr(this.hass, this.mode, (e) => this.selectMode(e), this.handleTabKeyDown) : p;
  }
  // Reserve the native bottom row while HA loads its optional viewer.
  // Fallback players retain clearance above their browser transport.
  get nativeLayout() {
    return this.nativeViewer || !this.inline && this.mode === "live" && (this.mediaStatus === "pending" || this.mediaStatus === "retrying") && this.activeTalkback !== "ring_view" && !!this.config?.show_pip_button && !this.liveMuted && this.config?.fit_mode === "contain";
  }
  get visitorPinned() {
    return this.talkbackTalking || this.talkbackRequesting || this.talkPointerId !== void 0 || this.talkKey !== void 0 || this.door.status !== "idle";
  }
  get visitorIdle() {
    return this.nativeViewer && this.mediaStatus === "ready" && this.nativeControlsHidden && !this.visitorHovered && !this.visitorPinned;
  }
  // Preserve the stream's real state and the native badge's information
  // action. Only one secondary message can occupy the status area.
  renderFeedback() {
    if (this.suspended || this.recovery.waitingForCamera || this.mediaUnavailable() || this.mediaStatus === "error" || this.mediaStatus === "compatibility") return p;
    const e = this.shouldShowTalkControl();
    let t = this.viewerFeedback, i = !1;
    if ((!t || t.kind !== "error") && (this.door.status === "working" ? t = { source: "door", kind: "status", message: c(this.hass, this.door.labelKey()) } : e && (this.talkbackRequesting || !this.inline && this.talkbackTalking) ? t = { source: "session", kind: "status", message: c(
      this.hass,
      this.talkbackTalking ? "talkback.talking" : "talkback.requesting_microphone"
    ) } : !t && this.snapshots.status === "working" ? t = { source: "snapshot", kind: "status", message: c(this.hass, "snapshot.saving") } : !t && e && this.talkbackReason && this.mediaStatus === "ready" && (i = !0, t = { source: "session", kind: "status", message: c(
      this.hass,
      this.talkbackReason === "talkback.https_required" ? "talkback.https_short" : this.talkbackReason
    ) })), !t) return p;
    const s = t.kind === "error";
    return v`<div class="status-note" data-source=${t.source}
      data-tone=${s ? "error" : i ? "warning" : "status"}
      ?data-speaking=${t.source === "session" && this.talkbackTalking && !s}
      ?data-idle=${i && this.visitorIdle}
      role=${s ? "alert" : "status"} aria-live=${s ? "assertive" : "polite"}
      aria-atomic="true">
      ${this.inline ? p : this.icon(s || i ? si : t.source === "session" ? Vi : t.source === "door" ? this.doorActionIcon() : this.snapshots.status === "success" ? ns : nr)}
      <span id=${t.source === "door" ? "ring-view-door-feedback" : p}>${t.message}</span>
    </div>`;
  }
  renderVisitorActions() {
    if (this.mediaUnavailable() || this.recovery.waitingForCamera) return p;
    const e = this.shouldShowDoorControl(), t = this.shouldShowTalkControl();
    if (!e && !t) return p;
    const i = this.door.contactState(), s = this.door.status;
    return qr(this.hass, this.config, {
      native: this.nativeLayout,
      idle: this.visitorIdle,
      hover: this.handleVisitorHover,
      resume: this.mediaStatus === "playback-blocked" || this.mediaStatus === "awaiting-resume",
      talk: t ? {
        label: this.talkbackReason ?? (this.talkbackRequesting ? "talkback.requesting_microphone" : this.talkbackTalking ? "talkback.release_to_stop" : this.talkbackReady ? "talkback.hold_to_talk" : "talkback.connecting_short"),
        disabled: !this.talkbackReady,
        active: this.talkbackTalking,
        holding: this.talkPointerId !== void 0 || this.talkKey !== void 0 || this.talkbackRequesting,
        handlers: {
          down: this.handleTalkPointerDown,
          end: this.handleTalkPointerEnd,
          keyDown: this.handleTalkKeyDown,
          keyUp: this.handleTalkKeyUp,
          blur: this.handleTalkButtonBlur
        }
      } : void 0,
      door: e ? {
        label: this.door.labelKey(),
        path: this.doorActionIcon(),
        disabled: this.door.disabled(),
        contact: i,
        holding: i !== "open" && s === "holding",
        working: s === "working",
        success: i !== "open" && s === "success",
        error: i !== "open" && s === "error",
        feedback: this.viewerFeedback?.source === "door",
        handlers: {
          down: this.door.pointerDown,
          end: this.door.pointerEnd,
          keyDown: this.door.keyDown,
          keyUp: this.door.keyUp,
          blur: this.door.blur,
          click: this.door.click
        }
      } : void 0
    });
  }
  shouldShowDoorControl() {
    return !!(this.showControls && !this.doorRestoreBlocked && this.config?.door_entity && !Q(this.config) && Ir(this.config, this.inline, this.mode === "live") && (!this.inline || this.config.door_control_visibility === "all_views" || ["pending", "retrying", "ready", "playback-blocked"].includes(
      this.mediaStatus
    )) && (this.mode === "live" || this.config.door_control_visibility === "all_views"));
  }
  shouldShowTalkControl() {
    return !!(this.showControls && this.mode === "live" && this.config?.two_way_audio && ["pending", "ready"].includes(this.mediaStatus) && (this.activeTalkback === "ring_view" || this.activeTalkback === "home_assistant" || this.activeTalkback === "detecting" && this.hass && tn(this.hass, this.config.live_entity, this.config.talkback_provider)));
  }
  liveVideoReady() {
    return this.mode === "live" && this.mediaStatus === "ready" && !this.suspended && !this.liveDisconnected && !this.nativeRestarting;
  }
  doorWaitingForLiveVideo() {
    return this.config?.door_control_visibility === "live_only" && !this.liveVideoReady();
  }
  // Cancel synchronously even if recovery arrives before Lit renders the loss.
  setLiveConnection(e) {
    this.liveConnection = e, this.liveDisconnected && this.doorWaitingForLiveVideo() && this.door.cancelHold();
  }
  doorActionIcon() {
    const e = this.door.entity(), t = this.door.contactState();
    return t === "open" ? dr : t === "closed" ? ro : t === "unknown" || R(e) || e?.state === "jammed" || this.config?.door_action === "open" && !qt(e) || this.door.status === "error" ? si : this.door.status === "working" ? as : this.door.status === "success" ? ns : Dr(this.config);
  }
  talkbackPlayer() {
    return this.activeTalkback === "home_assistant" ? this.shadowRoot?.querySelector("ring-view-native-camera-adapter") ?? null : this.shadowRoot?.querySelector("ring-view-ring-webrtc-player") ?? null;
  }
  cancelTalkPress() {
    (this.talkPointerId !== void 0 || this.talkKey !== void 0) && this.invalidateView(), this.talkPointerId = void 0, this.talkKey = void 0, this.talkbackPlayer()?.stopTalking();
  }
  resetVisitorActions() {
    this.cancelTalkPress(), this.door.reset(), this.talkbackReady = !1, this.talkbackRequesting = !1, this.talkbackTalking = !1, this.talkbackReason = void 0, this.clearViewerFeedback("session"), this.clearViewerFeedback("pip"), window.clearTimeout(this.pipFeedbackTimer);
  }
  get viewerFeedback() {
    const { door: e, session: t, pip: i, download: s, snapshot: r } = this.feedbackBySource, n = [e, t, i, s, r];
    return n.find((o) => o?.kind === "error") ?? n.find(Boolean);
  }
  setViewerFeedback(e, t, i) {
    this.feedbackBySource = { ...this.feedbackBySource, [e]: { source: e, message: t, kind: i } };
  }
  clearViewerFeedback(e) {
    this.feedbackBySource[e] && (this.feedbackBySource = { ...this.feedbackBySource, [e]: void 0 });
  }
  renderMedia(e) {
    const t = this.activeEntity(), i = this.activeEntityId();
    if (!this.selectedClip && Q(this.config))
      return v`<div class="media-frame" role="group">
        ${this.inline ? this.renderDashboardPoster(i, Te(this.hass, t, i), !0) : R(t) ? v`<div class="state-layer" role="status">${c(this.hass, "viewer.entity_unavailable")}</div>` : v`<img class="poster" src=${Te(this.hass, t, i)} alt=${this.dialogTitle()}>`}
      </div>`;
    const s = this.session, r = this.mediaUnavailable(), n = !r && !this.suspended && (this.mode === "live" || this.recordingStarted), o = ki(this.config.aspect_ratio), a = this.activePosterEntityId(), d = a === this.config.recording_entity ? is(this.hass.states[a]) : a === this.config.snapshot_entity ? String(this.hass.states[a]?.attributes.timestamp ?? "") : this.mode === "last_recording" ? is(t) : void 0, l = this.selectedClip ? "" : Te(
      this.hass,
      this.hass.states[a],
      a,
      d
    ), { clipKey: h, fallbackUrl: u } = this.selectedClip ? { clipKey: "archive:" + s, fallbackUrl: this.archivePlayback?.url } : this.mode === "last_recording" ? this.playback.source(
      i,
      s,
      t,
      this.renderRoot.querySelector(".video-fallback"),
      !this.recordingPreparationActive && n
    ) : { clipKey: "", fallbackUrl: void 0 }, m = this.mode === "last_recording" && i.startsWith("select."), g = n && !this.playback.waitingForClipUrl && ["pending", "ready", "playback-blocked"].includes(this.mediaStatus), w = g && this.archivePlayback?.kind === "hls" && customElements.get("ha-hls-player"), f = !!(g && !w && u && !this.recordingVideoFailed && !this.recordingPreparationActive), k = f && this.showControls && this.config.show_snapshot_button && !this.config.snapshotDisabled && this.opaqueClip !== h && wd(u), T = g && !this.selectedClip && !f && !m && this.activeTalkback !== "detecting", x = !!(n && this.mode === "live" && this.activeTalkback === "ring_view"), L = this.inline && (this.config.dashboard_tap_action === "fullscreen" || !this.showControls && this.inlineStarted), y = !!(this.inline && !this.inlineStarted || this.mode === "last_recording" && !this.recordingStarted);
    return v`
      <div
        class="media-frame"
        role=${this.showControls && this.hasModes ? "tabpanel" : "group"}
        @ring-view-media-aspect-ratio=${(_) => this.handlePlayerAspectRatio(_, s)}
        aria-labelledby=${!this.showControls || !this.hasModes ? p : this.mode === "live" ? "ring-view-tab-live" : "ring-view-tab-recording"}
      >
        ${this.inline && !this.selectedClip ? this.renderDashboardPoster(a, l, y && !r) : v`<img
          class="poster"
          style=${zt({ visibility: !this.minimized && this.loadedPoster === l ? "visible" : "hidden" })}
          data-entity-id=${a}
          src=${l || p}
          alt=""
          aria-hidden="true"
          @load=${this.handlePosterLoad}
          @error=${this.handlePosterError}
        />`}
        ${L ? v`<button type="button" class="initial-start-surface expand-surface"
              ?data-transport=${this.showControls && g}
              aria-label=${c(this.hass, "viewer.expand_aria")}
              @click=${this.expand}></button>` : y ? v`
              <button
                class="initial-start-surface"
                type="button"
                aria-label=${c(
      this.hass,
      this.mode === "live" ? "viewer.start_live" : "viewer.play_recording"
    )}
                title=${c(
      this.hass,
      this.mode === "live" ? "viewer.start_live" : "viewer.play_recording"
    )}
                @click=${this.mode === "live" ? this.startInlineLive : this.startRecording}
              ></button>
            ` : p}
        ${T ? ne(
      `${i}:${this.session}`,
      v`
                ${x ? v`
                      <ring-view-ring-webrtc-player
                        class=${this.mediaStatus === "pending" ? "pending" : ""}
                        .hass=${this.hass}
                        .entityId=${i}
                        .muted=${this.liveMuted}
                        .fitMode=${this.config.fit_mode}
                        .poster=${l}
                        .externalControls=${!0}
                        @ring-webrtc-ready=${this.handleMediaReady}
                        @ring-webrtc-error=${this.handleRingWebRtcError}
                        @ring-webrtc-resume=${this.handleLiveResumeRequired}
                        @ring-webrtc-playback-blocked=${this.handlePlaybackBlocked}
                        @ring-webrtc-capabilities=${this.handleMediaCapabilities}
                        @ring-talkback-state=${this.handleTalkbackState}
                        @ring-webrtc-status=${this.handleRingWebRtcStatus}
                      ></ring-view-ring-webrtc-player>
                    ` : v`
                      <ring-view-native-camera-adapter
                        class=${this.mediaStatus === "pending" ? "pending" : ""}
                        .stateObj=${t}
                        .connection=${this.hass?.connection}
                        .appBridge=${ua(this.hass?.auth?.external)}
                        @native-live-resume=${this.handleLiveResumeRequired}
                        .expandedLive=${!this.inline && this.mode === "live" && this.config.show_pip_button}
                        @native-info-available=${this.handleNativeInfo}
                        @native-viewer=${this.handleNativeViewer}
                        @native-controls-layout=${this.handleControlsLayout}
                        @native-controls-hidden=${this.handleNativeControls}
                        .persistentLive=${this.inline && this.mode === "live" && this.activeTalkback === "home_assistant"}
                        .nativeTalkback=${this.activeTalkback === "home_assistant"}
                        @ring-talkback-state=${this.handleTalkbackState}
                        .controls=${this.showControls}
                        .muted=${this.mode === "live" ? this.liveMuted : this.recordingMuted}
                        .allowExoPlayer=${!0}
                        .aspectRatio=${o}
                        .fitMode=${this.config.fit_mode}
                        .passiveSurface=${this.mode === "live"}
                        @native-stream-type=${(_) => {
        this.streamProtocol = _.detail?.type;
      }}
                        @native-connection=${this.handleNativeConnection}
                        @native-video-restarting=${this.handleNativeRestart}
                        @native-video-changed=${() => {
        this.syncPictureSource(), this.syncRecordingFrame();
      }}
                        @native-media-ready=${this.handleMediaReady}
                        @native-media-error=${this.handleMediaError}
                        @native-media-capabilities=${this.handleMediaCapabilities}
                      ></ring-view-native-camera-adapter>
                    `}
              `
    ) : p}
        ${w ? ne(s, ya(
      u,
      this.recordingMuted,
      this.mediaStatus === "ready",
      () => {
        s === this.lifecycle.current() && this.handleMediaReady();
      },
      () => {
        s === this.lifecycle.current() && this.failMedia();
      }
    )) : p}
        ${f ? ne(
      `${h}:recording-video:${k}`,
      v`
              <video
                .defaultMuted=${this.recordingMuted}
                .muted=${this.recordingMuted}
                .defaultPlaybackRate=${1}
                .playbackRate=${1}
                crossorigin=${k ? "anonymous" : p}
                .src=${u}
                class=${Fe({
        "video-fallback": !0,
        pending: this.mediaStatus === "pending"
      })}
                poster=${l}
                playsinline
                autoplay
                preload="auto"
                .controls=${this.showControls && (!this.selectedClip || this.mediaStatus !== "pending")}
                tabindex=${this.showControls ? "0" : "-1"}
                @canplay=${this.handleRecordingCanPlay}
                @loadedmetadata=${(_) => this.handleRecordingDimensions(_, s)}
                @resize=${(_) => this.handleRecordingDimensions(_, s)}
                @error=${(_) => {
        const U = _.currentTarget;
        if (this.isCurrentRecording(U, s)) {
          if (k && !this.playback.started.has(U) && U.error?.code !== 1) {
            this.opaqueClip = h;
            return;
          }
          this.handleRecordingVideoError(_);
        }
      }}
                @play=${this.handleRecordingPlay}
                @ratechange=${this.handleRecordingRateChange}
                @volumechange=${this.handleRecordingVolumeChange}
                @pause=${this.handleRecordingPause}
                @ended=${this.handleRecordingEnded}
              ></video>
            `
    ) : p}
        ${this.renderStateLayer(r, f)}
        ${!this.inline && e !== p ? v`<div class="video-status"
              ?data-native=${this.nativeViewer && this.mediaStatus === "ready"}>
              ${e}
            </div>` : p}
        ${this.inline || this.historyPlayback ? p : this.renderVisitorActions()}
      </div>
    `;
  }
  renderStateLayer(e, t) {
    if (this.historyPlayback && !this.suspended)
      return this.mediaStatus === "error" ? di(this.hass, { kind: "recording", retry: this.retry }) : this.mediaStatus === "pending" ? v`<div class="clip-status" role="status">
        ${customElements.get("ha-spinner") ? v`<ha-spinner></ha-spinner>` : c(this.hass, "history.loading")}
      </div>` : p;
    if (this.config?.live_entity && this.ringing && (this.mode !== "live" || this.inline && !this.inlineStarted)) {
      const s = this.shouldShowDoorControl() || this.shouldShowTalkControl();
      return Jr(this.hass, s, () => this.selectMode("live"));
    }
    if (this.mediaStatus === "playback-blocked" && t && !this.showControls)
      return v`<div class="state-layer blocking-state"><button class="action-button camera-control primary"
        type="button" @click=${() => {
        const s = this.renderRoot.querySelector(".video-fallback");
        s && this.playRecording(s, this.session);
      }}>${this.icon(vi)}<span>${c(this.hass, "viewer.play_recording")}</span></button></div>`;
    if (this.recovery.waitingForCamera) return p;
    if (e)
      return di(this.hass, {
        kind: "unavailable",
        retry: this.retry,
        alternate: this.inline ? p : this.renderAlternateModeButton()
      });
    if (this.inline && !this.inlineStarted) return p;
    if (this.suspended)
      return v`
        <div class="state-layer blocking-state suspended-state" role="status">
          <div class="state-card">
            <div class="state-title">
              ${c(this.hass, "viewer.suspended")}
            </div>
          </div>
        </div>
      `;
    if (this.mode === "live" && this.mediaStatus === "awaiting-resume")
      return v`
        <div class="state-layer play-layer resume-state">
          <button class="action-button camera-control primary play-recording resume-live" type="button"
            @click=${this.resumeLive}>
            ${this.icon(vi)}
            <span>${c(this.hass, "viewer.resume_live")}</span>
          </button>
        </div>
      `;
    if (this.mediaStatus === "compatibility" && !t)
      return v`
        <div class="state-layer blocking-state compatibility-state" role="alert">
          <div class="state-card">
            <div class="state-title">
              ${c(this.hass, "viewer.native_unavailable_title")}
            </div>
            <div class="state-detail">
              ${c(this.hass, "viewer.native_unavailable_detail")}
            </div>
            <div class="state-actions">
              <button class="action-button camera-control primary" type="button" @click=${this.openMoreInfo}>
                ${this.icon(ao)}<span>${c(this.hass, "viewer.open_ha_camera")}</span>
              </button>
              ${this.inline ? p : this.renderAlternateModeButton()}
            </div>
          </div>
        </div>
      `;
    if (this.mediaStatus === "error") {
      const s = this.mode === "live";
      return di(this.hass, {
        kind: s ? "live" : "recording",
        retry: this.retry,
        detail: s ? void 0 : this.recordingFailureDetail ?? (this.hass?.entities?.[this.config.recording_entity]?.platform === "ring" ? c(this.hass, "viewer.ring_protect") : void 0),
        alternate: this.inline ? p : this.renderAlternateModeButton()
      });
    }
    return p;
  }
  renderAlternateModeButton() {
    if (!this.hasModes) return p;
    const e = this.mode === "live" ? "last_recording" : "live";
    return v`
      <button class="action-button camera-control" type="button" @click=${() => this.selectMode(e)}>
        ${this.icon(e === "live" ? vr : lr)}
        ${c(
      this.hass,
      e === "live" ? "viewer.switch_live" : "viewer.switch_recording"
    )}
      </button>
    `;
  }
  selectMode(e) {
    if (!(this.historyPlayback || !this.config || !(e === "live" ? this.config.live_entity : this.config.recording_entity || this.latest.item || this.selectedClip))) {
      if (this.dismissMenu(!1), e === this.mode) {
        this.inline && !this.inlineStarted && (this.inlineStarted = !0, this.recordingStarted = !0, this.resetMediaAttempt(), this.startMedia());
        return;
      }
      this.resetVisitorActions(), this.snapshots.reset(), this.recovery.clear(), this.lifecycle.dispose(), this.releaseInlineLive(), this.automaticLiveRetry = !0, this.resetAutoAspectRatio(this.autoAspectRatio ?? (this.inline ? void 0 : 16 / 9)), this.selectedClip = e === "last_recording" && !this.config.recording_entity ? this.latest.item : void 0, this.mode = e, this.selectedClip || od(this.config, e), this.liveMuted = this.inline ? this.config.dashboard_live_muted : this.config.live_muted, this.inlineStarted = !0, this.recordingStarted = this.inline ? !0 : e === "live" || this.config.fullscreen_autoplay_recording, this.resetMediaAttempt(), this.statusAnnouncement = c(
        this.hass,
        e === "live" ? "viewer.mode_selected_live" : "viewer.mode_selected_recording"
      ), this.syncUrl(), this.startMedia();
    }
  }
  async playArchive(e, t, i) {
    const s = () => this.lifecycle.current() === t && this.mode === "last_recording" && this.acceptsMediaEvent() && !this.suspended && !this.browsing && !!this.selectedClip;
    try {
      if (i ? e = await Mr(this.hass, this.config).catch(() => {
      }) ?? e : this.retryCount && !this.historyPlayback && (e = await wa(this.hass, e, s)), !s()) return;
      this.selectedClip = e;
      const r = await ba(this.hass, e);
      if (r.kind === "image") throw new Error("Expected video");
      s() && (this.archivePlayback = r);
    } catch {
      s() && this.failMedia();
    }
  }
  startMedia(e = !1) {
    if (this.browsing) return;
    if (this.streamProtocol = void 0, this.playback.resetClip(), !this.selectedClip && this.config && Q(this.config)) {
      this.mediaStatus = "idle";
      return;
    }
    if (this.nativeViewer = !1, this.nativeInfoAvailable = !1, this.visitorHovered = !1, this.clearControlsLayout(), this.nativeControlsHidden = !1, this.nativeRestarting = !1, this.liveConnection = "connected", !this.open || this.suspended) {
      this.mediaStatus = "idle";
      return;
    }
    if (this.mode === "last_recording" && !this.recordingStarted) {
      this.mediaStatus = "idle";
      return;
    }
    if (this.inline && !this.inlineStarted) {
      this.mediaStatus = "idle";
      return;
    }
    if (this.mediaUnavailable()) {
      if (!this.inline && this.mode === "live" && this.backendStarting()) {
        this.waitForCamera(), this.recovery.tryResume();
        return;
      }
      this.setPlaybackError();
      return;
    }
    const t = this.mode === "last_recording" && this.hass && J(this.hass, this.activeEntityId());
    if (!(t && this.prepareNewestRingMqttRecording())) {
      if (this.mode === "last_recording" && !this.selectedClip && this.playback.stale(this.activeEntity())) {
        this.waitForClipUrl();
        return;
      }
      if (this.mode === "last_recording" && t && (!he(this.activeEntity()) || this.recordingVideoFailed)) {
        if (this.recordingRefreshAttempted) {
          this.failRecordingPreparation("viewer.recording_playback_failed");
          return;
        }
        this.recordingRefreshAttempted = !0, this.refreshRingMqttRecording();
        return;
      }
      if (this.mode === "last_recording" && this.activeEntityId().startsWith("select.") && !he(this.activeEntity())) {
        this.failRecordingPreparation("viewer.recording_source_unsupported");
        return;
      }
      if (this.inline && this.mode === "live" && !this.claimInlineLive()) {
        this.waitForLiveResume();
        return;
      }
      this.recordingPreparationActive = !1, this.recordingFailureDetail = void 0, this.mediaStatus = "pending", this.session = this.lifecycle.next(), this.archivePlayback = void 0, this.selectedClip && this.playArchive(this.selectedClip, this.session, e), this.talkbackReason = void 0, this.talkbackReady = !1, this.talkbackTalking = !1, this.talkbackRequesting = !1, this.showControls && this.mode === "live" && this.config?.two_way_audio && this.hass ? (this.activeTalkback = "detecting", this.selectTalkback(this.session, this.config, this.hass)) : this.activeTalkback = "none", this.lifecycle.scheduleTimeout(
        () => this.failMedia(),
        Hd * 1e3
      );
    }
  }
  async selectTalkback(e, t, i) {
    const s = await Md(i, t.live_entity, t.talkback_provider);
    if (!(!this.open || this.lifecycle.current() !== e || this.config !== t || this.mode !== "live" || this.suspended) && (this.activeTalkback = s, s === "none" && t.talkback_provider !== "auto")) {
      const r = t.talkback_provider === "home_assistant" ? "talkback.native_unavailable" : "warning.talkback_unsupported";
      this.setViewerFeedback("session", c(this.hass, r), "status");
    }
  }
  resetMediaAttempt() {
    this.archivePlayback = void 0, this.cancelRecordingPreparation(!0), this.newestRecordingMarker = void 0, this.cancelTalkPress(), this.retryCount = 0, this.liveConnection = "connected", this.recordingMuted = this.mode === "last_recording" && !!this.config && (this.inline ? this.config.dashboard_recording_muted : this.config.recording_muted), this.liveHasAudio = void 0, this.recordingVideoFailed = !1, this.recordingPlaybackRetriedSource = void 0, this.talkbackReady = !1, this.talkbackRequesting = !1, this.talkbackTalking = !1;
  }
  observeClipTransition() {
    if (this.selectedClip || this.mode !== "last_recording" || this.recordingPreparationActive || this.suspended || !this.acceptsMediaEvent()) return;
    const e = this.playback.transition(this.activeEntityId());
    e === "restart" && this.startMedia(), e === "wait" && this.waitForClipUrl();
  }
  waitForClipUrl() {
    this.playback.waitingForClipUrl = !0, this.mediaStatus = "pending", this.statusAnnouncement = c(this.hass, "viewer.loading_recording"), this.lifecycle.scheduleTimeout(() => {
      this.playback.waitingForClipUrl = !1, this.failRecordingPreparation("viewer.recording_refresh_timeout");
    }, en);
  }
  prepareNewestRingMqttRecording() {
    if (!this.open || this.suspended || !this.hass || !this.config || this.mode !== "last_recording" || !this.recordingStarted || this.inline && !this.inlineStarted || this.config.recording_selection !== "newest" || !J(this.hass, this.activeEntityId()) || this.recordingPreparationActive)
      return !1;
    const e = this.activeEntity(), t = Wn(
      this.hass,
      this.config.last_activity_entity,
      e
    );
    if (!t || this.newestRecordingMarker === t.marker) return !1;
    const i = this.newestRecordingMarker !== void 0;
    return this.newestRecordingMarker = t.marker, this.recordingRefreshAttempted = !1, this.recordingTranscodeFallbackAttempted = !1, this.recordingPlaybackRetriedSource = void 0, this.recordingVideoFailed = !1, this.refreshRingMqttRecording(t.option, {
      allowUnchangedReady: !i && t.recordingReady && e?.state.trim() === t.option,
      requireNewEvent: i || e?.state.trim() !== t.option || !t.recordingReady,
      statusKey: "viewer.preparing_latest_recording"
    }), !0;
  }
  renderDashboardPoster(e, t, i) {
    const s = this.hass;
    return this.dashboardPreview.render({
      hass: s,
      entityId: e,
      url: R(s.states[e]) ? "" : t,
      feedback: i && !this.minimized,
      onLoad: (r) => {
        this.config && this.activePosterEntityId() === e && this.applyAutoAspectRatio(ue(r), "poster");
      }
    });
  }
  handleRecordingDimensions(e, t) {
    !(e.currentTarget instanceof HTMLVideoElement) || t !== this.lifecycle.current() || this.mode !== "last_recording" || e.currentTarget !== this.renderRoot.querySelector(".video-fallback") || this.applyAutoAspectRatio(ue(e.currentTarget), "media");
  }
  handlePlayerAspectRatio(e, t) {
    if (e.stopPropagation(), t !== this.lifecycle.current()) return;
    const i = e.composedPath()[0], s = this.renderRoot.querySelector(
      "ring-view-native-camera-adapter, ring-view-ring-webrtc-player"
    );
    if (!(i instanceof HTMLElement) || i !== s || i.localName === "ring-view-native-camera-adapter" && i.stateObj?.entity_id !== this.activeEntityId() || i.localName === "ring-view-ring-webrtc-player" && i.entityId !== this.activeEntityId())
      return;
    const r = this.inline && e.detail.mediaKind === "image" ? "poster" : "media";
    this.applyAutoAspectRatio(e.detail.aspectRatio, r);
  }
  applyAutoAspectRatio(e, t) {
    this.config?.aspect_ratio !== "auto" || e === void 0 || !this.inline && this.autoAspectRatioSource === "held" || t === "poster" && this.autoAspectRatioSource !== void 0 && this.autoAspectRatioSource !== "poster" || (this.autoAspectRatioSource = t, !vt(this.autoAspectRatio, e) && (this.autoAspectRatio = e, this.inline && this.dispatchEvent(Ki(e))));
  }
  resetAutoAspectRatio(e) {
    this.autoAspectRatio = e, this.autoAspectRatioSource = e === void 0 ? void 0 : "held";
  }
  async refreshRingMqttRecording(e, t = {}) {
    const i = this.hass, s = this.activeEntityId(), r = this.activeEntity(), n = e ?? r?.state.trim();
    if (!i || !this.config || !n || n === "unknown" || n === "unavailable") {
      this.failRecordingPreparation("viewer.recording_selection_missing");
      return;
    }
    if (i.connection?.connected === !1 || !i.callService) {
      this.failRecordingPreparation("viewer.recording_refresh_failed");
      return;
    }
    this.playback.finish("cancelled");
    const o = ++this.recordingRefreshToken, a = t.allowUnchangedReady ?? (this.recordingVideoFailed && he(r));
    this.playback.waitingForClipUrl = !1, this.recordingPreparationActive = !0, this.recordingVideoFailed = !1, this.recordingFailureDetail = void 0, this.lifecycle.dispose(), this.session = this.lifecycle.current(), this.mediaStatus = "pending", this.statusAnnouncement = c(
      this.hass,
      t.statusKey ?? (e && e !== r?.state.trim() ? "viewer.preparing_compatible_recording" : "viewer.refreshing_recording")
    );
    const d = await this.playback.select(
      i,
      s,
      n,
      !!t.requireNewEvent,
      a
    );
    if (!(o !== this.recordingRefreshToken || !this.open || this.mode !== "last_recording" || this.activeEntityId() !== s) && (this.recordingPreparationActive = !1, d !== "cancelled")) {
      if (d === "failed") {
        this.failRecordingPreparation("viewer.recording_refresh_failed");
        return;
      }
      if (d === "timeout") {
        this.failRecordingPreparation("viewer.recording_refresh_timeout");
        return;
      }
      this.recordingVideoFailed = !1, this.startMedia();
    }
  }
  cancelRecordingPreparation(e = !1) {
    this.playback.waitingForClipUrl = !1, this.recordingRefreshToken += 1, this.playback.finish("cancelled"), this.recordingPreparationActive = !1, e && (this.recordingRefreshAttempted = !1, this.recordingTranscodeFallbackAttempted = !1, this.recordingVideoFailed = !1, this.recordingFailureDetail = void 0);
  }
  failRecordingPreparation(e) {
    this.playback.finish("cancelled"), this.recordingPreparationActive = !1, this.lifecycle.dispose(), this.session = this.lifecycle.current(), this.setPlaybackError(c(this.hass, e));
  }
  acceptsMediaEvent(e) {
    return this.open && ["pending", "ready", "playback-blocked"].includes(this.mediaStatus) && (!e || e.currentTarget instanceof HTMLElement && e.currentTarget.isConnected);
  }
  clearControlsLayout() {
    const e = this.renderRoot?.querySelector(".media-frame");
    for (const t of ["center", "room", "next-row"]) e?.style.removeProperty("--controls-" + t);
  }
  liveAudioStatus() {
    return this.liveMuted ? c(this.hass, "viewer.live_connected_muted") : this.liveHasAudio === !0 ? c(this.hass, "viewer.live_connected_audio") : this.liveHasAudio === !1 ? c(this.hass, "viewer.live_connected_no_audio") : c(this.hass, "viewer.live_detecting_audio");
  }
  enforceNormalRecordingRate(e) {
    this.historyPlayback || (e.defaultPlaybackRate !== 1 && (e.defaultPlaybackRate = 1), e.playbackRate !== 1 && (e.playbackRate = 1));
  }
  isCurrentRecording(e, t) {
    return this.acceptsMediaEvent() && this.mode === "last_recording" && t === this.lifecycle.current() && e.isConnected && e === this.renderRoot.querySelector(".video-fallback");
  }
  async playRecording(e, t) {
    try {
      await e.play();
    } catch {
      if (!this.isCurrentRecording(e, t)) return;
      this.lifecycle.clearTimeout(), e.controls = this.showControls, this.mediaStatus = this.showControls ? "ready" : "playback-blocked", this.statusAnnouncement = c(
        this.hass,
        this.recordingMuted ? "viewer.recording_manual_playback" : "viewer.recording_audio_blocked"
      );
      return;
    }
    this.isCurrentRecording(e, t) && this.handleMediaReady();
  }
  waitForLiveResume() {
    this.door.cancelHold(), this.cancelTalkPress(), this.recovery.clear(), this.lifecycle.dispose(), this.releaseInlineLive(), this.session = this.lifecycle.current(), this.automaticLiveRetry = !1, this.mediaStatus = "awaiting-resume", this.clearViewerFeedback("session"), this.talkbackReady = !1, this.talkbackRequesting = !1, this.talkbackTalking = !1, this.statusAnnouncement = c(this.hass, "viewer.resume_live");
  }
  backendStarting() {
    const e = this.hass?.config?.state;
    return e === "STARTING" || e === "NOT_RUNNING";
  }
  // During HA startup the restored URL can precede the camera registry.
  // Keep the existing single muted attempt, without starting an idle card.
  waitForCamera() {
    this.recovery.waitingForCamera || (this.door.cancelHold(), this.pip.reset(), this.open && (this.waitForLiveResume(), this.recovery.wait(!0), this.statusAnnouncement = c(this.hass, "viewer.badge_reconnecting")));
  }
  prepareAutomaticLiveResume() {
    this.waitForLiveResume(), this.recovery.wait(), this.mediaUnavailable() && this.waitForCamera(), this.recovery.tryResume();
  }
  setPlaybackError(e) {
    this.mediaStatus = "error", this.recordingFailureDetail = e, this.statusAnnouncement = "";
  }
  failMedia() {
    if (this.selectedClip && this.mode === "last_recording" && this.mediaStatus === "pending" && this.retryCount === 0 && this.open && !this.suspended && !this.browsing) {
      this.retryCount++, this.archivePlayback = void 0, this.session = this.lifecycle.next(), this.lifecycle.scheduleTimeout(() => this.startMedia(), 600);
      return;
    }
    if (this.door.cancelHold(), this.cancelTalkPress(), this.clearViewerFeedback("session"), this.recovery.attempting) {
      this.waitForLiveResume();
      return;
    }
    if (this.automaticLiveRetry && this.mode === "live" && this.retryCount < 1) {
      this.retryCount += 1, this.scheduleLiveReconnect(Ud);
      return;
    }
    this.lifecycle.dispose(), this.releaseInlineLive(), this.session = this.lifecycle.current(), this.setPlaybackError();
  }
  scheduleLiveReconnect(e) {
    this.lifecycle.dispose(), this.session = this.lifecycle.current(), this.mediaStatus = "retrying", this.statusAnnouncement = c(this.hass, "viewer.retrying_live"), this.lifecycle.scheduleTimeout(() => this.startMedia(), e);
  }
  mediaUnavailable() {
    return !this.selectedClip && R(this.activeEntity());
  }
  activeEntityId() {
    return this.selectedClip ? this.historyPlayback?.path.find((e) => e.camera)?.camera || this.config.history_camera || this.config.live_entity || this.config.snapshot_entity || "" : this.mode === "live" ? this.config.live_entity || this.config.snapshot_entity || "" : this.config.recording_entity;
  }
  activePosterEntityId() {
    return this.selectedClip ? this.activeEntityId() : this.inline && !this.inlineStarted && this.dashboardPoster ? this.dashboardPoster : this.mode === "last_recording" ? tr(this.hass, this.config) : this.activeEntityId();
  }
  activeEntity() {
    return this.hass?.states[this.activeEntityId()];
  }
  dialogTitle() {
    return this.config?.name?.trim() ? this.config.name.trim() : ie(
      this.hass?.states[z(this.config)],
      c(this.hass, "common.camera")
    );
  }
  requestExpanded(e) {
    !this.inline || !this.config || this.dispatchEvent(
      new CustomEvent("ring-view-expand", {
        detail: { mode: this.mode, ...this.selectedClip ? { archiveClip: this.selectedClip } : {}, ringingUntil: this.ringingUntil, ...e ? { openHistory: e } : {} },
        bubbles: !0,
        composed: !0
      })
    );
  }
  focusableElements() {
    const e = 'button:not([disabled]), ha-icon-button:not([disabled]), [href], video[controls], [tabindex]:not([tabindex="-1"])';
    return Array.from(
      this.renderRoot.querySelectorAll(
        `${e}, ring-view-ring-webrtc-player`
      )
    ).flatMap(
      (t) => t.localName === "ring-view-ring-webrtc-player" ? t.classList.contains("pending") ? [] : Array.from(t.shadowRoot?.querySelectorAll(e) ?? []) : [t]
    ).filter((t) => t.offsetParent !== null);
  }
  focusInitialControl() {
    this.inline || this.minimized || this.renderRoot.querySelector(".dialog")?.focus({ preventScroll: !0 });
  }
  attachGlobalListeners() {
    this.inline || window.addEventListener("dialog-closed", this.handleStreamInfoClosed), document.addEventListener("visibilitychange", this.handleVisibilityChange), window.addEventListener("pagehide", this.handlePageHide), window.addEventListener("pageshow", this.handlePageShow), window.addEventListener("blur", this.handleWindowBlur);
  }
  detachGlobalListeners() {
    window.removeEventListener("dialog-closed", this.handleStreamInfoClosed), document.removeEventListener("visibilitychange", this.handleVisibilityChange), window.removeEventListener("pagehide", this.handlePageHide), window.removeEventListener("pageshow", this.handlePageShow), window.removeEventListener("blur", this.handleWindowBlur);
  }
  suspendViewer() {
    this.cancelRecordingPreparation(!0), this.lifecycle.dispose(), this.session = this.lifecycle.current(), this.suspended = !0, this.mediaStatus = "idle";
  }
  updateInlineActivity() {
    const e = this.inlineVisible && document.visibilityState !== "hidden";
    !e && this.pip.active && (this.door.cancelHold(), this.cancelTalkPress());
    const t = (e || this.pip.active) && !this.pageUnloading;
    if (t !== this.inlineActive && (this.inlineActive = t, this.watchLatest(), !(!this.inline || !this.open))) {
      if (!t) {
        this.suspendInline();
        return;
      }
      this.suspended = !1, this.inlineStarted && this.startMedia();
    }
  }
  suspendInline() {
    this.inlineActive = !1, !(!this.inline || !this.open) && (this.resetVisitorActions(), this.recovery.clear(), this.cancelRecordingPreparation(!0), this.lifecycle.dispose(), this.releaseInlineLive(), this.session = this.lifecycle.current(), this.suspended = !0, this.mediaStatus = "idle");
  }
  detectDoorbellEvent(e) {
    const t = this.config?.doorbell_entity;
    if (!t || !this.hass) return;
    const i = this.hass.states[t], s = e?.states[t] ?? this.lastDoorbellEntity;
    this.lastDoorbellEntity = i;
    const r = $s(t, s, i);
    r && this.setRingingUntil(r);
  }
  setRingingUntil(e) {
    this.ringingUntil = this.ringAlert.schedule(e), this.ringing && this.ringingUntil && this.invalidateView(), this.ringing = !!this.ringingUntil, this.ringing || this.syncUrl();
  }
  syncUrl() {
    if (this.inline || this.minimized || !this.open || !this.config || !this.returnUrl || this.historyPlayback || Q(this.config)) return;
    const e = hn(this.returnUrl, {
      cardId: this.cardId,
      liveEntity: this.config.live_entity,
      recordingEntity: this.config.recording_entity,
      mode: this.mode,
      ringingUntil: this.ringingUntil
    });
    $e(e, e);
  }
  finishClose(e = !0, t = !0) {
    if (!this.open) return;
    const i = this.inline;
    this.historyPlayback = void 0, this.selectedClip = void 0, this.clearLiveConfirmation(), this.minimized && (t = !1), this.open = !1, this.browsing = !1, this.setMinimized(!1), this.pip.reset(), this.recovery.clear();
    const s = this.opener, r = this.returnUrl, n = this.config;
    this.renderRoot.querySelector("ring-view-ring-webrtc-player")?.stopTalking(), this.lifecycle.dispose(), this.releaseInlineLive(), this.session = this.lifecycle.current(), this.mediaStatus = "idle", vn(this), this.suspended = !1, this.resetMediaAttempt(), this.automaticLiveRetry = !0, this.recordingStarted = !0, this.statusAnnouncement = "", this.resetVisitorActions(), this.snapshots.reset(), this.setRingingUntil(), this.lastDoorbellEntity = void 0, this.detachGlobalListeners(), t && document.fullscreenElement && document.exitFullscreen().catch(() => {
    }), t && r && n && Oe(ze(), n) && $e(r, null), i || this.dispatchEvent(
      new CustomEvent("viewer-closed", { bubbles: !0, composed: !0 })
    ), t && this.notifyDialogClosed(), this.config = void 0, this.playback.resetClip(!0), this.returnUrl = void 0, this.inlineStarted = !0, e && s?.isConnected && s.focus(), this.opener = void 0;
  }
  notifyDialogClosed() {
    this.dispatchEvent(new CustomEvent("dialog-closed", {
      detail: { dialog: qe },
      bubbles: !0,
      composed: !0
    }));
  }
  icon(e) {
    return v`<svg viewBox="0 0 24 24" aria-hidden="true"><path d=${e}></path></svg>`;
  }
  claimInlineLive(e = !1) {
    const t = this.config?.live_entity;
    if (!this.inline || !t) return !0;
    const i = Tt.get(t);
    if (i && i !== this) {
      if (!e) return !1;
      i.pauseForInlineTakeover();
    }
    return Tt.set(t, this), !0;
  }
  releaseInlineLive() {
    const e = this.config?.live_entity;
    e && Tt.get(e) === this && Tt.delete(e);
  }
  pauseForInlineTakeover() {
    !this.inline || !this.open || this.mode !== "live" || (this.resetVisitorActions(), this.recovery.clear(), this.lifecycle.dispose(), this.releaseInlineLive(), this.session = this.lifecycle.current(), this.automaticLiveRetry = !1, this.mediaStatus = "awaiting-resume", this.statusAnnouncement = c(this.hass, "viewer.resume_live"));
  }
};
S.styles = Wr;
C([
  A({ attribute: !1 })
], S.prototype, "hass", 2);
C([
  A({ attribute: !1 })
], S.prototype, "config", 2);
C([
  A({ type: Boolean, reflect: !0 })
], S.prototype, "open", 2);
C([
  A({ type: Boolean, reflect: !0 })
], S.prototype, "inline", 2);
C([
  A({ attribute: !1 })
], S.prototype, "dashboardPoster", 2);
C([
  A({ type: Boolean, reflect: !0 })
], S.prototype, "minimized", 2);
C([
  b()
], S.prototype, "doorRestoreBlocked", 2);
C([
  b()
], S.prototype, "ringing", 2);
C([
  b()
], S.prototype, "loadedPoster", 2);
C([
  b()
], S.prototype, "mode", 2);
C([
  b()
], S.prototype, "nativeViewer", 2);
C([
  b()
], S.prototype, "nativeInfoAvailable", 2);
C([
  b()
], S.prototype, "nativeControlsHidden", 2);
C([
  b()
], S.prototype, "visitorHovered", 2);
C([
  b()
], S.prototype, "nativeRestarting", 2);
C([
  b()
], S.prototype, "liveConnection", 2);
C([
  b()
], S.prototype, "mediaStatus", 2);
C([
  b()
], S.prototype, "session", 2);
C([
  b()
], S.prototype, "suspended", 2);
C([
  b()
], S.prototype, "browsing", 2);
C([
  b()
], S.prototype, "streamProtocol", 2);
C([
  b()
], S.prototype, "historyPlayback", 2);
C([
  b()
], S.prototype, "recordingMuted", 2);
C([
  b()
], S.prototype, "recordingStarted", 2);
C([
  b()
], S.prototype, "liveMuted", 2);
C([
  b()
], S.prototype, "liveHasAudio", 2);
C([
  b()
], S.prototype, "recordingVideoFailed", 2);
C([
  b()
], S.prototype, "recordingPreparationActive", 2);
C([
  b()
], S.prototype, "recordingFailureDetail", 2);
C([
  b()
], S.prototype, "retryCount", 2);
C([
  b()
], S.prototype, "statusAnnouncement", 2);
C([
  b()
], S.prototype, "activeTalkback", 2);
C([
  b()
], S.prototype, "talkbackReason", 2);
C([
  b()
], S.prototype, "talkbackReady", 2);
C([
  b()
], S.prototype, "talkbackRequesting", 2);
C([
  b()
], S.prototype, "talkbackTalking", 2);
C([
  b()
], S.prototype, "feedbackBySource", 2);
C([
  b()
], S.prototype, "inlineStarted", 2);
C([
  b()
], S.prototype, "autoAspectRatio", 2);
C([
  b()
], S.prototype, "menuKind", 2);
C([
  b()
], S.prototype, "viewRevision", 2);
C([
  b()
], S.prototype, "opaqueClip", 2);
C([
  b()
], S.prototype, "selectedClip", 2);
C([
  b()
], S.prototype, "archivePlayback", 2);
S = C([
  ae(qe)
], S);
const Tt = /* @__PURE__ */ new Map(), zd = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  get RingViewDialog() {
    return S;
  }
}, Symbol.toStringTag, { value: "Module" }));
var Od = Object.defineProperty, jd = Object.getOwnPropertyDescriptor, j = (e, t, i, s) => {
  for (var r = s > 1 ? void 0 : s ? jd(t, i) : t, n = e.length - 1, o; n >= 0; n--)
    (o = e[n]) && (r = (s ? o(t, i, r) : o(r)) || r);
  return s && r && Od(t, i, r), r;
};
const Bd = 1e4, Fd = 640, Nd = 16 / 9, Os = 16, js = /* @__PURE__ */ new WeakMap();
let q = class extends G {
  constructor() {
    super(...arguments), this.preview = !1, this.intrinsicGridHeight = !1, this.dashboardPreview = new xr(this), this.editorPreviewFailed = !1, this.editorExpanded = !1, this.ringAlertVisible = !1, this.previewIntersecting = !1, this.previewVisible = !1, this.previewRequestId = 0, this.ringAlert = new er(() => this.updateRingAlert()), this.previewMarkersInitialized = !1, this.inlinePausedForViewer = !1, this.selectEditorMode = (e) => {
      this.editorMode = e;
    }, this.toggleEditorViewer = (e) => {
      if (this.editorExpanded = !this.editorExpanded, this.editorExpanded) {
        !this.config?.dashboard_controls && !this.editorMode && this.previewLiveActions(!0);
        const t = e?.currentTarget;
        this.editorFullscreenButton = t instanceof HTMLElement && t.localName === "ha-button" ? t : void 0;
        return;
      }
      this.updateComplete.then(() => {
        const t = this.renderRoot.querySelector("ring-view-preview-controls");
        (this.editorFullscreenButton ?? t?.shadowRoot?.querySelector(".expand"))?.focus({ preventScroll: !0 }), this.editorFullscreenButton = void 0;
      });
    }, this.simulateRing = () => this.showSimulatedRing(Date.now() + Ei), this.refreshActivityLabel = () => {
      this.requestUpdate();
    }, this.refreshPicture = () => {
      this.pictureViewer = this.config && Qe(this.config), this.pictureViewer && this.config && xe(this.config) && (this.inlinePausedForViewer = !0, this.renderRoot?.querySelector("ring-view-dialog[inline]")?.stopInline());
    }, this.openArchive = () => {
      if (!this.config || this.preview || this.isInCardPicker() || Qe(this.config)) return;
      const e = this.renderRoot.querySelector(".history") ?? this;
      Ye(e, {
        config: this.config,
        mode: ke(this.config),
        opener: e,
        openHistory: !0,
        ringingUntil: this.ringUntil
      });
    }, this.openViewer = () => {
      if (this.preview || this.isInCardPicker()) return;
      const e = this.config && Qe(this.config);
      if (e && e.returnPicture() !== "live") return;
      this.updateRingAlert();
      const t = this.renderRoot.querySelector(".preview") ?? void 0;
      Ye(t ?? this, {
        config: this.config,
        mode: (e || this.ringAlertVisible) && this.config?.live_entity ? "live" : ke(this.config),
        opener: t,
        ringingUntil: this.ringAlertVisible ? this.ringUntil : void 0
      });
    }, this.openExpandedViewer = (e) => {
      if (!this.config) return;
      e.stopPropagation();
      const t = e.currentTarget;
      t.stopInline(), this.inlinePausedForViewer = !0, Ye(t, {
        config: this.config,
        mode: e.detail.mode,
        openHistory: e.detail.openHistory,
        archiveClip: e.detail.archiveClip,
        opener: t,
        ringingUntil: e.detail.ringingUntil
      });
    }, this.handleViewerClosed = () => {
      this.inlinePausedForViewer && (this.inlinePausedForViewer = !1, this.updateComplete.then(() => this.initializeInlineViewer()));
    }, this.onNavigation = () => {
      window.clearTimeout(this.restoreViewerTimer), this.restoreViewerTimer = void 0, ei() && this.scheduleViewerRestore();
    }, this.handleKeyDown = (e) => {
      e.key !== "Enter" && e.key !== " " || (e.preventDefault(), this.openViewer());
    }, this.editorPosterError = (e) => {
      const t = e.currentTarget;
      this.editorDialog() && !this.isInCardPicker() && t.getAttribute("src") === this.lastPoster && (this.lastPoster = Re);
    }, this.handlePreviewError = (e) => {
      this.editorDialog() && !this.isInCardPicker() ? this.editorPosterError(e) : this.editorPreviewFailed = !0;
    }, this.handlePreviewLoad = (e) => {
      e.currentTarget instanceof HTMLImageElement && this.previewLoaded(e.currentTarget);
    }, this.previewLoaded = (e) => {
      e.dataset.entityId === this.previewEntityId() && this.applyAutoAspectRatio(ue(e));
    }, this.handleInlineAspectRatio = (e) => {
      const { aspectRatio: t } = e.detail;
      this.config?.aspect_ratio !== "auto" || e.currentTarget !== this.renderRoot.querySelector("ring-view-dialog[inline]") || t === void 0 || vt(this.inlineAspectRatio, t) || (this.inlineAspectRatio = t);
    }, this.handleDocumentVisibility = () => {
      this.updatePreviewVisibility();
    };
  }
  static async getConfigElement() {
    return await Promise.resolve().then(() => Gd), document.createElement("ring-view-editor");
  }
  static getStubConfig(e) {
    const t = e ? Object.keys(e.states).filter((o) => gt(e, o)) : [], i = t.filter((o) => !R(e.states[o])), s = i.length ? i : t, r = s.filter((o) => o.startsWith("camera.") && oe(e.states[o])), n = r.find((o) => e?.entities?.[o]?.platform === "ring") ?? s.find((o) => o.startsWith("select.")) ?? r[0] ?? s[0] ?? "camera.live_view";
    return { type: Zi, entity: n, grid_options: { rows: "auto" } };
  }
  setConfig(e) {
    const t = ce(e, this.hass, this.config);
    this.input = e, this.applyConfig(t);
  }
  applyConfig(e) {
    this.intrinsicGridHeight = e.grid_options?.rows === "auto" || e.grid_options?.rows === void 0 && e.aspect_ratio === "auto", e.aspect_ratio !== this.config?.aspect_ratio && (this.autoAspectRatio = void 0), (e.aspect_ratio !== this.config?.aspect_ratio || e.recording_entity !== this.config?.recording_entity || e.live_entity !== this.config?.live_entity) && (this.inlineAspectRatio = void 0), (e.recording_entity !== this.config?.recording_entity || e.snapshot_entity !== this.config?.snapshot_entity) && (this.previewMarkersInitialized = !1, this.recordingMarker = void 0, this.recordingTime = void 0, this.snapshotTimestamp = void 0, this.latestObservedPreviewSource = void 0), e.doorbell_entity !== this.config?.doorbell_entity && (this.ringUntil = void 0, this.updateRingAlert()), this.config = e, this.refreshPicture();
  }
  getCardSize() {
    return ft(this.config) ? 4 : 3;
  }
  getGridOptions() {
    const e = this.config?.grid_options, t = e?.rows === "auto" || e?.rows === void 0 && this.config?.aspect_ratio === "auto", i = {
      ...e,
      columns: e?.columns === "full" ? "full" : Math.max(12, e?.columns ?? 12),
      min_columns: 12,
      ...e?.max_columns !== void 0 ? { max_columns: Math.max(12, e.max_columns) } : {}
    };
    return t ? (e?.rows === void 0 && delete i.rows, e?.min_rows === void 0 ? delete i.min_rows : i.min_rows = Math.max(3, e.min_rows), e?.max_rows !== void 0 && (i.max_rows = Math.max(3, e.max_rows)), i) : (i.rows = Math.max(
      3,
      typeof e?.rows == "number" ? e.rows : 3
    ), i.min_rows = Math.max(3, e?.min_rows ?? 3), e?.max_rows !== void 0 && (i.max_rows = Math.max(3, e.max_rows)), i);
  }
  connectedCallback() {
    super.connectedCallback(), this.dataset.ringViewVersion = zo, window.addEventListener("location-changed", this.onNavigation), window.addEventListener("popstate", this.onNavigation), document.addEventListener("viewer-closed", this.handleViewerClosed), document.addEventListener("ring-view-picture-changed", this.refreshPicture), this.refreshPicture(), this.inlinePausedForViewer && this.config && !this.pictureViewer && !Oe(ze(), this.config) && (this.inlinePausedForViewer = !1), this.updateRingAlert(), this.updateComplete.then(() => {
      !this.isConnected || this.isInCardPicker() || (ti(this, this.preview ? void 0 : this.config), this.setupPreviewLifecycle(), ei() && this.scheduleViewerRestore(), this.initializeInlineViewer());
    });
  }
  disconnectedCallback() {
    ti(this), window.removeEventListener("location-changed", this.onNavigation), window.removeEventListener("popstate", this.onNavigation), document.removeEventListener("viewer-closed", this.handleViewerClosed), document.removeEventListener("ring-view-picture-changed", this.refreshPicture), this.teardownPreviewLifecycle(), this.resetEditorPreview(), this.ringAlert.cancel(), this.restoreViewerTimer !== void 0 && (window.clearTimeout(this.restoreViewerTimer), this.restoreViewerTimer = void 0), super.disconnectedCallback();
  }
  shouldUpdate(e) {
    if (this.dashboardPreview.needsRender) return !0;
    for (const i of e.keys())
      if (i !== "hass") return !0;
    if (!e.has("hass") || !this.config) return !1;
    if (!this.hass) return !0;
    const t = e.get("hass");
    return !t || this.connectedToHa !== this.hass.connection?.connected || this.input && "entity" in this.input && xi(t, this.hass, this.input) ? !0 : _i(t, this.hass, this.config);
  }
  willUpdate(e) {
    if (this.connectedToHa = this.hass?.connection?.connected, !this.hass || !this.config) {
      this.previewScope = void 0, this.previewConnection = void 0, this.lastPoster = void 0;
      return;
    }
    if (this.input && "entity" in this.input && e.has("hass")) {
      const h = e.get("hass");
      if (!h || xi(h, this.hass, this.input)) {
        const u = ce(this.input, this.hass, this.config);
        JSON.stringify(this.config) !== JSON.stringify(u) && this.applyConfig(u);
      }
    }
    if (this.observePreviewMedia(), e.has("preview") && !this.preview && this.resetEditorPreview(), !this.preview && e.has("hass") && this.detectDoorbellEvent(e.get("hass")), this.isInCardPicker()) return;
    const t = this.editorDialog(), i = t ? js.get(t) : void 0, s = i && z(i.config) === z(this.config) && i.config.recording_entity === this.config.recording_entity && i.config.live_entity === this.config.live_entity && i.config.snapshot_entity === this.config.snapshot_entity;
    t && i?.config !== this.config && (s ? this.restoreEditorPreview(i, this.config) : (this.resetEditorPreview(), this.previewLiveActions(!1)));
    const r = this.previewEntityId(), n = this.hass.states[r], o = r.startsWith("image.") ? Te(this.hass, n, r) : t ? r.startsWith("camera.") && !R(n) ? void 0 : Re : Te(this.hass, n, r), a = kr(this.hass, r), d = a !== this.previewScope || this.previewConnection !== this.hass.connection, l = o !== this.lastFallbackPoster;
    (d || l || this.connectedToHa === !1 || !t && R(n)) && (this.previewScope = a, this.previewConnection = this.hass.connection, this.editorPreviewFailed = !1, this.lastFallbackPoster = o, this.lastPoster = o, this.lastPreviewSize = void 0, this.previewRequestId += 1, d && (this.autoAspectRatio = s ? i.ratio : void 0)), t && js.set(t, {
      config: this.config,
      mode: this.editorMode,
      ringUntil: this.simulatedRingUntil,
      ratio: this.autoAspectRatio
    });
  }
  updated(e) {
    if (!this.isConnected) return;
    const t = e, i = t.has("config"), s = e.has("hass") && !!e.get("hass") != !!this.hass;
    (i || e.has("preview") || s) && !this.isInCardPicker() && (ti(this, this.preview ? void 0 : this.config), this.teardownPreviewLifecycle(), this.setupPreviewLifecycle()), this.editorDialog() && !this.isInCardPicker() ? (t.has("editorExpanded") && this.updatePreviewVisibility(), this.previewVisible && (!this.lastPreviewSize || t.has("editorExpanded")) && this.refreshPreview(!1)) : !this.isInCardPicker() && this.config && !xe(this.config) && (e.has("hass") || i) && this.previewVisible && this.refreshPreview(!0), !this.isInCardPicker() && this.hass && this.config && this.scheduleViewerRestore(), i && this.config?.aspect_ratio === "auto" && this.readPreviewAspectRatio(), !this.isInCardPicker() && !this.preview && this.config && xe(this.config) && this.initializeInlineViewer();
  }
  render() {
    if (!this.hass || !this.config)
      return this.dashboardPreview.reset(), p;
    if (Q(this.config) && !this.config.snapshot_entity)
      return this.dashboardPreview.reset(), v`<ha-card><ha-alert alert-type="warning" role="status">
        ${c(this.hass, "config.no_sources")}
      </ha-alert></ha-card>`;
    const e = this.previewEntityId(), t = this.hass.states[e], i = this.config.name || ie(
      this.hass.states[z(this.config)],
      c(this.hass, "common.camera")
    ), s = !!this.editorDialog() && !this.isInCardPicker(), r = this.preview ? this.editorMode ?? ke(this.config) : this.ringAlertVisible && this.config.live_entity ? "live" : ke(this.config), n = this.isInCardPicker(), o = n || this.preview, a = xe(this.config), d = !n && !s && !!e && R(t), l = a && !n ? this.inlineAspectRatio ?? (o ? this.autoAspectRatio : void 0) : this.autoAspectRatio, h = {
      "--ring-view-aspect-ratio": Ur(
        this.config.aspect_ratio,
        l
      ),
      "--ring-view-fit-mode": this.config.fit_mode
    }, u = n ? p : ft(this.config) ?? p, m = !o && this.pictureViewer, g = c(this.hass, "viewer.pip_return"), w = v`<svg viewBox="0 0 24 24" aria-hidden="true">
      <path d=${Hi}></path>
    </svg>`;
    if ((o || a || !e) && this.dashboardPreview.reset(), a && !o)
      return v`
        <ha-card class="interactive">
          <div class="inline-shell" data-toolbar=${u} style=${zt(h)}>
            <ring-view-dialog
              inline
              .hass=${this.hass}
              .dashboardPoster=${this.config.preview_source === "default" ? void 0 : e}
              @ring-view-expand=${this.openExpandedViewer}
              @ring-view-media-aspect-ratio=${this.handleInlineAspectRatio}
            ></ring-view-dialog>
            ${m ? v`
              <button type="button" class="picture-return" @click=${() => {
        m.returnPicture() === "live" && this.initializeInlineViewer("live");
      }}>
                ${w} <span>${g}</span>
              </button>` : p}
          </div>
        </ha-card>
      `;
    const f = !o, k = s && this.lastPoster === Re || this.preview && (s || a) && r === "live" ? void 0 : Js(this.hass, this.config), T = k ? Nt(this.hass, k) : void 0, x = T === void 0 ? void 0 : Ys(this.hass, T, Date.now(), !!(k && Pi(this.hass, k))), L = f && Q(this.config) ? c(this.hass, "card.open_named_image", { name: i }) : f ? c(this.hass, "card.open_viewer", {
      name: i,
      mode: jr(r, this.hass)
    }) : c(this.hass, "card.preview_alt", { name: i }), y = x ? `${L}. ${x.accessible}.` : L;
    return v`
      <ha-card class=${o ? "safe-preview" : p}>
        <div
          class="preview"
          data-toolbar=${s || this.preview ? u : p}
          style=${zt(h)}
          role=${s ? "group" : f ? "button" : "img"}
          tabindex=${f ? "0" : p}
          aria-label=${m ? g : y}
          title=${m ? g : f ? c(
      this.hass,
      Q(this.config) ? "card.open_image" : r === "live" ? "card.open_live" : "card.open_recording"
    ) : p}
          @click=${f ? this.openViewer : void 0}
          @keydown=${f ? this.handleKeyDown : void 0}
        >
          ${!o && e ? this.dashboardPreview.render({
      hass: this.hass,
      entityId: e,
      url: d ? "" : this.lastPoster ?? "",
      feedback: !0,
      onLoad: this.previewLoaded
    }) : o && !d && !this.editorPreviewFailed ? v`
                <img
                  data-entity-id=${e}
                  src=${n ? Re : this.lastPoster ?? p}
                  alt=${c(this.hass, "card.preview_alt", { name: i })}
                  @load=${this.handlePreviewLoad}
                  @error=${this.handlePreviewError}
                />
              ` : v`<div class="placeholder">
                ${c(this.hass, !e && this.config.recording_entity ? "viewer.play_recording" : "card.preview_unavailable")}
              </div>`}
          ${s || this.preview && !n && this.config.dashboard_controls ? v`<ring-view-preview-controls ?inline=${!this.editorExpanded}
                ?inert=${!s} aria-hidden=${s ? p : "true"}
                .hass=${this.hass} .config=${this.config} .mode=${r}
                .cameraName=${i} .poster=${s ? this.lastPoster : void 0}
                .posterError=${s ? this.editorPosterError : void 0}
                .expanded=${this.editorExpanded} .ringingUntil=${this.simulatedRingUntil}
                .select=${s ? this.selectEditorMode : void 0}
                .toggleViewer=${s ? this.toggleEditorViewer : void 0}
                .activityId=${x ? k : void 0}
              ></ring-view-preview-controls>` : this.config.show_name || x ? v`
                <div class="header-copy"><div class="camera-identity">
                  ${this.config.show_name ? v`<div class="name">${i}</div>` : p}
                  ${x ? v`
                        <ring-view-activity-time dashboard
                          aria-hidden="true"
                          .hass=${this.hass}
                          .entityId=${k}
                          @ring-view-activity-tick=${this.refreshActivityLabel}
                        ></ring-view-activity-time>
                      ` : p}
                </div></div>
              ` : p}
          ${m ? v`<span class="picture-badge">${w}</span>` : p}
          ${!o && this.ringAlertVisible ? v`<div class="ring-alert" role="status">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d=${rr}></path>
                </svg>
                <span>${c(this.hass, "ring.alert")}</span>
              </div>` : p}
        </div>
        ${!o && !m && O(this.hass, this.config).history ? Gr(this.hass, !0, this.openArchive) : p}
      </ha-card>
      ${s ? v`<div class="preview-tools">
        <ha-button appearance="plain" @click=${this.simulateRing}>
          <ha-icon slot="start" icon="mdi:bell-ring-outline"></ha-icon>
          ${c(this.hass, "editor.simulate_ring")}
        </ha-button>
        <ha-button appearance="plain" @click=${this.toggleEditorViewer}>
          <ha-icon slot="start" icon="mdi:fullscreen"></ha-icon>
          ${c(this.hass, "editor.preview_fullscreen")}
        </ha-button>
      </div>` : p}
    `;
  }
  // Local to the HA card editor. Do not write to the real viewer's storage,
  // navigation history, doorbell state or Home Assistant.
  previewLiveActions(e, t) {
    const i = Ai(this.hass, this.config, e), s = t && Ai(this.hass, t, e);
    (i.talk && !s?.talk || i.snapshot && !s?.snapshot || i.liveDoor && !s?.liveDoor || t && t.show_action_button_labels !== this.config.show_action_button_labels && (i.talk || i.liveDoor)) && (this.editorMode = "live");
  }
  restoreEditorPreview(e, t) {
    const i = e.config;
    this.editorMode = e.mode, i.dashboard_autoplay !== t.dashboard_autoplay || i.opening_view !== t.opening_view || i.preview_source !== t.preview_source ? this.editorMode = void 0 : this.previewLiveActions(this.editorExpanded, i), e.ringUntil && e.ringUntil > Date.now() && this.showSimulatedRing(e.ringUntil);
  }
  showSimulatedRing(e) {
    window.clearTimeout(this.simulationTimer), this.simulatedRingUntil = e, this.simulationTimer = window.setTimeout(() => {
      this.simulatedRingUntil = void 0, this.simulationTimer = void 0;
    }, Math.max(0, e - Date.now()));
  }
  resetEditorPreview() {
    window.clearTimeout(this.simulationTimer), this.simulationTimer = void 0, this.simulatedRingUntil = void 0, this.editorExpanded = !1, this.editorFullscreenButton = void 0, this.editorMode = void 0;
  }
  previewEntityId() {
    const e = this.config, t = this.preview ? this.editorMode ?? (e.dashboard_autoplay ? ke(e) : void 0) : void 0;
    return Ea(
      this.hass,
      t ? { ...e, preview_source: "default" } : e,
      t ?? ke(e),
      this.latestObservedPreviewSource,
      this.recordingTime
    );
  }
  observePreviewMedia() {
    this.recordingTime = _a(this.hass, this.config, this.recordingTime);
    const e = this.hass?.states[this.config.recording_entity], t = R(e) ? void 0 : Ca(e), i = jt(
      this.config.snapshot_entity ? this.hass?.states[this.config.snapshot_entity] : void 0
    );
    if (!this.previewMarkersInitialized) {
      this.previewMarkersInitialized = !0, this.recordingMarker = t, this.snapshotTimestamp = i;
      return;
    }
    const s = t !== void 0 && t !== this.recordingMarker, r = i !== void 0 && i !== this.snapshotTimestamp;
    s !== r ? this.latestObservedPreviewSource = s ? "last_recording" : "snapshot" : s && (this.latestObservedPreviewSource = void 0), t !== void 0 && (this.recordingMarker = t), i !== void 0 && (this.snapshotTimestamp = i);
  }
  initializeInlineViewer(e) {
    if (!this.hass || !this.config || this.inlinePausedForViewer || Qe(this.config)) return;
    const t = this.renderRoot.querySelector(
      "ring-view-dialog[inline]"
    );
    if (!t) return;
    t.hass = this.hass;
    const i = e ?? ke(this.config);
    t.showInline({
      config: Jn(this.hass, this.config),
      mode: i,
      start: e ?? (this.config.dashboard_autoplay ? i : "on_demand"),
      aspectRatio: this.inlineAspectRatio,
      ringingUntil: this.ringAlertVisible ? this.ringUntil : void 0
    }), t.setInlineVisible(this.previewVisible);
  }
  scheduleViewerRestore() {
    if (this.preview || this.restoreViewerTimer !== void 0 || !this.config || this.isInCardPicker() || Qe(this.config)) return;
    const e = ei();
    if (e ? !Ns(this.config, e.camera) : !Oe(ze(), this.config)) return;
    const t = Ae();
    this.restoreViewerTimer = window.setTimeout(() => {
      if (this.restoreViewerTimer = void 0, this.preview || !this.isConnected || !this.hass || !this.config || Ae() !== t) return;
      const i = ze();
      if (e) {
        const n = Ks(e.camera);
        if (!n.includes(this.config)) return;
        if (n.length !== 1) {
          $e(Pt(t), null);
          return;
        }
        if (e.mode === "live" ? !this.config.live_entity : !this.config.recording_entity) return;
      } else {
        if (!Oe(i, this.config)) return;
        const n = i.cardId === void 0 ? void 0 : Fs(i.cardId);
        if (n !== void 0 && n !== ee(this.config)) return;
      }
      const s = e?.mode ?? i?.mode;
      if (!s) return;
      const r = this.renderRoot.querySelector(".preview") ?? void 0;
      xe(this.config) && (this.renderRoot.querySelector("ring-view-dialog[inline]")?.stopInline(), this.inlinePausedForViewer = !0), Ye(r ?? this, {
        config: this.config,
        mode: s,
        notificationCamera: e?.camera,
        opener: r,
        restored: !0,
        cardId: i?.cardId,
        ringingUntil: i?.ringingUntil !== void 0 && i.ringingUntil > Date.now() ? i.ringingUntil : void 0
      });
    }, e ? 120 : 0);
  }
  detectDoorbellEvent(e) {
    const t = this.config?.doorbell_entity;
    if (!t || !this.hass) return;
    const i = e?.states[t], s = this.hass.states[t], r = $s(t, i, s);
    r && (this.ringUntil = r, this.updateRingAlert());
  }
  updateRingAlert() {
    this.ringUntil = this.ringAlert.schedule(this.ringUntil, this.isConnected), this.ringAlertVisible = !!this.ringUntil;
  }
  readPreviewAspectRatio() {
    const e = this.renderRoot.querySelector(".preview > img");
    e?.complete && this.applyAutoAspectRatio(ue(e));
  }
  applyAutoAspectRatio(e) {
    this.config?.aspect_ratio !== "auto" || vt(this.autoAspectRatio, e) || (this.autoAspectRatio = e);
  }
  setupPreviewLifecycle() {
    if (this.isInCardPicker() || this.previewIntersectionObserver || this.previewResizeObserver) return;
    const e = this.renderRoot.querySelector(
      ".preview, .inline-shell"
    );
    e && (typeof IntersectionObserver > "u" ? this.previewIntersecting = !0 : (this.previewIntersectionObserver = new IntersectionObserver((t) => {
      const i = t[t.length - 1];
      i && (this.previewIntersecting = i.isIntersecting || i.intersectionRatio > 0, this.updatePreviewVisibility());
    }), this.previewIntersectionObserver.observe(e)), typeof ResizeObserver < "u" && (this.previewResizeObserver = new ResizeObserver(() => {
      !this.previewVisible || this.previewResizeFrame !== void 0 || (this.previewResizeFrame = window.requestAnimationFrame(() => {
        this.previewResizeFrame = void 0, this.refreshPreview(!1);
      }));
    }), this.previewResizeObserver.observe(e)), document.addEventListener("visibilitychange", this.handleDocumentVisibility), this.updatePreviewVisibility());
  }
  teardownPreviewLifecycle() {
    this.renderRoot.querySelector("ring-view-dialog[inline]")?.setInlineVisible(!1), this.previewIntersectionObserver?.disconnect(), this.previewResizeObserver?.disconnect(), this.previewIntersectionObserver = void 0, this.previewResizeObserver = void 0, document.removeEventListener("visibilitychange", this.handleDocumentVisibility), this.stopPreviewRefreshTimer(), this.previewResizeFrame !== void 0 && (window.cancelAnimationFrame(this.previewResizeFrame), this.previewResizeFrame = void 0), this.previewVisible = !1, this.previewIntersecting = !1, this.previewRequestId += 1;
  }
  updatePreviewVisibility() {
    if (this.isInCardPicker()) return;
    const e = (this.previewIntersecting || this.editorExpanded) && document.visibilityState !== "hidden";
    if (e !== this.previewVisible) {
      if (this.previewVisible = e, this.config && xe(this.config) && !this.preview) {
        this.stopPreviewRefreshTimer(), this.renderRoot.querySelector("ring-view-dialog[inline]")?.setInlineVisible(e);
        return;
      }
      if (e) {
        this.dashboardPreview.retry(), this.refreshPreview(!0), this.previewRefreshTimer = window.setInterval(() => {
          this.refreshPreview(!0);
        }, Bd);
        return;
      }
      this.stopPreviewRefreshTimer(), this.previewRequestId += 1;
    }
  }
  stopPreviewRefreshTimer() {
    this.previewRefreshTimer !== void 0 && (window.clearInterval(this.previewRefreshTimer), this.previewRefreshTimer = void 0);
  }
  async refreshPreview(e) {
    if (!this.isConnected || this.isInCardPicker() || !this.previewVisible || !this.hass || !this.config) return;
    const t = this.editorDialog();
    if (t && this.lastFallbackPoster === Re) return;
    const i = this.renderRoot.querySelector(".preview");
    if (!i) return;
    const s = Math.max(1, window.devicePixelRatio || 1), r = i.clientWidth || i.getBoundingClientRect().width, n = r > 0 ? r : Fd, o = i.clientHeight || i.getBoundingClientRect().height, a = ki(this.config.aspect_ratio) ?? Nd, d = o > 0 ? o : n / a, l = Math.ceil((this.editorExpanded ? Math.max(n, window.innerWidth) : n) * s), h = Math.ceil(d * s);
    if (!e && this.lastPreviewSize && Math.abs(l - this.lastPreviewSize.width) < Os && Math.abs(h - this.lastPreviewSize.height) < Os)
      return;
    this.lastPreviewSize = { width: l, height: h };
    const u = this.previewEntityId();
    if (!u.startsWith("camera.") || this.hass.connection?.connected === !1 || R(this.hass.states[u])) return;
    const m = this.hass, g = ++this.previewRequestId;
    let w;
    try {
      w = t || this.config.aspect_ratio === "auto" ? await sa(m, u, l) : await ia(m, u, l, h);
    } catch {
      if (!t) return;
      w = Re;
    }
    g !== this.previewRequestId || !this.isConnected || !this.previewVisible || this.isInCardPicker() || this.editorDialog() !== t || this.previewEntityId() !== u || (this.lastPoster = w, this.editorPreviewFailed = !1, this.dashboardPreview.retry());
  }
  /**
   * Home Assistant mounts picker previews inside `hui-card-picker`. Keep that
   * catalog surface representative without exposing a user's camera image.
   * The standard `preview` property is also used while editing dashboards, so
   * the ancestor check intentionally distinguishes the picker from edit mode.
   */
  isInCardPicker() {
    return !!this.ancestor("hui-card-picker");
  }
  editorDialog() {
    return this.preview && this.isConnected ? this.ancestor("hui-dialog-edit-card") : void 0;
  }
  ancestor(e) {
    let t = this.parentNode ?? this.getRootNode();
    for (; t; ) {
      if (t instanceof Element && t.localName === e) return t;
      t = t instanceof ShadowRoot ? t.host : t.parentNode;
    }
  }
};
q.styles = ed;
j([
  A({ attribute: !1 })
], q.prototype, "hass", 2);
j([
  A({ reflect: !0 })
], q.prototype, "layout", 2);
j([
  A({ type: Boolean })
], q.prototype, "preview", 2);
j([
  A({
    type: Boolean,
    reflect: !0,
    attribute: "intrinsic-grid-height"
  })
], q.prototype, "intrinsicGridHeight", 2);
j([
  b()
], q.prototype, "config", 2);
j([
  b()
], q.prototype, "editorPreviewFailed", 2);
j([
  b()
], q.prototype, "editorMode", 2);
j([
  b()
], q.prototype, "editorExpanded", 2);
j([
  b()
], q.prototype, "simulatedRingUntil", 2);
j([
  b()
], q.prototype, "lastPoster", 2);
j([
  b()
], q.prototype, "autoAspectRatio", 2);
j([
  b()
], q.prototype, "inlineAspectRatio", 2);
j([
  b()
], q.prototype, "ringAlertVisible", 2);
j([
  b()
], q.prototype, "pictureViewer", 2);
q = j([
  ae(wi)
], q);
window.customCards = window.customCards || [];
window.customCards.some((e) => e.type === wi) || window.customCards.push({
  type: wi,
  name: Ha,
  description: c(void 0, "card.description"),
  preview: !0,
  getEntitySuggestion: (e, t) => gt(e, t) ? { config: { type: Zi, entity: t } } : null
});
var Kd = Object.defineProperty, Wd = Object.getOwnPropertyDescriptor, We = (e, t, i, s) => {
  for (var r = s > 1 ? void 0 : s ? Wd(t, i) : t, n = e.length - 1, o; n >= 0; n--)
    (o = e[n]) && (r = (s ? o(t, i, r) : o(r)) || r);
  return s && r && Kd(t, i, r), r;
};
function Lt(e, t) {
  const i = e.states[t];
  return !(t.startsWith("event.") && i?.state === "unknown") && R(i);
}
function Zd(e, t, i, s, r, n, o = !1) {
  const a = O(e, t, n), d = a.live !== "no", l = a.recording !== "no" || o, h = Ne(t), u = Q(t), m = J(e, t.recording_entity), g = !!t.snapshot_entity, w = (E) => ({ name: E, type: "constant" }), f = (E, ye, $t = !1) => ({
    name: E,
    required: $t,
    selector: { select: { mode: "dropdown", options: Object.entries(ye).map(
      ([sn, rn]) => ({ value: sn, label: c(e, rn) })
    ) } }
  }), k = (E) => ({ name: E, selector: { boolean: {} } }), T = (E, ye, $t) => ({ name: E, iconPath: ye, type: "expandable", flatten: !0, schema: $t }), x = { last_recording: "common.last_recording", live: "common.live" }, L = !t.dashboard_autoplay, y = [
    k("dashboard_controls"),
    ...t.dashboard_controls ? [f("dashboard_control_layout", {
      overlay: "editor.layout_overlay",
      toolbar: "editor.layout_toolbar",
      bottom: "editor.layout_bottom"
    }, !0)] : [],
    ...h ? [f("opening_view", { ...x, last_used: "editor.last_used" }, !0)] : [],
    k("dashboard_autoplay")
  ];
  (L || t.dashboard_controls) && y.push(f("dashboard_tap_action", {
    fullscreen: "editor.tap_fullscreen",
    play: L ? "editor.tap_play" : "editor.tap_player"
  }, !0)), L && (h || g || a.archive.images.length || t.event_image_entity) && (!m || d && g) && y.push(f("preview_source", {
    ...l && !m ? { last_recording: "editor.preview_recording" } : {},
    ...a.archive.images.length || t.event_image_entity ? { event: "editor.event_preview" } : {},
    ...d ? { live: "editor.preview_live" } : {},
    ...h ? { default: "editor.preview_default" } : {},
    ...g ? { snapshot: "editor.preview_snapshot" } : {},
    ...l && g && !m ? { newest: "editor.preview_newest" } : {}
  }, !0));
  const _ = (E, ye) => ye && !E.includes(ye) ? [...E, ye] : E, U = s.filter((E) => E.startsWith("camera.") && oe(e.states[E])), wt = s.filter((E) => Di(e, E)), Z = [
    { name: "live_entity", selector: { entity: { include_entities: _(U, t.live_entity) } } },
    { name: "recording_entity", selector: { entity: { include_entities: _(wt, t.recording_entity) } } }
  ], Ze = U.filter((E) => E !== t.live_entity);
  (t.dashboard_stream || d && !t.two_way_audio && !t.door_entity && Ze.length) && Z.push({ name: "dashboard_stream", selector: { entity: {
    include_entities: _(Ze, t.dashboard_stream)
  } } }), (Object.keys(e.states).some((E) => E.startsWith("image.")) || t.event_image_entity) && Z.push({ name: "event_image_entity", selector: { entity: { domain: "image" } } }), m && Z.push(f("recording_selection", {
    newest: "editor.recording_selection_newest",
    selected: "editor.recording_selection_selected"
  }, !0)), Z.push(
    { name: "snapshot_entity", required: !t.entity && L && ["snapshot", "newest"].includes(t.preview_source), selector: { entity: { domain: "camera" } } },
    { name: "last_activity_entity", selector: { entity: { filter: [
      { domain: "sensor" },
      { domain: "event" },
      { domain: "input_datetime" },
      { domain: "binary_sensor" }
    ] } } },
    { name: "doorbell_entity", selector: { entity: { filter: [
      { domain: "event", device_class: "doorbell" },
      { domain: "binary_sensor" }
    ] } } }
  );
  const Qi = !B.some((E) => t[E] && Lt(e, t[E]));
  !r && Qi && (!("entity" in i) || B.some((E) => i[E] !== void 0) || i.dashboard_stream || i.history_camera || i.event_image_entity !== void 0) && Z.push(w("_reset"));
  const Gi = [
    { name: "_camera", required: !0, selector: { entity: { include_entities: s } } },
    { ...T("sources", po, Z), expanded: !!r || !Qi || u && !g }
  ];
  if (r) return Gi;
  const Jt = [
    { name: "door_entity", selector: { entity: { domain: "lock" } } }
  ];
  t.door_entity && (Jt.push(
    { name: "door_contact_entity", selector: { entity: { domain: "binary_sensor" } } },
    f("door_action", { unlock: "editor.door_action_unlock", open: "editor.door_action_open" }, !0),
    f("door_control_visibility", {
      live_only: "editor.door_visibility_live",
      all_views: "editor.door_visibility_all"
    }, !0),
    k("door_hold_to_activate")
  ), (t.dashboard_controls || t.door_control_location === "dashboard_only") && Jt.push(f("door_control_location", {
    dashboard_and_viewer: "editor.door_location_dashboard",
    viewer_only: "editor.door_location_viewer",
    dashboard_only: "editor.door_location_dashboard_only"
  }, !0)));
  const kt = d && (a.talk !== "no" || t.two_way_audio) ? [k("two_way_audio")] : [];
  d && t.two_way_audio && e.entities?.[t.live_entity]?.platform === "ring" && Z.push({ name: "talkback_provider", selector: { select: { mode: "dropdown", options: [
    { value: "auto", label: c(e, "editor.talkback_auto") },
    { value: "home_assistant", label: "Home Assistant" },
    { value: "ring_view", label: "Ring View" }
  ] } } }), !t.snapshotDisabled && (d || l) && (kt.push(k("show_snapshot_button")), t.show_snapshot_button && Z.push({ name: "snapshot_directory", required: !0, selector: { text: {} } }));
  const Xi = s.filter((E) => E.startsWith("camera.") && me.has(e.entities?.[E]?.platform ?? ""));
  (Xi.length || t.history_camera) && typeof t.history_source != "string" && Z.push({ name: "history_camera", selector: { entity: { include_entities: _(Xi, t.history_camera) } } }), (me.has(a.platform) || t.history_camera || t.history_source === !1) && typeof t.history_source != "string" && kt.push(k("_history"));
  const Yi = (E) => (E === "live" ? d : l) && (t.dashboard_controls || t.opening_view === "last_used" || t.opening_view === E);
  return [
    ...Gi,
    ...u ? [] : [T("dashboard", to, y)],
    T("card_appearance", co, [
      k("show_name"),
      { name: "name", selector: { text: {} } },
      ...!u && (t.two_way_audio && d || t.door_entity) ? [k("show_action_button_labels")] : [],
      ...u ? [] : [k("show_pip_button")],
      { name: "", type: "grid", schema: [
        f("aspect_ratio", {
          auto: "editor.aspect_auto",
          "16:9": "editor.aspect_widescreen",
          "4:3": "editor.aspect_standard",
          "1:1": "editor.aspect_square"
        }),
        f("fit_mode", { contain: "editor.fit_contain", cover: "editor.fit_cover" })
      ] }
    ]),
    ...kt.length ? [T("features", no, kt)] : [],
    ...u ? [] : [
      T("door_access", hr, Jt),
      T("playback", gi, [
        ...xe(t) ? [
          w("_audio_dashboard"),
          ...Yi("last_recording") ? [k("dashboard_recording_muted")] : [],
          ...Yi("live") ? [k("dashboard_live_muted")] : [],
          { name: "_before_fullscreen", type: "divider" }
        ] : [],
        w("_fullscreen"),
        ...l ? [k("fullscreen_autoplay_recording"), k("recording_muted")] : [],
        ...d ? [k("live_muted")] : []
      ])
    ]
  ];
}
const Qd = {
  dashboard_stream: "editor.dashboard_stream",
  event_image_entity: "editor.event_image_entity",
  history_camera: "editor.history_camera",
  _history: "editor.history_source",
  recording_entity: "editor.recording_entity",
  recording_selection: "editor.recording_selection",
  live_entity: "editor.live_entity",
  snapshot_entity: "editor.snapshot_entity",
  show_snapshot_button: "editor.show_snapshot_button",
  snapshot_directory: "editor.snapshot_directory",
  dashboard_controls: "editor.dashboard_controls",
  dashboard_control_layout: "editor.dashboard_control_layout",
  dashboard_tap_action: "editor.dashboard_tap_action",
  features: "editor.features",
  sources: "editor.sources",
  playback: "editor.playback",
  dashboard_autoplay: "editor.dashboard_autoplay",
  dashboard_recording_muted: "editor.dashboard_recording_muted",
  dashboard_live_muted: "editor.dashboard_live_muted",
  opening_view: "editor.opening_view",
  fullscreen_autoplay_recording: "editor.fullscreen_autoplay_recording",
  recording_muted: "editor.recording_muted",
  live_muted: "editor.live_muted",
  two_way_audio: "editor.two_way_audio",
  talkback_provider: "editor.talkback_provider",
  doorbell_entity: "editor.doorbell_entity",
  door_access: "editor.door_access",
  door_entity: "editor.door_entity",
  door_contact_entity: "editor.door_contact_entity",
  door_action: "editor.door_action",
  door_control_visibility: "editor.door_control_visibility",
  door_hold_to_activate: "editor.door_hold_to_activate",
  door_control_location: "editor.door_control_location",
  card_appearance: "editor.card_appearance",
  name: "editor.name",
  show_name: "editor.show_name",
  last_activity_entity: "editor.last_activity_entity",
  show_action_button_labels: "editor.show_action_button_labels",
  show_pip_button: "editor.show_pip_button",
  preview_source: "editor.preview_source",
  _camera: "common.camera",
  dashboard: "editor.card_behavior",
  _audio_dashboard: "editor.card",
  _fullscreen: "editor.fullscreen",
  aspect_ratio: "editor.aspect_ratio",
  fit_mode: "editor.fit_mode"
};
let be = class extends G {
  constructor() {
    super(...arguments), this.talkProbe = new sr(), this.nativeChecked = !1, this.nativeAvailable = !1, this.cameraIds = [], this.candidateIds = [], this.latest = new Wi(this, () => this.watchLatest()), this.computeLabel = (e) => {
      if (e.name === "_reset")
        return v`<ha-button appearance="plain" @click=${this.resetSources}>
        ${c(this.hass, "editor.reset_sources")}
      </ha-button>`;
      const t = Qd[e.name];
      return t ? c(this.hass, t) : void 0;
    }, this.computeHelper = (e) => {
      const t = this.draft?.input ?? this.input;
      if (B.some((i) => e.name === i && t?.[i] === !1))
        return c(this.hass, "editor.source_disabled");
      if (e.name === "recording_entity") return c(this.hass, "editor.recording_hint");
      if (e.name === "_history") return c(this.hass, "editor.history_visibility");
      if (e.name === "history_camera") return c(this.hass, "editor.history_hint");
      if (e.name === "dashboard_stream") return c(this.hass, "editor.stream_hint");
      if (e.name === "_camera" && this.config && this.hass) {
        const i = O(this.hass, this.config, this.talkProbe.read(this.hass, this.config, this));
        if (me.has(i.platform)) {
          const s = [];
          if (i.live === "yes" && s.push("common.live"), (i.recording === "yes" || this.latest.item) && s.push("common.last_recording"), i.snapshot === "yes" && s.push("editor.show_snapshot_button"), i.doorbell === "yes" && s.push("editor.doorbell_entity"), i.talk === "yes" && s.push("editor.two_way_audio"), i.image && s.push("editor.event_preview"), s.length) return c(this.hass, "editor.detected") + " · " + s.map((r) => c(this.hass, r)).join(" · ");
        }
      }
      if (e.name === "live_entity") return c(this.hass, "editor.source_hint");
      if (e.name === "opening_view" && this.config?.opening_view === "last_used_or_live")
        return c(this.hass, "editor.last_used_live_fallback");
      if (e.name === "dashboard_tap_action" && this.config && !this.config.dashboard_autoplay && !this.config.dashboard_controls && this.config.dashboard_tap_action === "play")
        return c(this.hass, "editor.helper_second_tap");
      if (e.name === "snapshot_directory" && this.config) {
        const i = Pa(this.config.snapshot_directory);
        return i === "public" ? c(this.hass, "editor.helper_snapshot_directory_public") : i === "custom" ? c(this.hass, "editor.helper_snapshot_directory_custom") : void 0;
      }
      if (e.name === "door_control_location" && !this.config?.dashboard_controls && this.config?.door_control_location === "dashboard_only")
        return c(this.hass, "editor.door_dashboard_hidden");
      if (e.name === "door_hold_to_activate" && !this.config?.door_hold_to_activate)
        return c(this.hass, "editor.single_tap");
      if (e.name === "door_control_visibility" && this.config?.door_control_visibility === "all_views")
        return c(this.hass, "editor.door_recordings");
      if (e.name === "dashboard_autoplay" && this.config?.dashboard_autoplay) {
        const { opening_view: i, dashboard_live_muted: s, dashboard_recording_muted: r } = this.config, n = i !== "last_recording" && !s || i !== "live" && !r, o = [];
        return (i === "last_used" || i === "last_used_or_live") && o.push(c(this.hass, "editor.autoplay_last_used")), n && o.push(c(this.hass, "editor.autoplay_sound")), o.join(" ") || void 0;
      }
    }, this.resetSources = () => {
      if (!this.hass || !this.config || !this.input) return;
      const e = ce(this.input, this.hass, this.config);
      if (B.some((i) => e[i] && Lt(this.hass, e[i]))) return;
      const t = { ...this.input, entity: z(e) };
      for (const i of B) delete t[i];
      delete t.recording_selection, delete t.event_image_entity, delete t.dashboard_stream, delete t.history_camera, this.propose(t);
    }, this.valueChanged = (e) => {
      if (!this.config || !this.hass || !this.input) return;
      const t = this.formData(), i = { ...t, ...e.detail.value };
      if (i._camera !== t._camera) {
        const n = i._camera;
        if (!n || !gt(this.hass, n)) return;
        const o = { ...this.input, entity: n };
        for (const a of B) delete o[a];
        delete o.recording_selection, delete o.preview_source, delete o.name, delete o.event_image_entity, delete o.dashboard_stream, delete o.history_camera, delete o.history_source, o.talkback_provider === "ring_view" && delete o.talkback_provider, delete o.two_way_audio, delete o.door_entity, delete o.door_contact_entity, this.propose(o);
        return;
      }
      const s = Object.fromEntries(Object.keys(t).filter((n) => {
        const o = n;
        return !n.startsWith("_") && t[o] !== i[o];
      }).map((n) => [n, i[n]])), r = this.draft?.input ?? this.input;
      i._history !== t._history && (s.history_source = i._history ? void 0 : !1);
      for (const n of ["dashboard_stream", "event_image_entity", "history_camera"]) n in s && !s[n] && (s[n] = void 0);
      if (B.some((n) => n in s)) {
        if (!("entity" in r) && !B.some((o) => o in s && !i[o])) {
          this.propose({ ...r, ...s });
          return;
        }
        const n = { ...r, ...s, entity: z(t) };
        if (!("entity" in r))
          for (const o of B)
            r[o] ? n[o] = r[o] : o === "doorbell_entity" && (n[o] = !1);
        for (const o of B) o in s && (n[o] = i[o] || !1);
        "recording_entity" in s && delete n.recording_selection, this.propose(n);
        return;
      }
      !this.draft && Object.keys(s).length && this.emit({ ...r, ...s });
    };
  }
  setConfig(e) {
    this.config = ce(e, this.hass, this.config), this.input = e, this.draft = void 0;
  }
  connectedCallback() {
    super.connectedCallback(), Yt().then((e) => {
      this.isConnected && (this.nativeAvailable = e, this.nativeChecked = !0);
    });
  }
  disconnectedCallback() {
    window.clearTimeout(this.inventoryTimer), this.inventoryTimer = void 0, super.disconnectedCallback();
  }
  watchLatest() {
    this.latest.watch(this.isConnected && !this.draft ? this.hass : void 0, this.config);
  }
  updated() {
    this.watchLatest();
  }
  readInventory(e) {
    return this.candidateIds = Object.keys(e.states).filter((t) => /^(camera|select|image)\./.test(t)), this.candidateIds.filter((t) => gt(e, t));
  }
  shouldUpdate(e) {
    const t = e.get("hass"), i = this.hass;
    if (!t || !i || e.size !== 1 || !this.config || this.draft || _i(t, i, this.config) || this.input && "entity" in this.input && xi(t, i, this.input) || this.candidateIds.some((r) => t.states[r] !== i.states[r])) return !0;
    const s = this.renderRoot.querySelector("ha-form");
    return s && (s.hass = i), this.isConnected && this.inventoryTimer === void 0 && (this.inventoryTimer = window.setTimeout(() => {
      if (this.inventoryTimer = void 0, !this.isConnected || !this.hass) return;
      const r = this.candidateIds.length, n = this.readInventory(this.hass);
      (r !== this.candidateIds.length || n.length !== this.cameraIds.length || n.some((o, a) => o !== this.cameraIds[a])) && this.requestUpdate();
    }, 1e3)), !1;
  }
  willUpdate() {
    window.clearTimeout(this.inventoryTimer), this.inventoryTimer = void 0, this.hass && (this.cameraIds = this.readInventory(this.hass)), this.input && this.hass && (this.config = ce(this.input, this.hass, this.config));
  }
  formData() {
    const e = this.draft?.input ?? this.input, t = { ...this.draft ? ce(e, this.hass, this.config) : this.config };
    return t._camera = z(t), t._history = t.history_source !== !1, t.event_image_entity === !1 && (t.event_image_entity = void 0), t.dashboard_stream === "fluent" && (t.dashboard_stream = O(this.hass, t).fluent), t.opening_view === "last_used_or_live" && (t.opening_view = "last_used"), !Ne(t) && t.preview_source === "default" && (t.preview_source = t.live_entity ? "live" : t.recording_entity ? "last_recording" : "snapshot"), t.recording_entity.startsWith("select.") && ["last_recording", "newest"].includes(t.preview_source) && (t.preview_source = t.snapshot_entity ? "snapshot" : "live"), t;
  }
  render() {
    if (!this.hass || !this.config || !this.input) return p;
    const e = this.formData(), t = this.draft ? [] : Xn(this.hass, e).filter(
      (r) => r.kind !== "compatibility" || this.nativeChecked && !this.nativeAvailable
    ), i = e.recording_entity && !e.activityDisabled && !e.last_activity_entity ? Mi(this.hass, e.recording_entity, !0) : void 0, s = i && this.hass.entities?.[i]?.disabled_by != null;
    return v`
      ${this.draft?.issue ? v`<ha-alert alert-type="warning">${c(this.hass, this.draft.issue)}</ha-alert>` : p}
      ${!this.draft && s ? v`<ha-alert alert-type="info">${c(this.hass, "editor.enable_recording_timestamp")}</ha-alert>` : p}
      ${t.length ? v`
            <div
              role="status"
              aria-label=${c(this.hass, "editor.warnings")}
            >
              ${t.map(
      (r) => v`
                  <ha-alert alert-type="warning">${r.message}</ha-alert>
                `
    )}
            </div>
          ` : p}
      <ha-form
        .hass=${this.hass}
        .data=${e}
        .schema=${Zd(this.hass, e, this.input, this.cameraIds, this.draft, this.talkProbe.read(this.hass, e, this), !!this.latest.item)}
        .computeLabel=${this.computeLabel}
        .computeHelper=${this.computeHelper}
        @value-changed=${this.valueChanged}
      ></ha-form>
      ${this.draft ? v`
        ${this.draft.confirm ? v`
          <ha-alert alert-type="warning">${c(this.hass, "editor.match_hint")}</ha-alert>
          <ha-button @click=${() => this.propose(this.draft.input, !0)}>
            ${c(this.hass, "editor.apply_sources")}
          </ha-button>` : p}
        <ha-button appearance="plain" @click=${() => {
      this.draft = void 0;
    }}>
          ${c(this.hass, "editor.cancel")}
        </ha-button>` : p}
    `;
  }
  propose(e, t = !1) {
    const i = this.hass, s = ce(this.input, i, this.config);
    let r;
    try {
      r = ce(e, i, s);
    } catch {
      const u = e.recording_entity;
      this.draft = { input: this.input, issue: typeof u == "string" && u.startsWith("select.") && !J(i, u) ? "editor.invalid_recording" : "config.no_sources" };
      return;
    }
    if (Q(r) && !r.snapshot_entity) {
      this.draft = { input: this.input, issue: "config.no_sources" };
      return;
    }
    const n = (u) => s[u] !== r[u] && !!r[u];
    if (n("recording_entity") && !Di(i, r.recording_entity)) {
      this.draft = { input: e, issue: "editor.invalid_recording" };
      return;
    }
    if (z(s) !== z(r) && Lt(i, z(r)) || B.some((u) => n(u) && e[u] && Lt(i, r[u]))) {
      this.draft = { input: e, issue: "editor.offline_source" };
      return;
    }
    const o = "entity" in e ? z(r) : z(s), a = ["live_entity", "recording_entity", "snapshot_entity"], d = Bt(i, o, s), l = (u) => {
      if (u === o) return !0;
      if (!Ie(i, o, u)) return !1;
      const m = Bt(i, u);
      return [o, u, d.recording_entity, m.recording_entity].some((w) => w && (i.entities?.[w]?.platform === "ring" || J(i, w))) && (Object.values(d).includes(u) || Object.values(m).includes(o) || m.live_entity === u && !!m.recording_entity && m.recording_entity === d.recording_entity || m.live_entity === u && !!m.snapshot_entity && m.snapshot_entity === d.snapshot_entity);
    }, h = o === z(s) && a.some((u) => {
      const m = s[u], g = r[u];
      return m === g || u === "snapshot_entity" && !m && s.live_entity && g && !Ie(i, o, g) ? !1 : !!(g && !l(g) || m && !l(m));
    });
    if (!t && (h || B.some((u) => {
      const m = r[u];
      return m && n(u) && !Ie(i, o, m) && (u === "live_entity" || u === "recording_entity" || u === "snapshot_entity" || i.entities?.[m]?.device_id);
    }))) {
      this.draft = { input: e, confirm: !0 };
      return;
    }
    (h || n("live_entity") && !Ie(i, z(s), r.live_entity) || n("recording_entity") && !Ie(i, z(s), r.recording_entity)) && (e = { ...e, door_entity: void 0, door_contact_entity: void 0, name: void 0 }), n("live_entity") && e.two_way_audio && !l(r.live_entity) && (e = { ...e, two_way_audio: !1 }), n("live_entity") && e.talkback_provider === "ring_view" && i.entities?.[r.live_entity]?.platform !== "ring" && (e = { ...e, talkback_provider: void 0 }), this.emit(e);
  }
  emit(e) {
    const t = Ja(e);
    this.setConfig(t), this.dispatchEvent(new CustomEvent("config-changed", {
      detail: { config: t },
      bubbles: !0,
      composed: !0
    }));
  }
};
We([
  A({ attribute: !1 })
], be.prototype, "hass", 2);
We([
  b()
], be.prototype, "config", 2);
We([
  b()
], be.prototype, "nativeChecked", 2);
We([
  b()
], be.prototype, "nativeAvailable", 2);
We([
  b()
], be.prototype, "draft", 2);
be = We([
  ae("ring-view-editor")
], be);
const Gd = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  get RingViewEditor() {
    return be;
  }
}, Symbol.toStringTag, { value: "Module" }));
export {
  q as RingView
};
