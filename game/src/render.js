// Everything drawn: the pitch and its markings, the crowd ring, the two
// teams, the ball with its shadow, the particles, the scoreboard and the
// screens. All art is drawn in code — no images ship with the game.
import { BALL, CROWD, MATCH, PITCH, PLAYER, TEAMS, VIEW } from './config.js';
import { PHASE } from './world.js';
import { makeRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_OVER = 'over';

// Fixed crowd seats, seeded once so the crowd never reshuffles between frames.
const crowdRandom = makeRandom(20261207);
const CROWD_SEATS = [];
for (let i = 0; i < CROWD.count; i += 1) {
  const side = i % 4;
  const t = crowdRandom();
  const along = PITCH.x - 52 + t * (PITCH.width + 104);
  const across = PITCH.y - 52 + t * (PITCH.height + 104);
  const row = Math.floor(i / 4) % CROWD.rows;
  const offset = 14 + row * 16;
  let x;
  let y;
  if (side === 0) { x = along; y = PITCH.y - offset; }
  else if (side === 1) { x = along; y = PITCH.y + PITCH.height + offset; }
  else if (side === 2) { x = PITCH.x - offset; y = across; }
  else { x = PITCH.x + PITCH.width + offset; y = across; }
  CROWD_SEATS.push({
    x,
    y,
    hue: crowdRandom(),
    base: 3 + crowdRandom() * 2.5,
  });
}

const CROWD_PALETTE = ['#f8f9fa', '#ffd43b', '#ff8787', '#a5d8ff', '#b2f2bb', '#e599f7', '#ffa94d', '#99e9f2'];

function crowdColor(seat) {
  return CROWD_PALETTE[Math.floor(seat.hue * CROWD_PALETTE.length) % CROWD_PALETTE.length];
}

function roundRect(ctx, x, y, width, height, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + width, y, x + width, y + height, radius);
  ctx.arcTo(x + width, y + height, x, y + height, radius);
  ctx.arcTo(x, y + height, x, y, radius);
  ctx.arcTo(x, y, x + width, y, radius);
  ctx.closePath();
}

