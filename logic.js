// Pure decision logic: no DOM access, so it is easy to test and reuse.

/** CPCB (India) National AQI bands. `level` drives the advice rules. */
export const AQI_BANDS = Object.freeze([
  { level: 0, name: 'Good', max: 50, color: '#2e7d32' },
  { level: 1, name: 'Satisfactory', max: 100, color: '#7cb342' },
  { level: 2, name: 'Moderate', max: 200, color: '#f9a825' },
  { level: 3, name: 'Poor', max: 300, color: '#ef6c00' },
  { level: 4, name: 'Very Poor', max: 400, color: '#c62828' },
  { level: 5, name: 'Severe', max: Infinity, color: '#6a1b3a' },
]);

/** Approximate kg CO2 per passenger-km (rounded, illustrative values). */
export const EMISSION_KG_PER_KM = Object.freeze({
  car: 0.17,
  twoWheeler: 0.04,
  bus: 0.09,
  metro: 0.03,
  active: 0,
});

export const MODE_LABELS = Object.freeze({
  car: 'Car (alone)',
  twoWheeler: 'Two-wheeler',
  bus: 'Bus',
  metro: 'Metro / train',
  active: 'Walk or cycle',
});

/** Returns an integer AQI in 0..999, or null when the input is not usable. */
export function parseAqi(value) {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  if (text === '') return null;
  const n = Number(text);
  if (!Number.isFinite(n) || n < 0 || n > 999) return null;
  return Math.round(n);
}

export function getBand(aqi) {
  return AQI_BANDS.find((b) => aqi <= b.max);
}

/** Weekly commute CO2 and the savings from lower-emission alternatives. */
export function estimateWeeklySavings(mode, km, days = 5) {
  const factor = EMISSION_KG_PER_KM[mode];
  const dist = Number(km);
  if (factor === undefined || !Number.isFinite(dist) || dist <= 0) return null;
  const weeklyKm = dist * 2 * days; // round trip
  const currentKg = weeklyKm * factor;
  const options = mode === 'car'
    ? [
        ['Carpool with one more person', EMISSION_KG_PER_KM.car / 2],
        ['Bus', EMISSION_KG_PER_KM.bus],
        ['Metro / train', EMISSION_KG_PER_KM.metro],
      ]
    : [];
  const alternatives = options.map(([label, f]) => ({
    label,
    savedKg: round1(currentKg - weeklyKm * f),
  }));
  return { currentKg: round1(currentKg), alternatives };
}

const round1 = (x) => Math.round(x * 10) / 10;
const item = (action, why) => ({ action, why });

/**
 * Builds an explained plan from the AQI and household context.
 * Sensitive members (children, elderly, respiratory/heart conditions,
 * pregnancy) raise the advice level by one band once AQI is above Good.
 */
export function buildPlan(input) {
  const aqi = parseAqi(input?.aqi);
  if (aqi === null) return null;

  const band = getBand(aqi);
  const sensitive = Boolean(
    input.children || input.elderly || input.respiratory || input.pregnant,
  );
  const level = Math.min(5, band.level + (sensitive && band.level >= 1 ? 1 : 0));

  const indoor = [];
  const outdoor = [];
  const routine = [];

  // Indoor air
  if (level >= 2) {
    indoor.push(item(
      'Keep windows closed in early morning and evening; air the home briefly around midday.',
      'Smog usually peaks when it is cold and still, so short midday airing lets stale indoor air out without letting in the worst of it.',
    ));
  }
  if (level >= 2 && input.purifier) {
    indoor.push(item(
      'Run your air purifier in the room where you spend most time, with doors closed.',
      'Purifiers clean only the room they sit in, and closed doors keep that cleaned air from mixing with the rest of the house.',
    ));
  } else if (level >= 2) {
    indoor.push(item(
      'Wet-mop and damp-dust instead of sweeping dry.',
      'Dry sweeping lifts settled dust back into the air you breathe; a damp cloth traps it.',
    ));
  }
  if (input.gasCooking && level >= 1) {
    indoor.push(item(
      'Switch on the chimney or exhaust fan while cooking and for 15 minutes after, and cook with lids on.',
      'Cooking is a major source of indoor fine particles and gases, and it adds to whatever has already seeped in from outside.',
    ));
  }
  if (input.solidFuelHeating) {
    indoor.push(item(
      'Stop burning wood, coal or charcoal indoors; use an electric heater or extra layers instead.',
      'Indoor burning releases fine particles and carbon monoxide, which can be dangerous in a closed room.',
    ));
  }
  if (level >= 2) {
    indoor.push(item(
      'Avoid incense, mosquito coils and candles indoors today.',
      'They emit particles into a room that is already trying to stay clean.',
    ));
  }
  if (!indoor.length) {
    indoor.push(item('Open windows for fresh air as usual.', 'Outdoor air is good enough to ventilate with.'));
  }

  // Outdoor activity
  const outdoorByLevel = [
    item('Normal outdoor activity is fine.', 'AQI is in the Good band, with little health risk.'),
    item('Outdoor activity is fine; very sensitive people should watch for symptoms.', 'Satisfactory air can cause minor discomfort to a few sensitive people.'),
    item('Cut back on long or intense outdoor exercise; prefer short walks.', 'Hard breathing pulls more polluted air deeper into the lungs.'),
    item('Move exercise indoors and limit outdoor time, especially for children and older adults.', 'Poor air can cause breathing discomfort on prolonged exposure.'),
    item('Avoid outdoor exercise. Wear a well-fitted N95/FFP2 mask for essential trips.', 'Very Poor air affects most people on prolonged exposure; a loose cloth or surgical mask filters little fine dust.'),
    item('Stay indoors where possible and wear an N95/FFP2 mask if you must go out.', 'Severe air can affect even healthy people and seriously affect those with existing conditions.'),
  ];
  outdoor.push(outdoorByLevel[level]);
  if (level >= 4 && sensitive) {
    outdoor.push(item(
      'Contact a doctor if you notice breathlessness, chest tightness, or a worsening cough.',
      'These are signs that polluted air is affecting the lungs or heart. This tool is not medical advice.',
    ));
  }

  // Low-emission routines
  routine.push(item(
    'Switch off the engine at red lights and while waiting.',
    'Idling burns fuel while going nowhere; it adds fine particles at street level where people breathe.',
  ));
  routine.push(item(
    'Never burn leaves, plastic or rubbish; ask your neighbours to avoid it too.',
    'Open burning is a significant local source of smoke and toxic fumes in winter.',
  ));
  if (level >= 3) {
    routine.push(item(
      'Combine errands into one trip and postpone non-essential travel.',
      'Fewer vehicle trips mean less tailpipe and road-dust pollution while air is trapped near the ground.',
    ));
  }
  if (aqi >= 201 && input.commuteMode === 'twoWheeler') {
    routine.push(item(
      'If you ride a two-wheeler, wear an N95/FFP2 mask and a helmet with a visor.',
      'Riders breathe in traffic fumes directly, so they get higher exposure than people in a closed vehicle.',
    ));
  }

  const savings = estimateWeeklySavings(input.commuteMode, input.commuteKm);
  return { aqi, band, level, sensitive, indoor, outdoor, routine, savings };
}
