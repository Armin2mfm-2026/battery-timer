import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const width = 3000;
const height = 2760;
const pieces = [];

const esc = value => String(value)
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;');

const add = value => pieces.push(value);

const text = (x, y, value, className = 'body', extra = '') => {
  add(`<text x="${x}" y="${y}" class="${className}" ${extra}>${esc(value)}</text>`);
};

const card = ({ x, y, w = 360, h = 220, title, lines, color = 'blue', id }) => {
  add(`<g id="${esc(id || title)}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="22" class="card"/>`);
  add(`<path d="M${x + 1} ${y + 22} Q${x + 1} ${y + 1} ${x + 22} ${y + 1} H${x + w - 22} Q${x + w - 1} ${y + 1} ${x + w - 1} ${y + 22} V${y + 10} H${x + 1}Z" class="accent-${color}"/>`);
  text(x + 24, y + 42, title, 'card-title');
  lines.forEach((line, index) => text(x + 24, y + 82 + index * 27, line, 'body'));
  add('</g>');
};

const arrow = (x1, y1, x2, y2, label, color = 'wire') => {
  const midX = (x1 + x2) / 2;
  add(`<path d="M${x1} ${y1} C${midX} ${y1}, ${midX} ${y2}, ${x2} ${y2}" class="${color}" marker-end="url(#arrow)"/>`);
  if (label) {
    const labelX = midX;
    const labelY = Math.min(y1, y2) - 13;
    add(`<rect x="${labelX - 72}" y="${labelY - 17}" width="144" height="23" rx="11" class="wire-label-bg"/>`);
    text(labelX, labelY, label, 'wire-label', 'text-anchor="middle"');
  }
};

const lane = (y, number, title, subtitle) => {
  add(`<circle cx="92" cy="${y + 18}" r="22" class="lane-number"/>`);
  text(92, y + 25, number, 'lane-number-text', 'text-anchor="middle"');
  text(132, y + 24, title, 'lane-title');
  text(132, y + 55, subtitle, 'lane-subtitle');
};

const columns = [100, 510, 920, 1330, 1740, 2150, 2560];
const cardY = (laneY) => laneY + 92;

