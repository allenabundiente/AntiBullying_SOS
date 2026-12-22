// Typed API client for the Anti-Bullying SOS backend.
// Every call handles network errors, timeouts and non-2xx responses.

import { Platform } from "react-native";

import { getDeviceId } from "./storage";
import type {
  ChatRequest,
  ChatResponse,
  GeoPoint,
  IdentityInfo,
  IdentitySubmitRequest,
  Incident,
  IncidentStatusResponse,
  LocationUpdateResponse,
  NearbyPlace,
  ResolveResponse,
  StartSosRequest,
  StartSosResponse,
  StudentLoginResponse,
} from "./types";

const DEFAULT_API_URL = "http://localhost:8000";
const DEFAULT_TIMEOUT_MS = 8000;

const rawApiUrl = process.env.EXPO_PUBLIC_API_URL;

// In the hosted web preview the app and the API share one origin, so relative
// paths keep working even when the preview host name changes.
const webLocation = (globalThis as { location?: { hostname: string; origin: string } }).location;
const isPreviewWeb =
  Platform.OS === "web" &&
  Boolean(webLocation) &&
  /\.(freebuff\.site|agent37\.app)$/.test(webLocation?.hostname ?? "");

/** Base URL of the backend. Set EXPO_PUBLIC_API_URL in mobile/.env. */
export const API_URL: string = (
  isPreviewWeb ? (webLocation?.origin ?? "") : rawApiUrl && rawApiUrl.trim() ? rawApiUrl.trim() : DEFAULT_API_URL
).replace(/\/+$/, "");

/** False when EXPO_PUBLIC_API_URL is missing, so the UI can warn the student. */
export const IS_API_URL_CONFIGURED: boolean = isPreviewWeb || Boolean(rawApiUrl && rawApiUrl.trim());

export class ApiError extends Error {
  /** HTTP status code, or null when the server could not be reached at all. */
  readonly status: number | null;
  /** True for timeouts, DNS failures, refused connections and similar. */
  readonly isNetworkError: boolean;
  /** Seconds to wait, taken from the Retry-After header when present. */
  readonly retryAfterSeconds: number | null;

