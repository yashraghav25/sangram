# Sangram web app

The four screens of [Sangram](../README.md): a Hindi-first report flow for passers-by, a responder page opened from a claim link, an operator console, and volunteer sign-up. React 19, TypeScript and Vite, hosted on AWS Amplify Gen 3.

![Five phone screens of the Sangram web app](../docs/screenshots/phones.png)

## Run it locally

```bash
cp .env.example .env.local   # API URL and Cognito ids; add VITE_MAP_API_KEY for map tiles
npm ci
npm run dev                  # http://localhost:5173
```

Without a map key the maps render as plain fog, so every screen still works. To fill `.env.local` from the deployed stack, including the key, run `python scripts/web_env.py` from the repository root.

Every screen has a **demo mode** with realistic fixtures, so you can see it without the backend or an account. Add `?demo` to the URL:

| URL | Screen | Demo scenarios |
|---|---|---|
| `/?demo` | Bystander report | `?demo=denied`, `unavailable`, `slow`, `offline`, `bad`, `noshelter`, `approx`, `joined`, `recheck`, `closed`, `unanswered`; combine with commas, e.g. `?demo=noshelter,approx` |
| `/case/demo?demo#r=caretaker%23011%23Agency&c=demo` | Responder page | `?demo=danger`, `taken`, `claimed`, `closed`, `unanswered`, `forbidden`, `missing`, `offline` |
| `/console?demo` | Operator console | hotspots in every state, cases, outbox with a gap letter, volunteers |
| `/volunteer?demo` | Volunteer sign-up | sign in as `on@demo.test`, `pending@demo.test`, `off@demo.test`, `blocked@demo.test` or `new@demo.test` (email alerts in each state), password `winter-night-1` |

Demo mode only exists in `npm run dev` (`import.meta.env.DEV`); the fixtures are loaded by dynamic import and never reach a production build. Demo phone numbers are fake, so tapping "call" in a demo never rings a real caretaker.

## Screens

| Route | For | Built from |
|---|---|---|
| `/` | Passer-by reporting someone in the cold | [src/screens/report](src/screens/report) |
| `/case/:caseId#r=…&c=…` | Caretaker, volunteer or rescue team taking a case | [src/screens/responder](src/screens/responder) |
| `/console`, `/console/outbox`, `/console/volunteers` | Control-room operators (Cognito `operators` group) | [src/screens/console](src/screens/console) |
| `/volunteer` | NGOs, gurudwaras, student groups and individuals | [src/screens/volunteer](src/screens/volunteer) |

The responder's claim code sits in the URL fragment (`#r=…&c=…`), so it is never sent to a server or written to an access log.

## Design

The look is **Sodium light**: Delhi's winter fog lit by amber sodium streetlamps. A dark fog-blue background doesn't blind someone standing in the dark, amber marks the one thing to do next, and ember red appears only when someone may be in danger. Each screen shows one language at a time, with a हिं / EN toggle that starts from the phone's language and remembers the choice, and the moments that matter fit one phone screen without scrolling.

[DESIGN.md](DESIGN.md) is the contract every screen follows: colour tokens and when each may be used, type, touch targets, motion, copy rules and the accessibility floor. Tokens live in [src/styles/tokens.css](src/styles/tokens.css); never hardcode a colour.

Type is [Anek](https://github.com/EkType/Anek) (Latin and Devanagari, one family for both scripts), self-hosted through `@fontsource-variable`, so a bystander's phone makes no third-party font request.

## Structure

```text
src/
  App.tsx              routes; each screen is lazy-loaded
  config.ts            reads VITE_* settings
  auth.ts              Amplify Auth (Cognito); the backend reads the ID token
  api/types.ts         the contract with the backend; field names match the Lambdas' JSON
  api/client.ts        one typed function per API route
  ui/                  Bi (Hindi + English), Button, Chip, Screen, Note
  map/SodiumMap.tsx    MapLibre on Amazon Location's dark Monochrome style: glows, pins, area circle
  styles/              tokens.css and base.css
  screens/             report, responder, console, volunteer (each with its own copy.ts and fixtures.ts)
scripts/screenshots.mjs  regenerates the README screenshots
```

All words on screen live in each screen's `copy.ts` as `{ hi, en }` pairs, written as natural Hindi rather than word-for-word translation.

`SodiumMap` points MapLibre at its worker file explicitly (Vite would otherwise leave it out of the build), uses two-finger panning on touch screens so a swipe scrolls the page, and is loaded only by screens that show a map.

## Commands

| Command | What |
|---|---|
| `npm run dev` | Dev server with hot reload |
| `npm run build` | Type-check (`tsc -b`) and build to `dist/` |
| `npm run lint` | Oxlint |
| `npm run preview` | Serve the built `dist/` |
| `node scripts/screenshots.mjs` | Capture `../docs/screenshots/*.png` from a dev server started with `VITE_FEATURE_PHOTOS=on VITE_FEATURE_EMAIL_ALERTS=on`, using the installed Microsoft Edge |

## Deploy

The live app is on AWS Amplify Hosting in ap-south-1, as a manual (non-git) app with one rewrite so deep links like `/console` load the app:

```bash
npm run build
cd dist && zip -r ../site.zip . && cd ..
aws amplify create-deployment --app-id <app id> --branch-name main     # returns jobId and zipUploadUrl
curl -X PUT -H "Content-Type: application/zip" --upload-file site.zip "<zipUploadUrl>"
aws amplify start-deployment --app-id <app id> --branch-name main --job-id <jobId>
```

The `VITE_*` values from `.env.local` are baked in at build time. [amplify.jsonc](amplify.jsonc) is the equivalent setup for Amplify Gen 3 (`aws amplifygen3 deploy --prebuilt`), for accounts where Gen 3 is available.

## Settings

| Variable | What |
|---|---|
| `VITE_API_URL` | API Gateway URL of the `sangram` stack |
| `VITE_REGION` | AWS region of the stack (`ap-south-1`) |
| `VITE_MAP_API_KEY` | Amazon Location API key; restricted to map tiles and to localhost and Amplify domains |
| `VITE_USER_POOL_ID` | Cognito user pool for volunteers and operators |
| `VITE_USER_POOL_CLIENT_ID` | Cognito app client (no secret) |
| `VITE_FEATURE_PHOTOS` | `on` shows the "photo of the spot" button; leave `off` where the stack was deployed with `Photos=disabled` |
| `VITE_FEATURE_EMAIL_ALERTS` | `on` shows the volunteer email-alerts switch; leave `off` where the stack was deployed with `EmailOffers=disabled` |

The map key is public by design (it ships in the browser bundle) and is restricted by referer and action in the stack; keep `.env.local` out of git anyway.
