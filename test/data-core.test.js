const test = require("node:test");
const assert = require("node:assert/strict");
const { parseCsv, parseInput, buildDataset } = require("../data-core");

test("CSV parser preserves quoted commas and coerces primitive values", () => {
  const rows = parseCsv('tick,entity,value,note\n1,waterwheel,12.5,"upper channel, east"');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].tick, 1);
  assert.equal(rows[0].value, 12.5);
  assert.equal(rows[0].note, "upper channel, east");
});

test("Monarch files are parsed as data, never executed", () => {
  const result = parseInput({ fileName: "world.monarch", content: JSON.stringify({ schema: "monarch.project/1", entities: [] }) });
  assert.equal(result.kind, "project");
  assert.equal(result.document.schema, "monarch.project/1");
});

test("dataset normalization retains source provenance and numeric summaries", () => {
  const result = buildDataset([
    { fileName: "observations.json", content: JSON.stringify([{ tick: 0, value: 10 }, { tick: 1, value: 20 }]) }
  ]);
  assert.equal(result.records.length, 2);
  assert.equal(result.records[0].sourceName, "observations.json");
  assert.equal(result.fields.find(field => field.name === "value").mean, 15);
  assert.equal(result.errors.length, 0);
});
