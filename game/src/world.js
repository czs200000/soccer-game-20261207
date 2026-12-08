// The match itself: players, ball, goals, clock, stamina, AI and the crowd's
// mood. Everything here is pure state and stepping; rendering lives in
// render.js and the screens live in main.js.
import { BALL, FORMATIONS, MATCH, PITCH, PLAYER, TEAMS } from './config.js';
import { makeRandom, range } from './random.js';
import { playCheer, playGroan, playKick, playPost, playShot, playWhistle } from './audio.js';

export const PHASE = {
  TITLE: 'title',
  PLAY: 'play',
  GOAL: 'goal',
  FULL_TIME: 'fulltime',
};

export const GOAL_EVENT = 1;
export const FULL_TIME_EVENT = 2;

/** Distance between two points. */
function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** A unit vector from (ax, ay) toward (bx, by). */
function toward(ax, ay, bx, by) {
  const d = distance(ax, ay, bx, by) || 1;
  return { x: (bx - ax) / d, y: (by - ay) / d };
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

/** The goal a team attacks: team 0 attacks right, team 1 attacks left. */
export function attackGoalX(teamId) {
  return teamId === 0 ? PITCH.x + PITCH.width : PITCH.x;
}

function ownGoalX(teamId) {
  return teamId === 0 ? PITCH.x : PITCH.x + PITCH.width;
}

function goalMouthY() {
  return { top: PITCH.y + (PITCH.height - PITCH.goalWidth) / 2, bottom: PITCH.y + (PITCH.height + PITCH.goalWidth) / 2 };
}

class Player {
  constructor(teamId, index, formation) {
    this.teamId = teamId;
    this.index = index;
    this.role = formation.role;
    this.homeX = formation.x;
    this.homeY = formation.y;
    this.x = 0;
    this.y = 0;
    this.vx = 0;
    this.vy = 0;
    this.facing = teamId === 0 ? 1 : -1;
    this.stamina = PLAYER.staminaMax;
    this.canSprint = true;
    this.tackleCooldown = 0;
    // A brief shield after trapping the ball: the first touch cannot be
    // tackled away instantly, so the receiver gets a moment to play it.
    this.trapShield = 0;
    this.hasBall = false;
    this.kickFlash = 0;
    // How long the keeper has held the ball: they distribute after a beat.
    this.holdTime = 0;
    // The keeper's positioning error: they guard the line with a small,
    // shifting offset, so a well-placed shot at the far corner can beat them.
    this.guardError = 0;
    this.guardTimer = 0;
    this.number = index + 1;
  }
}

export class World {
  constructor(seed = 1) {
    this.seed = seed;
    this.random = makeRandom(seed);
    this.phase = PHASE.TITLE;
    this.score = [0, 0];
    this.clock = MATCH.durationSeconds;
    this.elapsed = 0;
    this.goalTimer = 0;
    this.kickoffTimer = 0;
    this.lastScorer = -1;
    this.lastGoalText = '';
    this.shots = [0, 0];
    this.possession = [0, 0];
    this.crowdExcitement = 0.25;
    this.particles = [];
    this.ball = { x: 0, y: 0, vx: 0, vy: 0, z: 0, zSpeed: 0, freeTimer: 0 };
    this.players = [];
    this.controlledIndex = 3;
    this.kickoffTeam = 0;
    this.message = '';
    this.messageTimer = 0;
    this.reset();
  }

  /** Put every player on their formation spot for a kickoff. */
  reset() {
    this.players = [];
    for (let teamId = 0; teamId < 2; teamId += 1) {
      for (let index = 0; index < MATCH.playersPerTeam; index += 1) {
        const formation = FORMATIONS[index];
        const player = new Player(teamId, index, formation);
        this.placeAtHome(player);
        this.players.push(player);
      }
    }
    this.ball.x = PITCH.x + PITCH.width / 2;
    this.ball.y = PITCH.y + PITCH.height / 2;
    this.ball.vx = 0;
    this.ball.vy = 0;
    this.ball.z = 0;
    this.ball.zSpeed = 0;
    this.ball.freeTimer = 0;
    this.controlledIndex = 3;
    this.players[3].hasBall = true;
    this.kickoffTimer = MATCH.kickoffPauseSeconds;
  }

  placeAtHome(player) {
    const fromOwnGoal = player.teamId === 0 ? player.homeX : 1 - player.homeX;
    player.x = PITCH.x + fromOwnGoal * PITCH.width;
    player.y = PITCH.y + player.homeY * PITCH.height;
    player.vx = 0;
    player.vy = 0;
    player.facing = player.teamId === 0 ? 1 : -1;
  }

  controlledPlayer() {
    return this.players[this.controlledIndex];
  }

  teamPlayers(teamId) {
    return this.players.filter((p) => p.teamId === teamId);
  }

  ballCarrier() {
    return this.players.find((p) => p.hasBall) ?? null;
  }

  /** Start a fresh match from the title screen. */
  startMatch() {
    this.score = [0, 0];
    this.clock = MATCH.durationSeconds;
    this.elapsed = 0;
    this.shots = [0, 0];
    this.possession = [0, 0];
    this.lastScorer = -1;
    this.lastGoalText = '';
    this.particles = [];
    this.kickoffTeam = this.random() < 0.5 ? 0 : 1;
    this.reset();
    this.phase = PHASE.PLAY;
    playWhistle(1);
    this.showMessage(`${TEAMS[this.kickoffTeam].name} kick off`, 2);
  }

  showMessage(text, seconds) {
    this.message = text;
    this.messageTimer = seconds;
  }

  /** Step the match forward by dt seconds. Returns an event bitmask. */
  step(dt, input, autopilot = null) {
    if (this.phase === PHASE.TITLE || this.phase === PHASE.FULL_TIME) {
      this.updateParticles(dt);
      this.crowdExcitement = Math.max(0.15, this.crowdExcitement - dt * 0.05);
      return 0;
    }
    if (this.phase === PHASE.GOAL) {
      this.goalTimer -= dt;
      this.updateParticles(dt);
      this.crowdExcitement = Math.max(0.7, this.crowdExcitement - dt * 0.12);
      if (this.goalTimer <= 0) {
        this.reset();
        this.phase = PHASE.PLAY;
        this.kickoffTimer = MATCH.kickoffPauseSeconds;
      }
      return 0;
    }

    this.elapsed += dt;
    this.clock = Math.max(0, MATCH.durationSeconds - this.elapsed);
    if (this.messageTimer > 0) this.messageTimer -= dt;
    if (this.kickoffTimer > 0) this.kickoffTimer -= dt;

    const carrier = this.ballCarrier();
    if (carrier) this.possession[carrier.teamId] += dt;

    this.stepControlledPlayer(dt, input, autopilot);
    this.stepAi(dt, autopilot);
    this.stepBall(dt);
    this.separatePlayers();
    this.stepCrowd(dt);
    this.updateParticles(dt);
    for (const player of this.players) {
      if (player.kickFlash > 0) player.kickFlash -= dt;
      if (player.tackleCooldown > 0) player.tackleCooldown -= dt;
      if (player.trapShield > 0) player.trapShield -= dt;
    }

    if (this.clock <= 0) {
      this.phase = PHASE.FULL_TIME;
      playWhistle(3);
      return FULL_TIME_EVENT;
    }
    return 0;
  }

  /** Move the human-controlled player, and act on their pass/shoot/switch. */
  stepControlledPlayer(dt, input, autopilot) {
    const player = this.controlledPlayer();
    if (this.kickoffTimer > 0) return;
    let move = null;
    let wantPass = false;
    let wantShoot = false;
    let wantSwitch = false;
    if (autopilot) {
      const plan = autopilot(this, player);
      move = plan.move;
      wantPass = plan.pass;
      wantShoot = plan.shoot;
      wantSwitch = plan.switchPlayer;
    } else if (input) {
      // The live input object carries the held keys as booleans; build the
      // movement direction from them here (the autopilot path above supplies
      // its own direction instead).
      const dx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      const dy = (input.down ? 1 : 0) - (input.up ? 1 : 0);
      if (dx !== 0 || dy !== 0) {
        const length = Math.hypot(dx, dy);
        move = { x: dx / length, y: dy / length };
      }
      wantPass = input.passPressed;
      wantShoot = input.shootPressed;
      wantSwitch = input.switchPressed;
      if (input.mouseClicked) this.handleMouseClick(input);
    }
    if (move) {
      const sprinting = input ? input.sprint : false;
      this.movePlayer(player, move, dt, sprinting);
      player.facing = move.x !== 0 ? Math.sign(move.x) : player.facing;
    } else {
      this.movePlayer(player, { x: 0, y: 0 }, dt, false);
    }
    if (player.hasBall) {
      this.dribbleBall(player);
      if (wantPass) this.passBall(player, move);
      else if (wantShoot) this.shootBall(player);
    } else if (wantSwitch) {
      this.switchToNearestToBall();
    } else if (wantPass || wantShoot) {
      // No ball: a press is a tackle attempt instead.
      this.tryTackle(player);
    }
  }

  /** A mouse click on the pitch aims a pass or a shot; a click on a teammate switches to them. */
  handleMouseClick(input) {
    const player = this.controlledPlayer();
    // Clicking a teammate of the same team takes control of them.
    for (const mate of this.teamPlayers(0)) {
      if (mate !== player && distance(input.mouseClickX, input.mouseClickY, mate.x, mate.y) < PLAYER.radius + 12) {
        this.controlledIndex = this.players.indexOf(mate);
        return;
      }
    }
    if (!player.hasBall) return;
    const goalX = attackGoalX(0);
    const mouth = goalMouthY();
    const clickedGoal = Math.abs(input.mouseClickX - goalX) < 90
      && input.mouseClickY > mouth.top - 40 && input.mouseClickY < mouth.bottom + 40;
    if (clickedGoal) this.shootBall(player, input.mouseClickX, input.mouseClickY);
    else this.passBall(player, null, input.mouseClickX, input.mouseClickY);
  }

  /** Pick the teammate closest to the ball to control next. */
  switchToNearestToBall() {
    let best = null;
    let bestDistance = Infinity;
    for (const mate of this.teamPlayers(0)) {
      if (mate.role === 'keeper') continue;
      const d = distance(mate.x, mate.y, this.ball.x, this.ball.y);
      if (d < bestDistance) {
        bestDistance = d;
        best = mate;
      }
    }
    if (best) this.controlledIndex = this.players.indexOf(best);
  }

  /** Move a player with acceleration, friction, stamina and pitch bounds. */
  movePlayer(player, direction, dt, sprinting, speedScale = 1) {
    const wantsSprint = sprinting && player.canSprint && player.stamina > 0;
    const speed = (wantsSprint ? PLAYER.sprintSpeed : PLAYER.walkSpeed) * speedScale;
    player.vx += direction.x * PLAYER.accel * dt;
    player.vy += direction.y * PLAYER.accel * dt;
    const velocity = Math.hypot(player.vx, player.vy);
    const maxSpeed = Math.max(speed, velocity * 0.2);
    if (velocity > maxSpeed) {
      player.vx = (player.vx / velocity) * maxSpeed;
      player.vy = (player.vy / velocity) * maxSpeed;
    }
    player.vx *= Math.pow(PLAYER.friction, dt * 60);
    player.vy *= Math.pow(PLAYER.friction, dt * 60);
    player.x = clamp(player.x + player.vx * dt, PITCH.x + PLAYER.radius, PITCH.x + PITCH.width - PLAYER.radius);
    player.y = clamp(player.y + player.vy * dt, PITCH.y + PLAYER.radius, PITCH.y + PITCH.height - PLAYER.radius);
    if (wantsSprint && (direction.x !== 0 || direction.y !== 0)) {
      player.stamina = Math.max(0, player.stamina - PLAYER.sprintDrainPerSecond * dt);
      if (player.stamina <= 0) player.canSprint = false;
    } else {
      player.stamina = Math.min(PLAYER.staminaMax, player.stamina + PLAYER.staminaRegenPerSecond * dt);
      if (player.stamina >= PLAYER.recoverAt) player.canSprint = true;
    }
  }

  /** The ball sticks to its carrier's feet, slightly ahead of them. */
  dribbleBall(player) {
    const ahead = 16;
    this.ball.x = player.x + player.facing * ahead * 0.6;
    this.ball.y = player.y + 6;
    this.ball.vx = player.vx;
    this.ball.vy = player.vy;
    this.ball.z = 0;
    this.ball.zSpeed = 0;
  }

  /** A keeper's clearance: a high punt that arcs over the pressers and can
   * only be trapped once it lands, so it cannot be picked off at the source. */
  puntBall(player, targetX, targetY) {
    const dir = toward(player.x, player.y, targetX, targetY);
    this.releaseBall(player, dir.x * 700, dir.y * 700, 330);
    playKick(0.9);
  }

  /** Pass to the best teammate in the movement direction, or toward a clicked point. */
  passBall(player, move, targetX, targetY) {
    let target = null;
    if (targetX !== undefined) {
      target = { x: targetX, y: targetY };
    } else {
      const mates = this.teamPlayers(player.teamId).filter((m) => m !== player && m.role !== 'keeper');
      let bestScore = -Infinity;
      for (const mate of mates) {
        const dir = toward(player.x, player.y, mate.x, mate.y);
        const align = move ? dir.x * move.x + dir.y * move.y : 0;
        const forward = player.teamId === 0 ? dir.x : -dir.x;
        const d = distance(player.x, player.y, mate.x, mate.y);
        const score = align * 1.2 + forward * 0.8 - d / 900;
        if (score > bestScore) {
          bestScore = score;
          target = mate;
        }
      }
      if (!target) return;
      // Lead the receiver: aim where they will be, not where they stand.
      target = { x: target.x + target.vx * 0.35, y: target.y + target.vy * 0.35 };
    }
    const dir = toward(player.x, player.y, target.x, target.y);
    const d = distance(player.x, player.y, target.x, target.y);
    const speed = clamp(PLAYER.passPower * (0.55 + d / 700), 380, PLAYER.passPower);
    this.releaseBall(player, dir.x * speed, dir.y * speed, 0);
    playKick(0.8);
  }

  /** Shoot at the goal the team attacks; a clicked point picks a corner. */
  shootBall(player, targetX, targetY) {
    const goalX = attackGoalX(player.teamId);
    const mouth = goalMouthY();
    const aimY = targetY !== undefined
      ? clamp(targetY, mouth.top + 8, mouth.bottom - 8)
      : mouth.top + 18 + this.random() * (mouth.bottom - mouth.top - 36);
    const aimX = targetX !== undefined ? targetX : goalX;
    const dir = toward(player.x, player.y, aimX, aimY);
    const d = distance(player.x, player.y, aimX, aimY);
    const power = clamp(PLAYER.shotPower * (0.7 + d / 1100), 620, PLAYER.shotPower);
    this.shots[player.teamId] += 1;
    // A shot rises: give it height so it arcs over a defender's foot.
    this.releaseBall(player, dir.x * power, dir.y * power, 260 + this.random() * 120);
    player.kickFlash = 0.25;
    playShot();
  }

  releaseBall(player, vx, vy, zSpeed) {
    player.hasBall = false;
    this.ball.vx = vx;
    this.ball.vy = vy;
    this.ball.zSpeed = zSpeed;
    this.ball.z = 0;
    // The ball is free for a beat after release, so the passer or shooter
    // cannot trap their own pass or shot back in the same frame.
    this.ball.freeTimer = 0.15;
  }

  /** A defender close to the carrier can win the ball with a timed tackle. */
  tryTackle(player) {
    if (player.tackleCooldown > 0) return;
    const carrier = this.ballCarrier();
    if (!carrier || carrier.teamId === player.teamId) return;
    // A keeper holding the ball cannot be challenged: they distribute on
    // their own, so camping on them for a point-blank steal is not a tactic.
    if (carrier.role === 'keeper') return;
    if (carrier.trapShield > 0) return;
    if (distance(player.x, player.y, carrier.x, carrier.y) > PLAYER.tackleRadius + 8) return;
    player.tackleCooldown = PLAYER.tackleCooldownSeconds;
    carrier.hasBall = false;
    this.ball.vx = (this.random() - 0.5) * 260;
    this.ball.vy = (this.random() - 0.5) * 260;
    this.ball.zSpeed = 60;
    playKick(0.5);
  }

  /** AI: teammates support, opponents press, keepers guard their line. */
  stepAi(dt, autopilot) {
    // During the kickoff pause everyone holds formation: no pressing, no
    // tackling the kickoff player before the whistle.
    if (this.kickoffTimer > 0) return;
    const carrier = this.ballCarrier();
    for (const player of this.players) {
      if (player === this.controlledPlayer() && !autopilot) continue;
      if (player.role === 'keeper') {
        this.stepKeeper(player, dt, carrier);
        continue;
      }
      const isAttacking = carrier !== null && carrier.teamId === player.teamId;
      let target;
      if (carrier === player) {
        // The AI carrier dribbles toward goal and shoots when in range.
        const goalX = attackGoalX(player.teamId);
        const goalY = PITCH.y + PITCH.height / 2;
        const d = distance(player.x, player.y, goalX, goalY);
        let nearestDefender = Infinity;
        for (const opponent of this.teamPlayers(1 - player.teamId)) {
          nearestDefender = Math.min(nearestDefender, distance(player.x, player.y, opponent.x, opponent.y));
        }
        // Under real pressure — a defender right on top of them — play the
        // pass at once; otherwise the carrier dribbles and only looks for
        // the pass sometimes, so attacks have time to develop instead of
        // the ball ping-ponging from foot to foot.
        const shootChance = d < 260 ? 2.2 : d < 380 ? 0.9 : 0;
        if (shootChance > 0 && this.random() < dt * shootChance) this.shootBall(player);
        // In shooting range the carrier holds for the shot instead of passing
        // at the first sign of pressure; outside it, pressure forces the pass.
        else if ((nearestDefender < 45 && shootChance === 0) || this.random() < dt * 0.5) this.passBall(player, toward(player.x, player.y, goalX, goalY));
        target = { x: goalX, y: goalY };
      } else if (isAttacking) {
        target = this.supportSpot(player, carrier);
      } else if (carrier) {
        // Only the nearest outfielder presses the carrier; the rest mark
        // their man, so the whole team never piles onto one spot.
        const presser = this.nearestPresser(player.teamId, carrier);
        if (presser === player) {
          target = { x: carrier.x, y: carrier.y };
        } else {
          const nearest = this.nearestOpponent(player, carrier.teamId);
          target = nearest ? this.markingSpot(player, nearest) : this.homeSpot(player);
        }
      } else {
        target = this.looseBallSpot(player);
      }
      const dir = toward(player.x, player.y, target.x, target.y);
      const dist = distance(player.x, player.y, target.x, target.y);
      if (dist > 14) {
        const sprint = dist > 220 && player.stamina > 30;
        this.movePlayer(player, dir, dt, sprint);
        player.facing = dir.x !== 0 ? Math.sign(dir.x) : player.facing;
      } else {
        this.movePlayer(player, { x: 0, y: 0 }, dt, false);
      }
      if (player.hasBall) this.dribbleBall(player);
      // AI defenders tackle when they get close to the carrier.
      if (carrier && carrier.teamId !== player.teamId) this.tryTackle(player);
    }
    // Whoever is nearest the ball when it is loose takes it, once the ball
    // has had a beat to leave the foot that released it. A ball below the
    // bar can be caught by a keeper; tryTrapBall sorts out who can reach it.
    if (!this.ballCarrier() && this.ball.z < 46 && this.ball.freeTimer <= 0) this.tryTrapBall();
  }

  /** The keeper shuffles along the goal line tracking the ball, and dives at shots. */
  stepKeeper(player, dt, carrier) {
    if (player.hasBall) {
      // Hold the ball a beat, then distribute upfield to the teammate
      // furthest up the pitch — a keeper who never releases the ball stalls
      // the match, so the hold is capped.
      player.holdTime += dt;
      if (player.holdTime > 0.9) {
        // Distribute to the teammate with the most space around them, so the
        // receiver is not tackled the instant they take their first touch.
        const mates = this.teamPlayers(player.teamId).filter((m) => m.role !== 'keeper');
        let best = mates[0];
        let bestSpace = -Infinity;
        for (const mate of mates) {
          let nearestOpponent = Infinity;
          for (const opponent of this.teamPlayers(1 - player.teamId)) {
            nearestOpponent = Math.min(nearestOpponent, distance(mate.x, mate.y, opponent.x, opponent.y));
          }
          const forward = player.teamId === 0 ? mate.x : -mate.x;
          const space = nearestOpponent + forward * 0.4;
          if (space > bestSpace) {
            bestSpace = space;
            best = mate;
          }
        }
        if (best) this.puntBall(player, best.x, best.y);
        player.holdTime = 0;
      }
      this.movePlayer(player, { x: 0, y: 0 }, dt, false);
      return;
    }
    const goalX = ownGoalX(player.teamId);
    const mouth = goalMouthY();
    const ballComing = this.ball.zSpeed > 0 || Math.abs(this.ball.vx) > 420;
    // A shot flying at this keeper's goal: react to the ball's true line, no
    // guard error — the dive is honest, and only a fast, well-placed shot
    // beats it. Otherwise the keeper guards with a drifting error, so they
    // never sit exactly on the ball's line.
    const towardOwnGoal = player.teamId === 0 ? this.ball.vx < 0 : this.ball.vx > 0;
    const shotIncoming = ballComing && towardOwnGoal && Math.abs(this.ball.vx) > 500;
    player.guardTimer -= dt;
    if (player.guardTimer <= 0) {
      player.guardTimer = 0.8 + this.random() * 0.8;
      player.guardError = (this.random() - 0.5) * 36;
    }
    const targetY = clamp(this.ball.y + (shotIncoming ? 0 : player.guardError), mouth.top + 12, mouth.bottom - 12);
    const targetX = goalX + (player.teamId === 0 ? 12 : -12);
    const dir = toward(player.x, player.y, targetX, targetY);
    const dist = distance(player.x, player.y, targetX, targetY);
    // A shot in flight is a dive: the keeper goes full speed at the ball's
    // line, and only a well-placed corner beats them.
    if (dist > 6) this.movePlayer(player, dir, dt, ballComing && dist > 60, 1);
    else this.movePlayer(player, { x: 0, y: 0 }, dt, false);
    if (carrier && carrier.teamId !== player.teamId) this.tryTackle(player);
  }

  /** The outfielder of a team nearest the carrier: the only one who presses it. */
  nearestPresser(teamId, carrier) {
    let best = null;
    let bestDistance = Infinity;
    for (const mate of this.teamPlayers(teamId)) {
      if (mate.role === 'keeper') continue;
      const d = distance(mate.x, mate.y, carrier.x, carrier.y);
      if (d < bestDistance) {
        bestDistance = d;
        best = mate;
      }
    }
    return best;
  }

  /** A supporting run: ahead of the carrier, toward the goal, off the ball. */
  supportSpot(player, carrier) {
    const goalX = attackGoalX(player.teamId);
    const forward = player.teamId === 0 ? 1 : -1;
    const home = this.homeSpot(player);
    return {
      x: clamp(carrier.x + forward * 130 + (home.x - carrier.x) * 0.25, PITCH.x + 40, PITCH.x + PITCH.width - 40),
      y: clamp(home.y + (carrier.y - home.y) * 0.3, PITCH.y + 40, PITCH.y + PITCH.height - 40),
    };
  }

  homeSpot(player) {
    const fromOwnGoal = player.teamId === 0 ? player.homeX : 1 - player.homeX;
    return { x: PITCH.x + fromOwnGoal * PITCH.width, y: PITCH.y + player.homeY * PITCH.height };
  }

  nearestOpponent(player, teamId) {
    let best = null;
    let bestDistance = Infinity;
    for (const opponent of this.teamPlayers(teamId)) {
      if (opponent.role === 'keeper') continue;
      const d = distance(player.x, player.y, opponent.x, opponent.y);
      if (d < bestDistance) {
        bestDistance = d;
        best = opponent;
      }
    }
    return best;
  }

  markingSpot(player, opponent) {
    if (!opponent) return this.homeSpot(player);
    const goalX = ownGoalX(player.teamId);
    const goalY = PITCH.y + PITCH.height / 2;
    const dir = toward(opponent.x, opponent.y, goalX, goalY);
    return { x: opponent.x + dir.x * 34, y: opponent.y + dir.y * 34 };
  }

  looseBallSpot(player) {
    const d = distance(player.x, player.y, this.ball.x, this.ball.y);
    if (d < 200) return { x: this.ball.x, y: this.ball.y };
    // Too far to chase directly: hold the home spot and wait for the ball
    // to come to this half instead of abandoning the shape.
    return this.homeSpot(player);
  }

  /** The nearest player to a loose, low ball traps it. */
  tryTrapBall() {
    let best = null;
    let bestDistance = Infinity;
    for (const player of this.players) {
      // A keeper can catch a rising ball up to the bar; an outfielder can
      // only trap a ball that has come back down near the ground.
      const maxHeight = player.role === 'keeper' ? 46 : BALL.trapHeight;
      if (this.ball.z > maxHeight) continue;
      const d = distance(player.x, player.y, this.ball.x, this.ball.y);
      if (d < PLAYER.controlRadius && d < bestDistance) {
        bestDistance = d;
        best = player;
      }
    }
    if (best) {
      // A keeper smothering a fast ball is a save: the crowd groans.
      const ballSpeed = Math.hypot(this.ball.vx, this.ball.vy);
      const wasShot = ballSpeed > 500;
      best.hasBall = true;
      best.trapShield = 0.6;
      if (best.role === 'keeper') best.holdTime = 0;
      if (best.teamId === 0) this.controlledIndex = this.players.indexOf(best);
      this.ball.vx = 0;
      this.ball.vy = 0;
      this.ball.z = 0;
      this.ball.zSpeed = 0;
      if (best.role === 'keeper' && wasShot) this.onSavedShot();
    }
  }

  /** Ball movement: friction, height arc, walls, posts and goals. */
  stepBall(dt) {
    if (this.ball.freeTimer > 0) this.ball.freeTimer -= dt;
    if (this.ballCarrier()) return;
    this.ball.x += this.ball.vx * dt;
    this.ball.y += this.ball.vy * dt;
    this.ball.vx *= Math.pow(BALL.friction, dt * 60);
    this.ball.vy *= Math.pow(BALL.friction, dt * 60);
    if (this.ball.z > 0 || this.ball.zSpeed > 0) {
      this.ball.z += this.ball.zSpeed * dt;
      this.ball.zSpeed -= BALL.gravity * dt;
      if (this.ball.z <= 0) {
        this.ball.z = 0;
        this.ball.zSpeed = 0;
      }
    }
    const mouth = goalMouthY();
    const leftX = PITCH.x;
    const rightX = PITCH.x + PITCH.width;
    const inMouth = this.ball.y > mouth.top && this.ball.y < mouth.bottom;

    // Goals: the ball crosses the line inside the mouth, below the bar.
    // The left goal is the Foxes' own, so a ball crossing it is a Herons goal,
    // and the right goal is the Herons' own, so crossing it is a Foxes goal.
    if (this.ball.x - BALL.radius <= leftX && inMouth && this.ball.z < 46) {
      if (this.ball.vx < 0) this.onGoal(1);
      return;
    }
    if (this.ball.x + BALL.radius >= rightX && inMouth && this.ball.z < 46) {
      if (this.ball.vx > 0) this.onGoal(0);
      return;
    }
    // Posts: the ball clips a post and bounces back with a ping.
    const postHit = this.hitPost(leftX, mouth.top) || this.hitPost(leftX, mouth.bottom)
      || this.hitPost(rightX, mouth.top) || this.hitPost(rightX, mouth.bottom);
    if (postHit) {
      this.ball.vx = -this.ball.vx * 0.55;
      this.ball.vy = this.ball.vy * 0.55 + (this.random() - 0.5) * 120;
      playPost();
    }
    // Touchlines and the goal line outside the mouth: bounce or roll along.
    if (this.ball.x < leftX + BALL.radius) {
      this.ball.x = leftX + BALL.radius;
      if (!inMouth) this.ball.vx = Math.abs(this.ball.vx) * 0.5;
    }
    if (this.ball.x > rightX - BALL.radius) {
      this.ball.x = rightX - BALL.radius;
      if (!inMouth) this.ball.vx = -Math.abs(this.ball.vx) * 0.5;
    }
    if (this.ball.y < PITCH.y + BALL.radius) {
      this.ball.y = PITCH.y + BALL.radius;
      this.ball.vy = Math.abs(this.ball.vy) * 0.5;
    }
    if (this.ball.y > PITCH.y + PITCH.height - BALL.radius) {
      this.ball.y = PITCH.y + PITCH.height - BALL.radius;
      this.ball.vy = -Math.abs(this.ball.vy) * 0.5;
    }
  }

  hitPost(x, y) {
    return distance(this.ball.x, this.ball.y, x, y) < BALL.radius + 5 && this.ball.z < 46;
  }

  /** A goal: score, crowd, confetti, banner, then a fresh kickoff. */
  onGoal(scoringTeam) {
    this.score[scoringTeam] += 1;
    this.lastScorer = scoringTeam;
    const scorer = TEAMS[scoringTeam];
    this.lastGoalText = `GOAL! ${scorer.name} ${this.score[0]} - ${this.score[1]}`;
    this.phase = PHASE.GOAL;
    this.goalTimer = MATCH.goalCelebrationSeconds;
    this.crowdExcitement = 1;
    this.spawnConfetti(scoringTeam);
    playCheer();
    playWhistle(1);
  }

  spawnConfetti(teamId) {
    const team = TEAMS[teamId];
    const goalX = attackGoalX(teamId);
    const goalY = PITCH.y + PITCH.height / 2;
    for (let i = 0; i < 160; i += 1) {
      this.particles.push({
        x: goalX + (this.random() - 0.5) * 120,
        y: goalY + (this.random() - 0.5) * 200,
        vx: (this.random() - 0.5) * 320,
        vy: -80 - this.random() * 260,
        life: 1.4 + this.random() * 1.2,
        maxLife: 2.6,
        size: 3 + this.random() * 5,
        color: this.random() < 0.5 ? team.kit : team.kitTrim,
        shape: this.random() < 0.5 ? 'rect' : 'circle',
      });
    }
  }

  updateParticles(dt) {
    for (const particle of this.particles) {
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vy += 420 * dt;
      particle.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
  }

  /** Keep players from standing on top of each other: push any overlapping
   * pair apart along the line between them, so a press never stacks two
   * players on the exact same spot. */
  separatePlayers() {
    const minDistance = PLAYER.radius * 2 - 2;
    for (let i = 0; i < this.players.length; i += 1) {
      for (let j = i + 1; j < this.players.length; j += 1) {
        const a = this.players[i];
        const b = this.players[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        if (d >= minDistance || d === 0) {
          if (d === 0) {
            a.x -= 4;
            b.x += 4;
          }
          continue;
        }
        const push = (minDistance - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x = clamp(a.x - nx * push, PITCH.x + PLAYER.radius, PITCH.x + PITCH.width - PLAYER.radius);
        a.y = clamp(a.y - ny * push, PITCH.y + PLAYER.radius, PITCH.y + PITCH.height - PLAYER.radius);
        b.x = clamp(b.x + nx * push, PITCH.x + PLAYER.radius, PITCH.x + PITCH.width - PLAYER.radius);
        b.y = clamp(b.y + ny * push, PITCH.y + PLAYER.radius, PITCH.y + PITCH.height - PLAYER.radius);
      }
    }
  }

  /** The crowd simmers or roars with the match: shots and near misses excite it. */
  stepCrowd(dt) {
    const carrier = this.ballCarrier();
    const nearGoal = carrier !== null
      && distance(this.ball.x, this.ball.y, attackGoalX(carrier.teamId), PITCH.y + PITCH.height / 2) < 320;
    const target = nearGoal ? 0.75 : 0.3;
    this.crowdExcitement += (target - this.crowdExcitement) * dt * 0.8;
  }

  /** A shot that the keeper smothers or that flies wide earns a groan. */
  onSavedShot() {
    playGroan();
    this.crowdExcitement = Math.max(0.2, this.crowdExcitement - 0.15);
  }
}
