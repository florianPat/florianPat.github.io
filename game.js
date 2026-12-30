// Rules of the board without any drawing, so that they can be tested in Node.
export const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

const wrap = (n, size) => (n + size) % size;
const same = (a, b) => a[0] === b[0] && a[1] === b[1];

export function createGame(cols, rows, total, random = Math.random) {
  const y = Math.floor(rows / 2);
  const snake = [[4, y], [3, y], [2, y], [1, y]].map(([x, r]) => [wrap(x, cols), r]);
  const game = { cols, rows, total, random, snake, dir: DIRS.right, grow: 0, next: 0, food: null };
  placeFood(game);
  return game;
}

function placeFood(game) {
  const margin = game.cols > 12 ? 3 : 1;
  const free = [];
  for (let x = margin; x < game.cols - margin; x++)
    for (let y = 1; y < game.rows - 1; y++)
      if (!game.snake.some((part) => same(part, [x, y]))) free.push([x, y]);
  game.food = free.length ? free[Math.floor(game.random() * free.length)] : null;
}

export function turn(game, dir) {
  const [head, neck] = game.snake;
  const ahead = [wrap(head[0] + dir[0], game.cols), wrap(head[1] + dir[1], game.rows)];
  if (!same(ahead, neck)) game.dir = dir;
}

/** Moves one cell. Returns the index of the repository eaten, or -1. */
export function step(game) {
  const [head] = game.snake;
  const to = [wrap(head[0] + game.dir[0], game.cols), wrap(head[1] + game.dir[1], game.rows)];
  if (game.grow > 0) game.grow--;
  else game.snake.pop();
  const bite = game.snake.findIndex((part) => same(part, to));
  // Nobody loses here: a bite only costs the tail.
  if (bite > 0) game.snake.length = Math.max(bite, 3);
  game.snake.unshift(to);
  if (!game.food || !same(to, game.food)) return -1;
  const eaten = game.next;
  game.grow += 2;
  game.next = (game.next + 1) % game.total;
  if (game.next === 0) game.snake.length = 4;
  placeFood(game);
  return eaten;
}

/** Shortest way to the food around the body; any free cell when there is none. */
export function autopilot(game) {
  if (!game.food) return game.dir;
  const key = ([x, y]) => y * game.cols + x;
  const seen = new Set(game.snake.slice(0, -1).map(key));
  const queue = [[game.snake[0], null]];
  let free = null;
  for (let i = 0; i < queue.length; i++) {
    const [at, first] = queue[i];
    for (const dir of [game.dir, ...Object.values(DIRS)]) {
      const to = [wrap(at[0] + dir[0], game.cols), wrap(at[1] + dir[1], game.rows)];
      if (seen.has(key(to))) continue;
      seen.add(key(to));
      free ??= dir;
      if (same(to, game.food)) return first ?? dir;
      queue.push([to, first ?? dir]);
    }
  }
  return free ?? game.dir;
}
