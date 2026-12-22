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
│   ├── App.tsx              # login gate, screen switching, logout, floating menu
│   ├── app.json             # Expo config, plugins, permissions
│   ├── .env.example         # EXPO_PUBLIC_API_URL
│   ├── assets/siren.mp3     # bundled placeholder siren loop
│   ├── scripts/generate_siren.py
│   └── src/
│       ├── api.ts           # typed API client (timeouts, error handling)
│       ├── types.ts, theme.ts, location.ts, storage.ts
│       ├── hooks/           # useSOS, useAlarm, useSettings, useReducedMotion, useKeyboardVisible
│       ├── components/      # Glass, PressHoldButton, FloatingNav, ConfirmDialog, Collapsible, StatusView, Banner, BigButton, ...
│       └── screens/         # LoginScreen, HomeScreen, ActiveScreen, ChatScreen, ContactsScreen, SettingsScreen, SetupScreen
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
| `START_RATE_LIMIT_PER_MINUTE` | `/sos/start` limit per device ID + IP | `5` |
| `RESOLVE_MAX_ATTEMPTS`, `RESOLVE_LOCKOUT_SECONDS` | Wrong-PIN lockout | `5`, `60` |
| `NOMINATIM_USER_AGENT`, `NOMINATIM_TIMEOUT_SECONDS` | Reverse geocoding | demo UA, `4` |
| `RESPONDER_USERNAME` | Dashboard login username | `responder` |
| `RESPONDER_PASSWORD` or `RESPONDER_PASSWORD_HASH` | Dashboard login secret. Login stays locked when both are empty. | unset |
| `JWT_SECRET` | Signs responder session tokens. Use a long random value. | random per start |
| `RESPONDER_TOKEN_MINUTES` | Responder session lifetime | `480` |
| `LOGIN_RATE_LIMIT_PER_MINUTE` | Login attempts per IP per minute | `10` |
| `REDACT_LABEL_IN_ALERTS` | Hide student label in Telegram/ntfy | `false` |
| `TRUST_PROXY_HEADERS` | Use `X-Forwarded-For` behind a trusted proxy | `false` |
| `IDENTITY_PLUGIN_URL`, `IDENTITY_PLUGIN_API_KEY` | Optional identity plugin | unset |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Optional free-tier Gemini safety chat. Built-in guide is used when unset. | unset / `gemini-3.8-flash` |
| `CHAT_RATE_LIMIT_PER_MINUTE` | `/chat` limit per device ID + IP | `12` |
| `OVERPASS_URL` | Optional Overpass mirror for nearby police stations | built-in mirrors |

No PIN is configured on the server or in `.env`. Each student chooses a PIN in the app setup
screen; the backend stores only a bcrypt hash of it.

**Responder login.** Set a username and password in `backend/.env` before the demo, for example:

```bash
RESPONDER_USERNAME=responder
RESPONDER_PASSWORD=choose-a-strong-demo-password
JWT_SECRET=choose-a-long-random-string
```

Use `RESPONDER_PASSWORD_HASH` (bcrypt) instead of `RESPONDER_PASSWORD` when possible. The dashboard
shows a sign-in form. Without a valid responder token, `/sos/active`, `/sos/{id}`, and
`/sos/{id}/identity/review` return `401`. If no password or hash is set, login returns `503` and the
dashboard cannot load data. If `JWT_SECRET` is unset, sessions end when uvicorn restarts.

**Test accounts (demo only).** Create or reset the test responder and student accounts in
`sos.db`:

```bash
cd backend
.venv/bin/python scripts/seed_test_accounts.py
```

| Role | Username | Password / PIN | Profile |
| --- | --- | --- | --- |
| Responder | `responder` | `demo-responder-2026` (or your `RESPONDER_PASSWORD`) | Dashboard sign-in |
| Responder | `john` | `1234` | Dashboard sign-in (test account) |
| Student | `ana` | PIN `2580` | Grade 9 - Ana (demo), student ID 2026-00123 |
| Student | `ben` | PIN `3691` | Grade 10 - Ben (demo), student ID 2026-00456 |

