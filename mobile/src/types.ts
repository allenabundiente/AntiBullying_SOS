// Shared types for the Anti-Bullying SOS demo app.

export type SosMode = "silent" | "alarm";
export type IncidentStatus = "ACTIVE" | "RESOLVED";

export interface UserSettings {
  /** 4-8 digit PIN chosen by the student. Never hardcoded. */
  pin: string;
  /** Display label shown to responders, e.g. "Grade 9 - Ana". */
  label: string;
  /** Mobile number for the "SMS Trusted Contact" shortcut. */
  trustedContact: string;
  /** School / campus security desk number. */
  campusSecurity: string;
  /** Barangay / tanod desk number. */
  barangayDesk: string;
}

export interface GeoPoint {
  lat: number;
  lng: number;
  accuracy: number | null;
}

export interface Breadcrumb {
  lat: number;
  lng: number;
  accuracy: number | null;
  /** ISO-8601 timestamp from the server. */
  ts: string;
}

export interface Incident {
  incident_id: string;
  user_label: string;
  mode: SosMode;
  status: IncidentStatus;
  address: string;
  maps_link: string;
  lat: number;
  lng: number;
  created_at: string;
  resolved_at: string | null;
  breadcrumbs: Breadcrumb[];
}

export interface StartSosRequest {
  user_label: string;
  mode: SosMode;
  lat: number;
  lng: number;
  pin: string;
}

export interface StartSosResponse {
  incident_id: string;
  status: "ACTIVE";
  address: string;
  maps_link: string;
  resolve_token: string;
}

export interface LocationUpdateRequest {
  lat: number;
  lng: number;
  accuracy: number | null;
}

export interface LocationUpdateResponse {
  ok: boolean;
  points_recorded: number;
}

export interface ResolveResponse {
  incident_id: string;
  status: "RESOLVED";
  resolved_at: string;
}
