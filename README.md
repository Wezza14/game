# 🎮 Game

Two self-contained browser games, no build step, no server, no dependencies to install — clone and open the HTML file.

| Game | Play | What it is |
|---|---|---|
| ✈️ **Skybound** | open [`flight-simulator.html`](flight-simulator.html) | 3D flight simulator over a procedural island — real aerodynamics, missions, day/night & weather |
| ⚓ **Isle of Fortune** | open [`index.html`](index.html) | Isometric island trading-port city builder with a rich economy |

---

# ✈️ Skybound — Flight Simulator

A full 3D flight simulator in your browser. Take off from a grass-valley airfield, thread mountain passes, chase rings, pop balloons, grease landings — over a hand-tuned procedural island 80 km across, from dawn to starlight, in anything from calm to storm.

**Play:** open [`flight-simulator.html`](flight-simulator.html) in any modern browser (Three.js is vendored in `lib/`, so it works fully offline). Chrome/Edge/Firefox on a laptop or desktop recommended; touch controls appear on tablets/phones.

## 🛩️ Aircraft

| | Aircraft | Character |
|---|---|---|
| 🛩️ | **SW-100 Sparrow** | Forgiving high-wing trainer — docile stall, flaps, great view. Learn on this one. |
| ✈️ | **FA-200 Falcon** | Snappy aerobat — huge roll rate, ±9 G airframe, smoke system (`N`). |
| 🚀 | **VX-9 Vulcan** | Light twin-jet — 500+ kts, retractable gear, afterburner glow, climbs like a rocket. |

Each aircraft has its own mass, wing, thrust model and control-response tuning — the Sparrow floats, the Falcon darts, the Vulcan needs *numbers* flown on approach.

## 🌍 The island

A 42 km-radius procedural island (fixed seed — everyone flies the same world): grass valleys, forests, beaches, a snow-capped mountain range, and open ocean with ships on the horizon. Scattered across it:

- **3 airports** — Meadowfield Intl (valley), Highridge Strip (mountain shelf), Bayview Field (coast) — with runways, markings, hangars, towers, windsocks and edge lights at night
- A **coastal city** whose windows glow after dark
- A **wind farm** turning on a ridge, a blinking **radio mast** on the highest peak
- **Day/night cycle** (press `T` to speed time ×60 / ×600), sun, moon and stars
- **Weather**: clear, scattered, overcast or storm — with wind, gusts, turbulence, rain and lightning; fly into the cloud deck and you'll white-out

## 🎯 Missions

| Mission | Goal |
|---|---|
| 🗺️ **Free Flight** | The whole island, no rules. Airport markers guide you if you want them. |
| 🟡 **Ring Rush** | 18 rings over the valley against the clock — under par for 2★, well under for 3★. |
| ⛰️ **Mountain Run** | A twisting 18-ring course through the peaks at Highridge. |
| 🛬 **Landing Challenge** | Short final, 3 km out. Scored on sink rate, centreline and touchdown zone. |
| 🎈 **Balloon Pop** | 12 drifting balloons, 4 minutes. |

Stars and best times/scores are saved per airport in your browser.

## 🕹️ Controls

Keyboard, mouse yoke (`Y`), gamepad and touch are all supported. Press `H` in game for the full list.

| | |
|---|---|
| Pitch / roll | `↑` `↓` `←` `→` (arrow **down** = pull = nose up) |
| Rudder | `A` / `D` |
| Throttle | `W` / `S` (hold `Shift` = full, `X` = idle) |
| Flaps / gear / brakes | `F`·`V` / `G` / `B` |
| Elevator trim | `[` / `]` |
| Camera (chase, cockpit, orbit, flyby, tower) | `C` — wheel zooms, drag orbits |
| Smoke • time speed • reset • pause | `N` • `T` • `R` • `Esc` |

**First takeoff:** full throttle (`Shift`), keep it straight with `A`/`D`, and at ~55 kts pull back (`↓`). Climb out shallow, and mind the **STALL** warning — nose down and power on if it fires.

**Handling modes:** *Casual* (default) adds auto-coordination, stall protection, turn assist and auto-trim — point it where you want to go. *Realistic* strips all that away and adds structural failure: overspeed past red-line or over-G the airframe and the wings leave first.

## 🔧 Under the hood

