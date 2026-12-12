import de from "./translations/de.json";
import en from "./translations/en.json";
import fr from "./translations/fr.json";
import type { HomeAssistant } from "./types";

export type TranslationKey = keyof typeof en;
export type TranslationValues = Record<string, string | number>;
type TranslationDictionary = Record<TranslationKey, string>;

const translations = {
  de,
  en,
  fr,
} satisfies Record<string, TranslationDictionary>;
type SupportedLanguage = keyof typeof translations;

function isSupportedLanguage(code: string): code is SupportedLanguage {
  return Object.hasOwn(translations, code);
}

function detectedLanguage(hass?: HomeAssistant): string {
  const documentLanguage =
    typeof document === "undefined" ? undefined : document.documentElement.lang;
  const browserLanguage =
    typeof navigator === "undefined" ? undefined : navigator.language;
  return (
    hass?.language ||
    hass?.locale?.language ||
    documentLanguage ||
    browserLanguage ||
    "en"
  );
}

export function languageCode(hass?: HomeAssistant): SupportedLanguage {
  const [code = ""] = detectedLanguage(hass).trim().toLowerCase().split(/[-_]/);
  return isSupportedLanguage(code) ? code : "en";
}

export function localize(
  hass: HomeAssistant | undefined,
  key: TranslationKey,
  values: TranslationValues = {},
): string {
  const template = translations[languageCode(hass)][key] ?? translations.en[key];
  return template.replace(/\{([a-z_]+)\}/gi, (match, name: string) =>
    name in values ? String(values[name]) : match,
  );
}

export function localizeHaOrFallback(
  hass: HomeAssistant | undefined,
  homeAssistantKey: string,
  fallbackKey: TranslationKey,
): string {
  return hass?.localize?.(homeAssistantKey) || localize(hass, fallbackKey);
}

// Keep the action names steady while connecting. Tooltips and accessible
// names describe readiness. Faults and physical door states keep their text.
const shortActions: Partial<Record<TranslationKey, TranslationKey>> = {
  "talkback.connecting_short": "talkback.talk_short",
  "door.open_when_ready": "door.open_short",
  "door.unlock_when_ready": "door.unlock",
  "talkback.hold_to_talk": "talkback.talk_short",
  "talkback.requesting_microphone": "talkback.talk_short",
  "talkback.release_to_stop": "talkback.talk_short",
  "door.hold_to_open": "door.open_short",
  "door.open": "door.open_short",
  "door.hold_to_unlock": "door.unlock",
};

export function actionLabels(hass: HomeAssistant | undefined, key: TranslationKey) {
  const full = localize(hass, key);
  const short = shortActions[key];
  return { full, visible: short ? localize(hass, short) : full };
}
