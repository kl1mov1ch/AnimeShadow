import assert from "node:assert/strict";
import { test } from "node:test";
import { buildFilm, filmTime, locateFilm, readFilm, validRange, type FilmMedia } from "../apps/web/src/lib/film-timeline.ts";

const episodes: FilmMedia[] = Array.from({ length: 6 }, (_, index) => ({
  episode: index + 1,
  duration: 120,
  opening: { start: 5, stop: 15 },
  segments: [{ kind: "ed", start: 100, stop: 118, length: 120 }],
}));

for (const op of [false, true]) for (const ed of [false, true]) {
  test(`six chapters round-trip across both boundaries, op=${op} ed=${ed}`, () => {
    const plan = buildFilm(episodes, { op, ed });
    const length = 120 - (op ? 10 : 0) - (ed ? 18 : 0);
    assert.equal(plan.total, 6 * length);
    for (const c of [...plan.chapters].reverse()) {
      assert.deepEqual(locateFilm(plan, c.start), { episode: c.episode, seconds: 0 });
      assert.equal(locateFilm(plan, c.start + 5).seconds, op ? 15 : 5);
      assert.equal(locateFilm(plan, c.end - 1).seconds, 119);
      assert.equal(filmTime(c, 105), length * c.episode - (ed ? 2 : 15));
      for (let second = c.start; second < c.end; second += 0.25) {
        const pos = locateFilm(plan, second);
        assert.equal(pos.episode, c.episode);
        assert.equal(filmTime(c, pos.seconds), second);
      }
    }
    assert.deepEqual(locateFilm(plan, plan.total), { episode: 6, seconds: 120 });
  });
}
test("a single episode may start with a skip and end with credits", () => {
  const plan = buildFilm([{ episode: 3, duration: 100, opening: {start: 0, stop: 12},
    segments: [{kind: "ed", start: 80, stop: 100, length: 100}] }], {op:true, ed:true});
  assert.equal(plan.total, 68);
  assert.deepEqual(locateFilm(plan, 0), {episode:3, seconds:12});
  assert.equal(locateFilm(plan, 68).seconds, 80);
});
test("no skips when marks are unavailable, mismatched or unseekable", () => {
  const plan = buildFilm([{episode: 1, duration: 300, segments: []},
    {episode: 2, duration: 300, segments: [{kind:"ed",start:240,stop:295,length:320}]},
    {...episodes[2]!, unseekable: true}], {op:true, ed:true});
  assert.equal(plan.total, 720);
  assert.ok(plan.chapters.every(c => c.missing.length === 2));
});
test("range excludes gaps and reversed bounds, storage absence is safe", () => {
  assert.ok(validRange(1,6,[1,2,3,4,5,6]));
  assert.ok(validRange(4,4,[4]));
  assert.ok(!validRange(1,3,[1,3,4]));
  assert.ok(!validRange(3,1,[1,2,3]));
  assert.equal(readFilm("no-storage"), null);
});
