# Sangram

Getting people who sleep outside on cold nights to a shelter bed. Built for WeMakeDevs × AWS Winter Hacks (Dec 17–20, 2026). Demo city: Delhi.

## Why

On the night of 16 Dec 2026, Delhi's 382 night shelters reported 6,165 people against a listed capacity of 20,940 beds ([DUSIB occupancy report](https://www.delhishelterboard.in/occupancy-report/)). Last winter an NGO counted 474 deaths of homeless people in 56 days ([NHRC notice](https://www.pib.gov.in/PressReleseDetailm.aspx?PRID=2097653&reg=48&lang=2)). The beds, rescue vans and a helpline already exist. Sangram is the coordination layer between a bystander who sees someone in the cold and the people who can get them to a bed.

## How it works (target design)

1. **A report is a lead, not an address.** It stays "hot" for about 45 minutes, then shows "last seen X ago" with fading confidence. Nearby reports merge into hotspots (stations, mandis, flyovers), and vans search an area.
2. **The bystander gets instructions at once:** offer a blanket, the nearest suitable shelter and its phone number, and call 112 if the person is unresponsive or confused.
3. **Responders, nearest first:** the bystander, the shelter caretaker, volunteers registered for the area, DUSIB's rescue vans and control room (10 PM–4 AM), then the municipal body.
4. **A city is a config file** ([src/cities](src/cities)). Where a city has no shelter or van, the fallback ends in a "gap letter" citing the DAY-NULM shelter scheme, which residents send themselves.
5. **Personal data stays in India:** photos, voice and exact locations go only to models in ap-south-1.

## Status

| Piece | State |
|---|---|
| DUSIB occupancy ingest (parser, S3 snapshots, DynamoDB shelters) | Built, tested against the 17 Dec 2026 report |
| Report intake, hotspots, responder chain, web app, voice | Not started |

Shelter locations are names only in the DUSIB report; geocoding is still to do.

## Run the tests

```
uvx pytest
```

## Deploy

Needs the AWS SAM CLI and an AWS account.

```
sam build
sam deploy --guided
```

## Data

- Shelter occupancy and caretaker contacts: Delhi Urban Shelter Improvement Board, published daily. A copy of the 17 Dec 2026 page is kept in `tests/fixtures` for tests.