  constructor(message: string, status: number | null, isNetworkError: boolean, retryAfterSeconds: number | null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.isNetworkError = isNetworkError;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function parseRetryAfter(headerValue: string | null): number | null {
  if (!headerValue) return null;
  const seconds = Number.parseInt(headerValue, 10);
  return Number.isFinite(seconds) && seconds > 0 ? seconds : null;
}

function extractDetail(body: unknown, fallback: string): string {
  if (isRecord(body) && typeof body.detail === "string" && body.detail.trim()) {
    return body.detail;
  }
  return fallback;
}

interface RequestOptions {
  method: "GET" | "POST";
  body?: unknown;
  timeoutMs?: number;
}

async function request<T>(path: string, options: RequestOptions): Promise<T> {
  const controller = new AbortController();
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  let response: Response;
  try {
    const headers: Record<string, string> = { "X-Device-ID": await getDeviceId() };
    if (options.body !== undefined) headers["Content-Type"] = "application/json";
    response = await fetch(`${API_URL}${path}`, {
      method: options.method,
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: controller.signal,
    });
  } catch {
    // AbortError (timeout) and TypeError (offline, refused, DNS) both land here.
    throw new ApiError("Cannot reach the SOS server.", null, true, null);
  } finally {
    clearTimeout(timeoutId);
  }

  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }

  if (!response.ok) {
    const retryAfter = parseRetryAfter(response.headers.get("Retry-After"));
    const fallback =
      response.status === 429
        ? "The server is busy. Please wait a moment and try again."
        : `The server returned an error (HTTP ${response.status}).`;
    throw new ApiError(extractDetail(body, fallback), response.status, false, retryAfter);
  }

  if (body === null) {
    throw new ApiError("The server sent an empty response.", response.status, false, null);
  }
  return body as T;
}

function assertStringField(record: Record<string, unknown>, key: string): string {
  const value = record[key];
  if (typeof value !== "string" || value.length === 0) {
    throw new ApiError("The server sent an unexpected response.", null, false, null);
  }
  return value;
}

/** POST /sos/start - create an incident and notify responders. */
export async function startSos(payload: StartSosRequest): Promise<StartSosResponse> {
  const data = await request<unknown>("/sos/start", { method: "POST", body: payload, timeoutMs: 15000 });
  if (!isRecord(data)) {
    throw new ApiError("The server sent an unexpected response.", null, false, null);
  }
  return {
    incident_id: assertStringField(data, "incident_id"),
    status: "ACTIVE",
    address: assertStringField(data, "address"),
    maps_link: assertStringField(data, "maps_link"),
    resolve_token: typeof data.resolve_token === "string" ? data.resolve_token : "",
  };
}

/** POST /sos/{id}/location - append one breadcrumb. */
export async function sendLocation(incidentId: string, point: GeoPoint): Promise<LocationUpdateResponse> {
  const data = await request<unknown>(`/sos/${encodeURIComponent(incidentId)}/location`, {
    method: "POST",
    body: { lat: point.lat, lng: point.lng, accuracy: point.accuracy },
  });
  if (!isRecord(data) || typeof data.ok !== "boolean" || typeof data.points_recorded !== "number") {
    throw new ApiError("The server sent an unexpected response.", null, false, null);
  }
  return { ok: data.ok, points_recorded: data.points_recorded };
}

/** POST /sos/{id}/resolve - stop the incident after PIN and resolve_token checks. */
export async function resolveSos(incidentId: string, pin: string, resolveToken: string): Promise<ResolveResponse> {
  const data = await request<unknown>(`/sos/${encodeURIComponent(incidentId)}/resolve`, {
    method: "POST",
    body: { pin, resolve_token: resolveToken },
  });
  if (!isRecord(data) || data.status !== "RESOLVED") {
    throw new ApiError("The server sent an unexpected response.", null, false, null);
  }
  return {
    incident_id: assertStringField(data, "incident_id"),
    status: "RESOLVED",
    resolved_at: typeof data.resolved_at === "string" ? data.resolved_at : "",
  };
}

/** POST /sos/{id}/identity - attach an optional ID reference for responder review. */
export async function submitIdentity(incidentId: string, payload: IdentitySubmitRequest): Promise<IdentityInfo> {
  const data = await request<unknown>(`/sos/${encodeURIComponent(incidentId)}/identity`, {
    method: "POST",
    body: payload,
  });
  if (!isRecord(data) || typeof data.status !== "string") {
    throw new ApiError("The server sent an unexpected response.", null, false, null);
  }
  return data as unknown as IdentityInfo;
}

/** POST /auth/student-login - load a seeded test student profile. */
export async function studentLogin(username: string, pin: string): Promise<StudentLoginResponse> {
  const data = await request<unknown>("/auth/student-login", {
    method: "POST",
    body: { username, pin },
  });
  if (!isRecord(data) || data.role !== "student" || !isRecord(data.profile)) {
    throw new ApiError("The server sent an unexpected response.", null, false, null);
  }
  if (typeof data.profile.label !== "string") {
    throw new ApiError("The server sent an unexpected response.", null, false, null);
  }
  return data as unknown as StudentLoginResponse;
}

/** POST /chat - ask the student safety chat. Never stored on the server. */
export async function askChat(payload: ChatRequest): Promise<ChatResponse> {
  const data = await request<unknown>("/chat", { method: "POST", body: payload, timeoutMs: 30000 });
  if (!isRecord(data) || typeof data.reply !== "string" || typeof data.mode !== "string") {
    throw new ApiError("The server sent an unexpected response.", null, false, null);
  }
  const nearby = Array.isArray(data.nearby) ? (data.nearby as NearbyPlace[]) : [];
  return {
    reply: data.reply,
    mode: data.mode === "gemini" ? "gemini" : "guide",
    emergency: data.emergency === true,
    nearby,
    disclaimer:
      typeof data.disclaimer === "string"
        ? data.disclaimer
        : "This chat gives general guidance, not medical or legal advice.",
  };
}

/** GET /sos/{id} - read one incident with its breadcrumb trail. */
export async function getIncident(incidentId: string): Promise<Incident> {
  const data = await request<unknown>(`/sos/${encodeURIComponent(incidentId)}`, { method: "GET" });
  if (!isRecord(data) || typeof data.incident_id !== "string") {
    throw new ApiError("The server sent an unexpected response.", null, false, null);
  }
  return data as unknown as Incident;
}

/** GET /sos/{id}/status?resolve_token=... - acknowledgement and point count. */
export async function getIncidentStatus(
  incidentId: string,
  resolveToken: string
): Promise<IncidentStatusResponse> {
  const data = await request<unknown>(
    `/sos/${encodeURIComponent(incidentId)}/status?resolve_token=${encodeURIComponent(resolveToken)}`,
    { method: "GET", timeoutMs: 6000 }
  );
  if (!isRecord(data) || typeof data.acknowledged_at !== "string" && data.acknowledged_at !== null) {
    throw new ApiError("The server sent an unexpected response.", null, false, null);
  }
  return {
    incident_id: assertStringField(data, "incident_id"),
    status: data.status === "RESOLVED" ? "RESOLVED" : "ACTIVE",
    acknowledged_at: typeof data.acknowledged_at === "string" ? data.acknowledged_at : null,
    acknowledged_by: typeof data.acknowledged_by === "string" ? data.acknowledged_by : null,
    points_recorded: typeof data.points_recorded === "number" ? data.points_recorded : 0,
    last_location_at: typeof data.last_location_at === "string" ? data.last_location_at : null,
  };
}

/** GET /health - quick connectivity check. */
export async function checkHealth(): Promise<boolean> {
  try {
    const data = await request<unknown>("/health", { method: "GET", timeoutMs: 4000 });
    return isRecord(data) && data.status === "ok";
  } catch {
    return false;
  }
}
