'use strict';
/* ============================================================
   config.js — world layout, airports, aircraft definitions,
   mission metadata. Global `CFG`.
   ============================================================ */
const CFG = {};

/* ---------------- world ---------------- */
CFG.WORLD = {
  islandRadius : 42000,   // land fades to ocean beyond this
  seaFloor     : -55,
  cloudBase    : 1500,
  cloudTop     : 2600,
  viewFar      : 26000
};

/* ---------------- airports ----------------
   hdg: compass degrees of the runway direction (0 = north = -Z, 90 = east = +X)
   elev is resolved from the terrain at startup. */
CFG.AIRPORTS = [
  { id:'MEA', name:'Meadowfield Intl', x:0,      z:0,     hdg:70,  len:1500, wid:42 },
  { id:'HRG', name:'Highridge Strip',  x:13000,  z:-8000, hdg:150, len:1250, wid:34 },
  { id:'BAY', name:'Bayview Field',    x:-10500, z:6800,  hdg:10,  len:1350, wid:38 }
];

/* ---------------- aircraft ----------------
   All SI units. Rates are peak angular accelerations (rad/s^2)
   at reference dynamic pressure; damp/stiff are stability terms. */
CFG.AIRCRAFT = [
  {
    id:'sparrow', name:'SW-100 Sparrow', tag:'TRAINER', icon:'🛩️',
    desc:'Forgiving high-wing trainer. Docile stall, great view.',
    stats:{ speed:.35, agility:.4, power:.3 },
    mass:1150, wingArea:16.2, CLa:5.2, CL0:0.32, alphaStall:U.rad(15.5),
    CD0:0.030, kInduced:0.048,
    maxThrust:3900, thrustVref:95, jet:false,
    flapMaxCL:0.55, flapCD:0.055, hasFlaps:true,
    retractGear:false, gearCD:0,
    qRef:1850,                       // ~55 m/s at sea level
    rate:{ roll:4.4, pitch:2.5, yaw:1.2 },
    damp:{ roll:4.2, pitch:3.4, yaw:2.2 },
    stiff:{ pitch:4.5, yaw:3.6 }, dihedral:1.3,
    gLimit:{ pos:4.4, neg:-1.8 }, vne:92,
    stallSpeedRef:27,               // for HUD bands (m/s clean)
    trimSpeed:52,
    liveryA:0xe8e4da, liveryB:0xc7402e, // fuselage / accent
    propDiam:1.9, wingSpan:11
  },
  {
    id:'falcon', name:'FA-200 Falcon', tag:'AEROBATIC', icon:'✈️',
    desc:'Snappy aerobat. Huge roll rate, ±9 G airframe, smoke on tap.',
    stats:{ speed:.55, agility:.95, power:.6 },
    mass:950, wingArea:13.0, CLa:5.8, CL0:0.15, alphaStall:U.rad(17),
    CD0:0.026, kInduced:0.052,
    maxThrust:5200, thrustVref:115, jet:false,
    flapMaxCL:0, flapCD:0, hasFlaps:false,
    retractGear:false, gearCD:0,
    qRef:2600,
    rate:{ roll:10.5, pitch:4.6, yaw:2.0 },
    damp:{ roll:5.5, pitch:3.6, yaw:2.4 },
    stiff:{ pitch:3.6, yaw:3.2 }, dihedral:0.4,
    gLimit:{ pos:9, neg:-6 }, vne:125,
    stallSpeedRef:30,
    trimSpeed:65,
    liveryA:0x2b6fd4, liveryB:0xffd24d,
    propDiam:1.9, wingSpan:8
  },
  {
    id:'vulcan', name:'VX-9 Vulcan', tag:'LIGHT JET', icon:'🚀',
    desc:'Sleek twin-jet. 500+ kts, retractable gear, climbs like a rocket.',
    stats:{ speed:.98, agility:.7, power:.95 },
    mass:5200, wingArea:24, CLa:4.8, CL0:0.10, alphaStall:U.rad(16),
    CD0:0.020, kInduced:0.050,
    maxThrust:34000, thrustVref:0, jet:true,
    flapMaxCL:0.45, flapCD:0.05, hasFlaps:true,
    retractGear:true, gearCD:0.022,
    qRef:6000,
    rate:{ roll:7.0, pitch:3.2, yaw:0.9 },
    damp:{ roll:4.6, pitch:3.2, yaw:2.0 },
    stiff:{ pitch:4.0, yaw:3.0 }, dihedral:0.5,
    gLimit:{ pos:8, neg:-3.5 }, vne:290,
    stallSpeedRef:50,
    trimSpeed:120,
    liveryA:0x3c4552, liveryB:0xd94141,
    propDiam:0, wingSpan:10
  }
];

/* ---------------- missions ---------------- */
CFG.MISSIONS = [
  { id:'free',    icon:'🗺️', name:'Free Flight',
    desc:'Explore the whole island — no rules, no clock.' },
  { id:'rings',   icon:'🟡', name:'Ring Rush',
    desc:'Race through 18 rings over the valley. Beat the clock!', timed:true },
  { id:'canyon',  icon:'⛰️', name:'Mountain Run',
    desc:'A twisting ring course up into the high peaks.', timed:true },
  { id:'landing', icon:'🛬', name:'Landing Challenge',
    desc:'Short final. Grease it on the numbers for 3 stars.' },
  { id:'balloon', icon:'🎈', name:'Balloon Pop',
    desc:'Pop 12 drifting balloons before the 4-minute clock runs out.', timed:true }
];

/* physics tick */
CFG.PHYS_DT = 1 / 120;
