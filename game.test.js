import assert from "node:assert/strict";
import test from "node:test";
import { autopilot, createGame, DIRS, step, turn } from "./game.js";

for (const [cols, rows] of [[40, 12], [11, 9]]) {
  test(`the autopilot eats every repository in order on ${cols}x${rows}`, () => {
    let seed = 7;
    const game = createGame(cols, rows, 20, () => (seed = (seed * 16807) % 2147483647) / 2147483647);
    const eaten = [];
    for (let i = 0; i < 5000 && eaten.length < 40; i++) {
      turn(game, autopilot(game));
      const index = step(game);
      if (index >= 0) eaten.push(index);
      assert.equal(new Set(game.snake.map(String)).size, game.snake.length, "the snake overlaps itself");
    }
    const round = [...Array(20).keys()];
    assert.deepEqual(eaten, [...round, ...round]);
  });
}

test("a bite costs the tail, and turning back is ignored", () => {
  const game = createGame(20, 10, 3);
  game.food = null;
  turn(game, DIRS.left);
  assert.equal(game.dir, DIRS.right);
  game.grow = 6;
  for (let i = 0; i < 6; i++) step(game);
  assert.equal(game.snake.length, 10);
  for (const dir of [DIRS.down, DIRS.left, DIRS.up]) { turn(game, dir); step(game); }
  assert.ok(game.snake.length < 10);
  assert.equal(new Set(game.snake.map(String)).size, game.snake.length);
});
