# Sangram

Getting people who sleep outside on cold nights to a shelter bed. Built for WeMakeDevs × AWS Winter Hacks (Dec 17–20, 2026). Demo city: Delhi.

## Why

On the night of 16 Dec 2026, Delhi's 382 night shelters reported 6,165 people against a listed capacity of 20,940 beds ([DUSIB occupancy report](https://www.delhishelterboard.in/occupancy-report/)). Last winter an NGO counted 474 deaths of homeless people in 56 days ([NHRC notice](https://www.pib.gov.in/PressReleseDetailm.aspx?PRID=2097653&reg=48&lang=2)). The beds, rescue vans and a helpline already exist. Sangram is the coordination layer between a bystander who sees someone in the cold and the people who can get them to a bed.

## How it works (target design)

1. **A report is a lead, not an address.** It stays "hot" for about 45 minutes, then shows "last seen X ago" with fading confidence. Nearby reports merge into hotspots (stations, mandis, flyovers), and vans search an area.
2. **The bystander gets instructions at once:** offer a blanket, the nearest suitable shelter and its phone number, and call 112 if the person is unresponsive or confused.
3. **Responders, nearest first:** the bystander, the shelter caretaker, volunteers registered for the area, DUSIB's rescue vans and control room (10 PM–4 AM), then the municipal body.
4. **A city is a config file** ([src/cities](src/cities)). Where a city has no shelter or van, the fallback ends in a "gap letter" citing the DAY-NULM shelter scheme, which residents send themselves.
5. **Personal data stays in India (planned):** photos, voice and exact locations go only to models in ap-south-1. Not yet verified: the backend runs in ap-southeast-2, and Bedrock calls from ap-south-1 are still to be tested.

## Status

| Piece | State |
|---|---|
| DUSIB occupancy ingest (parser, S3 snapshots, DynamoDB shelters) | Deployed in ap-southeast-2, runs 3 PM and 8 PM IST; first run stored 382 shelters |
| Report intake and hotspots (`POST /reports`, `GET /hotspots`) | Deployed; bystander instructions in English and Hindi |
| Responder chain (Step Functions, claim and outcome API, volunteer registry, gap letter) | Deployed; nothing is sent yet, every message goes to an outbox |
| Web app, voice | Not started |

### Responder chain

A report that starts a new hot episode opens a case and a Step Functions run ([statemachine/responder_chain.asl.json](statemachine/responder_chain.asl.json)). The case is offered tier by tier, each tier waiting for a claim before the next is asked:

1. Caretakers of the two nearest suitable shelters (contacts from DUSIB's occupancy report). For someone unresponsive or injured, the control room is told in this tier too and every wait is halved.
2. Registered volunteers whose area and hours cover the spot.
3. DUSIB rescue teams near the spot during van hours (10 PM–4 AM), and the control room.
4. If nobody claims it, the municipal body. Where Sangram has no shelter feed or rescue vans for a city (see [src/cities/lucknow.json](src/cities/lucknow.json)), the reporter gets a cited "gap letter" to send themselves.

After 20 minutes the reporter is asked whether the person is still there, unless someone has taken the case.

Each responder gets a one-time claim code (stored hashed). `POST /cases/{id}/claim` lets exactly one responder take a case, and `POST /cases/{id}/outcome` lets only that responder close it. `GET /outbox` (operators) shows every message the chain would have sent. Contacts from public lists are never messaged automatically.

Volunteers sign up through Cognito and manage their profile at `/volunteers/me`. Their phone number is taken only from Cognito's verified claim. A volunteer is never offered a case, and so never sees a location, until an operator records which partner organisation vouches for them (`POST /volunteers/{id}/approval`, operators only). Approval survives profile edits and can be revoked with `DELETE` on the same path. `GET /volunteers` (operators) lists everyone, unapproved first.

Data sources and caveats:

- **Rescue teams:** [src/cities/delhi_rescue_teams.json](src/cities/delhi_rescue_teams.json) is transcribed from DUSIB's scanned *Rescue-Teams-2026-27.pdf* (13 teams; clusters 1, 2 and 8 have none listed). The source CSV is [scripts/data/delhi_rescue_teams_2026-27.csv](scripts/data/delhi_rescue_teams_2026-27.csv) and should be checked against the scan.
- **Gap letter:** its citations are in [src/common/gap_letter.py](src/common/gap_letter.py). DAY-NULM ended on 30 Sep 2024, and the letter says so.

### Report intake

`POST /reports` takes `{"lat", "lon", "people", "flags", "landmark"}`, where flags come from `woman`, `children`, `elderly`, `injured`, `unresponsive` and `no_blanket`. It returns:

- the hotspot the report joined: reports within 150 m merge, a hotspot stays hot for 45 minutes and then fades, and one seen on two or more nights is marked recurring;
- fixed English and Hindi instructions, with "call 112" first when someone is unresponsive or injured, and the rescue-van step only during van hours;
- up to three nearest shelters of the right kind (women and family shelters for women and children) that had free beds last night, with the caretaker's phone number.

`GET /hotspots` is for operators only, because hotspots show where vulnerable people sleep. Raw reports are deleted by DynamoDB TTL after 7 days.

### API

Operator routes need a Cognito ID token (`Authorization: <id token>`) from a user in the `operators` group; anyone else gets 403. Volunteer routes need any signed-in user's ID token. The rest are public.

| Route | Who | Returns |
|---|---|---|
| `POST /reports` | public | hotspot, case id, instructions, nearest shelters |
| `GET /shelters` | public | every located shelter with last night's free beds, no contacts |
| `GET /cases/{id}/status` | public | status, tier being asked, outcome, whether the reporter was asked to recheck, and a timeline that says what kind of responder acted but never who, nor where |
| `POST /cases/{id}/view` | responder with a claim code | the case, its location and nearest shelters; changes nothing |
| `POST /cases/{id}/claim` | responder with a claim code | the case, with `you_claimed` |
| `POST /cases/{id}/outcome` | the responder who claimed it | the closed case |
| `PUT`, `GET`, `DELETE /volunteers/me` | signed-in user | own volunteer profile |
| `GET /hotspots`, `GET /cases`, `GET /outbox`, `GET /volunteers` | operators | hotspots, cases from the last 48 hours (newest first), outbox, volunteers |
| `POST`, `DELETE /volunteers/{id}/approval` | operators | approve or revoke a volunteer; the operator's email is recorded |

`python scripts/web_env.py` writes `web/.env.local` (API URL, Cognito ids and the browser map key) from the deployed stack. To make someone an operator, add their Cognito user to the group: `aws cognito-idp admin-add-user-to-group --user-pool-id <VolunteerUserPoolId> --username <email> --group-name operators`; they must sign in again to get a token with the group.

### Shelter locations

The DUSIB report only names shelters. `scripts/geocode_shelters.py` geocodes them with Amazon Location Service (`IntendedUse: Storage`) into [src/cities/delhi_shelters_geo.json](src/cities/delhi_shelters_geo.json): 333 at street level, 49 at area or locality level, and 59 flagged `needs_review`. Shelters that are not street-level, or are flagged, are shown to bystanders as "approximate location". Who a shelter is for (women, family, men, special) is read from its name, since DUSIB publishes no type field.

## Run the tests

```
uvx --with tzdata pytest
```

## Deploy

Needs the AWS SAM CLI and an AWS account.

```
sam build
sam deploy --guided
```

## Data

- Shelter occupancy and caretaker contacts: Delhi Urban Shelter Improvement Board, published daily. A copy of the 17 Dec 2026 page is kept in `tests/fixtures` for tests.
