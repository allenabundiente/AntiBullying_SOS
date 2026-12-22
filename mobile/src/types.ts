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
  /** Optional student ID number. Only sent when the student taps "Attach ID". */
  studentId: string;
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
  is_drill: boolean;
  status: IncidentStatus;
  address: string;
  maps_link: string;
  lat: number;
  lng: number;
  created_at: string;
  resolved_at: string | null;
  acknowledged_at: string | null;
  acknowledged_by: string | null;
  breadcrumbs: Breadcrumb[];
  identity?: IdentityInfo;
}

export interface IncidentStatusResponse {
  incident_id: string;
  status: IncidentStatus;
  acknowledged_at: string | null;
  acknowledged_by: string | null;
  points_recorded: number;
  last_location_at: string | null;
}

export type IdentityStatus = "none" | "pending" | "verified" | "rejected";
export type IdentityIdType = "student_id" | "school_id" | "other";

export interface IdentityInfo {
  status: IdentityStatus;
  provider: string | null;
  id_type: string | null;
  reference_masked: string | null;
  submitted_at: string | null;
  reviewed_at: string | null;
}

export interface IdentitySubmitRequest {
  id_type: IdentityIdType;
  id_reference: string;
  consent: true;
  resolve_token: string;
}

export interface StartSosRequest {
  user_label: string;
  mode: SosMode;
  lat: number;
  lng: number;
  pin: string;
  is_drill: boolean;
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

export interface StudentProfile {
  username: string;
  display_name: string;
  label: string;
  student_id: string | null;
  trusted_contact: string | null;
  campus_security: string | null;
  barangay_desk: string | null;
}

export interface StudentLoginResponse {
  access_token: string;
  token_type: "bearer";
  expires_in: number;
  role: "student";
  profile: StudentProfile;
}

export interface NearbyPlace {
  name: string;
  address: string | null;
  distance_m: number;
  lat: number;
  lng: number;
  osm_link: string;
  source: string;
}

export interface ChatRequest {
  message: string;
  lat?: number;
  lng?: number;
}

export interface ChatResponse {
  reply: string;
  mode: "gemini" | "guide";
  emergency: boolean;
  nearby: NearbyPlace[];
  disclaimer: string;
}