Responders sign in on the dashboard. Students tap **Sign in and load profile** under **Test student
account** on first-run setup or in Settings. Sign-in fills the label, student ID, and contact
numbers from the account; the SOS PIN is the same PIN as the account. Student tokens cannot open
responder endpoints (`403`). These are fixed test accounts for local demos. Passwords and PINs are
stored as bcrypt hashes in the `accounts` table. Change or remove them before any real use.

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

### Safety chat (`SOS Buddy`) - optional Gemini free tier

Students can tap **SOS Buddy** on the home screen. The chat answers simple questions such as
"Am I being bullied?", "What do I do if I am being followed?", and "Is there a nearby police
station?".

- **Works without a key.** With no `GEMINI_API_KEY`, the server uses a short built-in safety guide
  for bullying, danger, being followed, and nearby-help questions.
- **Free Gemini.** Get a free API key at <https://aistudio.google.com/apikey> (do not link a
  billing account if you want to stay on the free tier). Put it in `backend/.env` as
  `GEMINI_API_KEY=...`, then restart uvicorn. The key stays on the server and never goes to the
  phone or dashboard. Change `GEMINI_MODEL` if your key uses a different free model.
- **Nearby police stations.** When the student allows location, the server looks up police
  stations within 3 km from OpenStreetMap using the free Overpass API and shows name, distance,
  and an **Open in OSM** link. No key is needed. Map data can be missing or old; the reply always
  tells the student to call 911 in danger.
- **Privacy and limits.** Chat messages are not saved in the database and are not written to logs.
  The app warns students not to type names, IDs, school names, or private details. On the free
  Gemini tier, content may be used by Google to improve its products and may be read by human
  reviewers, so do not send sensitive personal data. The chat is not a counselor, not an emergency
  service, and can be wrong. Emergency phrases add a direct instruction to call 911 and use SOS.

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
stored in `expo-secure-store` and can be edited later from **Settings**.

**Login gate and log out.** On first run, and again after log out, the app shows the login screen
(test student account, or manual setup). **Log out** lives in **Settings → Account** and in the
floating menu. It asks for confirmation, warns when an SOS is active, stops location tracking and
the siren, clears the profile, PIN, and session token from this phone, and returns to login. Android
Back cannot reopen protected screens after log out.

**Home and pages.** The Home screen shows only the short greeting, the **Test drill** chip, and a
two-page SOS control. Page 1 has one big circular **Loud Alarm** SOS button. Swipe sideways (or tap
the page dots) for page 2, a calm, dim **Silent SOS** button. Both need a 1.5-second press-and-hold
with a progress ring, so one wrong tap or a swipe never starts an SOS. A **floating pill** at the
bottom center looks like a phone camera cutout (48 px touch target). Tap it for a glass menu:
**Call & Text**, **SOS Buddy**, **Settings**, and **Log out**. Tap outside or Back to close it. The
pill hides while the keyboard is open and sits above the gesture bar. During an active SOS,
**Call 911** and **Cancel SOS** stay visible in a bottom dock outside the menu.

**Active SOS screen.** Shows a discreet status line in Silent mode (no large red elements), the
incident ID, address, last location sent, points sent, and **Responder acknowledged** (polled every
10 seconds). It shows **Connection lost** when the server cannot be reached. **Cancel SOS** asks for
confirmation, then checks the PIN. If a responder closes the SOS, the screen says so and stops
tracking.

**SOS Buddy.** Chat bubbles, quick-question chips, a typing indicator, retry on failure, and an
input pinned above the keyboard. **Call for help** stays visible at the bottom. The first visit
shows the full warning and privacy note; later visits show a short version.

