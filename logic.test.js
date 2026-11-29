import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseAqi, getBand, buildPlan, estimateWeeklySavings } from './logic.js';

const base = { aqi: 250, commuteMode: 'car', commuteKm: 10 };
const texts = (plan) => [...plan.indoor, ...plan.outdoor, ...plan.routine].map((i) => i.action).join(' ');

test('parseAqi accepts valid values and rejects bad input', () => {
  assert.equal(parseAqi('180'), 180);
  assert.equal(parseAqi(' 42.6 '), 43);
  for (const bad of ['', '  ', 'abc', '-1', '1000', null, undefined, NaN]) {
    assert.equal(parseAqi(bad), null, String(bad));
  }
});

test('getBand matches CPCB boundaries', () => {
  assert.equal(getBand(50).name, 'Good');
  assert.equal(getBand(51).name, 'Satisfactory');
  assert.equal(getBand(200).name, 'Moderate');
  assert.equal(getBand(300).name, 'Poor');
  assert.equal(getBand(400).name, 'Very Poor');
  assert.equal(getBand(401).name, 'Severe');
  assert.equal(getBand(900).name, 'Severe');
});

test('buildPlan returns null for an invalid AQI', () => {
  assert.equal(buildPlan({ aqi: 'x' }), null);
  assert.equal(buildPlan(undefined), null);
});

test('sensitive household raises advice level, capped at Severe', () => {
  assert.equal(buildPlan(base).level, 3);
  assert.equal(buildPlan({ ...base, children: true }).level, 4);
  assert.equal(buildPlan({ ...base, aqi: 450, elderly: true }).level, 5);
  assert.equal(buildPlan({ ...base, aqi: 30, children: true }).level, 0);
});

test('every action carries an explanation', () => {
  const plan = buildPlan({ ...base, gasCooking: true, solidFuelHeating: true });
  for (const i of [...plan.indoor, ...plan.outdoor, ...plan.routine]) {
    assert.ok(i.action.length > 0 && i.why.length > 0);
  }
});

test('purifier and solid-fuel advice follow user context', () => {
  assert.match(texts(buildPlan({ ...base, purifier: true })), /air purifier/);
  assert.doesNotMatch(texts(buildPlan(base)), /air purifier/);
  assert.match(texts(buildPlan({ ...base, solidFuelHeating: true })), /Stop burning wood/);
  assert.doesNotMatch(texts(buildPlan(base)), /Stop burning wood/);
});

test('Very Poor air with sensitive person adds medical-help guidance', () => {
  assert.match(texts(buildPlan({ ...base, aqi: 350, respiratory: true })), /doctor/);
});

test('clean air gives relaxed advice', () => {
  const plan = buildPlan({ ...base, aqi: 40 });
  assert.match(texts(plan), /Open windows/);
  assert.match(texts(plan), /Normal outdoor activity/);
});

test('estimateWeeklySavings computes car alternatives and ignores bad input', () => {
  const s = estimateWeeklySavings('car', 10);
  assert.equal(s.currentKg, 17); // 10 km x 2 x 5 days x 0.17
  assert.equal(s.alternatives.find((a) => a.label.startsWith('Metro')).savedKg, 14);
  assert.deepEqual(estimateWeeklySavings('metro', 10).alternatives, []);
  assert.equal(estimateWeeklySavings('car', 0), null);
  assert.equal(estimateWeeklySavings('rocket', 5), null);
});
