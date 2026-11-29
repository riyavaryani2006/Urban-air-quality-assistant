# Smog Helper: Urban Air Quality Assistant

A small web assistant that helps an urban family decide what to do about winter smog. You enter today's AQI and a few household details, and it returns a short plan for indoor air, going outside, and low-emission routines. Every step comes with the reason behind it.

## Chosen vertical

**Urban families coping with winter smog** (for example, households in Delhi-NCR, Jaipur or Jodhpur). The persona is a parent or caregiver who sees a bad AQI number and needs to know what to do, without reading a health report.

## Approach and logic

1. **Classify the AQI** into the six CPCB bands (Good to Severe).
2. **Adjust for context.** If the home has children, adults over 60, someone with a heart or lung condition, or someone pregnant, advice is one band stricter once AQI is above Good.
3. **Pick rules by situation.** Purifier or not, gas or chulha cooking, indoor wood or coal heating, and commute mode each switch specific advice on or off.
4. **Explain impact.** Each action has a plain-language "why". For car commuters, the app estimates weekly CO₂ saved by carpooling, taking the bus, or taking the metro.

The rules are plain, deterministic code in `logic.js`, so the output is predictable and testable. No AI is called at runtime, so there are no API keys and no cost. Nothing leaves the device unless you press the optional **Get live AQI** button, which sends only the city name to the free Open-Meteo APIs.

## How it works

| File | Role |
| --- | --- |
| `logic.js` | Pure functions: input parsing, AQI bands, plan building, emissions estimate |
| `aqi.js` | Optional live lookup: city to PM2.5 to CPCB AQI, with input validation, timeout and safe error messages |
| `app.js` | Reads the form, calls `buildPlan`, renders results safely |
| `styles.css` | Responsive, light and dark theme, visible focus styles |
| `index.html` | Semantic form and results area |
| `logic.test.js` | Unit tests using Node's built-in test runner |

## Run locally

```bash
npm start        # serves the folder; open the printed URL
npm test         # runs the unit tests (Node 18+, no dependencies)
```

All files sit in the repository root. Browsers block ES modules on `file://`, so use a local server rather than double-clicking `index.html`.

## Deploy

GitHub Pages: repository **Settings → Pages → Deploy from a branch → `main` / root**. Netlify or Vercel also work with no build step.

## Quality notes

- **Accessibility:** labelled fields, fieldsets and legends, a skip link, `role="alert"` errors, `aria-live` results, keyboard focus handling, AA-contrast colours, text labels for AQI bands (colour is never the only signal), `prefers-color-scheme` and `prefers-reduced-motion` support.
- **Security:** strict Content-Security-Policy (no inline scripts; network access limited to two Open-Meteo hosts), `no-referrer`, city input validated against an allow-list pattern and URL-encoded, API responses type-checked, results rendered with `textContent` only, inputs validated and range-checked, no storage, no tracking.
- **Efficiency:** no framework or build step, under 30 KB in total; the network is used only on request, with an 8 s timeout and one request per step.
- **Testing:** 16 unit tests cover parsing, band boundaries, context escalation, conditional advice, emissions maths, PM2.5 conversion, and the live lookup (mocked network: success, bad input, not found, HTTP error, malformed data, timeout). GitHub Actions runs them on every push.

## Assumptions and limitations

- AQI can be typed in (works offline) or fetched live. Live PM2.5 comes from Open-Meteo's modelled data and is converted to a CPCB-style AQI using PM2.5 breakpoints only; official AQI uses a 24-hour average and other pollutants, so the app asks you to compare with your local station.
- Bands follow India's CPCB National AQI. Other countries use different scales.
- Emission factors are rounded averages per passenger-km (car 0.17, two-wheeler 0.04, bus 0.09, metro 0.03 kg CO₂). Actual values vary with vehicle and load. CO₂ is a climate measure and only a rough proxy for local particle pollution.
- The "midday airing" tip assumes the typical winter pattern where mornings and evenings are worst.
- This is general guidance, not medical advice.
