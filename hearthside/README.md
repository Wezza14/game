# 🏡 Hearthside

A compact **isometric life sim** — the Sims shape at about a tenth of the surface area, with the deep systems left in rather than watered down.

**Play it:** open [`index.html`](index.html) in any modern browser. No build step, no dependencies, no assets — every sprite in the game is drawn procedurally on canvas.

---

## The idea

Strip twenty years of expansion packs away from a life sim and four things remain:

1. **Needs decay**, creating constant, legible pressure.
2. **Objects advertise solutions** — every object shouts what it offers, and each person scores those shouts against their own deficits, personality and distance, then picks a winner. That one system produces autonomy, personality and comedy, and it is about 150 lines of code.
3. **You build the machine** that satisfies them, so your creativity is the input.
4. **Emergent story** from personalities colliding.

Everything else — 3D, open worlds, pets, seasons, two thousand objects — is content scaling, not design. Hearthside keeps all four pillars and cuts the scaling.

## 🧍 Create your household

Up to four people. Each gets a build, skin, hair, outfit, **three traits** and an **aspiration**.

Traits aren't flavour text — they reweight the autonomy AI directly. A **Lazy** sim scores the sofa nearly twice as highly and the treadmill at a quarter. A **Neat** sim finds an untidy room genuinely unpleasant and will clear the plates unprompted. A **Loner**'s social need drains at 40% of normal, so they're perfectly happy while your **Outgoing** sim quietly falls apart alone in the kitchen. Pick three that disagree with each other and the household gets much more interesting.

## 🏘️ A walkable neighbourhood

Willow Lane is one continuous map, not a set of loading screens. Your people can walk anywhere on it:

| | |
|---|---|
| **12 Willow Lane** | your house — the only lot you can build on |
| **14 & 16 Willow Lane** | neighbours, with their own needs, traits, jobs and opinions of you |
| **Willow Park** | fountain, benches, swings, a barbecue |
| **The Copper Kettle** | café — and the culinary workplace |
| **Iron Works Gym** | treadmills, weights, punch bags, showers |
| **Sterling Tower / Civic Hospital** | the business and medical workplaces |

Neighbours are real sims running the same AI you are. They go to work, get promoted, fall out, and turn up at your door.

## 🧠 What the sims do on their own

Left alone, everyone runs the advertisement loop continuously. They cook when it's worth cooking and grab a snack when it isn't, take themselves to the park when the house is dull, wake up for the loo, wander to the gym when they're filthy, and go to bed at a sensible hour — sleep advertises far more loudly at night, and much less when a shift starts in two hours.

You can override any of it. Click a person to select them, then click anything to give them an order; your orders jump the queue. **Shift-click** to queue instead of interrupt.

Push them too far and it shows: run someone to zero energy and they collapse where they stand.

## ✦ Wants

Needs tell a sim what they *must* do. **Wants** tell you what this particular person would *like* to do — three live, specific goals drawn from their traits, mood, skills and relationships: *"Spend time with Dev"*, *"Reach Cooking level 4"*, *"Work off some steam"*, *"Get something new for the house"*.

They're never busywork: a want is only offered if the sim can actually reach something that satisfies it, and an active want nudges their own autonomy toward it, so you watch them chase it. Completing one pays **Satisfaction**, which buys permanent reward traits — Iron Stomach, Steel Bladder, Frugal, Green Fingers, Gregarious, Workaholic, Quick Learner, Beloved — from the Goals tab.

## 💷 Making a living

Beyond the four careers, several objects pay their own way, each a small production loop:

- **Vegetable Patch**, **Bee Hive** and **Chicken Coop** — tend them, then harvest for money *and* food
- **Pottery Wheel**, **Easel** and **Workbench** — make things and sell them
- **Upright Piano** — play it for the household, or compose for real money
- **Computer** — write code for a fee

And things worth saving up for: a **Hot Tub**, **Pool Table**, **Aquarium**, **Chandelier**, **Marble Statue**, **Professional Range**, **Espresso Bar** and a **Four-Poster Bed**.

## 😄 Moods

Needs, surroundings, traits and recent events all produce **moodlets**, which stack into a dominant emotion. The emotion then feeds back into everything else — a **Focused** sim learns faster, a **Confident** one performs better at work, an **Angry** one is much likelier to pick a fight and much likelier to win it. Decorate a room well and everyone in it cheers up.

## 💼 Work, skills, goals

Four careers of eight levels each, with real shifts on real days at real buildings. Turn up on time, rested and in a good mood with the right skills and you'll climb; turn up exhausted and miserable and you'll be demoted. Seven skills feed performance, unlock better interactions and let you sell paintings, code and furniture for money.

Each sim also has a three-step **aspiration** — the run's spine — which pays out a permanent reward trait on completion.

## 🔨 Build & Buy

Drag to draw walls and floors, drop doors and windows onto existing walls, and furnish from a catalogue of 70 objects. Walls facing the camera are cut down so you can see in; press <kbd>W</kbd> to raise them.

Two rules the game enforces so you can't sabotage yourself: nothing may sit in a doorway, and no placement may cut part of your lot off from the front door.

## 📖 The Diary

The thing that makes a small sim game feel big. Every beat worth reading is written down as it happens:

> **Tue 4:37am** — Mira had a long talk with Dev.
> **Tue 5:00pm** — Dev came home with §90.
> **Wed 12:00am** — A parcel arrived — a free potted fern.
> **Wed 8:45am** — Dev clocked in at Sterling Tower.

## 🎮 Controls

- **Drag** to pan · **scroll / pinch** to zoom · **click a person** to select
- **Click anything** → a menu of things your selected person can do · **shift-click** to queue
- Pick a piece in Buy mode, then **⟳ Rotate** (or <kbd>R</kbd>) turns it before you place it
- <kbd>Space</kbd> pause · <kbd>1</kbd><kbd>2</kbd><kbd>3</kbd> speed · <kbd>Tab</kbd> next person
- <kbd>B</kbd> build · <kbd>N</kbd> buy · <kbd>L</kbd> live · <kbd>W</kbd> wall height · <kbd>R</kbd> rotate · <kbd>X</kbd> demolish · <kbd>Esc</kbd> cancel · <kbd>H</kbd> help

Progress auto-saves to your browser every minute, and <kbd>💾</kbd> saves on demand.

---

## How it's built

One file, vanilla JS, one canvas.

- **World** — a single 70×46 tile grid. Lots are rectangular regions of it, which is what makes a walkable neighbourhood, visitable neighbours and community lots fall out of one codebase.
- **Walls on tile edges** — each wall lives on the north or west edge of the tile that indexes it. Those are the two *back* edges in this projection, so the cut-away rule is one line: a wall renders short if the tile behind it is indoors, full height otherwise.
- **Rooms** — a flood fill that treats every wall type as a barrier decides what is indoors, segments rooms, and scores each room's decor.
- **Movement** — A* over the grid with a binary heap; doors pass, windows don't, diagonals need both orthogonal routes clear.
- **Autonomy** — score every advertisement in range, sort, and walk down the list until something is actually reachable.
- **Geometry** — three primitives (`flat`, `pr`, `panel`) build every wall, object and person in the game, so a new object costs a few lines rather than an art pipeline.