**Settings.** Collapsible groups: **Appearance** (theme, text size, colors), **Profile** (label and
student ID), **Contacts** (trusted contact, campus, barangay), and **Account** (SOS PIN, test
account sign-in, and **Log out**).

**Look and feel.** Frosted glass cards use `expo-blur` on phones and CSS `backdrop-filter` on web,
with a solid translucent fallback. Text and SOS controls stay high contrast in Light and Dark. All
screens center content at up to 720 px on tablet and desktop, respect safe areas, and honor the
phone's reduce-motion setting.

**Appearance.** Open **Settings → Appearance** to change:

- **Theme:** Light, Dark, or Match phone (follows the phone’s setting). `app.json` uses
  `userInterfaceStyle: "automatic"` so system mode works on native builds.
- **Text size:** Normal, Large, or Extra large. Every screen, button, input, and banner scales.
- **Colors:** Standard (amber Silent SOS, red Loud Alarm), Red-green safe (blue Silent SOS, orange
  Loud Alarm), or Blue-yellow safe (purple Silent SOS, rose Loud Alarm). The buttons also use
  different words, so color is never the only signal.

Changes apply at once and are saved on the phone in secure storage (browser localStorage on web).
On first run, the theme follows the phone until it is changed in Settings.

Dependencies are installed with `npx expo install` so versions match the Expo SDK:
`expo-location`, `expo-audio` (not the deprecated `expo-av`), `expo-linking`, `expo-secure-store`,
`expo-haptics`, `expo-keep-awake`, `expo-build-properties`.

### Siren audio (`mobile/assets/siren.mp3`)

A placeholder two-tone siren loop (880 Hz / 660 Hz, 2.4 s, mono MP3, 128 kbps) is already bundled.
To regenerate it: `python3 -m pip install lameenc && python3 scripts/generate_siren.py`. To use a
real royalty-free siren, replace `assets/siren.mp3` with your file (same name).

## 4. Responder dashboard

Open `http://<LAN-IP>:8000/dashboard` (or `http://localhost:8000/dashboard`) on a laptop or phone.
Sign in with the responder account from `backend/.env`. The token is kept in the browser tab
(`sessionStorage`). **Sign out** in the header asks for confirmation, clears the token, removes all
incident data from the screen, and returns to the login form. Then the dashboard polls
`GET /sos/active` every 5 seconds and shows:

- pulsing markers labeled with the student's name: **red** = loud alarm, **amber** = silent SOS,
  **blue** = test drill. The **Colors** selector applies the same Standard / Red-green safe /
  Blue-yellow safe palettes as the app, and each badge also shows the mode in words. The dashboard
  follows the system light or dark theme.
- on wide screens, the incident list is a left sidebar and the map fills the rest. On narrow
  screens, the map sits on top and the incident list is a draggable bottom sheet.
- tapping a card or a marker selects both and centers the map. All active pings fit on the first
  load; later 5-second refreshes do not move the map.
- cards show name, type, short address with **More/Less**, elapsed time (`1d 3h`), started
  (`3m ago`), last location update with a **Stale location** flag after 60 seconds, point count, and
  **Acknowledge** and **Resolve** buttons. Acknowledge writes `acknowledged_at`; Resolve asks for
  confirmation and closes the SOS (`POST /sos/{id}/responder-resolve`).
- the connection pill says **Live** or **Connection lost** (never Live when the server stops
  answering).
- an ID line on each card (not attached / pending review / verified / rejected). For a pending ID,
  responders see only the ID type and last 4 characters, and can press **ID verified** or **Reject ID**.
- a dashed **DRILL** badge, marker, and trail for test drills. Drills never send Telegram/ntfy alerts.

It plays **no sound**. Tiles and Leaflet come from public CDNs, so the dashboard needs internet
access for the map; the incident list and polling still work without it.

## 5. API reference

