export type CameraMode = "last_recording" | "live";
export type PreviewSource =
  | "last_recording"
  | "live"
  | "default"
  | "snapshot"
  | "event"
  | "newest";
export type PreviewFallback = "last_recording" | "snapshot";
export type AspectRatio = "auto" | "16:9" | "4:3" | "1:1";
export type FitMode = "cover" | "contain";
export type DoorAction = "unlock" | "open";
export type DoorControlVisibility = "live_only" | "all_views";
export type DoorControlLocation = "viewer_only" | "dashboard_only" | "dashboard_and_viewer";
export type DashboardBehavior = "open_viewer" | "interactive";
export type DashboardTapAction = "fullscreen" | "play";
export type DashboardStart = "on_demand" | "last_recording" | "live";
export type TalkbackProvider = "auto" | "home_assistant" | "ring_view";
export type RecordingSelection = "newest" | "selected";

export interface HassEntity {
  entity_id: string;
  state: string;
  last_changed?: string;
  last_updated?: string;
  attributes: {
    friendly_name?: string;
    entity_picture?: string;
    access_token?: string;
    supported_features?: number;
    video_url?: string;
    [key: string]: unknown;
  };
}

export interface HassEntityRegistryEntry {
  entity_id: string;
  platform?: string;
  device_id?: string | null;
  disabled_by?: string | null;
  original_name?: string | null;
  translation_key?: string;
  unique_id?: string;
}

export interface HomeAssistant {
  auth?: { external?: import("./media/companion-microphone").CompanionBridge };
  user?: { id?: string; is_admin: boolean };
  states: Record<string, HassEntity>;
  entities?: Record<string, HassEntityRegistryEntry>;
  devices?: Record<string, {
    name?: string | null;
    name_by_user?: string | null;
    manufacturer?: string | null;
    disabled_by?: string | null;
    connections?: [string, string][];
    identifiers?: [string, string][];
  }>;
  config?: {
    state?: string;
    time_zone?: string;
    components?: string[];
  };
  connection?: {
    readonly connected?: boolean;
    addEventListener?(event: "disconnected" | "ready", callback: () => void): void;
    removeEventListener?(event: "disconnected" | "ready", callback: () => void): void;
    subscribeMessage<T>(
      callback: (message: T) => void,
      message: Record<string, unknown>,
      options?: { resubscribe?: boolean; preCheck?: () => boolean },
    ): Promise<() => void | Promise<void>>;
  };
  language?: string;
  locale?: { language: string };
  themes?: unknown;
  hassUrl(path?: string): string;
  fetchWithAuth?(path: string, init?: RequestInit): Promise<Response>;
  callWS<T>(message: Record<string, unknown>): Promise<T>;
  localize?(key: string, values?: Record<string, unknown>): string;
  formatEntityName?(stateObj: HassEntity, name?: string): string;
  callService?(
    domain: string,
    service: string,
    serviceData?: Record<string, unknown>,
    target?: Record<string, unknown>,
  ): Promise<unknown>;
}

export interface GridOptions {
  columns?: number | "full";
  rows?: number | "auto";
  min_columns?: number;
  min_rows?: number;
  max_columns?: number;
  max_rows?: number;
}

export interface RingViewConfig {
  type?: string;
  recording_entity: string;
  recording_selection?: RecordingSelection;
  live_entity: string;
  snapshot_entity?: string;
  last_activity_entity?: string;
  history_camera?: string;
  history_source?: string | false;
  event_image_entity?: string | false;
  dashboard_stream?: string;
  name?: string;
  opening_view?: CameraMode | "last_used" | "last_used_or_live";
  dashboard_autoplay?: boolean;
  fullscreen_autoplay_recording?: boolean;
  /** Legacy playback inputs. */
  default_mode?: CameraMode;
  remember_last_mode?: boolean;
  autoplay_recording?: boolean;
  recording_muted?: boolean;
  live_muted?: boolean;
  two_way_audio?: boolean;
  talkback_provider?: TalkbackProvider;
  doorbell_entity?: string;
  door_entity?: string;
  door_contact_entity?: string;
  door_action?: DoorAction;
  door_control_visibility?: DoorControlVisibility;
  door_control_location?: DoorControlLocation;
  door_hold_to_activate?: boolean;
  /** Legacy input. The editor writes independent dashboard settings. */
  dashboard_behavior?: DashboardBehavior;
  dashboard_controls?: boolean;
  dashboard_control_layout?: "overlay" | "toolbar" | "bottom";
  dashboard_tap_action?: DashboardTapAction;
  /** Legacy input. Active starts map to dashboard_autoplay and opening_view. */
  dashboard_start?: DashboardStart;
  dashboard_recording_muted?: boolean;
  dashboard_live_muted?: boolean;
  show_name?: boolean;
  show_action_button_labels?: boolean;
  show_pip_button?: boolean;
  preview_source?: PreviewSource;
  preview_fallback?: PreviewFallback;
  show_snapshot_button?: boolean;
  snapshot_directory?: string;
  aspect_ratio?: AspectRatio;
  fit_mode?: FitMode;
  grid_options?: GridOptions;
}

export type SourceKey = "recording_entity" | "live_entity" | "snapshot_entity"
  | "doorbell_entity" | "last_activity_entity";

/** One primary entity. Omitted sources are automatic, false disables detection. */
export type CameraConfig = Omit<RingViewConfig, SourceKey> & {
  entity: string;
} & Partial<Record<SourceKey, string | false>>;
export type CardInput = CameraConfig | RingViewConfig;

export interface NormalizedConfig extends Required<
  Omit<
    RingViewConfig,
    | "dashboard_stream"
    | "history_camera"
    | "history_source"
    | "event_image_entity"
    | "dashboard_behavior"
    | "default_mode"
    | "remember_last_mode"
    | "dashboard_start"
    | "autoplay_recording"
    | "name"
    | "grid_options"
    | "doorbell_entity"
    | "door_entity"
    | "door_contact_entity"
    | "snapshot_entity"
    | "last_activity_entity"
  >
> {
  entity?: string;
  recordingDisabled?: boolean;
  snapshotDisabled?: boolean;
  activityDisabled?: boolean;
  history_camera?: string;
  history_source?: string | false;
  event_image_entity?: string | false;
  dashboard_stream?: string;

  name?: string;
  doorbell_entity?: string;
  door_entity?: string;
  door_contact_entity?: string;
  snapshot_entity?: string;
  last_activity_entity?: string;
  grid_options?: GridOptions;
}

export interface ConfigFormSchema {
  name: string;
  type?: "grid" | "expandable" | "constant" | "divider";
  expanded?: boolean;
  flatten?: boolean;
  required?: boolean;
  iconPath?: string;
  schema?: ConfigFormSchema[];
  selector?: Record<string, unknown>;
}

declare global {
  interface Window {
    customCards?: Array<Record<string, unknown>>;
    loadCardHelpers?: () => Promise<{
      importMoreInfoControl?: (domain: string) => Promise<unknown> | void;
    }>;
  }
}
