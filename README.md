# ⚓ Isle of Fortune

A polished, single-file **isometric island trading-port city builder** with a rich economy. Settle colonists, farm the land, run production chains (sugar → rum, cotton → cloth), and ship goods off your docks for gold — all while keeping your people fed and happy.

**Play it:** just open [`index.html`](index.html) in any modern browser. No build step, no dependencies.

## 🎯 Goal

Grow your colony until you hit all three victory targets:

| Target | Goal |
|---|---|
| 👥 Population | **400** colonists |
| 💰 Treasury | **15,000** gold |
| 😊 Happiness | **60%** |

…without going bankrupt (6 straight months in debt) or starving your people off the island.

## 🧩 The economy

A genuine production-chain economy with jobs, taxes, supply & demand:

- **🏠 Housing** (Cottages, Manors) holds colonists — your workforce.
- **🎣 Fishing Wharves & 🌾 Farms** feed the population. Food *flow* gates growth, so keep producing more than you eat.
- **🌱 Plantations** grow raw sugar & cotton → **🏭 Distilleries & 🧶 Weavers** refine them into rum & cloth.
- **⚓ Trade Docks** export finished goods for gold. Prices drift with the market and drop when you flood it (supply & demand).
- **🛒 Markets & 🍺 Taverns** raise happiness for nearby homes.
- Every production building needs **workers** — output scales with how well your population staffs the jobs.
- Set the **tax rate** to balance income against happiness.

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

---

*Built as a single self-contained HTML file — canvas isometric rendering, animated water, drifting clouds, and trade ships that sail in when you export.*