| Method | Path | Description |
| --- | --- | --- |
| `POST` | `/auth/login` | Responder sign-in. Body `{username, password}`. Checks the `accounts` table first, then the `backend/.env` responder account. Returns `{access_token, token_type, expires_in, role}`. Wrong login → `401` generic message; 10 attempts/min per IP (`429`); `503` when neither a DB responder nor `.env` password is set. |
| `POST` | `/auth/student-login` | Student sign-in with a seeded test account. Body `{username, pin}`. Returns `{access_token, token_type, expires_in, role: "student", profile: {username, display_name, label, student_id, trusted_contact, campus_security, barangay_desk}}`. Wrong login → `401`; same rate limit. |
| `POST` | `/chat` | Public, rate-limited (12/min per device ID + IP). Body `{message (2-500 chars), lat?, lng?}`. Returns `{reply, mode: "gemini"\|"guide", emergency, nearby: [...], disclaimer}`. Not stored. `nearby` lists up to 5 OpenStreetMap police stations within 3 km when `lat`/`lng` are sent. |
| `POST` | `/sos/start` | Body `{user_label, mode: "silent"\|"alarm", lat, lng, pin, is_drill?}`. Creates an incident, hashes the PIN, reverse-geocodes, returns `{incident_id, status, address, maps_link, resolve_token}`. `pin` must be 4–8 digits. The plain `resolve_token` is shown only in this response. Unless `is_drill: true`, notifies Telegram/ntfy. A drill is stored with `is_drill: true` and sends **no** start or resolve alerts; the dashboard shows it with a blue **DRILL - NO ALERT** badge. Rate-limited to 5/min per app install (`X-Device-ID` header) plus IP; clients without a device ID fall back to a per-IP limit (`429` + `Retry-After`). |
| `POST` | `/sos/{id}/location` | Body `{lat, lng, accuracy}`. Appends a breadcrumb only while the incident is `ACTIVE` (`409` otherwise, `404` if unknown). Returns `{ok, points_recorded}`. |
| `GET` | `/sos/{id}/status?resolve_token=...` | Student status poll. Returns `{incident_id, status, acknowledged_at, acknowledged_by, points_recorded, last_location_at}`. Wrong or cleared token → `403`. |
| `POST` | `/sos/{id}/acknowledge` | Responder marks an active incident as seen. Returns the incident with `acknowledged_at` and `acknowledged_by`. **Needs a responder Bearer token.** |
| `POST` | `/sos/{id}/responder-resolve` | Responder closes an active incident from the dashboard (no student PIN needed). Returns `{incident_id, status, resolved_at}`; `409` if already resolved. **Needs a responder Bearer token.** |
| `POST` | `/sos/{id}/resolve` | Body `{pin, resolve_token}`. Checks the token hash and the PIN bcrypt hash, sets `RESOLVED`, clears the token, notifies. Wrong token → `403` "Invalid request" (no PIN attempt counted). Wrong PIN → `403` "Invalid PIN"; 5 wrong PINs → `423` lockout for 60 s (`Retry-After`). |
| `POST` | `/sos/{id}/identity` | Body `{id_type: "student_id"\|"school_id"\|"other", id_reference, consent: true, resolve_token, provider?}`. Attaches an optional ID to an active incident. Returns `{status, provider, id_type, reference_masked, submitted_at, reviewed_at}`. Only the last 4 characters are stored; the full value is never saved or logged. Requires `consent: true` and the correct `resolve_token`. `409` if an ID is already pending or verified. |
| `POST` | `/sos/{id}/identity/review` | Body `{decision: "verified"\|"rejected"}`. Responder review of a pending ID on the dashboard (`409` if nothing is pending). **Needs a responder Bearer token.** |
| `GET` | `/sos/active` | Active incidents with full breadcrumb trail, identity status, `is_drill`, and acknowledgement fields. **Needs a responder Bearer token.** |
| `GET` | `/sos/{id}` | One incident (includes breadcrumbs and identity status). **Needs a responder Bearer token.** |
| `GET` | `/health` | `{status, time, database, identity_provider, face_match}`. Public. |
| `GET` | `/dashboard` | Responder dashboard HTML. |

