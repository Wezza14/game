# ⚓ Isle of Fortune

A polished, single-file **isometric island trading-port city builder** with a rich economy. Settle colonists, farm the land, run production chains (sugar → rum, cotton → cloth), and ship goods off your docks for gold — all while keeping your people fed and happy.

**Play it:** just open [`index.html`](index.html) in any modern browser. No build step, no dependencies.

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

## 🧩 The economy

A genuine production-chain economy with jobs, taxes, and supply & demand:

- **🏠 Housing** (Cottage → Manor → Tenement) holds colonists — your workforce.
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

---

*Built as a single self-contained HTML file — canvas isometric rendering, animated water, drifting clouds, and trade ships that sail in when you export.*

---

## 🏡 Also in this repo: [Hearthside](hearthside/)

A second single-file game — a **compact isometric life sim**. Build a home on a walkable neighbourhood, fill it with things, and watch the people you designed try to have a life in it. Needs, traits, moods, relationships, careers, skills and a diary that writes itself.

**Play it:** open [`hearthside/index.html`](hearthside/index.html) · [read more](hearthside/README.md)