- **Real(ish) flight model** — lift/drag from angle of attack and sideslip with post-stall falloff, air-density altitude lapse, prop thrust decay vs jet lapse, weathervane/dihedral stability moments, adverse yaw, wing-drop at the stall, G-loading with grey-out/red-out, gusts and turbulence as forces *and* buffet
- **Terrain engine** — analytic height field sampled into a 3-level LOD tile grid with skirts, seam-free analytic normals, biome vertex colours + detail texture, and the *same* function driving physics collision, minimap and object placement
- **Procedural audio** — engine, jet whine, wind rush, stall horn, thunder and touchdown chirps synthesized live with WebAudio; no audio files
- **Canvas HUD** — pitch ladder, flight-path vector, airspeed/altitude tapes with stall/VNE bands, heading tape, G/trim/wind readouts, off-screen target arrows, island minimap
- Plain JavaScript across a handful of files in [`js/`](js/); Three.js r147 vendored in [`lib/`](lib/) — **no network needed, ever**

---

# ⚓ Isle of Fortune — City Builder

A polished, single-file **isometric island trading-port city builder** with a rich economy. Settle colonists, farm the land, run production chains (sugar → rum, cotton → cloth), and ship goods off your docks for gold — all while keeping your people fed and happy.

**Play it:** just open [`index.html`](index.html) in any modern browser.

## 🎯 Goal

Grow your home island from a humble **Outpost** into a thriving **Metropolis**, then explore and settle the whole archipelago. Hit all four victory targets:

| Target | Goal |
|---|---|
| 👥 Population | **450** colonists |
| 💰 Treasury | **22,000** gold |
| 😊 Happiness | **62%** |
| 🏝️ Islands settled | **4** |

…without going bankrupt (6 straight months in debt) or starving your people off the island.

## 🧭 Explore & expand the archipelago

You begin on one island in an uncharted sea. Spend gold on **expeditions** to lift the fog and chart neighbouring islands, then build a **🏯 Colony Hub** on a discovered island's coast to settle it and develop the land. Founding settlers sail over with each new colony, and every island has its own **unique riches**:

- **🌶️ Spice Isle** — Spice Gardens grow a rich export
- **⛏️ Iron Isle** — Iron Mines dig the mountains for ore
- **🦪 Pearl Atoll** — Pearl Beds harvest a prized luxury

These island goods sell for a fortune, so expansion is your engine for both gold *and* population. Use the **Archipelago** panel to send expeditions and click any island to fly there.

## 🏆 City ranks & unlocks

Your town advances through five ranks as it grows — each unlocks **new buildings**:

**🏕️ Outpost → 🛖 Village → 🏘️ Town → 🏙️ City → 🌆 Metropolis**

So there's always something new on the horizon: cloth & taverns at Village, coffee, chapels, shipyards at Town, schools, guild halls & tenements at City, and the **Grand Lighthouse** wonder at Metropolis.

## 📋 Citizen needs (the heart of the economy)

People don't just eat food. As your town ranks up, citizens **demand goods** (rum/cloth) and then **luxuries** (coffee) — and they consume them **before** anything can be exported. So a bigger city means scaling up your *whole* supply chain, not just spamming houses. There's real tension every turn: **ship rum for gold, or keep it to keep citizens happy and multiplying?** Watch the **Citizen Needs** panel — a red bar means build more of that chain.

## 🏗️ Key buildings

- **🎣 Fishing Wharves & 🌾 Farms** feed the population (food *flow* gates growth).
- **🌱 Plantations → 🏭 Workshops** refine raw crops: sugar→rum, cotton→cloth, beans→coffee.
- **⚓ Trade Docks** export the surplus for gold; **🛳️ Shipyards** boost trade capacity & prices.
- **⚒️ Guild Halls** raise the output of nearby industry — cluster your workshops!
- **🛒 Markets, 🍺 Taverns, ⛪ Chapels & 🏫 Schools** raise happiness for nearby homes.
- **🗼 Grand Lighthouse** — a metropolis wonder: island-wide happiness and a major trade bonus.
- Set the **tax rate** to balance income against happiness.

## 🎲 Random events

The seas are never quiet — **trade booms**, **pirate raids**, **bumper harvests**, **immigrant ships**, **droughts**, **storms** and **festivals** keep every game lively.

## 🎮 Controls

- **Drag** empty land to pan, **scroll / pinch** to zoom.
- **Click a building** in the bottom bar, then click a highlighted tile to place it (green = valid, red = invalid).
- Coastal buildings (Fishing Wharf, Dock) must touch water; Lumber Camps must sit beside forest.
- **Bulldoze** tool removes buildings for a 50% refund.
- Adjust **game speed** (pause / 1× / 2× / 3×) and **tax** in the left panel.
- Keyboard: `Space` pause, `1`/`2`/`3` speed, `Esc` deselect.

## 💡 Strategy tips

- Bootstrap a small export chain early (plantation → workshop → dock) before over-expanding — upkeep can sink you.
- Reserve grassland for manors and plantations; put cottages on beaches and forest clearings.
- Reinvest profits into food and housing to keep population climbing, and sprinkle in services to hold happiness above 60%.