`resolve_token` is a random one-time token returned to the student's app; only its SHA-256 hash is
stored. The app must send it to resolve an incident or attach an ID. It is cleared when the
incident is resolved. PIN hashes, token hashes, failed-attempt
counters, lockout times, and full ID numbers are never returned by the API or saved in the database.

**Identity check (optional, privacy-safe).** During an SOS the student can tap **Attach ID** after
ticking a consent box. The server stores only the ID type and the masked reference (last 4
characters). A responder checks the physical ID in person and marks it verified or rejected on the
dashboard. `backend/identity.py` holds a provider interface. The default provider is `manual`.
Set `IDENTITY_PLUGIN_URL` and `IDENTITY_PLUGIN_API_KEY` to plug in a school-approved identity API
(for example a future PhilSys adapter). Face capture and face matching are intentionally not
included: face images are biometric sensitive personal information under RA 10173, and PhilSys
numbers are restricted by RA 11055. Do not enter a PhilSys number in this prototype.

## 6. Privacy and data protection (RA 10173 awareness)

- **Breadcrumb auto-deletion:** breadcrumbs older than 24 hours are deleted automatically. The
  purge runs at startup and every 15 minutes (`BREADCRUMB_RETENTION_HOURS`, default 24). For an
  active incident, the newest point is kept so responders still see the last known position; that
  is why an old active incident shows one point with a **Stale location** flag instead of
  "0 points". Resolved incidents older than the same window are deleted too; active incidents are
  kept until resolved.
- **Hashing:** PINs are stored only as bcrypt hashes. The PIN is never returned or logged.
- **Minimal exposure:** API responses contain no PIN, PIN hash, resolve token, or full ID number.
- **Chat privacy:** chat messages are sent to the backend for one answer and are not saved in
  SQLite or written to logs. If Gemini is enabled, the message and nearby place names are sent to
  Google. The app tells students not to type names, IDs, or private details. Free-tier Gemini data
  may be used by Google to improve its products.
- **Optional ID:** full ID numbers are never stored. Only ID type, last 4 characters, status, and
  timestamps are kept, and only after the student gives explicit consent.
- **Notification privacy:** set `REDACT_LABEL_IN_ALERTS=true` to hide the student label in Telegram
  and ntfy messages. The dashboard still shows it.
- **Secure storage on the phone:** settings and PIN live in `expo-secure-store` (Keychain /
  Android Keystore), not in plain AsyncStorage.
- **Demo software, no real data:** use test identities and test phone numbers. Before any real
  school use, get approval from the school administration and the Data Protection Officer (DPO),
  and agree on a privacy notice, retention policy, and who may access the dashboard.

## 7. Demo script (about 5 minutes)

