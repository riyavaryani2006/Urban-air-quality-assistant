import { buildPlan, MODE_LABELS } from './logic.js';
import { fetchLiveAqi, LookupError } from './aqi.js';

const $ = (id) => document.getElementById(id);
const form = $('plan-form');
const errorBox = $('error');
const results = $('results');

/** Creates an element with text set via textContent only (no HTML injection). */
const el = (tag, text, className) => {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
};

function renderSection(title, items) {
  const section = el('section', undefined, 'group');
  section.append(el('h3', title));
  const list = el('ul');
  for (const { action, why } of items) {
    const li = el('li');
    li.append(el('strong', action), el('span', why, 'why'));
    list.append(li);
  }
  section.append(list);
  return section;
}

function renderImpact(savings) {
  const text = savings.alternatives.length
    ? `Your commute emits about ${savings.currentKg} kg CO₂ a week. ` +
      savings.alternatives.map((a) => `${a.label}: save about ${a.savedKg} kg`).join('; ') + '.'
    : `Your commute (${savings.currentKg} kg CO₂ a week) is already low-emission. Keep it up.`;
  return renderSection('Your impact', [{
    action: text,
    why: 'Estimates use rounded average emission factors, so treat them as a guide.',
  }]);
}

function renderPlan(plan) {
  const banner = el('div', undefined, 'banner');
  banner.setAttribute('role', 'group');
  banner.setAttribute('aria-label', `Air quality ${plan.band.name}, AQI ${plan.aqi}`);
  banner.style.setProperty('--band', plan.band.color);
  banner.append(el('p', `AQI ${plan.aqi}`, 'aqi'), el('p', plan.band.name, 'band'));
  if (plan.sensitive && plan.level > plan.band.level) {
    banner.append(el('p', 'Advice is one step stricter because someone in your home is more sensitive to smog.', 'note'));
  }
  results.replaceChildren(
    el('h2', 'Your plan'),
    banner,
    renderSection('Indoor air', plan.indoor),
    renderSection('Going outside', plan.outdoor),
    renderSection('Low-emission routine', plan.routine),
    ...(plan.savings ? [renderImpact(plan.savings)] : []),
  );
  results.focus();
}

function readForm() {
  const data = new FormData(form);
  const flag = (name) => data.get(name) === 'on';
  return {
    aqi: data.get('aqi'),
    children: flag('children'),
    elderly: flag('elderly'),
    respiratory: flag('respiratory'),
    pregnant: flag('pregnant'),
    purifier: flag('purifier'),
    gasCooking: flag('gasCooking'),
    solidFuelHeating: flag('solidFuelHeating'),
    commuteMode: data.get('commuteMode'),
    commuteKm: data.get('commuteKm'),
  };
}

function onSubmit(event) {
  event.preventDefault();
  const plan = buildPlan(readForm());
  if (!plan) {
    errorBox.textContent = 'Enter an AQI between 0 and 999. You can look it up below or find it on the CPCB website.';
    results.replaceChildren();
    $('aqi').focus();
    return;
  }
  errorBox.textContent = '';
  renderPlan(plan);
}

async function onLookup() {
  const button = $('lookup');
  const status = $('status');
  button.disabled = true;
  button.setAttribute('aria-busy', 'true');
  status.textContent = 'Looking up air quality…';
  try {
    const { aqi, pm25, place } = await fetchLiveAqi($('city').value);
    $('aqi').value = aqi;
    errorBox.textContent = '';
    status.textContent = `${place}: PM2.5 is ${pm25} µg/m³, about AQI ${aqi}. Compare with your local station and edit the number if it differs.`;
  } catch (err) {
    status.textContent = err instanceof LookupError
      ? err.message
      : 'Could not fetch live data. Enter the AQI manually.';
  } finally {
    button.disabled = false;
    button.removeAttribute('aria-busy');
  }
}

for (const [value, label] of Object.entries(MODE_LABELS)) {
  $('commuteMode').append(new Option(label, value));
}
form.addEventListener('submit', onSubmit);
$('lookup').addEventListener('click', onLookup);
$('city').addEventListener('keydown', (event) => {
  if (event.key === 'Enter') {
    event.preventDefault(); // Enter in the city box looks up, rather than submitting the plan
    onLookup();
  }
});
