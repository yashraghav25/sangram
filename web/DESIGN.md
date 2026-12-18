# Sangram web design: Sodium light

Read this before building any screen. It is the contract every screen follows.

## The idea

Delhi winter nights are fog lit by amber sodium-vapour streetlamps, and that is where people sleep out: under flyovers, outside stations and temples. Sangram looks like that night. The screen is dark so it does not blind someone standing in the dark and it saves battery. Amber means warmth and the one thing to do next. Ember red appears only when someone may be in danger.

The one memorable thing is the operator map: each report glows like a streetlamp, then fogs over as it goes cold (hot, fading, quiet). Everything else stays quiet and disciplined.

## Tokens

All colours, type and spacing come from `src/styles/tokens.css`. Never hardcode a hex value in a component.

| Token | Value | Use |
|---|---|---|
| `--fog` | `#1E2A33` | Page background (blue-grey night, not black) |
| `--haze` | `#273641` | Raised surfaces: panels, list rows on hover |
| `--mist` | `#33434F` | Borders, secondary buttons, inactive chips |
| `--sodium` | `#F2A541` | The single primary action per view, hot hotspots, key numbers |
| `--on-sodium` | `#231705` | Text on sodium |
| `--ember` | `#E2553A` | Danger only: not responding, injured, call 112 |
| `--ember-text` | `#F4A08E` | Ember-coloured text on fog (contrast-safe) |
| `--frost` | `#DCE6EC` | Primary text |
| `--lichen` | `#8FA3B0` | Secondary text, metadata |
| `--slate` | `#5F7381` | Muted text on fog for quiet or stale things |
| `--moss` | `#7FB89A` | Success only: case closed, approved |

Contrast: frost, lichen, ember-text and moss on fog all pass WCAG AA for body text; slate is for large or non-essential text only.

## Type

One family for both scripts: Anek Latin and Anek Devanagari (Ek Type), self-hosted through `@fontsource-variable`. No third-party font requests: a bystander's phone should not call out to Google.

- Headlines use the width axis: `font-stretch: 115%` to `125%`, weight 500.
- Body: `font-stretch: 100%`, weight 400, 17px on phones, `line-height: 1.5`. Devanagari gets `line-height: 1.65` (`:lang(hi)` in base.css).
- Key numbers (free beds, minutes since seen) are set large and wide in sodium, with a small lichen label beside them, never above them.
- Sentence case everywhere. No all-caps labels, no eyebrow labels above headings, no middle-dot meta strings, no arrows appended to buttons, no monospace.

## Language

- One language at a time. Every screen shows the `LangToggle` (हिं / EN) in its top bar; the choice is remembered and defaults to the phone's language.
- All copy lives with its screen as `{ hi, en }` pairs and is shown through `Bi` or `useLang().t(pair)`. Never render both languages side by side.
- Hindi is written as natural Hindi, not word-for-word translation.
- Text that comes from data (shelter names, landmarks) is shown as written, marked `lang="en"` when it is Latin script.

## Layout and touch

- **One screen, no scrolling** for the moments that matter: the report form, the result after sending, and the responder's case before and after claiming must each fit a 390x844 phone without scrolling. Put the one action in a fixed bottom bar; put secondary detail behind a "More" disclosure rather than below the fold. The console fits 1280x800.
- Phones first. Actions sit in the bottom third where a thumb reaches; the top holds what the person needs to read.
- Touch targets at least 56px tall (the language toggle and console header buttons may be 40px). Assume cold hands, gloves, one hand, a cracked screen.
- Left-aligned text. Centre alignment only inside buttons.
- Corners: 14px on chips and buttons, 18px on the primary action, 0 on single-sided rules.
- No cards-in-cards, no drop shadows, no gradients except the map glow.

## Motion

- Respect `prefers-reduced-motion` (base.css removes animation).
- Allowed: the map glow fading over time; a short press confirmation on the primary action; a panel opening when a person taps it.
- Not allowed: entrance animations on page load, hover transitions on every row, spinners where a sentence will do ("Finding the nearest shelter").

## Copy rules

- Plain verbs, active voice, sentence case, no exclamation marks, no "please", no "successfully".
- Say what happens: "Send their location", not "Submit". The same action keeps its name through the flow.
- Errors say what happened and what to do: "Location is off. Turn it on, or type a landmark."
- Never describe or picture the person in need beyond what the reporter chose to share. No illustrations of people.
- Photos are optional and framed as "a photo of the spot" to help a responder find it. Every face is blurred by Rekognition before anyone can see the photo, only the responder who takes the case sees it, and it is deleted after 24 hours. Say so next to the camera button.
- Respect: "person sleeping out", never "beggar" or "vagrant".

## Accessibility floor

Visible focus ring (`--sodium` outline, 2px offset). Every icon-only control has an `aria-label`. Forms have labels. The whole bystander flow works with a screen reader and with location permission denied.

## Shared pieces (src/ui, src/map, src/api)

Use these instead of writing new ones. If a screen needs something they cannot do, report it rather than editing them.

- `LangToggle` (हिं / EN) and `useLang()` from `src/ui/lang.tsx`; `Bi` shows a `{ hi, en }` pair in the chosen language. `Button` (variants `primary`, `secondary`, `danger`), `Chip` (toggle), `Screen` (page shell), `Note` (inline status or error).
- `SodiumMap`: MapLibre on Amazon Location's dark Monochrome style, with `glows` for hotspot dots.
- `api`: typed functions for every backend route; the shapes in `src/api/types.ts` are the contract.
