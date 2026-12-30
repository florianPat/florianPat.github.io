import { autopilot, createGame, DIRS, step, turn } from "./game.js";

const canvas = document.querySelector("#board");
const ctx = canvas.getContext("2d");
const items = [...document.querySelectorAll("#list li")];
const repos = items.map((li) => ({
  name: li.querySelector("a").textContent,
  href: li.querySelector("a").href,
  year: li.querySelector("time").textContent,
  text: li.querySelector("span").textContent,
}));
const status = document.querySelector("#eaten");
const pauseButton = document.querySelector("#pause");
const steerButton = document.querySelector("#steer");
const STEP = 120;

let wanted = null;
let game, cell, width, height, colors;
let steering = false;
let paused = matchMedia("(prefers-reduced-motion: reduce)").matches;
let onScreen = true;
let last = 0, frame = 0;
let bites = [];
const CRUMBS = 9;

function readColors() {
  // light-dark() stays unresolved in a custom property, so a real property has to resolve it.
  const probe = document.createElement("i");
  document.body.append(probe);
  colors = Object.fromEntries(["ink", "chili", "stem", "food", "board"].map((name) => {
    probe.style.color = `var(--${name})`;
    return [name, getComputedStyle(probe).color];
  }));
  probe.remove();
}

function resize() {
  const box = canvas.getBoundingClientRect();
  if (box.width === width && box.height === height) return;
  ({ width, height } = box);
  const ratio = devicePixelRatio || 1;
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  const rows = Math.max(8, Math.round(height / Math.max(26, Math.min(38, width / 26))));
  cell = height / rows;
  const next = game?.next ?? 0;
  game = createGame(Math.max(9, Math.floor(width / cell)), rows, repos.length);
  game.next = next;
  draw(0);
}

function draw(progress) {
  const offset = (width - game.cols * cell) / 2;
  const px = ([x, y]) => [offset + (x + .5) * cell, (y + .5) * cell];
  ctx.clearRect(0, 0, width, height);
  ctx.lineCap = ctx.lineJoin = "round";

  if (game.food) {
    const [x, y] = px(game.food);
    ctx.fillStyle = colors.food;
    ctx.strokeStyle = colors.ink;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(x, y, cell * .36, 0, 7);
    ctx.fill();
    ctx.stroke();
  }

  // The head slides into the next cell and the tail leaves its own, so the body needs no redraw rules.
  const cells = game.snake;
  const [head] = cells;
  const ahead = [head[0] + game.dir[0] * progress, head[1] + game.dir[1] * progress];
  const points = [ahead, ...cells];
  const n = points.length;
  const tail = points[n - 1], before = points[n - 2];
  if (!game.grow && Math.abs(tail[0] - before[0]) + Math.abs(tail[1] - before[1]) === 1)
    points[n - 1] = [tail[0] + (before[0] - tail[0]) * progress, tail[1] + (before[1] - tail[1]) * progress];

  const joined = (a, b) => Math.abs(a[0] - b[0]) <= 1.01 && Math.abs(a[1] - b[1]) <= 1.01;
  // Every bite travels from the head to the tail as a bulge.
  const now = performance.now();
  bites = bites.filter((bite) => (now - bite.time) / 55 < n);
  const bulge = (i) => bites.reduce((sum, bite) => sum + .34 * Math.exp(-(((now - bite.time) / 55 - i) ** 2)), 0);
  const thickness = (i) => cell * (Math.min(.78, .4 + .09 * (n - 1 - i)) + Math.min(.34, bulge(i)));
  const line = (from, to, w) => {
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(...px(from));
    ctx.lineTo(...px(to));
    ctx.stroke();
  };
  const end = points[n - 1];
  const inner = points.slice(0, -1).findLast((p) => joined(p, end) && Math.hypot(p[0] - end[0], p[1] - end[1]) > .01) ?? before;
  if (joined(inner, end)) {
    const length = Math.hypot(end[0] - inner[0], end[1] - inner[1]);
    ctx.strokeStyle = colors.stem;
    line(end, [end[0] + (end[0] - inner[0]) / length * .6, end[1] + (end[1] - inner[1]) / length * .6], cell * .22);
  }
  ctx.strokeStyle = colors.chili;
  for (let i = n - 1; i > 0; i--) {
    const a = points[i], b = points[i - 1];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    if (!joined(a, b)) {
      // Through the wall: both ends run out of the picture.
      const out = [-Math.sign(dx) * 1.5, -Math.sign(dy) * 1.5];
      line(a, [a[0] + out[0], a[1] + out[1]], thickness(i));
      line([b[0] - out[0], b[1] - out[1]], b, thickness(i));
    } else for (let k = 0; k < 6; k++)
      line([a[0] + dx * k / 6, a[1] + dy * k / 6], [a[0] + dx * (k + 1) / 6, a[1] + dy * (k + 1) / 6], thickness(i - (k + 1) / 6));
  }

  const [hx, hy] = px(points[0]);
  const [dx, dy] = game.dir;
  for (const side of [-1, 1]) {
    const ex = hx + dx * cell * .08 - dy * side * cell * .2, ey = hy + dy * cell * .08 + dx * side * cell * .2;
    ctx.fillStyle = "#fff";
    ctx.beginPath(); ctx.arc(ex, ey, cell * .14, 0, 7); ctx.fill();
    ctx.fillStyle = "#1c0714";
    ctx.beginPath(); ctx.arc(ex + dx * cell * .05, ey + dy * cell * .05, cell * .075, 0, 7); ctx.fill();
  }

  ctx.fillStyle = colors.food;
  ctx.strokeStyle = colors.ink;
  ctx.lineWidth = 1.5;
  for (const bite of bites) {
    const age = (now - bite.time) / 450;
    if (age >= 1) continue;
    const [x, y] = px(bite.at);
    for (let k = 0; k < CRUMBS; k++) {
      const angle = k / CRUMBS * 2 * Math.PI + bite.time;
      const far = cell * (.4 + 1.3 * (1 - (1 - age) ** 3) * (k % 2 ? 1 : .65));
      ctx.beginPath();
      ctx.arc(x + Math.cos(angle) * far, y + Math.sin(angle) * far, cell * .12 * (1 - age), 0, 7);
      ctx.fill();
      ctx.stroke();
    }
  }

  if (game.food) {
    const [x, y] = px(game.food);
    const repo = repos[game.next];
    ctx.font = `600 ${width < 600 ? 13 : 15}px Unbounded, sans-serif`;
    ctx.textAlign = "center";
    ctx.fillStyle = colors.ink;
    const half = ctx.measureText(repo.name).width / 2 + 8;
    const above = y > cell * 1.6;
    ctx.fillText(repo.name, Math.min(Math.max(x, half), width - half), above ? y - cell * .62 : y + cell * .95);
  }
}

