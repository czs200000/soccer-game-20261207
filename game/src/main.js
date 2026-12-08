// The entry point: wires the canvas, the input, the world and the renderer
// together, runs the frame loop, and switches between the title, play and
// full-time screens. A ?shot=start|play|goal|end&seed=N query stages a
// deterministic screenshot scene instead of starting at the title.
import { VIEW } from './config.js';
import { attachInput, consumePresses, input } from './input.js';
import { World, PHASE } from './world.js';
import { render, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';
import { toggleMute, unlockAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') || '1') || 1;

const world = new World(seed);
let screen = SCREEN_TITLE;
let lastTime = performance.now();
let shotStaged = false;

attachInput(canvas);

if (shotName) {
  const staged = stageShot(shotName, world);
  screen = staged.screen;
  shotStaged = true;
  if (screen === SCREEN_TITLE) world.phase = PHASE.TITLE;
  else if (screen === SCREEN_OVER) world.phase = PHASE.FULL_TIME;
  else world.phase = world.phase === PHASE.GOAL ? PHASE.GOAL : PHASE.PLAY;
}

function setStatus(text) {
  status.textContent = text;
}

function startGame() {
  unlockAudio();
  world.startMatch();
  screen = SCREEN_PLAY;
  setStatus('Match started: Ember Foxes against Azure Herons.');
}

function backToTitle() {
  world.phase = PHASE.TITLE;
  world.reset();
  screen = SCREEN_TITLE;
  setStatus('Ember Cup title screen.');
}

/** One frame: read input, step the world, draw, clear the presses. */
function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  const time = now / 1000;

  if (!shotStaged) {
    if (input.mutePressed) {
      const muted = toggleMute();
      setStatus(muted ? 'Sound muted.' : 'Sound on.');
    }
    if (screen === SCREEN_TITLE) {
      if (input.startPressed || input.mouseClicked) startGame();
    } else if (screen === SCREEN_PLAY) {
      if (input.restartPressed) {
        world.startMatch();
      } else {
        world.step(dt, input);
      }
      if (world.phase === PHASE.FULL_TIME) {
        screen = SCREEN_OVER;
        setStatus(`Full time: Foxes ${world.score[0]}, Herons ${world.score[1]}.`);
      }
    } else if (screen === SCREEN_OVER) {
      if (input.restartPressed || input.startPressed) startGame();
    }
    if (world.phase === PHASE.TITLE && screen !== SCREEN_TITLE) backToTitle();
  }

  render(ctx, world, screen, time);
  consumePresses();
  requestAnimationFrame(frame);
}

function resize() {
  const scale = Math.min(window.innerWidth / VIEW.width, window.innerHeight / VIEW.height);
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
  canvas.style.width = `${Math.floor(VIEW.width * scale)}px`;
  canvas.style.height = `${Math.floor(VIEW.height * scale)}px`;
}

window.addEventListener('resize', resize);
resize();
canvas.width = VIEW.width;
canvas.height = VIEW.height;
setStatus('Ember Cup: Ember Foxes against Azure Herons. Press Enter to kick off.');
requestAnimationFrame(frame);
