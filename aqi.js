// Live air-quality lookup (optional feature). Network access is injectable so it can be tested offline.

const GEOCODE_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const AIR_URL = 'https://air-quality-api.open-meteo.com/v1/air-quality';
const CITY_PATTERN = /^[\p{L}\p{M}\s.,'’-]{2,80}$/u;

/** CPCB PM2.5 sub-index breakpoints: [pmLow, pmHigh, aqiLow, aqiHigh]. */
const PM25_BREAKPOINTS = Object.freeze([
  [0, 30, 0, 50],
  [30, 60, 50, 100],
  [60, 90, 100, 200],
  [90, 120, 200, 300],
  [120, 250, 300, 400],
  [250, 500, 400, 500],
]);

/** A failure whose message is safe to show to the user. */
export class LookupError extends Error {}

/** Converts PM2.5 (µg/m³) to a CPCB-style AQI by linear interpolation; null if unusable. */
export function pm25ToAqi(pm25) {
  if (typeof pm25 !== 'number' || !Number.isFinite(pm25) || pm25 < 0) return null;
  const last = PM25_BREAKPOINTS[PM25_BREAKPOINTS.length - 1];
  const [pLo, pHi, aLo, aHi] = PM25_BREAKPOINTS.find(([, hi]) => pm25 <= hi) ?? last;
  return Math.round(aLo + ((aHi - aLo) * (Math.min(pm25, pHi) - pLo)) / (pHi - pLo));
}

async function getJson(url, fetchFn, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchFn(url, { signal: controller.signal });
    if (!response.ok) throw new LookupError('The air quality service is not responding. Enter the AQI manually.');
    return await response.json();
  } catch (err) {
    if (err instanceof LookupError) throw err;
    if (err?.name === 'AbortError') throw new LookupError('The lookup took too long. Enter the AQI manually.');
    throw new LookupError('Could not reach the air quality service. Check your connection or enter the AQI manually.');
  } finally {
    clearTimeout(timer);
  }
}

/** Looks up a city, reads its current PM2.5 and returns { aqi, pm25, place }. */
export async function fetchLiveAqi(city, fetchFn = globalThis.fetch, timeoutMs = 8000) {
  const name = String(city ?? '').trim();
  if (!CITY_PATTERN.test(name)) {
    throw new LookupError('Enter a city name using letters only, for example Jodhpur.');
  }
  const geo = await getJson(
    `${GEOCODE_URL}?name=${encodeURIComponent(name)}&count=1&language=en&format=json`,
    fetchFn, timeoutMs,
  );
  const place = geo?.results?.[0];
  if (!place || !Number.isFinite(place.latitude) || !Number.isFinite(place.longitude)) {
    throw new LookupError(`No city found for "${name}". Try another spelling.`);
  }
  const air = await getJson(
    `${AIR_URL}?latitude=${place.latitude}&longitude=${place.longitude}&current=pm2_5`,
    fetchFn, timeoutMs,
  );
  const pm25 = air?.current?.pm2_5;
  const aqi = pm25ToAqi(pm25);
  if (aqi === null) throw new LookupError('No live PM2.5 reading is available for this place. Enter the AQI manually.');
  return {
    aqi,
    pm25: Math.round(pm25 * 10) / 10,
    place: [place.name, place.admin1, place.country].filter(Boolean).join(', '),
  };
}
