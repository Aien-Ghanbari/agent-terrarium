// The pages besides home: only Settings is left. node --test tests/
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const read = (p) => fs.readFileSync(path.join(__dirname, "..", p), "utf8");

test("the shell has one page, Settings, and a dot for home and one for it", () => {
  const shell = read("web/shell.html");
  const pages = [...shell.matchAll(/<section class="page" id="([^"]+)"/g)].map((m) => m[1]);
  assert.deepStrictEqual(pages, ["p-settings"]);
  const dots = shell.match(/<div id="dots">(.*?)<\/div>/)[1];
  assert.strictEqual(dots, "<i></i><i></i>");
});

test("the page order is home, then settings", () => {
  const m = read("web/js/10-pages.js").match(/const PAGES = (\[[^\]]*\]);/);
  assert.deepStrictEqual(JSON.parse(m[1]), ["home", "settings"]);
});

test("nothing of the chat list, 7-day or clock pages is left in the page", () => {
  const built = read("index.html");
  for (const gone of ["p-chats", "p-history", "p-clock", "chatlist", "drawChats", "drawHistory",
                      "drawClock", "pushClock", "pusher", "streak", "Last 7 days", "up for the clock"]) {
    assert.ok(!built.includes(gone), gone + " is still in index.html");
  }
});