add(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`);
add(`<defs>
  <linearGradient id="bg" x2="0" y2="1"><stop stop-color="#08111f"/><stop offset="1" stop-color="#0b1220"/></linearGradient>
  <linearGradient id="titleGlow"><stop stop-color="#67e8f9"/><stop offset="1" stop-color="#60a5fa"/></linearGradient>
  <marker id="arrow" markerWidth="12" markerHeight="12" refX="10" refY="6" orient="auto"><path d="M1 1L11 6L1 11Z" fill="#67e8f9"/></marker>
  <style>
    text{font-family:Inter,Segoe UI,Arial,sans-serif}
    .background{fill:url(#bg)}
    .title{fill:url(#titleGlow);font-size:52px;font-weight:800;letter-spacing:-1px}
    .subtitle{fill:#cbd5e1;font-size:21px}
    .meta{fill:#94a3b8;font-size:16px}
    .section{fill:#111d30;stroke:#23334b;stroke-width:2}
    .card{fill:#0f1b2d;stroke:#29415f;stroke-width:2}
    .card-title{fill:#f1f5f9;font-size:22px;font-weight:750}
    .body{fill:#cbd5e1;font-size:16px}
    .lane-title{fill:#e2e8f0;font-size:25px;font-weight:750}
    .lane-subtitle{fill:#94a3b8;font-size:16px}
    .lane-number{fill:#164e63;stroke:#22d3ee;stroke-width:2}
    .lane-number-text{fill:#cffafe;font-size:17px;font-weight:800}
    .accent-blue{fill:#3b82f6}.accent-cyan{fill:#06b6d4}.accent-green{fill:#10b981}
    .accent-violet{fill:#8b5cf6}.accent-amber{fill:#f59e0b}.accent-rose{fill:#f43f5e}
    .wire{fill:none;stroke:#67e8f9;stroke-width:3;opacity:.85}
    .wire-soft{fill:none;stroke:#64748b;stroke-width:2;stroke-dasharray:8 8;opacity:.8}
    .wire-label-bg{fill:#0b1220;stroke:#28445d;stroke-width:1}
    .wire-label{fill:#a5f3fc;font-size:13px;font-weight:650}
    .pill{fill:#0e7490;stroke:#22d3ee;stroke-width:1}
    .pill-text{fill:#ecfeff;font-size:15px;font-weight:700}
    .foot{fill:#64748b;font-size:15px}
  </style>
</defs>`);
add(`<rect width="${width}" height="${height}" class="background"/>`);
text(100, 110, 'VoltGuard Pro', 'title');
text(100, 158, 'UX / UI FLOW MAP  •  SOURCE-ALIGNED  •  PWA + ANDROID + iOS', 'subtitle');
text(100, 198, 'Screen map, key UI states, decision branches, and prototype connector plan', 'meta');
add(`<rect x="2390" y="72" width="510" height="54" rx="27" class="pill"/>`);
text(2645, 107, 'DESIGN HANDOFF  |  v1.4.0', 'pill-text', 'text-anchor="middle"');

// Entry and consent.
lane(245, '01', 'Entry, language & consent', 'First launch gates; returning users with saved consent go directly to the app shell.');
const y1 = cardY(245);
[
  { title: 'Launch / Return', lines: ['PWA or Capacitor app', 'Load local saved state'], color: 'blue' },
  { title: 'Language Select', lines: ['Choose one of 11 languages', 'Sets document direction / RTL'], color: 'cyan' },
  { title: 'Terms Review', lines: ['Scrollable legal content', 'Explicit accept or decline'], color: 'violet' },
  { title: 'Accepted → App Shell', lines: ['Store consent on device', 'Open Dashboard'], color: 'green' },
  { title: 'Declined → Exit', lines: ['Do not enter app', 'Close app / browser'], color: 'rose' }
].forEach((item, index) => card({ ...item, x: columns[index], y: y1, id: `entry-${index}` }));
arrow(columns[0] + 360, y1 + 110, columns[1], y1 + 110, 'first launch');
arrow(columns[1] + 360, y1 + 110, columns[2], y1 + 110, 'continue');
arrow(columns[2] + 360, y1 + 100, columns[3], y1 + 100, 'accept');
arrow(columns[2] + 360, y1 + 155, columns[4], y1 + 155, 'decline', 'wire-soft');

// Navigation shell.
lane(585, '02', 'Persistent app shell & primary navigation', 'Shared shell across platforms; eight destinations switch the main view without losing local app state.');
const y2 = cardY(585);
const navItems = [
  ['Dashboard', 'Charging slots, estimates', 'blue'],
  ['Statistics', 'Usage and health summaries', 'cyan'],
  ['Battery Profiles', 'Create, edit, select', 'green'],
  ['Charger Profiles', 'Models and output currents', 'violet'],
  ['Safety & Physics', 'Guidance and calculations', 'amber'],
  ['Log History', 'Past charging sessions', 'blue'],
  ['Contact Us', 'Email and messaging links', 'cyan'],
  ['Settings', 'Alerts, backup, donations', 'rose']
];
const navStart = 100;
navItems.forEach(([title, detail, color], index) => {
  const row = Math.floor(index / 4);
  const col = index % 4;
  card({
    x: navStart + col * 690,
    y: y2 + row * 150,
    w: 630,
    h: 118,
    title,
    lines: [detail, 'Nav item tap → corresponding tab'],
    color,
    id: `nav-${index}`
  });
});
text(100, y2 + 330, 'Global overlays / interrupts: app update banner • profile editor • crop preview • add-slot dialog • donation options • confirm / validation messages', 'meta');

// Battery profiles.
lane(1115, '03', 'Battery profile creation & OCR', 'One editor flow; OCR fills candidate values for user review, never auto-saves.');
const y3 = cardY(1115);
[
  { title: 'Battery Profiles', lines: ['Profile list and search', 'Add / edit / delete'], color: 'blue' },
  { title: 'Profile Editor', lines: ['Name, condition, size', 'Chemistry, capacity, voltage'], color: 'cyan' },
  { title: 'Choose Photo', lines: ['Camera or image picker', 'Warm OCR engine in background'], color: 'violet' },
  { title: 'Crop Preview', lines: ['Move crop; resize corners', 'Scan crop or full photo'], color: 'amber' },
  { title: 'Offline OCR + Parse', lines: ['Tesseract, local English model', 'Battery label heuristics'], color: 'green' },
  { title: 'Review & Save', lines: ['Populate fields; flag suggestions', 'Validate → save → profile list'], color: 'blue' }
].forEach((item, index) => card({ ...item, x: columns[index], y: y3, id: `battery-${index}` }));
for (let index = 0; index < 5; index++) {
  arrow(columns[index] + 360, y3 + 105, columns[index + 1], y3 + 105,
    ['Add / edit', 'Scan label', 'Crop & scan', 'Recognize', 'review values'][index]);
}
text(100, y3 + 252, 'Branches: preset selection → editor fields • crop cancel → editor • OCR error / missing values → review and manual entry • invalid form → stay in editor • delete while charging → blocked with message', 'meta');

// Charger profiles.
lane(1475, '04', 'Charger profile creation & OCR', 'Charger label/bay scan follows the same crop-first pattern; unknown specifications remain blank.');
const y4 = cardY(1475);
[
  { title: 'Charger Profiles', lines: ['List, select active charger', 'Add / edit / delete'], color: 'blue' },
  { title: 'Charger Editor', lines: ['Model, slot count, currents', 'Supported sizes / chemistry'], color: 'cyan' },
  { title: 'Choose Photo', lines: ['Camera or image picker', 'Label or bay-layout photo'], color: 'violet' },
  { title: 'Crop Preview', lines: ['Trim to label or slot bay', 'Scan crop or full photo'], color: 'amber' },
  { title: 'Offline OCR + Parse', lines: ['Read label; retry rotations', 'Map only confident specs'], color: 'green' },
  { title: 'Review & Save', lines: ['Verify currents and slots', 'Validate → save → charger list'], color: 'blue' }
].forEach((item, index) => card({ ...item, x: columns[index], y: y4, id: `charger-${index}` }));
for (let index = 0; index < 5; index++) {
  arrow(columns[index] + 360, y4 + 105, columns[index + 1], y4 + 105,
    ['Add / edit', 'Scan label', 'Crop & scan', 'Recognize', 'review values'][index]);
}
text(100, y4 + 252, 'Branches: cancel crop → editor • unreadable / unknown specs → leave blank for manual entry • invalid values → editor errors • editing active charger during charge → blocked', 'meta');

// Timer.
lane(1835, '05', 'Charging timer creation, control & completion', 'Estimates use user-entered profiles and charger ratings; app does not directly monitor hardware.');
const y5 = cardY(1835);
[
  { title: 'Dashboard / Empty', lines: ['No active charging slots', 'Add Battery Slot'], color: 'blue' },
  { title: 'Add Slot', lines: ['Choose profile or enter fields', 'Select compatible charger slot'], color: 'cyan' },
  { title: 'Validate', lines: ['Check chemistry / size match', 'Check current and required data'], color: 'amber' },
  { title: 'Timer Running', lines: ['Estimated remaining time', 'Pause / resume / remove'], color: 'green' },
  { title: 'Timer Paused', lines: ['Retain slot and estimate', 'Resume or cancel'], color: 'violet' },
  { title: 'Complete / History', lines: ['Completion alert / notification', 'Add session to log history'], color: 'rose' }
].forEach((item, index) => card({ ...item, x: columns[index], y: y5, id: `timer-${index}` }));
for (let index = 0; index < 5; index++) {
  arrow(columns[index] + 360, y5 + 105, columns[index + 1], y5 + 105,
    ['Add slot', 'Start', 'valid', 'Pause', 'finish'][index]);
}
text(100, y5 + 252, 'Branches: incompatible / missing values → validation message; invalid start does not create a timer • pause → resume • stop/remove → dashboard • completion → history and configured alert', 'meta');

// Supporting screens and settings.
lane(2195, '06', 'Supporting tabs, settings & external destinations', 'Settings and informational tabs remain reachable through the shared navigation shell.');
const y6 = cardY(2195);
[
  { title: 'Statistics', lines: ['Usage totals and trends', 'Empty state when no history'], color: 'cyan' },
  { title: 'Safety & Physics', lines: ['Battery/charging guidance', 'Educational reference view'], color: 'amber' },
  { title: 'Log History', lines: ['Session list and details', 'Empty state / populated state'], color: 'blue' },
  { title: 'Contact Us', lines: ['Email, Telegram, WhatsApp', 'Tap opens OS / web destination'], color: 'violet' },
  { title: 'Settings', lines: ['Alarm / notifications', 'Backup and restore'], color: 'green' },
  { title: 'Donation Options', lines: ['ShareTheMeal campaign link', 'Revolut + copyable crypto wallets'], color: 'rose' }
].forEach((item, index) => card({ ...item, x: columns[index], y: y6, id: `support-${index}` }));
text(100, y6 + 250, 'Settings branches: export → download JSON • import → choose file → validate / restore • notification permission/settings • ShareTheMeal or Revolut → external browser/app • copy wallet → copied feedback', 'meta');

// Cross-cutting behavior.
add(`<rect x="100" y="2580" width="2800" height="112" rx="22" class="section"/>`);
text(130, 2622, 'CROSS-CUTTING UI RULES', 'card-title');
text(130, 2658, 'Responsive mobile-first layouts • 48dp touch targets • RTL/language switching • offline local OCR • local profile/history persistence • user-confirmed OCR values • native/PWA update notice', 'body');
text(100, 2730, 'Connection convention: solid cyan arrows = primary action; dashed gray arrows = alternate / exit / error path. Prototype wires represent navigation and UI state only; hardware sensing and native services remain app behavior.', 'foot');

add('</svg>');

const output = resolve('design', 'VoltGuard-UX-UI-Map.svg');
await mkdir(resolve('design'), { recursive: true });
await writeFile(output, pieces.join('\n'), 'utf8');
console.log(`Generated ${output}`);