1. Start the backend: `uvicorn main:app --host 0.0.0.0 --port 8000 --reload`.
2. Open the dashboard on the laptop: `http://localhost:8000/dashboard`.
3. In Expo Go, use a test student account on the setup screen: username `ana`, PIN `2580`, then
   **Sign in and load profile**. (You can also set up manually with a label, PIN, and test
   contacts.) Sign in on the dashboard with `responder` / `demo-responder-2026`.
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
10. Tap **Call & Text** on Home, then **SMS Trusted Contact**, to show the pre-filled SOS message with the OpenStreetMap link.
11. Open **Settings → Appearance** and try Dark, Extra large, and Red-green safe. The colors and text size change at once. Reload the app to confirm they are saved.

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
- [ ] Run `scripts/seed_test_accounts.py`: it prints the test responder and student accounts. Responder login works; student login returns the profile; a student token gets `403` on `/sos/active`.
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
- [ ] Test student account: on first-run setup (or in Settings), enter `ana` and PIN `2580`, tap **Sign in and load profile**. Home shows "Grade 9 - Ana (demo)" and Settings shows the loaded student ID and contact numbers. Wrong username or PIN shows a generic error.
- [ ] First run requires a PIN of 4–8 digits, a label, matching PIN confirmation; invalid input shows errors.
- [ ] Home layout: Silent SOS and Loud Alarm + SOS appear first, then the drill toggle, then the More help shortcuts (Call & Text, SOS Buddy, Settings).
- [ ] Page separation: Call & Text opens a separate page with 911, PNP 117, campus security, barangay desk, and SMS buttons; Back returns home. SOS Buddy opens the chat page; Settings opens appearance and profile.
- [ ] Appearance: in Settings, switch Theme to Light, Dark, and Match phone. Background, cards, borders, and text colors change at once. Switch Text size to Large and Extra large; text grows on every screen. Switch Colors to Red-green safe and Blue-yellow safe; Silent SOS and Loud Alarm buttons use the new colors and keep different words. Reload the app; the choices are saved.
- [ ] Appearance accessibility: text and buttons stay readable and do not overlap at Extra large in light and dark modes. The NON-EMERGENCY DEMO SOFTWARE banner stays visible.
- [ ] Settings can be reopened, edited, and saved; values survive an app restart.
- [ ] Safety chat: tap **SOS Buddy** on Home. Suggested questions appear. Ask "Am I being bullied?" and check that a calm reply appears with the warning and privacy notices. With no `GEMINI_API_KEY`, the label says **SAFETY GUIDE**; with a key, **AI ANSWER**.
- [ ] Safety chat nearby: allow location and ask "Is there a nearby police station?". Nearby OpenStreetMap places show name, distance, and **Open in OSM**. With location denied, the chat still answers and tells the student to call 911 or use saved contacts.
- [ ] Safety chat emergency: ask "Someone is following me with a knife, what do I do?". The reply is marked urgent, tells the student to call 911 and use SOS, and does not invent nearby places.
- [ ] Safety chat never blocks Call/SMS: tap **Call or text for help** at the bottom of the chat. The Call & Text page opens with 911, PNP 117, campus security, barangay, and SMS buttons. The same buttons stay on the active SOS screen.
- [ ] Safety chat privacy: the question does not appear in `backend/sos.db` and the server log shows only `Chat answered: mode=... emergency=... nearby=...`, not the message text.
- [ ] Cancel window: tapping Silent SOS or Loud Alarm shows a 3-second countdown with a **Cancel** button. Cancel returns to home; no siren and no server request happen. Letting it reach zero starts the SOS.
- [ ] Silent SOS: permission prompt, discreet active screen, "Sent … ago" updates every 15 s, screen stays awake, no sound or flashing.
- [ ] Loud Alarm + SOS: looping siren at max volume (audible with the iOS silent switch on), heavy repeating vibration.
- [ ] Test drill: tick **Test drill mode (no responder alert)** on Home. The buttons change to **Test Silent Drill** and **Test Loud Alarm Drill**, with clear drill warnings. No Telegram/ntfy alert arrives. The dashboard shows a blue **DRILL - NO ALERT** card and marker. Resolving the drill sends no alert either.
- [ ] Active screen shows status, incident ID, address, elapsed time, and a PIN field. A drill shows a blue **TEST DRILL - NO RESPONDER ALERT** banner.
- [ ] Wrong PIN shows an error without hints and the siren keeps playing; 5 wrong PINs show the lockout message.
- [ ] Correct PIN stops breadcrumbs and the siren and returns to the home screen.
- [ ] Denying location permission shows a clear message and the app stays usable for Call/SMS.
- [ ] Backend stopped before SOS: "Offline - use Call/SMS fallback", points queued in memory, alarm still sounds; backend restarted: queued points are sent and the banner clears.
- [ ] Manual handoff (Call & Text page and active SOS screen): Call 911, Call PNP 117, Call Campus Security, Call Barangay Desk open the dialer with the right number (missing numbers show a hint); SMS Trusted Contact opens the SMS app with the pre-filled message, coordinates, and map link.
- [ ] Optional ID: add a student ID in Settings; during the SOS tick the consent box and tap Attach ID. The active screen shows "ID attached ... Waiting for responder review".
- [ ] Optional ID: the dashboard shows "ID pending review: student id (ending ....)"; press ID verified or Reject ID; the card updates to verified or rejected.
- [ ] Rate limit: 5 starts per device in one minute are allowed; the 6th returns 429. A second device is not blocked.
- [ ] `cd backend && .venv/bin/python tests/test_api.py` passes. `npx tsc --noEmit` and `npx expo lint` pass.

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
  There is no delivery guarantee and no escalation if nobody answers. Responders can acknowledge
  or resolve from the dashboard, but there is no push notification to the student's phone.
