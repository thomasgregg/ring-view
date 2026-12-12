import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { actionLabels, languageCode, localize } from "../../src/localize";
import en from "../../src/translations/en.json";
import type { HomeAssistant } from "../../src/types";

function hass(language: string): HomeAssistant {
  return {
    language,
    states: {},
    hassUrl: (path = "") => path,
    callWS: async () => ({}) as never,
  };
}

describe("localization", () => {
  it("normalizes German BCP 47 locales", () => {
    expect(languageCode(hass("de-DE"))).toBe("de");
    expect(languageCode(hass("de_CH"))).toBe("de");
  });

  it.each(["fr", "fr-FR", "fr-CA", "fr_CH", " FR-be "])(
    "uses French for %s",
    (language) => {
      const ha = hass(language);
      expect(languageCode(ha)).toBe("fr");
      expect(localize(ha, "common.last_recording")).toBe("Dernier enregistrement");
      expect(localize(ha, "talkback.hold_to_talk")).toBe("Maintenir pour parler");
      expect(localize(ha, "door.hold_to_open")).toBe("Maintenir pour ouvrir");
      expect(localize(ha, "card.open_viewer", { name: "Entrée", mode: "Direct" }))
        .toBe("Ouvrir la caméra « Entrée » — Direct");
    },
  );

  it("prefers the active language, then the Home Assistant locale", () => {
    const locale = { language: "fr-CA" };
    expect(languageCode({ ...hass("de"), locale })).toBe("de");
    expect(languageCode({ ...hass(""), locale })).toBe("fr");
  });

  it.each(["es-ES", "francais", "constructor", "__proto__"])(
    "falls back to English for %s",
    (language) => {
      expect(languageCode(hass(language))).toBe("en");
      expect(localize(hass(language), "common.last_recording")).toBe("Last recording");
    },
  );

  it.each(["en-US", "de-DE", "fr-CA"])(
    "keeps translated action names and separate loading instructions in %s",
    (language) => {
      const ha = hass(language);
      for (const [loading, ready] of [
        ["talkback.connecting_short", "talkback.hold_to_talk"],
        ["door.open_when_ready", "door.hold_to_open"],
        ["door.unlock_when_ready", "door.hold_to_unlock"],
        ["door.open_when_ready", "door.open"],
        ["door.unlock_when_ready", "door.unlock"],
      ] as const) {
        const pending = actionLabels(ha, loading);
        const enabled = actionLabels(ha, ready);
        expect(pending.visible).toBe(enabled.visible);
        expect(pending.full).not.toBe(pending.visible);
        expect(pending.full).not.toBe(enabled.full);
      }
    },
  );

  it("interpolates translated values", () => {
    expect(
      localize(hass("de-DE"), "card.open_viewer", {
        name: "Eingang",
        mode: "Letzte Aufnahme",
      }),
    ).toBe("Kameraansicht „Eingang“ öffnen — Letzte Aufnahme");
  });
});

describe("translation files", () => {
  const directory = join(process.cwd(), "src/translations");
  const files = readdirSync(directory).filter((name) => name.endsWith(".json"));
  const placeholders = (text: string) => (text.match(/\{[^{}]*\}/g) ?? []).sort();

  it.each(files)("registers %s and preserves every key and placeholder", (file) => {
    const language = file.replace(/\.json$/, "");
    const dictionary = JSON.parse(readFileSync(join(directory, file), "utf8"));
    expect(languageCode(hass(language))).toBe(language);
    expect(Object.keys(dictionary).sort()).toEqual(Object.keys(en).sort());
    for (const [key, source] of Object.entries(en)) {
      const value = dictionary[key];
      expect(value.trim(), key).not.toBe("");
      expect(placeholders(value), key).toEqual(placeholders(source));
    }
  });
});