function clockText(seconds) {
  const total = Math.max(0, Math.ceil(seconds));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${minutes}:${String(rest).padStart(2, '0')}`;
}

/** The whole frame: stands, pitch, players, ball, particles, then the HUD. */
export function render(ctx, world, screen, time) {
  drawStands(ctx, world, time);
  drawPitch(ctx);
  drawGoals(ctx);
  drawPlayers(ctx, world, time);
  drawBall(ctx, world);
  drawParticles(ctx, world);
  drawScoreboard(ctx, world);
  if (screen === SCREEN_TITLE) drawTitle(ctx, world, time);
  else if (screen === SCREEN_OVER) drawFullTime(ctx, world, time);
  else if (world.phase === PHASE.GOAL) drawGoalBanner(ctx, world, time);
  else if (world.messageTimer > 0) drawMessage(ctx, world);
  drawControlsHint(ctx, world, screen);
}

function drawStands(ctx, world, time) {
  const gradient = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  gradient.addColorStop(0, '#1b2a4a');
  gradient.addColorStop(1, '#101827');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // Advertising boards around the pitch.
  ctx.fillStyle = '#f8f9fa';
  ctx.fillRect(PITCH.x - 64, PITCH.y - 34, PITCH.width + 128, 18);
  ctx.fillRect(PITCH.x - 64, PITCH.y + PITCH.height + 16, PITCH.width + 128, 18);
  ctx.fillStyle = '#1971c2';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('EMBER CUP  •  MAKE.FUN  •  FOXES vs HERONS', VIEW.width / 2, PITCH.y - 25);
  ctx.fillText('EMBER CUP  •  MAKE.FUN  •  FOXES vs HERONS', VIEW.width / 2, PITCH.y + PITCH.height + 25);
  // The crowd: dots that bob with the excitement of the match.
  const excitement = world.crowdExcitement;
  for (let i = 0; i < CROWD_SEATS.length; i += 1) {
    const seat = CROWD_SEATS[i];
    const bob = Math.sin(time * 6 + i * 1.7) * (1 + excitement * 5);
    const jump = excitement > 0.7 ? Math.abs(Math.sin(time * 9 + i)) * 7 * excitement : 0;
    ctx.fillStyle = crowdColor(seat);
    ctx.beginPath();
    ctx.arc(seat.x, seat.y - Math.max(0, bob) - jump, seat.base, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPitch(ctx) {
  // Mown stripes, alternating light and dark green.
  const stripes = 10;
  for (let i = 0; i < stripes; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#2f9e44' : '#2b8a3e';
    ctx.fillRect(PITCH.x + (i * PITCH.width) / stripes, PITCH.y, PITCH.width / stripes, PITCH.height);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 3;
  // Boundary, halfway line and centre circle.
  ctx.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
  ctx.beginPath();
  ctx.moveTo(PITCH.x + PITCH.width / 2, PITCH.y);
  ctx.lineTo(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height / 2, PITCH.centreCircleRadius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height / 2, 4, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes, six-yard boxes, penalty spots and arcs, both ends.
  for (const side of [0, 1]) {
    const x = side === 0 ? PITCH.x : PITCH.x + PITCH.width;
    const dir = side === 0 ? 1 : -1;
    ctx.strokeRect(Math.min(x, x + dir * PITCH.boxWidth), PITCH.y + (PITCH.height - PITCH.boxHeight) / 2, PITCH.boxWidth, PITCH.boxHeight);
    ctx.strokeRect(Math.min(x, x + dir * PITCH.boxWidth * 0.42), PITCH.y + (PITCH.height - PITCH.boxHeight * 0.55) / 2, PITCH.boxWidth * 0.42, PITCH.boxHeight * 0.55);
    ctx.beginPath();
    ctx.arc(x + dir * PITCH.spotOffset, PITCH.y + PITCH.height / 2, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x + dir * PITCH.spotOffset, PITCH.y + PITCH.height / 2, PITCH.arcRadius, side === 0 ? -0.93 : Math.PI - 0.93, side === 0 ? 0.93 : Math.PI + 0.93);
    ctx.stroke();
  }
  // Corner arcs.
  for (const [cx, cy] of [
    [PITCH.x, PITCH.y], [PITCH.x + PITCH.width, PITCH.y],
    [PITCH.x, PITCH.y + PITCH.height], [PITCH.x + PITCH.width, PITCH.y + PITCH.height],
  ]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 14, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawGoals(ctx) {
  const top = PITCH.y + (PITCH.height - PITCH.goalWidth) / 2;
  for (const side of [0, 1]) {
    const outerX = side === 0 ? PITCH.x - PITCH.goalDepth : PITCH.x + PITCH.width;
    const innerX = side === 0 ? PITCH.x : PITCH.x + PITCH.width;
    // Net, drawn as a fine mesh inside the goal mouth.
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(Math.min(outerX, innerX), top, PITCH.goalDepth, PITCH.goalWidth);
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1;
    for (let gx = 0; gx <= PITCH.goalDepth; gx += 8) {
      ctx.beginPath();
      ctx.moveTo(Math.min(outerX, innerX) + gx, top);
      ctx.lineTo(Math.min(outerX, innerX) + gx, top + PITCH.goalWidth);
      ctx.stroke();
    }
    for (let gy = 0; gy <= PITCH.goalWidth; gy += 8) {
      ctx.beginPath();
      ctx.moveTo(Math.min(outerX, innerX), top + gy);
      ctx.lineTo(Math.max(outerX, innerX), top + gy);
      ctx.stroke();
    }
    // Posts and crossbar, white and thick so they read at a glance.
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(outerX, top);
    ctx.lineTo(innerX, top);
    ctx.lineTo(innerX, top + PITCH.goalWidth);
    ctx.lineTo(outerX, top + PITCH.goalWidth);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(innerX, top, 5, 0, Math.PI * 2);
    ctx.arc(innerX, top + PITCH.goalWidth, 5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPlayers(ctx, world, time) {
  const controlled = world.controlledPlayer();
  for (const player of world.players) {
    const team = TEAMS[player.teamId];
    const isControlled = player === controlled && world.phase === PHASE.PLAY;
    const moving = Math.hypot(player.vx, player.vy) > 30;
    const bob = moving ? Math.sin(time * 14 + player.index * 2) * 2 : Math.sin(time * 2 + player.index) * 0.8;
    // Selection ring and stamina bar under the controlled player.
    if (isControlled) {
      ctx.strokeStyle = '#ffd43b';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(player.x, player.y, PLAYER.radius + 9, 0, Math.PI * 2);
      ctx.stroke();
      const barWidth = 44;
      const barX = player.x - barWidth / 2;
      const barY = player.y + PLAYER.radius + 12;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      roundRect(ctx, barX - 1, barY - 1, barWidth + 2, 7, 3);
      ctx.fill();
      ctx.fillStyle = player.stamina > 30 ? '#69db7c' : '#ffa94d';
      roundRect(ctx, barX, barY, barWidth * (player.stamina / 100), 5, 2);
      ctx.fill();
    }
    // Shadow, then the body: a kit circle, trim ring, head and hair.
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(player.x, player.y + PLAYER.radius - 2, PLAYER.radius * 0.9, PLAYER.radius * 0.35, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = team.kit;
    ctx.beginPath();
    ctx.arc(player.x, player.y + bob * 0.4, PLAYER.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = team.kitTrim;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(player.x, player.y + bob * 0.4, PLAYER.radius - 1.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = team.skin;
    ctx.beginPath();
    ctx.arc(player.x, player.y - 4 + bob * 0.4, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = team.hair;
    ctx.beginPath();
    ctx.arc(player.x, player.y - 7 + bob * 0.4, 6.5, Math.PI, Math.PI * 2);
    ctx.fill();
    // Shirt number, so each player reads as a person, not a dot.
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(player.number), player.x, player.y + 7 + bob * 0.4);
    // A kick flash: a quick ring when the player strikes the ball.
    if (player.kickFlash > 0) {
      ctx.strokeStyle = `rgba(255,212,59,${player.kickFlash * 3})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(player.x, player.y, PLAYER.radius + 14 * (1 - player.kickFlash), 0, Math.PI * 2);
      ctx.stroke();
    }
    // Keeper gloves: a different trim so the keeper reads at a glance.
    if (player.role === 'keeper') {
      ctx.fillStyle = '#ffd43b';
      ctx.beginPath();
      ctx.arc(player.x - 11, player.y + 4, 3.5, 0, Math.PI * 2);
      ctx.arc(player.x + 11, player.y + 4, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawBall(ctx, world) {
  const ball = world.ball;
  // The shadow stays on the ground and shrinks as the ball rises.
  const heightScale = Math.max(0.35, 1 - ball.z / 220);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + 4, BALL.radius * heightScale, BALL.radius * 0.45 * heightScale, 0, 0, Math.PI * 2);
  ctx.fill();
  const y = ball.y - ball.z * 0.55;
  const radius = BALL.radius * (1 + ball.z / 500);
  ctx.fillStyle = '#f8f9fa';
  ctx.beginPath();
  ctx.arc(ball.x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#212529';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(ball.x, y, radius, 0, Math.PI * 2);
  ctx.stroke();
  // Pentagons, so the ball reads as a ball even at speed.
  ctx.fillStyle = '#212529';
  ctx.beginPath();
  ctx.arc(ball.x, y, radius * 0.32, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 5; i += 1) {
    const angle = (i / 5) * Math.PI * 2 + 0.5;
    ctx.beginPath();
    ctx.arc(ball.x + Math.cos(angle) * radius * 0.72, y + Math.sin(angle) * radius * 0.72, radius * 0.16, 0, Math.PI * 2);
    ctx.fill();
  }
  // A motion streak when the ball is flying.
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > 500) {
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(ball.x - (ball.vx / speed) * 26, y - (ball.vy / speed) * 26);
    ctx.lineTo(ball.x - (ball.vx / speed) * 6, y - (ball.vy / speed) * 6);
    ctx.stroke();
  }
}

function drawParticles(ctx, world) {
  for (const particle of world.particles) {
    ctx.globalAlpha = Math.max(0, particle.life / particle.maxLife);
    ctx.fillStyle = particle.color;
    if (particle.shape === 'rect') ctx.fillRect(particle.x, particle.y, particle.size, particle.size * 0.6);
    else {
      ctx.beginPath();
      ctx.arc(particle.x, particle.y, particle.size / 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

function drawScoreboard(ctx, world) {
  const width = 560;
  const x = (VIEW.width - width) / 2;
  const y = 10;
  const height = 56;
  ctx.fillStyle = 'rgba(10,14,24,0.88)';
  roundRect(ctx, x, y, width, height, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, x, y, width, height, 10);
  ctx.stroke();
  // Team blocks with kit colours.
  for (const side of [0, 1]) {
    const team = TEAMS[side];
    const blockX = side === 0 ? x + 12 : x + width - 132;
    ctx.fillStyle = team.kit;
    roundRect(ctx, blockX, y + 10, 120, 36, 6);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(team.short, blockX + 60, y + 29);
  }
  // Score in the middle, big and white.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText(`${world.score[0]}  -  ${world.score[1]}`, VIEW.width / 2, y + 26);
  // The clock under the score, with a red flash in the last ten seconds.
  const urgent = world.clock <= 10 && world.phase === PHASE.PLAY;
  ctx.fillStyle = urgent && Math.floor(world.elapsed * 2) % 2 === 0 ? '#ff8787' : '#ffd43b';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText(clockText(world.clock), VIEW.width / 2, y + 48);
  // Match state label: kickoff, live, goal, full time.
  const state = world.phase === PHASE.FULL_TIME ? 'FULL TIME'
    : world.phase === PHASE.GOAL ? 'GOAL!'
    : world.kickoffTimer > 0 ? 'KICK-OFF'
    : 'LIVE';
  ctx.fillStyle = '#adb5bd';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(state, x + 14, y + 48);
  ctx.textAlign = 'right';
  ctx.fillText(`SHOTS ${world.shots[0]}-${world.shots[1]}`, x + width - 14, y + 48);
  ctx.textAlign = 'center';
}

function drawMessage(ctx, world) {
  ctx.fillStyle = 'rgba(10,14,24,0.75)';
  const text = world.message;
  ctx.font = 'bold 20px system-ui, sans-serif';
  const width = ctx.measureText(text).width + 36;
  roundRect(ctx, (VIEW.width - width) / 2, PITCH.y + PITCH.height / 2 - 90, width, 40, 20);
  ctx.fill();
  ctx.fillStyle = '#ffd43b';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, VIEW.width / 2, PITCH.y + PITCH.height / 2 - 70);
}

function drawGoalBanner(ctx, world, time) {
  const pulse = 1 + Math.sin(time * 8) * 0.04;
  ctx.save();
  ctx.translate(VIEW.width / 2, 300);
  ctx.scale(pulse, pulse);
  ctx.fillStyle = 'rgba(10,14,24,0.82)';
  roundRect(ctx, -260, -58, 520, 116, 18);
  ctx.fill();
  ctx.strokeStyle = '#ffd43b';
  ctx.lineWidth = 3;
  roundRect(ctx, -260, -58, 520, 116, 18);
  ctx.stroke();
  ctx.fillStyle = '#ffd43b';
  ctx.font = 'bold 54px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('GOAL!', 0, -14);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText(world.lastGoalText, 0, 30);
  ctx.restore();
}

function drawTitle(ctx, world, time) {
  ctx.fillStyle = 'rgba(8,12,22,0.72)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.fillStyle = '#ffd43b';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('THE EMBER CUP  •  A FIVE-A-SIDE FINAL', VIEW.width / 2, 168);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 84px system-ui, sans-serif';
  ctx.fillText('EMBER CUP', VIEW.width / 2, 248);
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillStyle = '#e8590c';
  ctx.fillText('Ember Foxes', VIEW.width / 2 - 190, 308);
  ctx.fillStyle = '#ffffff';
  ctx.fillText('vs', VIEW.width / 2, 308);
  ctx.fillStyle = '#1971c2';
  ctx.fillText('Azure Herons', VIEW.width / 2 + 190, 308);
  ctx.fillStyle = '#ced4da';
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillText('You play the Foxes, in orange. Two minutes on the clock — most goals wins.', VIEW.width / 2, 356);
  ctx.fillText('WASD / arrows to move  •  Shift to sprint (watch stamina)  •  Space to pass', VIEW.width / 2, 388);
  ctx.fillText('J or K to shoot  •  Click the pitch to pass or shoot there  •  Click a Fox to switch to them', VIEW.width / 2, 414);
  ctx.fillText('Tab switches to the Fox nearest the ball  •  R restarts  •  M mutes', VIEW.width / 2, 440);
  // Always shown (never blinking) so a screenshot always carries the prompt.
  ctx.fillStyle = '#ffd43b';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText('Press ENTER or click to kick off', VIEW.width / 2, 510);
  ctx.fillStyle = '#868e96';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText('An original game: no licensed teams, players or music. Sound is synthesised live.', VIEW.width / 2, 560);
}

function drawFullTime(ctx, world, time) {
  ctx.fillStyle = 'rgba(8,12,22,0.78)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const foxes = world.score[0];
  const herons = world.score[1];
  const result = foxes > herons ? 'FOXES WIN THE EMBER CUP!'
    : foxes < herons ? 'HERONS TAKE THE CUP'
    : 'A DRAW — THE CUP IS SHARED';
  ctx.fillStyle = '#ffd43b';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('FULL TIME', VIEW.width / 2, 190);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText(`${foxes}  -  ${herons}`, VIEW.width / 2, 268);
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.fillStyle = foxes >= herons ? '#e8590c' : '#1971c2';
  ctx.fillText(result, VIEW.width / 2, 330);
  ctx.fillStyle = '#ced4da';
  ctx.font = '19px system-ui, sans-serif';
  const foxPossession = Math.round((world.possession[0] / Math.max(1, world.possession[0] + world.possession[1])) * 100);
  ctx.fillText(`Shots  ${world.shots[0]} - ${world.shots[1]}      Possession  ${foxPossession}% - ${100 - foxPossession}%`, VIEW.width / 2, 392);
  // Always shown (never blinking) so a screenshot always carries the prompt.
  ctx.fillStyle = '#ffd43b';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText('Press R to play again', VIEW.width / 2, 470);
}

function drawControlsHint(ctx, world, screen) {
  if (screen !== SCREEN_PLAY || world.phase !== PHASE.PLAY) return;
  ctx.fillStyle = 'rgba(10,14,24,0.6)';
  roundRect(ctx, 12, VIEW.height - 34, 700, 24, 12);
  ctx.fill();
  ctx.fillStyle = '#dee2e6';
  ctx.font = '13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('WASD move  •  Shift sprint  •  Space pass  •  J shoot  •  Tab switch  •  Click to aim', 22, VIEW.height - 22);
  ctx.textAlign = 'center';
}