- **SOS Buddy chat is guidance only.** It can be wrong, especially the free Gemini tier. It is not
  a counselor, does not diagnose bullying, and cannot call anyone. It has no conversation memory
  on the server (each question is separate). Built-in guide replies match keywords, so a question
  phrased in an unusual way may get a general answer. Nearby places come from OpenStreetMap and may
  be incomplete, old, or list only police stations (not every barangay tanod post). Free Gemini
  quotas can run out; the app then falls back to the built-in guide. Do not send personal data in
  chat.
- **Basic demo accounts.** The `accounts` table holds seeded test responder and student accounts
  with bcrypt-hashed secrets. Passwords and PINs are fixed demo values and are documented in this
  README; anyone with the repo can read them. There is no admin screen yet for creating accounts,
  resetting passwords, or removing demo users. Responder sessions use signed tokens kept in browser
  `sessionStorage`; put the backend behind HTTPS in real use (tokens are not encrypted over plain
  `http://`), add roles, token refresh/revocation, and multi-factor login. Student login only loads
  a profile into the app. It does not authenticate `/sos/start` or `/location`, which stay open to
  anyone on the network; resolve and ID attach need the student's `resolve_token`.
- **Single backend, single database file.** SQLite is fine for a classroom demo, not for many
  schools at once. Rate limiting and lockout counters are per process (in memory / SQLite row).
  `X-Forwarded-For` is used only when `TRUST_PROXY_HEADERS=true` (set it only behind a trusted proxy).
- **ID check is manual or a stub.** The default identity provider only masks and queues the ID for a
  responder to check in person. No face capture or face matching is included. The HTTP plugin
  (`IDENTITY_PLUGIN_URL`) is a generic adapter for a future school-approved service such as a
  PhilSys integration; it has not been tested with a real provider and stays off by default.
- **Drills are visible on the dashboard.** A test drill sends no Telegram or ntfy alert and no
  resolve alert, but it appears on the signed-in dashboard with a blue **DRILL - NO ALERT** label.
  The cancel window is 3 seconds and applies to both Silent SOS and Loud Alarm. It does not delay
  the Call/SMS shortcuts.

**Next steps before real use**

1. **Account management and login hardening:** an admin screen to create, disable, and reset
   accounts and to remove the seeded demo users; HTTPS so tokens are encrypted in transit; roles
   (guidance office, security desk, admin), token refresh and revocation, and an audit log of who
   viewed or changed each incident. Optionally require the student's `resolve_token` for
   `/location` too.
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

## 10. Follow-up changes in this version

Applied from the follow-up list:

- Per-device rate limit, so a school NAT or Wi-Fi does not block all students. Optional trusted
  proxy headers.
- Student ID attach + consent + responder verify/reject, with a provider plugin interface for a
  future PhilSys integration (`backend/identity.py`). No face data or PhilSys numbers collected.
- Offline SMS now includes GPS coordinates and the map link.
- `REDACT_LABEL_IN_ALERTS` option for Telegram/ntfy.
- Committed API tests (`backend/tests/test_api.py`), a demo seed script
  (`backend/scripts/seed_demo.py`), and GitHub Actions CI (`.github/workflows/ci.yml`).