// The list is usually below the fold, so a link gets eaten when somebody can see it.
const seen = new IntersectionObserver((entries) => {
  entries.filter((entry) => entry.isIntersecting).forEach(({ target }, k) => {
    target.style.setProperty("--wait", `${k * 180}ms`);
    target.classList.add("eaten");
    seen.unobserve(target);
  });
}, { threshold: 1 });

function showEaten(index) {
  bites.push({ time: performance.now(), at: game.snake[0] });
  if (index === 0) for (const li of items) { li.classList.remove("eaten"); li.style.removeProperty("--wait"); seen.unobserve(li); }
  seen.observe(items[index]);
  const { name, href, year, text } = repos[index];
  const link = Object.assign(document.createElement("a"), { href, textContent: name });
  status.replaceChildren(`${year}: `, link, `. ${text}`);
}

function loop(now) {
  frame = requestAnimationFrame(loop);
  if (now - last > STEP * 4) last = now - STEP;
  while (now - last >= STEP) {
    last += STEP;
    const eaten = step(game);
    if (eaten >= 0) showEaten(eaten);
    // A turn waits for the next cell, otherwise the sliding head would jump sideways.
    if (!steering) turn(game, autopilot(game));
    else if (wanted) turn(game, wanted);
    wanted = null;
  }
  draw((now - last) / STEP);
}

function update() {
  const run = !paused && onScreen;
  if (run && !frame) { last = performance.now(); frame = requestAnimationFrame(loop); }
  if (!run && frame) { cancelAnimationFrame(frame); frame = 0; }
  pauseButton.textContent = paused ? "Play" : "Pause";
  steerButton.textContent = steering ? "Let it drive" : "Steer it yourself";
  document.body.classList.toggle("steering", steering);
}

function steer(dir) {
  if (!paused && steering) wanted = dir;
}

const KEYS = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right", w: "up", s: "down", a: "left", d: "right" };
canvas.addEventListener("keydown", (event) => {
  const dir = KEYS[event.key];
  if (!dir || !steering || event.metaKey || event.ctrlKey || event.altKey) return;
  event.preventDefault();
  steer(DIRS[dir]);
});

let from = null;
canvas.addEventListener("pointerdown", (event) => { from = [event.clientX, event.clientY]; });
canvas.addEventListener("pointermove", (event) => {
  if (!from || !event.buttons) return;
  const dx = event.clientX - from[0], dy = event.clientY - from[1];
  if (Math.hypot(dx, dy) < 22) return;
  steer(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? DIRS.right : DIRS.left) : (dy > 0 ? DIRS.down : DIRS.up));
  from = [event.clientX, event.clientY];
});

steerButton.addEventListener("click", () => {
  steering = !steering;
  if (steering) {
    paused = false;
    canvas.focus({ preventScroll: true });
    canvas.scrollIntoView({ block: "nearest" });
    status.textContent = matchMedia("(pointer: coarse)").matches ? "Swipe on the board to turn." : "Arrow keys or WASD to turn.";
  }
  update();
});
pauseButton.addEventListener("click", () => { paused = !paused; update(); });
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { readColors(); draw(0); });
new IntersectionObserver(([entry]) => { onScreen = entry.isIntersecting; update(); }).observe(canvas);
new ResizeObserver(resize).observe(canvas);

readColors();
resize();
update();
document.fonts.load("600 15px Unbounded").then(() => draw(0));
