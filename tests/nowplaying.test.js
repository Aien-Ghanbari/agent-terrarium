// The Now playing tile's maths: node --test tests/
const test = require("node:test");
const assert = require("node:assert");
const np = require("../web/js/widgets/nowplaying.js");

test("viewModel: playing, paused, nothing playing, and old", () => {
  const t = new Date(2026, 11, 14, 15, 28).getTime() / 1000;
  assert.deepStrictEqual(np.viewModel({ playing: true, state: "playing", track: "Slow Tide", artist: "Paper Lanterns", app: "Music", t }, false), {
    empty: false, active: true, track: "Slow Tide", artist: "Paper Lanterns", foot: "Music · Playing", stale: false,
  });
  assert.deepStrictEqual(np.viewModel({ playing: false, state: "paused", track: "Live Stream", artist: null, app: "Spotify", t }, false), {
    empty: false, active: false, track: "Live Stream", artist: "", foot: "Spotify · Paused", stale: false,
  });
  assert.deepStrictEqual(np.viewModel({ playing: false, state: "stopped", track: null, artist: null, app: null, t }, false), {
    empty: true, active: false, track: "Nothing playing", artist: "", foot: "Music & Spotify", stale: false,
  });
  assert.deepStrictEqual(np.viewModel({ playing: true, state: "playing", track: "Slow Tide", artist: "Paper Lanterns", app: "Music", t }, true), {
    empty: false, active: true, track: "Slow Tide", artist: "Paper Lanterns", foot: "as of 15:28", stale: true,
  });
});
