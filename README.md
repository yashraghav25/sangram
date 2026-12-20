# Sangram

**Delhi has empty shelter beds and people freezing outside. Sangram connects the two, one cold night at a time.**

[![AWS SAM](https://img.shields.io/badge/AWS%20SAM-infrastructure%20as%20code-F2A541?style=flat-square&logo=amazonaws&logoColor=white)](template.yaml)
[![Step Functions](https://img.shields.io/badge/AWS%20Step%20Functions-responder%20chain-F2A541?style=flat-square&logo=amazonaws&logoColor=white)](statemachine/responder_chain.asl.json)
[![Amazon Location](https://img.shields.io/badge/Amazon%20Location-dark%20map%20%2B%20geocoding-F2A541?style=flat-square&logo=amazonaws&logoColor=white)](scripts/geocode_shelters.py)
[![Amplify](https://img.shields.io/badge/AWS%20Amplify-hosting-F2A541?style=flat-square&logo=awsamplify&logoColor=white)](web/README.md#deploy)
[![Tests](https://img.shields.io/badge/tests-216%20passing-7FB89A?style=flat-square)](tests)
[![License: MIT](https://img.shields.io/badge/license-MIT-8FA3B0?style=flat-square)](LICENSE)
[![Languages](https://img.shields.io/badge/Hindi%20%7C%20English-one%20tap%20toggle-8FA3B0?style=flat-square)](web/DESIGN.md)

> It is 11:42 PM and 7°C outside Old Delhi railway station. You walk past a man asleep on the pavement with no blanket. You want to help, but you don't know who to call, whether a shelter nearby has room, or whether anyone will actually come.
>
> You open Sangram, tap two buttons, and in a few seconds you know: the **Fatehpuri shelter is 150 m away and had 131 free beds last night**, here is the caretaker's number, here is what to do right now. Behind the scenes, the caretaker has already been asked to come. If no one answers in 8 minutes, volunteers who cover that area at that hour are asked. Then the DUSIB rescue vans.

| | |
|---|---|
| **Demo video** | [youtu.be/VcnPOHtsdrg](https://youtu.be/VcnPOHtsdrg) (2:25, real footage of the live site) |
| **Live site** | [main.d2kt9c7za44uyj.amplifyapp.com](https://main.d2kt9c7za44uyj.amplifyapp.com) (real DUSIB data, real backend, Mumbai region) |
| **Operator console** | [/console](https://main.d2kt9c7za44uyj.amplifyapp.com/console) (Cognito sign-in, operators group only) |
| **Design** | [web/DESIGN.md](web/DESIGN.md), the "Sodium light" design contract |
| **Built for** | WeMakeDevs × AWS **Winter Hacks** (17–20 Dec 2026), Bharat Builds Tour event 03 |

<a href="https://youtu.be/VcnPOHtsdrg"><img src="https://img.youtube.com/vi/VcnPOHtsdrg/hqdefault.jpg" alt="Watch the 2:25 Sangram demo video on YouTube" width="480"></a>

![Sangram operator console: hotspots glow like sodium streetlamps over a dark map of Delhi and fade as they go cold, with open cases in the right rail](docs/screenshots/console-map.png)

## The problem

| | Delhi, winter 2026 | Source |
|---|---|---|
| 🛏️ | **6,165 people** slept in Delhi's 382 night shelters on 16 Dec 2026, against **20,940 beds** | [DUSIB occupancy report](https://www.delhishelterboard.in/occupancy-report/), published daily |
| 🥶 | **474 homeless people died** in 56 days of the previous winter, by one NGO's count | [NHRC notice](https://www.pib.gov.in/PressReleseDetailm.aspx?PRID=2097653&reg=48&lang=2) |
| 🚐 | Rescue vans run **10 PM – 4 AM**, a helpline (**14461**) and a reporting app already exist | [DUSIB shelter homes](https://delhishelterboard.in/main/?page_id=3346) |

```mermaid
%%{init: {'theme':'base','themeVariables':{'pie1':'#8FA3B0','pie2':'#F2A541','pieTitleTextColor':'#8FA3B0','pieSectionTextColor':'#1E2A33','pieLegendTextColor':'#8FA3B0','pieStrokeColor':'#1E2A33'}}}%%
pie showData title Delhi's night-shelter beds, night of 16 Dec 2026
  "Empty" : 14775
  "Occupied" : 6165
```

The beds, the vans and the helpline exist. What is missing is the **coordination** between a passer-by who sees someone in the cold and the people who can get them to a bed. Sangram is that layer.

## What it does

![Five phone screens, each a single screen with no scrolling: the report form in Hindi, the form with Not responding chosen and Call 112 next to Send, the nearest shelter with 131 free beds, the responder's case with a map, and the responder's checklist with the blurred photo of the spot](docs/screenshots/phones.png)

| Who | Screen | What they get |
|---|---|---|
| **Passer-by** | [`/`](https://main.d2kt9c7za44uyj.amplifyapp.com) | Hindi or English with one tap, everything on one screen. Two taps to report: where (GPS, or pick on the map), how many people, what they noticed. Back in seconds: **call 112 first** if someone isn't responding, else the nearest shelter of the right kind with last night's free beds, the caretaker's number, and fixed steps. An optional photo of the spot, faces blurred before anyone sees it. A live line shows who is being asked. |
| **Caretaker, volunteer or rescue team** | `/case/:id` | A one-time link. See the spot on the map, tap **"हम जा रहे हैं / I'll go"** (exactly one responder can take it), get a checklist, report how it ended. |
| **Control room operator** | `/console` | The city at a glance: reports glow like streetlamps and fog over as they go cold. Open cases, the outbox with each message's real delivery status, and volunteers with a block switch. |
| **NGO, gurudwara, student group** | `/volunteer` | Sign up with a verified phone, draw the area and hours you can cover, and you're active straight away. **Reports about a woman or children are never offered to volunteers**, and operators can block anyone with a recorded reason. |

<table>
<tr>
<td width="25%"><img src="docs/screenshots/report-ask.png" alt="Report form in English: location found, people, six flags, landmark, an optional photo of the spot, and Send"></td>
<td width="25%"><img src="docs/screenshots/report-result-112-hi.png" alt="Result in Hindi for someone not responding: Call 112 comes first, then the nearest shelter"></td>
<td width="25%"><img src="docs/screenshots/volunteer-intro.png" alt="Volunteer intro on one screen: what volunteers do and that reports about a woman or children go only to shelter staff"></td>
<td width="25%"><img src="docs/screenshots/volunteer-profile.png" alt="Volunteer profile: active, cases taken, SMS and email alerts on"></td>
</tr>
<tr>
<td align="center"><sub>One language at a time, one screen, optional photo</sub></td>
<td align="center"><sub>हिं / EN toggle: the same result in Hindi, 112 first</sub></td>
<td align="center"><sub>Volunteers: active at once, kept away from the most vulnerable</sub></td>
<td align="center"><sub>Cases taken, SMS and email alerts</sub></td>
</tr>
</table>

<table>
<tr>
<td width="50%"><img src="docs/screenshots/console-outbox.png" alt="Console outbox: offers to a caretaker and the control room, each marked Not sent, with a copyable responder link"></td>
<td width="50%"><img src="docs/screenshots/console-volunteers.png" alt="Console volunteers table with how offers reach each one, cases taken and a block switch"></td>
</tr>
<tr>
<td align="center"><sub>Outbox: delivery status for every message; public contacts are never messaged automatically</sub></td>
<td align="center"><sub>Volunteers: how offers reach them, cases taken, block with a reason</sub></td>
</tr>
</table>

<sub>Screenshots use the app's built-in demo data (dev mode, `?demo`); names and phone numbers in them are fictional. The live site runs on real DUSIB data.</sub>

## One report, start to finish

```mermaid
sequenceDiagram
    autonumber
    actor B as Passer-by
    participant W as Sangram web<br/>(Amplify)
    participant API as API Gateway<br/>+ Lambda
    participant DB as DynamoDB
    participant SF as Step Functions<br/>responder chain
    actor C as Shelter caretaker
    B->>W: "Someone out in the cold" + location + flags
    W->>API: POST /reports
    API->>DB: merge into a hotspot (within 150 m)
    API->>SF: new hot episode → open a case
    API-->>W: nearest shelter, free beds, 112 if urgent
    W-->>B: what to do right now (Hindi + English)
    SF->>DB: offer to tier 1 with one-time claim codes
    Note over SF,C: Outbox only: an operator forwards the link.<br/>No public contact is messaged automatically.
    C->>W: opens /case/… link, taps "I'll go"
    W->>API: POST /cases/{id}/claim
    API->>DB: conditional write: exactly one claimer
    API->>SF: resume the waiting step (task token)
    loop every 20 s
        W->>API: GET /cases/{id}/status
        API-->>W: "A shelter caretaker is on the way"
    end
    C->>W: "Taken to a shelter"
    W->>API: POST /cases/{id}/outcome
    API->>SF: close the case
```

## How the responder chain escalates

Each tier is a Step Functions `waitForTaskToken` with its own timeout. A claim from any tier resumes the workflow; silence moves it down a tier.

```mermaid
flowchart TD
    R(["New hot report"]) --> U{"Unresponsive<br/>or injured?"}
    U -- yes --> T1U["<b>Tier 1</b><br/>2 nearest shelter caretakers<br/>+ DUSIB control room<br/>waits halved"]
    U -- no --> T1["<b>Tier 1</b><br/>caretakers of the 2 nearest<br/>suitable shelters with free beds<br/>8 min"]
    T1 & T1U -->|no claim| T2["<b>Tier 2</b><br/>volunteers whose area and hours<br/>cover the spot · never for a<br/>woman or children · 10 min"]
    T2 -->|no claim| T3["<b>Tier 3</b><br/>DUSIB rescue teams nearby<br/>10 PM – 4 AM<br/>+ control room · 15 min"]
    T3 -->|no claim| M["<b>Municipal body</b><br/>+ a cited gap letter where the city<br/>has no shelter feed or vans"]
    T1 & T1U & T2 & T3 -->|someone claims| A["Await outcome<br/>up to 3 h"] --> X(["Case closed"])
    R -.->|after 20 min, if still open| Q["Ask the reporter:<br/>are they still there?"]

    classDef sodium fill:#F2A541,stroke:#231705,color:#231705
    classDef ember fill:#E2553A,stroke:#2A0D06,color:#2A0D06
    classDef fog fill:#273641,stroke:#8FA3B0,color:#DCE6EC
    classDef moss fill:#7FB89A,stroke:#1E2A33,color:#1E2A33
    class R,T1,T2,T3 sodium
    class U,T1U ember
    class M,Q,A fog
    class X moss
```

## A report is a lead, not an address

People sleeping out move, and the same spots fill night after night. So a report fades instead of staying "true" forever, and nearby reports merge into one hotspot.

```mermaid
stateDiagram-v2
    direction LR
    [*] --> Hot: first report
    Hot --> Hot: another report within 150 m
    Hot --> Fading: 45 min with no new report
    Fading --> Hot: new report
    Fading --> Quiet: halves hourly, quiet below 10%
    Quiet --> Hot: new report, new case
    Quiet --> Recurring: seen on 2+ nights
    Recurring --> Hot: new report
```

On the console map this is literal: a hot report is a bright sodium glow, a fading one dims, a quiet one is a grey dot that stays visible only if people sleep there often.

## Architecture

```mermaid
flowchart TB
    subgraph g_people["People"]
        direction LR
        B["Passer-by"]
        RS["Caretaker / volunteer /<br/>rescue team"]
        OP["Control-room operator"]
    end

    subgraph g_web["Web · AWS Amplify Hosting"]
        WEB["React app<br/>Hindi-first, Sodium light"]
        MAP["Amazon Location<br/>dark map tiles"]
    end

    subgraph g_api["API · Amazon API Gateway HTTP API"]
        COG["Amazon Cognito<br/>JWT authorizer<br/>operators group"]
        L1["λ intake<br/>reports · hotspots · shelters"]
        L2["λ cases<br/>status · view · claim · outcome · outbox"]
        L3["λ volunteers<br/>profiles · blocking · email alerts"]
    end

    subgraph g_chain["Responder chain"]
        SF["AWS Step Functions<br/>tier ladder · task tokens"]
        L4["λ chain<br/>plan · offer · recheck · close"]
    end

    subgraph g_data["Data"]
        D1[("DynamoDB<br/>shelters")]
        D2[("DynamoDB<br/>hotspots · cases · outbox<br/>TTL 7–30 days")]
        D3[("DynamoDB<br/>volunteers")]
        S3[("S3<br/>daily snapshots")]
    end

    subgraph g_feed["Daily feed"]
        EB["EventBridge Scheduler<br/>3 PM + 8 PM IST"]
        L5["λ ingest"]
        DUSIB[("DUSIB occupancy<br/>report, 382 shelters")]
    end

    B & RS & OP --> WEB
    WEB -.-> MAP
    WEB --> COG --> L1 & L2 & L3
    L1 --> D1 & D2
    L1 -- new case --> SF
    SF <--> L4
    L4 --> D2 & D1 & D3
    L2 -- resume task token --> SF
    L2 --> D2
    L3 --> D3
    EB --> L5 -- fetch --> DUSIB
    L5 --> D1 & S3

    classDef aws fill:#273641,stroke:#F2A541,color:#DCE6EC
    classDef store fill:#1E2A33,stroke:#8FA3B0,color:#DCE6EC
    classDef person fill:#F2A541,stroke:#231705,color:#231705
    class WEB,MAP,COG,L1,L2,L3,SF,L4,EB,L5 aws
    class D1,D2,D3,S3,DUSIB store
    class B,RS,OP person
    style g_people fill:#F4F7F9,stroke:#8FA3B0
    style g_web fill:#F4F7F9,stroke:#8FA3B0
    style g_api fill:#F4F7F9,stroke:#8FA3B0
    style g_chain fill:#F4F7F9,stroke:#8FA3B0
    style g_data fill:#F4F7F9,stroke:#8FA3B0
    style g_feed fill:#F4F7F9,stroke:#8FA3B0
```

## Where AWS fits

Everything is defined in one SAM template ([template.yaml](template.yaml)), deployed with the open-source **AWS SAM CLI**, and runs pay-per-request: no servers, no NAT gateway, nothing billed while Delhi sleeps.

| Service | Job in Sangram | Where |
|---|---|---|
| **AWS Lambda** (6 functions) | Ingest, report intake and photo uploads, responder-chain steps, case claims, volunteer registry, face blurring | [src/](src) |
| **Amazon API Gateway** (HTTP API) | Public, responder and operator routes; throttled to 5 req/s | [template.yaml](template.yaml) `IntakeApi` |
| **AWS Step Functions** | The escalation ladder: per-tier timeouts from data, task tokens for claims, a parallel "still there?" branch | [statemachine/responder_chain.asl.json](statemachine/responder_chain.asl.json) |
| **Amazon DynamoDB** | Shelters; hotspots, cases and outbox (TTL-expired); volunteers. Conditional writes make sure exactly one responder can claim a case | [src/common/cases.py](src/common/cases.py) |
| **Amazon EventBridge Scheduler** | Pulls DUSIB's occupancy report at 3 PM and 8 PM IST | [template.yaml](template.yaml) `DailyPulls` |
| **Amazon S3** | Raw and parsed snapshot of every pull, building a history of shelter occupancy; a private bucket for photos of the spot (presigned upload, deleted after a day) | [src/ingest_occupancy/app.py](src/ingest_occupancy/app.py), [src/common/photos.py](src/common/photos.py) |
| **Amazon Rekognition** | `DetectFaces` on every uploaded photo, so each face is blurred before any responder sees it | [src/blur/app.py](src/blur/app.py) |
| **Amazon Cognito** | Volunteer sign-up with SMS-verified phone; `operators` group gates the console; JWT authorizer on the API | [src/common/auth.py](src/common/auth.py) |
| **Amazon Location Service** | Dark "Monochrome" map tiles via a referer-restricted API key; Places geocoding of all 382 shelters (`IntendedUse: Storage`) | [web/src/map/SodiumMap.tsx](web/src/map/SodiumMap.tsx), [scripts/geocode_shelters.py](scripts/geocode_shelters.py) |
| **AWS Amplify Hosting** | Hosts the web app with a single-page-app rewrite | [web/README.md](web/README.md#deploy) |
| **Amazon SNS** | Sends Cognito's SMS verification codes; emails case offers to volunteers who opt in, one topic with a filter policy per volunteer | [template.yaml](template.yaml) `VolunteerSmsRole`, [src/common/email_alerts.py](src/common/email_alerts.py) |
| **AWS IAM** | Least-privilege role per function; the SMS role is locked to this stack | [template.yaml](template.yaml) |
| **Amazon CloudWatch Logs** | Every Lambda's logs; how the live end-to-end bug below was found | — |
| **AWS SAM CLI** *(AWS open source)* | `sam build`, `sam deploy`, `sam validate --lint` | [template.yaml](template.yaml) |

## The rules it holds

1. **Code decides, nothing is generated.** Every instruction a bystander reads, including "call 112", is a fixed, reviewed template in Hindi and English ([src/common/instructions.py](src/common/instructions.py)). No model writes safety advice.
2. **112 comes first.** If someone is not responding or injured, the call button is the first and only bright thing on screen, the control room is told in tier 1, and every wait is halved.
3. **Only people who asked are messaged.** Every message the chain produces lands in an outbox an operator reads. Contacts from public lists (DUSIB caretakers, rescue teams, the control room) are never messaged by a machine. The one exception is a volunteer who turned on email alerts and clicked AWS's confirmation link: they get the offer by email, with a claim link that works only for them.
4. **Locations are need-to-know.** The hotspot map is for operators only. A responder sees a location only through a one-time claim code (stored hashed). The reporter's live status says *what kind* of responder is coming, never who or where.
5. **Volunteers are watched, and kept away from the most vulnerable.** Anyone with a verified phone can sign up and is offered cases in their area and hours. An operator can block a volunteer with a recorded reason; a blocked volunteer is never offered a case, and deleting and recreating the profile does not lift the block. A case flagged *woman* or *children* is never offered to volunteers at all, only to shelter caretakers, rescue teams and the control room.
6. **Never invent a location.** If GPS is off, the bystander picks the spot on the map (by tap, or by keyboard: pan and pin the centre mark). No fallback coordinates, ever.
7. **Data expires.** Photos are deleted after a day, raw reports after 7 days, outbox messages after 7, cases after 30.
8. **Honest numbers.** Free beds are "last night's, reported at 7:56 AM", shelter locations that are uncertain say "approximate location", and the gap letter cites a source for every claim.

## Try it in two minutes

**On the live site** (real data; reports reach the real outbox, which nobody is messaged from automatically):

1. Open [the live site](https://main.d2kt9c7za44uyj.amplifyapp.com) on your phone and allow location, or tap the spot on the map.
2. Choose how many people and what you noticed. Try **Not responding** and watch 112 move to the top.
3. Tap **उनकी जगह भेजें / Send their location**. You get the nearest suitable shelter with last night's free beds and the live status of the case.

**Every screen with demo data, no AWS account:**

```bash
cd web
cp .env.example .env.local      # map falls back to plain fog without a key
npm ci
npm run dev
```

| Open | To see |
|---|---|
| `http://localhost:5173/?demo` | Bystander report (scenarios like `?demo=denied` or `?demo=noshelter,approx`, see [fixtures](web/src/screens/report/fixtures.ts)) |
| `http://localhost:5173/case/demo?demo#r=caretaker%23011%23Agency&c=demo` | Responder page (`?demo=danger`, `taken`, `closed`…) |
| `http://localhost:5173/console?demo` | Operator console with hotspots, outbox and volunteers |
| `http://localhost:5173/volunteer?demo` | Volunteer sign-up; sign in as `on@demo.test` / `winter-night-1` (demo only) |

Demo mode exists only in `npm run dev`; it is compiled out of production builds.

## What is built, and what is not

| Part | State |
|---|---|
| DUSIB occupancy ingest, twice daily, 382 shelters | **Live** |
| Report intake, hotspots, bilingual instructions, nearest shelters | **Live** |
| Responder chain on Step Functions, claim codes, outcomes, recheck | **Live**, verified end to end on the deployed site |
| Operator console, volunteer registry with operator blocking | **Live** |
| Photos of the spot, faces blurred by Rekognition before any responder sees them | **Live**, verified end to end: upload, blur, original deleted, link only for the responder who claims |
| Web app on Amplify Hosting | **Live** |
| Offers by email to volunteers who opt in (SNS) | **Deployed**; volunteers can't switch it on yet, because sign-up verifies the phone number but not the email address, and offers only go to a verified address |
| Offers by SMS or WhatsApp, or to public contact lists | **Not built on purpose**: outbox only until those people agree to receive them |
| Gap letter for cities without a shelter feed ([Lucknow config](src/cities/lucknow.json)) | **Built and tested**; the deployed stack serves Delhi only |
| Voice reports and model-written summaries | **Not built**: every message is a fixed, reviewed template, by design |

## Known limits

- **Free beds are last night's.** DUSIB publishes occupancy for the previous night, reported through the morning. Sangram says when each number was reported and never claims a bed is free *now*.
- **Shelter locations are geocoded from names.** DUSIB publishes names, not coordinates. 333 of 382 matched at street level; 64 are flagged for review and shown as "approximate location". Two clusters (7 and 14) still look spread out, so a few more are probably wrong.
- **Shelter type comes from the name.** DUSIB has no field for women's, family or men's shelters; Sangram reads it from words like "Women" or "Family" in the name and treats the rest as general.
- **Rescue teams are transcribed from a scanned PDF.** 13 teams; clusters 1, 2 and 8 list none. Two fields are marked uncertain in [the CSV](scripts/data/delhi_rescue_teams_2026-27.csv).
- **SMS sign-up needs production SMS.** New AWS accounts can only text pre-verified numbers, and Indian carriers may need DLT registration.
- **Two first reports at the same instant** can create two hotspots for one spot.
- **Region.** Everything runs in ap-south-1 (Mumbai), so reports, locations and photos stay in India. Amazon Location's map tiles and geocoding are served from the same region.
- **A bug the live test found.** Every new case failed to save once rescue teams joined the ladder (DynamoDB rejects Python floats). Unit tests use an in-memory store and missed it; an end-to-end run on the deployed site caught it, and it is fixed in [`aec60e9`](https://github.com/yashraghav25/sangram/commit/aec60e9).

## Privacy

- No account is needed to report. Nothing about the reporter is stored.
- Raw reports (exact location and flags) are deleted after 7 days by DynamoDB TTL. Hotspots keep the spot's centre, a report count and the latest flags, never individual reports.
- A photo of the spot is optional. It goes straight to a private S3 bucket; Rekognition finds every face and each is pixelated and blurred with a wide margin, and the photo is re-encoded without EXIF or GPS data. The original is deleted either way, and if detection or blurring fails nothing is kept. Only the responder who has claimed the case can see the blurred photo, through a link that lasts 10 minutes; the public status page and the operator console never show it. Every photo is deleted after a day.
- No names of the person in need, no illustrations of people.
- Fonts are self-hosted, so a bystander's phone makes no third-party requests except map tiles (Amazon Location) and, if tapped, directions (Google Maps).

## Run it

```bash
uvx --with tzdata --with pillow pytest  # 216 backend tests
sam build && sam deploy --guided  # deploy the backend
python scripts/web_env.py --region ap-south-1   # write web/.env.local from the stack outputs
cd web && npm ci && npm run build # build the web app
# then upload web/dist to Amplify Hosting: see web/README.md
```

| Command | What |
|---|---|
| `uvx --with tzdata --with pillow pytest` | Backend tests: parser, hotspots, ladder, chain, claims, auth, volunteers, email offers, photo blurring, gap letter |
| `sam validate --lint` | Check the template |
| `uvx --with boto3 python scripts/geocode_shelters.py --region ap-south-1` | Re-geocode shelters (skips ones already done) |
| `uvx python scripts/build_rescue_teams.py` | Rebuild rescue teams from the transcribed CSV |
| `node web/scripts/screenshots.mjs` | Regenerate these README screenshots from the dev server |
| `aws cognito-idp admin-add-user-to-group … --group-name operators` | Make someone an operator |

<details>
<summary><b>API reference</b></summary>

Operator routes need a Cognito ID token (`Authorization: <id token>`) from a user in the `operators` group; anyone else gets 403. Volunteer routes need any signed-in user's ID token. The rest are public.

| Route | Who | Returns |
|---|---|---|
| `POST /reports` | public | hotspot, case id, instructions, nearest shelters |
| `GET /shelters` | public | every located shelter with last night's free beds, no contacts |
| `GET /cases/{id}/status` | public | status, tier being asked, outcome, recheck flag, a timeline that says what kind of responder acted but never who or where |
| `POST /cases/{id}/view` | responder with a claim code | the case, its location and nearest shelters; changes nothing |
| `POST /cases/{id}/claim` | responder with a claim code | the case, with `you_claimed`; the claimer also gets `photo_url`, a 10-minute link to the blurred photo (also on `view` once they have claimed) |
| `POST /cases/{id}/outcome` | the responder who claimed it | the closed case |
| `POST /photos` | public | `photo_id` and a presigned S3 POST for one JPEG up to 5 MB, valid 5 minutes |
| `PUT`, `GET`, `DELETE /volunteers/me` | signed-in user | own volunteer profile, with `email_alerts` (`off`, `pending_confirmation`, `on`), `blocked` and `cases_taken`; `PUT` takes `email_alerts: true/false` |
| `GET /hotspots`, `GET /cases`, `GET /outbox`, `GET /volunteers` | operators | hotspots, cases from the last 48 hours, outbox, volunteers |
| `POST`, `DELETE /volunteers/{id}/block` | operators | block (`{"reason"}`, up to 200 characters) or unblock a volunteer; the operator's email is recorded |

`POST /reports` takes `{"lat", "lon", "people", "flags", "landmark", "photo_id"}`; flags come from `woman`, `children`, `elderly`, `injured`, `unresponsive`, `no_blanket`.

</details>

## Repository map

```text
template.yaml                    every AWS resource (SAM)
statemachine/                    responder chain (Step Functions, JSONata)
src/
  ingest_occupancy/              DUSIB report parser + daily ingest Lambda
  intake/                        reports, photo uploads, hotspots, shelters API
  chain/                         responder-chain step Lambda
  cases/                         status, view, claim, outcome, outbox API
  volunteers/                    volunteer profiles, email alerts and blocking API
  blur/                          face-blurring Lambda (Rekognition + Pillow, own requirements.txt)
  common/                        hotspots, ladder, instructions, shelters, auth, photos, email offers, gap letter
  cities/                        city configs (Delhi, Lucknow), geocoded shelters, rescue teams
scripts/                         geocoding, rescue-team build, web env
tests/                           pytest suite (216 tests) + saved DUSIB page
web/                             React app: see web/README.md
docs/screenshots/                README images (regenerated by web/scripts/screenshots.mjs)
```

## Data and credits

- **Shelter occupancy and caretaker contacts:** [Delhi Urban Shelter Improvement Board](https://www.delhishelterboard.in/occupancy-report/), published daily. A copy of the 17 Dec 2026 page is kept in [tests/fixtures](tests/fixtures) for tests.
- **Rescue teams:** DUSIB *Winter Rescue Teams & NGOs 2026-27* (scanned PDF), transcribed by hand.
- **Map tiles and geocoding:** Amazon Location Service (© AWS, HERE).
- **Typeface:** [Anek](https://github.com/EkType/Anek) by Ek Type (SIL Open Font License), self-hosted.
- **Gap-letter citations:** PIB, Delhi SULM, Supreme Court proceedings; every one is listed with its URL in [src/common/gap_letter.py](src/common/gap_letter.py).

## AI tools used

- **Claude Code (Claude Opus 5.5)** was used throughout the hackathon: research, design, writing code and tests, deploying, and reviewing screens in a browser. Independent pieces (screens, backend routes, the rescue-team transcription, the gap letter's research) were built by parallel subagents and integrated and reviewed by hand.
- **No AI runs in the product.** Every word a bystander or responder reads is a fixed template, by design.

## Licence

Sangram's code is released under the [MIT licence](LICENSE). Data and third-party parts keep their own terms: DUSIB's published shelter and rescue-team data, the Anek typeface ([SIL Open Font License](https://github.com/EkType/Anek)), Amazon Location map data (© AWS, HERE), and the AWS agent skills in `.claude/skills` (Apache-2.0, see [SOURCES.md](.claude/skills/SOURCES.md)).
