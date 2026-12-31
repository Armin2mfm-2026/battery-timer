const normalizeLines = (rawText) =>
  String(rawText || '')
    .replace(/\r/g, '\n')
    .replace(/[‐‑‒–—]/g, '-')
    .split('\n')
    .map(line => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

const toNumber = (value) => {
  const normalized = value.replace(/[Oo]/g, '0').replace(/[Il|]/g, '1').replace(',', '.');
  const number = Number(normalized);
  return Number.isFinite(number) ? number : null;
};

const extractProductName = (lines) => {
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index];
    const labeled = line.match(/^\s*(?:model(?:\s+(?:no\.?|number))?\.?|brand)\s*[:#-]?\s+(.{2,70})$/i);
    if (labeled) return labeled[1].trim();

    if (/^\s*Amazon\s+Basics\b/i.test(line)) return 'Amazon Basics';

    const brandOnly = line.match(/^\s*(Panasonic|Energizer|Duracell|Sony|Samsung|LG|XTAR|Nitecore|Vapcell|IKEA|Eneloop)\s*$/i);
    const followingModel = lines[index + 1]?.match(/^\s*([A-Z][A-Z0-9-]*\d[A-Z0-9-]*)\b/i);
    if (brandOnly && followingModel) return `${brandOnly[1]} ${followingModel[1]}`.trim();

    const branded = line.match(/^\s*(Panasonic|Energizer|Duracell|Sony|Samsung|LG|XTAR|Nitecore|Vapcell|IKEA|Eneloop)\b(?:\s+(.{2,60}))?\s*$/i);
    const labeledModel = line.match(/\bmodel(?:\s+(?:no\.?|number))?\.?\s*[:#-]?\s*([A-Z0-9-]*\d[A-Z0-9-]*)\b/i);
    if (branded && labeledModel) return `${branded[1]} ${labeledModel[1]}`.trim();
    if (branded && /\b[A-Z][A-Z0-9-]*\d[A-Z0-9-]*\b/i.test(line)) {
      return [branded[1], branded[2]].filter(Boolean).join(' ').trim();
    }
  }
  return null;
};

export const parseBatteryOcr = (rawText) => {
  const lines = normalizeLines(rawText);
  const text = lines.join(' ');
  const patch = {};

  const capacity = text.match(/\b([0-9OIl|]{3,5})\s*m\s*a\s*h\b/i);
  const voltage = text.match(/\b([0-9OIl|]{1,2}(?:[.,][0-9OIl|]{1,2})?)\s*v(?:olt)?\b/i);
  const size = text.match(/\b(18650|14500|AAA|AA)\b/i) ||
    text.match(/\b(?:size|type)\s*[-:]?\s*([CD])\b/i);
  const chemistry = text.match(/\b(Ni\s*-?\s*MH|Li\s*-?\s*ion|Lithium\s*-?\s*ion|Alkaline)\b/i);
  const thermal = text.match(/(?:max(?:imum)?\s*)?([0-9OIl|]{2})\s*°?\s*C\b/i);
  const parsedSize = size ? (size[1] || size[2]).toUpperCase() : '';
  const chemistryType = chemistry
    ? /nimh|ni\s*-?\s*mh/i.test(chemistry[1])
      ? 'NiMH'
      : /alkaline/i.test(chemistry[1])
        ? 'Alkaline'
        : 'Li-ion'
    : '';

  const parsedCapacity = capacity ? toNumber(capacity[1]) : null;
  if (parsedCapacity !== null && parsedCapacity >= 100 && parsedCapacity <= 50000) {
    patch.capacity = parsedCapacity;
  }
  if (voltage) {
    let parsedVoltage = toNumber(voltage[1]);
    if (parsedVoltage === 2 && chemistryType === 'NiMH') {
      parsedVoltage = 1.2;
    } else if (parsedVoltage === 12 && ['AA', 'AAA'].includes(parsedSize) && chemistryType === 'NiMH') {
      parsedVoltage = 1.2;
    }
    if (parsedVoltage !== null && parsedVoltage >= 0.5 && parsedVoltage <= 5) {
      patch.voltage = parsedVoltage;
    }
  }
  if (size) patch.size = parsedSize;
  if (chemistry) patch.type = chemistryType;
  const parsedThermalLimit = thermal ? toNumber(thermal[1]) : null;
  if (parsedThermalLimit !== null && parsedThermalLimit >= 30 && parsedThermalLimit <= 80) {
    patch.thermalLimitC = parsedThermalLimit;
  }

  const name = extractProductName(lines);
  if (name) patch.name = name.slice(0, 70);
  return patch;
};

export const getKnownBatteryCapacitySuggestion = ({ name, size, type } = {}) => {
  if (/^amazon\s*basics$/i.test(String(name || '').trim()) && size === 'AAA' && type === 'NiMH') {
    return 850;
  }
  return null;
};

export const getKnownBatteryVoltageSuggestion = ({ size, type } = {}) => {
  if (['AA', 'AAA'].includes(size) && type === 'NiMH') return 1.2;
  return null;
};

const extractCurrentForSize = (lines, sizePattern) => {
  for (const line of lines) {
    const match = line.match(new RegExp(
      `(?:\\b${sizePattern}\\b.{0,60}?([0-9OIl|]{1,4}(?:[.,][0-9OIl|]{1,3})?)\\s*(m\\s*a|a)(?:\\s*[x×]\\s*[0-9OIl|]{1,2})?\\b|([0-9OIl|]{1,4}(?:[.,][0-9OIl|]{1,3})?)\\s*(m\\s*a|a)(?:\\s*[x×]\\s*[0-9OIl|]{1,2})?\\b.{0,60}?\\b${sizePattern}\\b)`,
      'i'
    ));
    if (match) {
      const value = toNumber(match[1] || match[3]);
      const unit = (match[2] || match[4]).replace(/\s+/g, '').toLowerCase();
      if (value !== null) return Math.round(value * (unit === 'ma' ? 1 : 1000));
    }
  }
  return null;
};

export const parseChargerOcr = (rawText) => {
  const lines = normalizeLines(rawText);
  const text = lines.join(' ');
  const patch = {};
  const slotMatch = text.match(/\b([0-9OIl|]{1,2})\s*[- ]?(?:slot|bay|channel)s?\b/i) ||
    text.match(/\b(?:slots?|bays?)\s*[:=]?\s*([0-9OIl|]{1,2})\b/i);
  const aaCurrent = extractCurrentForSize(lines, 'AA(?!A)');
  const aaaCurrent = extractCurrentForSize(lines, 'AAA');
  const detectedTypes = [];

  if (/AA\s*\/\s*AAA|AA\s*\+\s*AAA|AA\s*&\s*AAA|AA\s+AAA/i.test(text)) {
    detectedTypes.push('AA/AAA Combined');
  } else {
    if (/\bAA\b/i.test(text)) detectedTypes.push('AA');
    if (/\bAAA\b/i.test(text)) detectedTypes.push('AAA');
  }
  if (/\b18650\b/i.test(text)) detectedTypes.push('18650');
  if (/\btype\s*[- ]?C\b|\bC\s*size\b/i.test(text)) detectedTypes.push('C');
  if (/\btype\s*[- ]?D\b|\bD\s*size\b/i.test(text)) detectedTypes.push('D');

  if (slotMatch) {
    const slots = toNumber(slotMatch[1]);
    if (slots !== null) patch.slotCount = Math.min(16, Math.max(1, slots));
  }
  if (aaCurrent !== null && aaCurrent >= 50 && aaCurrent <= 3000) patch.aaCurrentMa = aaCurrent;
  if (aaaCurrent !== null && aaaCurrent >= 50 && aaaCurrent <= 2000) patch.aaaCurrentMa = aaaCurrent;
  if (detectedTypes.length) patch.supported_slot_types = [...new Set(detectedTypes)];

  const supportedBatteryTypes = [];
  if (/\bNi\s*-?\s*MH\b|nickel\s*-?\s*metal\s*-?\s*hydride/i.test(text)) {
    supportedBatteryTypes.push('NiMH');
  }
  if (/\bNi\s*-?\s*Cd\b|nickel\s*-?\s*cadmium/i.test(text)) {
    supportedBatteryTypes.push('NiCd');
  }
  if (/\bLi\s*-?\s*ion\b|\blithium\s*-?\s*ion\b/i.test(text)) {
    supportedBatteryTypes.push('Li-ion');
  }
  if (supportedBatteryTypes.length) patch.supported_battery_types = supportedBatteryTypes;

  const name = extractProductName(lines);
  if (name) patch.name = name.replace(/^Panasonic BQ-CCS1E$/i, 'Panasonic BQ-CC51E').slice(0, 70);
  return patch;
};
