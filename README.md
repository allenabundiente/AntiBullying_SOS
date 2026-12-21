# Anti-Bullying SOS — Prototype (Non-Emergency Demo Software)

> **Non-Emergency Demo Software.** This is a school prototype for the Philippines. It is **not**
> connected to 911, PNP 117, or any rescue or dispatch service. Do not use it for real emergencies.
> Dial **911** on a phone for a real emergency.

A working prototype with two parts plus a responder dashboard:

- **`backend/`** — Python FastAPI + SQLite. Receives SOS alerts, streams breadcrumb locations,
  reverse-geocodes with OpenStreetMap Nominatim, and sends alerts to Telegram and ntfy.sh.
- **`backend/static/dashboard.html`** — responder map (Leaflet + OpenStreetMap, no API keys) served
  by the backend at `/dashboard`.
- **`mobile/`** — React Native + Expo (TypeScript) app for students: Silent SOS, Loud Alarm + SOS,
  active-incident screen with PIN resolve, and one-tap call/SMS handoff.

```
.
├── backend/
│   ├── main.py              # FastAPI app, routes, rate limit, resolve lockout
│   ├── database.py          # SQLAlchemy models, SQLite, 24h privacy purge
│   ├── notifications.py     # Nominatim (1 req/s, 4s timeout), Telegram, ntfy
│   ├── static/dashboard.html
│   ├── requirements.txt
│   ├── .env.example
│   └── sos.db               # created on first run (ignored by git)
├── mobile/
│   ├── App.tsx              # screen switching, persistent demo banner
│   ├── app.json             # Expo config, plugins, permissions
│   ├── .env.example         # EXPO_PUBLIC_API_URL
│   ├── assets/siren.mp3     # bundled placeholder siren loop
│   ├── scripts/generate_siren.py
│   └── src/
│       ├── api.ts           # typed API client (timeouts, error handling)
│       ├── types.ts, theme.ts, location.ts, storage.ts
│       ├── hooks/           # useSOS, useAlarm, useSettings
│       ├── components/      # Banner, BigButton, PinField, HandoffSection, SettingsForm
│       └── screens/         # HomeScreen, ActiveScreen, SetupScreen, SettingsScreen
└── README.md
```

The label **"Non-Emergency Demo Software"** appears on every app screen (top banner), on the
dashboard, in the API docs title, and in this README.

---

## 1. Requirements

