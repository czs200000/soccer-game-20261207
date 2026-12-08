// The screenshot scenes behind ?shot=start|play|goal|end. Each one plays the
// real rules forward from a fresh world for a fixed number of steps, steered
// by a simple autopilot that moves the controlled Fox toward the ball and
// passes or shoots when the moment is right, so every frame is what a short
// game really looks like — and the same seed always gives the same frame.
import { MATCH, PITCH } from './config.js';
import { PHASE } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const STEP = 1 / 60;
const START_SECONDS = 6;
const PLAY_SECONDS = 47;
const GOAL_SECONDS = 60;
const END_SECONDS = MATCH.durationSeconds + 2;

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function toward(ax, ay, bx, by) {
  const d = distance(ax, ay, bx, by) || 1;
  return { x: (bx - ax) / d, y: (by - ay) / d };
}

/**
 * The autopilot's plan for the controlled player: chase the ball when the
 * Foxes do not have it, dribble toward goal with it, pass when a teammate
 * is better placed, shoot when the goal is close.
 */
export function autopilotPlan(world, player) {
  const carrier = world.ballCarrier();
  const plan = { move: null, pass: false, shoot: false, switchPlayer: false };
  const goalX = player.teamId === 0 ? PITCH.x + PITCH.width : PITCH.x;
  const goalY = PITCH.y + PITCH.height / 2;
  if (player.hasBall) {
    const d = distance(player.x, player.y, goalX, goalY);
    if (d < 280) {
      plan.shoot = true;
      plan.move = toward(player.x, player.y, goalX, goalY);
      return plan;
    }
    // Pass when a teammate is clearly further up the pitch.
    const mates = world.teamPlayers(player.teamId).filter((m) => m !== player && m.role !== 'keeper');
    for (const mate of mates) {
      const forward = player.teamId === 0 ? mate.x - player.x : player.x - mate.x;
      if (forward > 130 && distance(player.x, player.y, mate.x, mate.y) < 320) {
        plan.pass = true;
        plan.move = toward(player.x, player.y, goalX, goalY);
        return plan;
      }
    }
    plan.move = toward(player.x, player.y, goalX, goalY);
    return plan;
  }
  if (carrier && carrier.teamId === player.teamId) {
    // Support the carrier: run ahead of them toward goal.
    const forward = player.teamId === 0 ? 1 : -1;
    plan.move = toward(player.x, player.y, carrier.x + forward * 150, carrier.y);
    return plan;
  }
  // Chase the loose ball, or press the carrier.
  const targetX = carrier ? carrier.x : world.ball.x;
  const targetY = carrier ? carrier.y : world.ball.y;
  const d = distance(player.x, player.y, targetX, targetY);
  if (d > 18) plan.move = toward(player.x, player.y, targetX, targetY);
  if (carrier && carrier.teamId !== player.teamId && d < 40) plan.pass = true; // tackle
  return plan;
}

/** Step the world forward with the autopilot driving the controlled Fox. */
function playForward(world, seconds, input) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const plan = autopilotPlan(world, world.controlledPlayer());
    const frameInput = {
      ...input,
      sprint: false,
      passPressed: plan.pass,
      shootPressed: plan.shoot,
      switchPressed: false,
      mouseClicked: false,
    };
    world.step(STEP, frameInput, (w, p) => autopilotPlan(w, p));
    if (world.phase === PHASE.FULL_TIME) break;
  }
}

/** The controlled player for a screenshot should be an outfielder, never the
 * keeper: the gold ring and stamina bar read as the player you play. */
function ensureOutfieldControl(world) {
  const controlled = world.controlledPlayer();
  if (controlled.role !== 'keeper') return;
  let best = null;
  let bestDistance = Infinity;
  for (const mate of world.teamPlayers(0)) {
    if (mate.role === 'keeper') continue;
    const d = distance(mate.x, mate.y, world.ball.x, world.ball.y);
    if (d < bestDistance) {
      bestDistance = d;
      best = mate;
    }
  }
  if (best) world.controlledIndex = world.players.indexOf(best);
}

/**
 * Set `world` to the named scene (start, play, goal or end; any other name
 * is start) and return the screen to draw over it.
 */
export function stageShot(name, world) {
  const input = {
    sprint: false,
    passPressed: false,
    shootPressed: false,
    switchPressed: false,
    mouseClicked: false,
  };
  world.phase = PHASE.TITLE;
  world.score = [0, 0];
  world.elapsed = 0;
  world.clock = MATCH.durationSeconds;
  world.reset();
  if (name === 'play') {
    world.phase = PHASE.PLAY;
    playForward(world, PLAY_SECONDS, input);
    // A play frame shows live play, not a goal celebration: if the autopilot
    // scored on the last step, let the celebration run out and play on a
    // little, so the teams have spread out again.
    let guard = 0;
    while (world.phase === PHASE.GOAL && guard < 600) {
      world.step(STEP, input);
      guard += 1;
    }
    if (world.phase === PHASE.PLAY) playForward(world, 3, input);
    ensureOutfieldControl(world);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'goal') {
    world.phase = PHASE.PLAY;
    playForward(world, GOAL_SECONDS, input);
    // If the autopilot has not scored yet, force the moment: take the ball
    // off whoever holds it and put it on the goal line moving in, so the
    // frame shows the celebration.
    if (world.phase !== PHASE.GOAL) {
      const carrier = world.ballCarrier();
      if (carrier) carrier.hasBall = false;
      world.ball.x = PITCH.x + PITCH.width - 12;
      world.ball.y = PITCH.y + PITCH.height / 2;
      world.ball.vx = 600;
      world.ball.vy = 0;
      world.ball.z = 0;
      world.ball.zSpeed = 0;
      world.step(STEP, input);
    }
    return { screen: world.phase === PHASE.GOAL ? SCREEN_PLAY : SCREEN_PLAY };
  }
  if (name === 'end') {
    world.phase = PHASE.PLAY;
    // Play until the full-time whistle actually blows: goal celebrations
    // and kickoffs eat wall-clock steps without advancing the match clock,
    // so a fixed step count can stop short of full time.
    for (let round = 0; round < 8 && world.phase !== PHASE.FULL_TIME; round += 1) {
      playForward(world, END_SECONDS, input);
    }
    return { screen: SCREEN_OVER };
  }
  // start: a few seconds of idle title so the crowd has settled.
  for (let i = 0; i < START_SECONDS / STEP; i += 1) {
    world.step(STEP, input);
  }
  return { screen: SCREEN_TITLE };
}
