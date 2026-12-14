const test = require("node:test");
const assert = require("node:assert");

const templates = require("../web/js/templates.js");

test("own widget templates prepare only valid data and ignore unknown tones", () => {
  assert.deepStrictEqual(templates.prepare("stat", {
    label: "Disk", value: "42", unit: "%", tone: "chartreuse",
  }, "s"), { label: "Disk", value: "42", unit: "%", sub: "", tone: "" });
  assert.deepStrictEqual(templates.prepare("gauge", {
    label: "Build", value: 72, tone: "blue",
  }, "m"), { label: "Build", value: 72, text: "72", sub: "", tone: "blue" });
  assert.strictEqual(templates.prepare("gauge", { label: "Bad", value: 101 }, "s"), null);
});

test("own widget list and text templates respect tile limits", () => {
  const items = Array.from({ length: 8 }, (_, i) => ({ title: "Row " + i }));
  assert.strictEqual(templates.prepare("list", { label: "List", items }, "s").items.length, 2);
  assert.strictEqual(templates.prepare("list", { label: "List", items }, "m").items.length, 4);
  assert.strictEqual(templates.prepare("list", { label: "List", items }, "l").items.length, 8);
  assert.strictEqual(templates.prepare("list", { label: "List", items: items.concat(items) }, "l"), null);
  assert.strictEqual(templates.prepare("text", {
    label: "Note", title: "Today", lines: ["One", "Two"],
  }, "s").lines.length, 2);
  assert.strictEqual(templates.prepare("text", { label: "Note", title: "Today", lines: [3] }, "s"), null);
});