- Responder login (`POST /auth/login`, HS256 session tokens), protected dashboard data and ID review
  API, and required `resolve_token` for resolve and ID attach.
- 3-second cancel window before an SOS starts, and a clearly labeled test drill mode
  (`is_drill: true`) that sends no Telegram/ntfy alerts and is marked **DRILL - NO ALERT** on the
  dashboard.
- Student safety chat **SOS Buddy** (`POST /chat`) with optional free-tier Gemini (`GEMINI_API_KEY`),
  a built-in offline safety guide, emergency guidance, and nearby police stations from
  OpenStreetMap Overpass. Chat messages are not stored.
- Test accounts in an `accounts` table (`scripts/seed_test_accounts.py`): responder login plus
  student sign-in on setup/settings that loads the demo profile (`POST /auth/student-login`).
- Appearance themes: Light / Dark / Match phone, Normal / Large / Extra large text, and Standard /
  Red-green safe / Blue-yellow safe colors, saved on the phone (`src/ThemeContext.tsx`,
  `src/theme.ts`). Home puts the SOS buttons first and adds shortcut cards for Call & Text, SOS
  Buddy, and Settings; call and SMS shortcuts moved to the new **Call & Text** page.

Added in the glass UI update:

- Shared design tokens (`mobile/src/theme.ts`) and shared components (`Glass`, `PressHoldButton`,
  `FloatingNav`, `ConfirmDialog`, `Collapsible`, `StatusView`). Frosted glass cards use `expo-blur`
  on phones and CSS `backdrop-filter` on web, with a solid translucent fallback. `expo-linear-gradient`
  and `react-native-svg` (progress ring) were added.
- Student login gate and full log out (Settings → Account, floating menu, and active SOS warning).
  The profile, PIN, student session token, and in-memory session are cleared; tracking and the
  siren stop; Back cannot reopen protected screens.
- Home pager: circular Loud Alarm button on page 1, calm Silent SOS button on page 2, 1.5-second
  press-and-hold with a progress ring, tappable page dots, swipe hint, and a glass Test drill chip.
- Floating camera-cutout menu pill at bottom center with Call & Text, SOS Buddy, Settings, and
  Log out. It hides while the keyboard is open and respects the gesture area.
- Active SOS: responder acknowledgement, points sent, Connection lost state, discreet Silent mode,
  and Cancel with confirmation. Call 911 and Cancel SOS stay visible in a bottom dock.
- SOS Buddy: chat bubbles, quick chips, typing indicator, retry on failure, pinned input, persistent
  Call for help button, and a shortened warning after the first view.
- Settings: collapsible Appearance, Profile, Contacts, and Account groups.
- Responder dashboard: glass style, light/dark, palette selector, sidebar on wide screens and
  draggable incident sheet on narrow screens, labeled pulsing markers, selection sync with map
  centering, fit-all only on first load, short address toggle, `1d 3h` durations, stale location
  flag, Connection lost pill, Acknowledge and Resolve actions, and confirm before Sign out.
- New backend endpoints `/sos/{id}/acknowledge`, `/sos/{id}/responder-resolve`, and
  `/sos/{id}/status`; acknowledgement columns migrated automatically.
- Fixed "0 points": the 24-hour privacy purge deleted all breadcrumbs of active incidents that
  were older than a day, leaving them at zero. The purge now keeps the newest point of each active
  incident and restores one from the incident row when none exist. The mobile app does send a point
  at start and every 15 seconds; `points_recorded` and the dashboard count match that trail.

Not applied in this version: real-device test build, push notifications, escalation, SOS before
login, app disguise and open-PIN lock, post-resolve incident records, school scoping, QR setup, PIN
hashing on the phone (the plain PIN is needed to start a server-side SOS), hosting, background
location, localization, and load tests. Each stays in the limitations and next steps above.
