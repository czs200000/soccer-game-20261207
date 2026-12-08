// Ember Cup configuration: the pitch, the two teams, the clock and the physics
// every other module reads from here, so tuning the game means editing this file.
export const VIEW = { width: 1280, height: 720 };

// The pitch, in world coordinates. The canvas shows the whole pitch with a margin
// for the crowd ring, the scoreboard strip on top and the touchline boards.
export const PITCH = {
  x: 90,
  y: 96,
  width: 1100,
  height: 528,
  goalDepth: 34,
  goalWidth: 150,
  centreCircleRadius: 78,
  boxWidth: 150,
  boxHeight: 220,
  arcRadius: 84,
  spotOffset: 104,
};

export const MATCH = {
  // A full match lasts two minutes of play; the clock counts down and the
  // full-time whistle ends it, so every match can end.
  durationSeconds: 120,
  goalCelebrationSeconds: 3.2,
  kickoffPauseSeconds: 1.1,
  playersPerTeam: 5,
};

export const BALL = {
  radius: 9,
  friction: 0.985,
  maxSpeed: 980,
  // A shot leaves the ground: z is its height, zSpeed its rise, gravity pulls it back.
  gravity: 1500,
  // A rolling ball is easy to trap; a rising ball can only be trapped once it lands.
  trapHeight: 14,
};

export const PLAYER = {
  radius: 15,
  walkSpeed: 235,
  sprintSpeed: 330,
  accel: 2100,
  friction: 0.86,
  kickPower: 520,
  shotPower: 880,
  passPower: 640,
  // Stamina drains while sprinting and refills while walking; an empty tank
  // means no sprint until it recovers past a quarter.
  staminaMax: 100,
  sprintDrainPerSecond: 34,
  staminaRegenPerSecond: 20,
  recoverAt: 25,
  // How close the ball must be to be controlled, and how far a tackle reaches.
  controlRadius: 26,
  tackleRadius: 30,
  tackleCooldownSeconds: 0.9,
};

export const TEAMS = [
  {
    id: 0,
    name: 'Ember Foxes',
    short: 'FOX',
    home: true, // attacks the right-hand goal
    kit: '#e8590c',
    kitTrim: '#ffd43b',
    socks: '#7f1d1d',
    skin: '#f2c89b',
    hair: '#5b3a1e',
  },
  {
    id: 1,
    name: 'Azure Herons',
    short: 'HER',
    home: false, // attacks the left-hand goal
    kit: '#1971c2',
    kitTrim: '#a5d8ff',
    socks: '#0b3d66',
    skin: '#8d5a3b',
    hair: '#1c1c1c',
  },
];

export const FORMATIONS = [
  // Five-a-side: one keeper, two backs, two forwards. Spots are fractions of
  // the pitch, measured from the team's own goal, so the same shape works
  // for both teams (mirrored by the keeper's side).
  { role: 'keeper', x: 0.045, y: 0.5 },
  { role: 'back', x: 0.3, y: 0.28 },
  { role: 'back', x: 0.3, y: 0.72 },
  { role: 'forward', x: 0.62, y: 0.32 },
  { role: 'forward', x: 0.62, y: 0.68 },
];

export const CROWD = {
  rows: 2,
  // Dots of crowd sit in a ring around the pitch; a goal makes them jump.
  count: 340,
};