- Python **3.11+**
- Node.js **20+** and npm
- **Expo Go** app on the test phone (Android or iOS), or a development build for native features
  (see [Limitations](#6-limitations--next-steps))
- A phone and a computer on the **same Wi-Fi / LAN**

## 2. Backend setup (Linux / macOS / Windows)

`cd` into the project root first.

**Linux / macOS**

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env        # optional: fill in Telegram / ntfy values
uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```

**Windows (PowerShell)**

```powershell
cd backend
py -3 -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```

Check it: open <http://localhost:8000/health> (should show `"status":"ok"`), the interactive API
docs at <http://localhost:8000/docs>, and the responder dashboard at
<http://localhost:8000/dashboard>. `GET /` redirects to `/dashboard`.

`--host 0.0.0.0` is required so the phone can reach the backend over the LAN.

### Finding your LAN IP

| OS | Command | Look for |
| --- | --- | --- |
| Linux | `hostname -I` or `ip a` | the `inet` address of your Wi-Fi adapter, e.g. `192.168.1.20` |
| macOS | `ipconfig getifaddr en0` | e.g. `192.168.1.20` |
| Windows | `ipconfig` | "IPv4 Address" under the Wi-Fi adapter |

If the phone cannot connect: allow port **8000** in the firewall (Linux: `sudo ufw allow 8000/tcp`;
Windows: allow Python/uvicorn on Private networks; macOS: allow incoming connections for Python).
Some school or guest Wi-Fi networks block device-to-device traffic; use a phone hotspot instead.

### Backend configuration (`backend/.env`)

All values are optional. Copy `.env.example` to `.env` and edit. Restart uvicorn after changes.

| Variable | Purpose | Default |
| --- | --- | --- |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | Telegram alerts. Skipped when unset. | unset |
| `NTFY_TOPIC`, `NTFY_SERVER` | ntfy.sh alerts. Skipped when unset. | unset / `https://ntfy.sh` |
| `DATABASE_URL` | SQLite file | `sqlite:///./sos.db` |
| `CORS_ORIGINS` | Comma-separated allowed origins | `*` |
| `BREADCRUMB_RETENTION_HOURS` | Privacy purge window | `24` |
| `START_RATE_LIMIT_PER_MINUTE` | `/sos/start` limit per IP | `5` |
| `RESOLVE_MAX_ATTEMPTS`, `RESOLVE_LOCKOUT_SECONDS` | Wrong-PIN lockout | `5`, `60` |
| `NOMINATIM_USER_AGENT`, `NOMINATIM_TIMEOUT_SECONDS` | Reverse geocoding | demo UA, `4` |

No PIN is configured on the server or in `.env`. Each student chooses a PIN in the app setup
screen; the backend stores only a bcrypt hash of it.

### Telegram bot and chat ID

1. In Telegram, open **@BotFather**, send `/newbot`, pick a name and username. Copy the **token**
   into `TELEGRAM_BOT_TOKEN`.
2. To get `TELEGRAM_CHAT_ID`:
   - **Direct message to the bot:** send any message to your bot, then open
     `https://api.telegram.org/bot<TOKEN>/getUpdates` in a browser and read
     `"chat":{"id":123456789,...}`. Put that number in `TELEGRAM_CHAT_ID`.
   - **Group (for a security desk or guidance office):** create a group, add the bot, send a
     message in the group (for example `/start@your_bot`), open the same `getUpdates` URL, and copy
     the group chat id. Group ids are negative, for example `-1001234567890`.
3. Restart uvicorn. The startup log shows `Telegram: configured`.

### ntfy.sh topic

1. Install the ntfy app (Android/iOS) or open `https://ntfy.sh/<topic>` in a browser.
2. Pick a hard-to-guess topic name, for example `sos-demo-school-7f3k9q`, and subscribe to it in
   the app or browser.
3. Put the same topic in `NTFY_TOPIC` in `backend/.env` and restart uvicorn.

Alert text format (Telegram and ntfy body):

```
[SOS - SILENT] ID: 08a786d5          (or [SOS - ALARM])
User: Grade 9 - Ana
Address: Bayan-Bayanan Avenue, Marikina, Metro Manila, Philippines
Map: https://www.openstreetmap.org/?mlat=14.6507&mlon=121.1029#map=18/14.6507/121.1029
```

When an incident is resolved the backend sends `[SOS RESOLVED] ID: ...` with the user label and
resolution time. The ntfy request also sets a `Title` header (`SOS - ALARM`, `SOS - SILENT`,
`SOS Resolved`) and priority (`urgent` for alarm, `high` for silent). If a channel is not
configured or the network call fails, the error is logged and the incident is still recorded.

## 3. Mobile app setup (Expo)

```bash
cd mobile
npm install
```

Create `mobile/.env` (copy `mobile/.env.example`) and set your computer's LAN IP:

```
EXPO_PUBLIC_API_URL=http://192.168.1.20:8000
```

Do not use `localhost` here: on a phone, `localhost` is the phone itself. Restart Expo after
changing `.env`.

```bash
npx expo start
```

Scan the QR code with **Expo Go** (Android) or the Camera app (iOS). Phone and computer must be on
the same Wi-Fi. If the app shows "Server address is not set", `EXPO_PUBLIC_API_URL` was missing at
bundle time.

First run asks for a **PIN** (4–8 digits, chosen by the student), a **display label**, a **trusted
contact**, the **campus security** number, and the **barangay/tanod desk** number. Everything is
stored in `expo-secure-store` and can be edited later from **Settings**. The home screen always
shows the 911, PNP 117, and SMS Trusted Contact shortcuts, and mentions the PNP text hotline
0917-847-5757.

Dependencies are installed with `npx expo install` so versions match the Expo SDK:
`expo-location`, `expo-audio` (not the deprecated `expo-av`), `expo-linking`, `expo-secure-store`,
`expo-haptics`, `expo-keep-awake`, `expo-build-properties`.

### Siren audio (`mobile/assets/siren.mp3`)

A placeholder two-tone siren loop (880 Hz / 660 Hz, 2.4 s, mono MP3, 128 kbps) is already bundled.
To regenerate it: `python3 -m pip install lameenc && python3 scripts/generate_siren.py`. To use a
real royalty-free siren, replace `assets/siren.mp3` with your file (same name).

## 4. Responder dashboard

Open `http://<LAN-IP>:8000/dashboard` (or `http://localhost:8000/dashboard`) on a laptop or phone.
It polls `GET /sos/active` every 5 seconds and shows:

- one marker per active incident (pulsing **red** = loud alarm, **amber** = silent SOS),
- a polyline of the breadcrumb trail,
- a side list with incident ID, mode, user label, address, time since start, point count, and an
  **Open in OSM** link.

It plays **no sound** and has no resolve button (resolution needs the student's PIN). On narrow
screens the map sits above the list. Tiles and Leaflet come from public CDNs, so the dashboard
needs internet access for the map; the incident list and polling still work without it.

## 5. API reference

| Method | Path | Description |
| --- | --- | --- |
| `POST` | `/sos/start` | Body `{user_label, mode: "silent"\|"alarm", lat, lng, pin}`. Creates an incident, hashes the PIN, reverse-geocodes, notifies Telegram/ntfy, returns `{incident_id, status, address, maps_link, resolve_token}`. `pin` must be 4–8 digits. Rate-limited to 5/min per IP (`429` + `Retry-After`). |
| `POST` | `/sos/{id}/location` | Body `{lat, lng, accuracy}`. Appends a breadcrumb only while the incident is `ACTIVE` (`409` otherwise, `404` if unknown). |
| `POST` | `/sos/{id}/resolve` | Body `{pin}`. Verifies the bcrypt hash, sets `RESOLVED`, notifies. Wrong PIN → `403` with a generic message; 5 wrong PINs → `423` lockout for 60 s (`Retry-After`). |
| `GET` | `/sos/active` | Active incidents with full breadcrumb trail. |
| `GET` | `/sos/{id}` | One incident (includes breadcrumbs). |
| `GET` | `/health` | `{status, time, database}`. |
| `GET` | `/dashboard` | Responder dashboard HTML. |

`resolve_token` is a random one-time token returned to the student's app; only its SHA-256 hash is
stored. It is not yet required by any endpoint and is reserved for the expiring read-only map links
listed in [Limitations](#6-limitations--next-steps). PIN hashes, token hashes, failed-attempt
counters, and lockout times are never returned by the API.

## 6. Privacy and data protection (RA 10173 awareness)

- **Breadcrumb auto-deletion:** breadcrumbs older than 24 hours are deleted automatically. The
  purge runs at startup and every 15 minutes (`BREADCRUMB_RETENTION_HOURS`, default 24). Resolved
  incidents older than the same window are deleted too; active incidents are kept until resolved.
- **Hashing:** PINs are stored only as bcrypt hashes. The PIN is never returned or logged.
- **Minimal exposure:** API responses contain no PIN, PIN hash, or resolve token.
- **Secure storage on the phone:** settings and PIN live in `expo-secure-store` (Keychain /
  Android Keystore), not in plain AsyncStorage.
- **Demo software, no real data:** use test identities and test phone numbers. Before any real
  school use, get approval from the school administration and the Data Protection Officer (DPO),
  and agree on a privacy notice, retention policy, and who may access the dashboard.

## 7. Demo script (about 5 minutes)

1. Start the backend: `uvicorn main:app --host 0.0.0.0 --port 8000 --reload`.
2. Open the dashboard on the laptop: `http://localhost:8000/dashboard`.
3. In Expo Go, finish first-run setup: label `Grade 9 - Ana`, PIN (for example `2580`), a test
   trusted contact, and test desk numbers.
4. Optional: open the Telegram group and the ntfy topic to see alerts arrive.
5. On the home screen, tap **Loud Alarm + SOS** and allow location permission. The siren and
   vibration start.
6. On the dashboard, within 5 seconds a red pulsing marker appears near your location with ID,
   label, address, and elapsed time. After about 15 seconds the breadcrumb count increases and the
   line grows when you move.
7. On the phone, enter a wrong PIN and tap **Stop & Resolve**. It shows "Incorrect PIN. Try again."
   with no hint. The siren keeps playing.
8. Enter the correct PIN and tap **Stop & Resolve**. The siren stops, the phone returns home, and
   the incident disappears from the dashboard. Telegram/ntfy receive `[SOS RESOLVED]`.
9. Repeat with **Silent SOS** (no sound, no flashing, discreet "Sent" line). Stop the backend to see
   the offline behavior ("Offline - use Call/SMS fallback", queued points), then start it again and
   watch the queued points arrive.
10. Tap **SMS Trusted Contact** to show the pre-filled SOS message with the OpenStreetMap link.

## 8. Manual test checklist

**Backend**

- [ ] `GET /health` returns `{"status":"ok","database":"ok"}`.
- [ ] `POST /sos/start` returns 201 with `incident_id`, `status`, `address`, `maps_link`, `resolve_token`.
- [ ] Address is human-readable; with the internet off it falls back to raw coordinates and the SOS still succeeds.
- [ ] `POST /sos/{id}/location` increases `points_recorded`; `GET /sos/active` shows the full trail.
- [ ] Location after resolve returns `409`; unknown ID returns `404`.
- [ ] Wrong PIN returns `403` "Invalid PIN" (no hints). The 5th wrong PIN returns `423` with `Retry-After`; the correct PIN is also rejected during the lockout; after 60 s the correct PIN resolves.
- [ ] A 6th `/sos/start` inside one minute from the same IP returns `429` with `Retry-After`.
- [ ] PIN shorter than 4 digits, mode other than `silent`/`alarm`, or out-of-range lat/lng returns `422`.
- [ ] With `TELEGRAM_*` and `NTFY_TOPIC` set, alerts arrive in the required format; with them empty, nothing fails and the log shows the channels as off.
- [ ] Restart uvicorn: active incidents are still listed (SQLite persistence).
- [ ] Breadcrumbs older than 24 h are removed by the purge (set `BREADCRUMB_RETENTION_HOURS=0` to see it quickly on existing rows).

**Dashboard**

- [ ] `GET /dashboard` loads the map and the "Non-Emergency Demo Software" banner, with no API keys.
- [ ] An alarm incident shows a red pulsing marker and red card; a silent incident shows amber.
- [ ] A new breadcrumb extends the polyline within 5 seconds.
- [ ] The card shows ID, mode, label, address, elapsed time, and a working "Open in OSM" link.
- [ ] Resolving the incident removes the marker and card; the list shows the empty message.
- [ ] Stopping the backend shows "Offline - retrying" and keeps the last known incidents on screen.
- [ ] It plays no sound. It works on a phone-sized viewport (map on top, list below).

**Mobile app**

- [ ] Every screen shows "NON-EMERGENCY DEMO SOFTWARE" at the top.
- [ ] First run requires a PIN of 4–8 digits, a label, matching PIN confirmation; invalid input shows errors.
- [ ] Settings can be reopened, edited, and saved; values survive an app restart.
- [ ] Silent SOS: permission prompt, discreet active screen, "Sent … ago" updates every 15 s, screen stays awake, no sound or flashing.
- [ ] Loud Alarm + SOS: looping siren at max volume (audible with the iOS silent switch on), heavy repeating vibration.
- [ ] Active screen shows status, incident ID, address, elapsed time, and a PIN field.
- [ ] Wrong PIN shows an error without hints and the siren keeps playing; 5 wrong PINs show the lockout message.
- [ ] Correct PIN stops breadcrumbs and the siren and returns to the home screen.
- [ ] Denying location permission shows a clear message and the app stays usable for Call/SMS.
- [ ] Backend stopped before SOS: "Offline - use Call/SMS fallback", points queued in memory, alarm still sounds; backend restarted: queued points are sent and the banner clears.
- [ ] Manual handoff: Call 911, Call PNP 117, Call Campus Security, Call Barangay Desk open the dialer with the right number (missing numbers show a hint); SMS Trusted Contact opens the SMS app with the pre-filled message and map link.
- [ ] `npx tsc --noEmit` and `npx expo lint` pass.

## 9. Limitations & next steps

**Known limitations of this prototype**

- **No silent emergency calls.** No app can silently call 911 or the police. iOS and Android do not
  allow it, and this prototype does not try. It only opens `tel:` and `sms:` links, which show the
  phone's dialer or SMS app and need a final tap from the user. Always tell students to call 911
  directly.
- **Foreground location only.** Breadcrumbs are sent every 15 s while the app is open on the active
  screen and the screen stays awake (`expo-keep-awake`). Background location
  (`expo-location` background task) is not implemented because it needs a development build, a
  background permission prompt, and a Play Store / App Store justification. If the student switches
  apps or locks the phone, updates pause until the app is open again; if it is killed, tracking
  stops. Use Call/SMS in that case.
- **Expo Go limits.** Expo Go runs the JavaScript and bundled modules, so the demo works there. The
  config plugins in `app.json` (custom permission text, background audio, Android cleartext HTTP)
  only take effect in a development or release build (`npx expo run:android`, `npx expo run:ios`,
  or `eas build`). In a release Android build, plain `http://` needs `usesCleartextTraffic`, which
  is already set; for real use put the backend behind HTTPS.
- **Siren volume.** The siren plays at the app's maximum volume (1.0) and in silent mode, but it
  cannot go louder than the phone's media volume. Silent mode on Android can be overridden only
  when the audio mode allows it, which `expo-audio` handles through the config plugin in a
  development build; test on your target phones.
- **Alert delivery is best effort.** Telegram and ntfy are third-party services and need internet.
  There is no delivery guarantee, no acknowledgement from responders, and no escalation if nobody
  answers.
- **No login or access control.** Anyone on the same network who knows the address can open the
  dashboard and call the API. The dashboard is read-only by design, and resolving needs the PIN.
  Use it only on a trusted demo network. `resolve_token` is issued but not yet enforced.
- **Single backend, single database file.** SQLite is fine for a classroom demo, not for many
  schools at once. Rate limiting and lockout counters are per process (in memory / SQLite row), and
  client IPs behind a proxy are not resolved from `X-Forwarded-For`.

**Next steps before real use**

1. **JWT authentication** for responders (login, short-lived access tokens, role-based access), and
   an authenticated channel between app and backend. Require `resolve_token` (or the JWT) for
   resolve so the PIN is not the only secret.
2. **Expiring read-only map links** for responders or guardians who should not log in: signed URLs
   that expire after a short time and show only one incident, with no location history beyond the
   trail.
3. **Free hosting for live demos:** Render or Railway (or Fly.io) for the FastAPI service, and
   Supabase (PostgreSQL, Realtime, Auth) to replace SQLite and polling. Add HTTPS, and set CORS to
   the real dashboard origin. Keep SQLite for local LAN demos.
4. **School and DPO approval** before any real student data: data protection impact assessment,
   privacy notice, retention schedule, consent process, training for responders, and a clear
   escalation protocol with the guidance office and local authorities. Register the system if your
   DPO requires it under RA 10173.
5. **Operational features:** push notifications for responders (Expo Push or FCM), background
   location with a visible foreground-service notification, an audit log of who viewed which
   incident, and load testing with several incidents at once.
