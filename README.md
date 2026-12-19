# GreenRoute Daily

A responsive, mobile-first web app built for the **ATLAS Hackathon (Problem SS2: Greener Commute Planner)**. It captures a user's daily commute, tracks real-world fuel/charging efficiency, calculates true monthly & annual cost and CO₂ emissions, and recommends cheaper and greener alternatives — **100% in the browser with no backend and no build step**.

## Features

1. **Route Capture (3 ways)**
   - **Live tracking**: Uses `navigator.geolocation.watchPosition` to record path, distance, and duration with a **Mark stop** button (plus a clearly labeled desktop **Simulate GPS trip** helper).
   - **Manual builder**: Map automatically centers on your live GPS position (or last saved location), with a **My location** button on the map toolbar. Dedicated **Start**, **Destination**, and **Stop** search dialogs combine **Photon (Komoot OpenStreetMap fuzzy autocomplete)**, **Nominatim**, an **instant offline catalog of 80+ Indian cities & capitals**, **India+Nearby / Worldwide toggle**, raw `lat, lng` coordinate / Google Maps URL pasting, and a **Drop custom pin** fallback. Drag-and-drop (plus keyboard/arrow buttons) to reorder stops. Routes are drawn via the public OSRM API (`router.project-osrm.org`), falling back automatically to `straight-line × 1.3` if offline.
   - **Demo mode**: One-click **Try demo** loads 3 realistic sample commutes:
     - School bus (diesel): 14 km, 9 stops, 32 students
     - Daily office commute by petrol bike: 11 km (with 6 refill logs demonstrating a **−21% real vs claimed mileage alert**)
     - EV scooter commute: 8 km (with 5 home charging logs)
2. **Vehicle / Mode Profile (all 14 modes)**
   - Walk, Bicycle, E-Bike, EV Scooter, Petrol Bike, Petrol Car, Diesel Car, CNG Car, EV Car, School Bus, City Bus, Metro Rail, Auto-Rickshaw, and Shared Cab / Carpool.
   - Dynamic inputs for mileage (`km/L`, `km/kg`, `km/kWh`), single-trip fare, monthly pass, or school bus monthly fee / fuel split & student count.
3. **Refill / Charging Log**
   - Full-tank-to-full-tank mileage calculation (accurately includes partial top-ups between full fills).
   - Average days between refills, actual monthly spend, real cost/km, and claimed vs real variance alerts (`warning` at −15%, `severe` at −25%).
   - Spend-over-time Chart.js chart, CSV export, and automatic **"Estimated"** labeling when no logs exist.
4. **Fuel & Energy Prices**
   - Editable petrol (`₹/L`), diesel (`₹/L`), CNG (`₹/kg`), and electricity (`₹/kWh`) with 10 Indian city presets + custom, `"Update to your local price"` note, and `"Last updated"` timestamp.
5. **Emissions Engine**
   - Fully editable assumptions table: petrol (`2.31 kg/L`), diesel (`2.68 kg/L`), CNG (`2.70 kg/kg`), India grid electricity (`0.70 kg/kWh`), bus/metro/auto/shared cab (`g CO₂/passenger-km`), walk/cycle (`0`).
6. **Alternative Route & Mode Suggestions**
   - Compares other practical modes on the same route AND OSRM alternative road routes (`alternatives=true`).
   - Three live sliders: **"I care about Time / Cost / Planet"** re-rank all options instantaneously.
   - Badges: **Cheapest**, **Greenest**, **Best balance**, plus an honest banner if your current commute already ranks #1.
7. **The Report (Shareable Output)**
   - Animated hero **"Total potential savings"** count-up, route map with numbered stops & optional alternative route overlay, day/month/year summary, real vs claimed mileage insight, top 3 recommendations, plain-words equivalent impact (trees/year, litres avoided, phone charges), **School Bus "Per Student" vs separate cars** view, and **Download Report as PDF** (`html2pdf.js` + A4 `@media print` fallback).
8. **Dashboard**
   - All saved commutes with monthly cost, CO₂, green/amber/red Eco Score ring (0–100), **Sustainable Trip Streak** counter with 14-day dot calendar, and 6-month trend chart (Chart.js).

## Quick Start (Zero Build Step)

### Option A: Open directly
Double-click `index.html` in Chrome, Edge, Firefox, or Safari. Classic scripts are used so it works directly on `file://` as well as `http://`.

### Option B: Local HTTP server (recommended for live GPS testing)
Live Geolocation works best on `http://localhost` or `https://`.

```bash
# Python 3
python -m http.server 8080

# Or Node.js
npx serve .
```
Then open `http://localhost:8080`.

## Deploy to Netlify (Free, 30 seconds)
1. Go to [app.netlify.com/drop](https://app.netlify.com/drop).
2. Drag and drop the `greenroute-daily` folder onto the page.
3. Done — HTTPS is enabled automatically, so live GPS works cleanly on mobile phones!

## Deploy to GitHub Pages
1. Push the contents of `greenroute-daily` to a GitHub repository.
2. Open **Settings → Pages**.
3. Under **Build and deployment**, select **Deploy from a branch** → `main` → `/ (root)` → **Save**.
4. Your site will be live at `https://<username>.github.io/<repo-name>/`.

## Project Structure

```text
greenroute-daily/
├── index.html          # App shell, nav, CDN scripts, assumptions footer
├── css/styles.css      # Green/teal design system, dark mode, print PDF stylesheet
├── js/
│   ├── config.js       # SINGLE centralized config & assumptions object (GR.CONFIG)
│   ├── icons.js        # Offline-ready inline SVG icon helper
│   ├── utils.js        # Formatting, Haversine, detour ×1.3, modals, toasts, count-up
│   ├── storage.js      # localStorage persistence, streak tracker, import/export
│   ├── demo-data.js    # 3 pre-built sample commutes + refill/charging logs
│   ├── emissions.js    # Cost, CO₂, Eco Score, school bus & full-tank refill math
│   ├── routing.js      # Leaflet map, Nominatim search, OSRM routing + offline fallback
│   ├── alternatives.js # Mode & OSRM alt generator, weighted scoring, honest ranking
│   ├── charts.js       # Chart.js wrappers with offline SVG bar fallback
│   ├── app.js          # Hash SPA router, dark mode toggle, offline banner
│   └── views/
│       ├── dashboard.js
│       ├── capture.js
│       ├── refills.js
│       ├── report.js
│       └── settings.js
└── README.md
```

## Customizing Assumptions
All default fuel prices, city presets, emission factors, eco-score thresholds, school bus comparison defaults, and straight-line fallback multipliers live inside `window.GR.CONFIG` at the top of `js/config.js`. Users can also edit prices and emission factors live inside the **Prices & Factors** tab.
