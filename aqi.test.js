import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pm25ToAqi, fetchLiveAqi, LookupError } from './aqi.js';

const json = (body, ok = true) => ({ ok, json: async () => body });
const geoOk = { results: [{ name: 'Jodhpur', admin1: 'Rajasthan', country: 'India', latitude: 26.29, longitude: 73.02 }] };

/** Mock fetch that answers geocoding first, then air quality, and records URLs. */
function mockFetch(...responses) {
  const calls = [];
  const fn = async (url) => { calls.push(url); return responses[calls.length - 1]; };
  fn.calls = calls;
  return fn;
}

test('pm25ToAqi hits CPCB breakpoints and interpolates', () => {
  const expected = [[0, 0], [30, 50], [45, 75], [60, 100], [90, 200], [120, 300], [250, 400], [500, 500], [900, 500]];
  for (const [pm, aqi] of expected) assert.equal(pm25ToAqi(pm), aqi, `pm ${pm}`);
});

test('pm25ToAqi rejects unusable values', () => {
  for (const bad of [-1, NaN, Infinity, '40', null, undefined]) assert.equal(pm25ToAqi(bad), null, String(bad));
});

test('fetchLiveAqi returns AQI, PM2.5 and place name', async () => {
  const fetchFn = mockFetch(json(geoOk), json({ current: { pm2_5: 75.46 } }));
  const result = await fetchLiveAqi('  Jodhpur ', fetchFn);
  assert.deepEqual(result, { aqi: 152, pm25: 75.5, place: 'Jodhpur, Rajasthan, India' });
  assert.equal(fetchFn.calls.length, 2);
  assert.match(fetchFn.calls[0], /^https:\/\/geocoding-api\.open-meteo\.com\//);
  assert.match(fetchFn.calls[1], /^https:\/\/air-quality-api\.open-meteo\.com\/.*latitude=26\.29&longitude=73\.02/);
});

test('fetchLiveAqi rejects invalid city names without touching the network', async () => {
  const fetchFn = mockFetch();
  for (const bad of ['', 'a', '<script>alert(1)</script>', 'x'.repeat(81), '12345', null]) {
    await assert.rejects(() => fetchLiveAqi(bad, fetchFn), LookupError, String(bad));
  }
  assert.equal(fetchFn.calls.length, 0);
});

test('fetchLiveAqi encodes the city in the URL', async () => {
  const fetchFn = mockFetch(json({ results: [] }));
  await assert.rejects(() => fetchLiveAqi('São Paulo', fetchFn), /No city found/);
  assert.match(fetchFn.calls[0], /name=S%C3%A3o%20Paulo/);
});

test('fetchLiveAqi reports HTTP errors, bad payloads and network failures', async () => {
  await assert.rejects(() => fetchLiveAqi('Jodhpur', mockFetch(json({}, false))), /not responding/);
  await assert.rejects(() => fetchLiveAqi('Jodhpur', mockFetch(json(geoOk), json({ current: {} }))), /No live PM2\.5/);
  await assert.rejects(() => fetchLiveAqi('Jodhpur', mockFetch(json({ results: [{ latitude: 'x', longitude: 1 }] }))), /No city found/);
  const offline = async () => { throw new TypeError('network down'); };
  await assert.rejects(() => fetchLiveAqi('Jodhpur', offline), /Could not reach/);
});

test('fetchLiveAqi times out slow requests', async () => {
  const hang = (url, { signal }) => new Promise((_, reject) => {
    signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
  });
  await assert.rejects(() => fetchLiveAqi('Jodhpur', hang, 20), /took too long/);
});
