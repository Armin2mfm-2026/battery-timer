import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getKnownBatteryCapacitySuggestion,
  getKnownBatteryVoltageSuggestion,
  parseBatteryOcr,
  parseChargerOcr
} from '../src/utils/profileOcr.js';

test('battery parser extracts fields across split OCR label lines', () => {
  const result = parseBatteryOcr([
    'Panasonic Eneloop BK-3MCC',
    'Ni-MH AA 1.2 V',
    'Typical capacity 2000 mAh',
    'Max temperature 50 C'
  ].join('\n'));

  assert.deepEqual(result, {
    capacity: 2000,
    voltage: 1.2,
    size: 'AA',
    type: 'NiMH',
    thermalLimitC: 50,
    name: 'Panasonic Eneloop BK-3MCC'
  });
});

test('battery parser corrects common OCR digit confusions in specifications', () => {
  const result = parseBatteryOcr('AAA Li-ion 18O0 mAh 1,2 V');

  assert.equal(result.capacity, 1800);
  assert.equal(result.voltage, 1.2);
  assert.equal(result.size, 'AAA');
  assert.equal(result.type, 'Li-ion');
});

test('battery parser reads Amazon Basics NiMH label fields without using specs as the name', () => {
  const result = parseBatteryOcr([
    'amazon basics',
    'AAA',
    'Ni-MH',
    '1.2V',
    '850 mAh'
  ].join('\n'));

  assert.deepEqual(result, {
    capacity: 850,
    voltage: 1.2,
    size: 'AAA',
    type: 'NiMH',
    name: 'Amazon Basics'
  });
});

test('battery parser corrects a missing decimal in a NiMH 1.2V label', () => {
  const result = parseBatteryOcr('Amazon Basics\nNi-MH\nAAA\n2V\n850 mAh');

  assert.equal(result.voltage, 1.2);
  assert.equal(result.size, 'AAA');
  assert.equal(result.capacity, 850);
});

test('known capacity suggestion only applies to the matching Amazon Basics AAA NiMH profile', () => {
  assert.equal(getKnownBatteryCapacitySuggestion({
    name: 'Amazon Basics',
    size: 'AAA',
    type: 'NiMH'
  }), 850);
  assert.equal(getKnownBatteryCapacitySuggestion({
    name: 'Amazon Basics',
    size: 'AA',
    type: 'NiMH'
  }), null);
  assert.equal(getKnownBatteryCapacitySuggestion({
    name: 'Other brand',
    size: 'AAA',
    type: 'NiMH'
  }), null);
});

test('known voltage suggestion fills only NiMH AA and AAA profiles', () => {
  assert.equal(getKnownBatteryVoltageSuggestion({ size: 'AAA', type: 'NiMH' }), 1.2);
  assert.equal(getKnownBatteryVoltageSuggestion({ size: 'AA', type: 'NiMH' }), 1.2);
  assert.equal(getKnownBatteryVoltageSuggestion({ size: 'AAA', type: 'Alkaline' }), null);
  assert.equal(getKnownBatteryVoltageSuggestion({ size: '18650', type: 'Li-ion' }), null);
});

test('battery parser does not use arbitrary packaging copy as the product name', () => {
  const result = parseBatteryOcr('Rechargeable batteries for long lasting performance');

  assert.deepEqual(result, {});
});

test('battery parser does not combine a brand with neighboring specifications as a name', () => {
  const result = parseBatteryOcr('Panasonic NiMH AA 1.2 V 2000 mAh');

  assert.equal(result.capacity, 2000);
  assert.equal(result.voltage, 1.2);
  assert.equal(result.type, 'NiMH');
  assert.equal('name' in result, false);
});

test('charger parser reads slot count and separate AA and AAA current lines', () => {
  const result = parseChargerOcr([
    'Model: BQ-CC55',
    '4 slots',
    'AA 750 mA',
    'AAA 375 mA',
    'AA / AAA'
  ].join('\n'));

  assert.deepEqual(result, {
    slotCount: 4,
    aaCurrentMa: 750,
    aaaCurrentMa: 375,
    supported_slot_types: ['AA/AAA Combined'],
    name: 'BQ-CC55'
  });
});

test('charger parser combines brand and model read on adjacent lines', () => {
  const result = parseChargerOcr([
    'Panasonic',
    'BQ-CC55',
    'AA 750 mA',
    'AAA 375 mA'
  ].join('\n'));

  assert.equal(result.name, 'Panasonic BQ-CC55');
  assert.equal(result.aaCurrentMa, 750);
  assert.equal(result.aaaCurrentMa, 375);
});

test('charger parser reads model labels and converts AA/AAA output amps to milliamps', () => {
  const result = parseChargerOcr([
    'Ni-MH CHARGER',
    'Panasonic Model No. BQ-CCS1E',
    'Input 100-240V 50-60Hz 0.2A',
    'Output 3.0 V==0.2 Ax2 (AA)',
    '3.0 V==0.08 Ax2 (AAA)'
  ].join('\n'));

  assert.deepEqual(result, {
    aaCurrentMa: 200,
    aaaCurrentMa: 80,
    supported_slot_types: ['AA', 'AAA'],
    supported_battery_types: ['NiMH'],
    name: 'Panasonic BQ-CC51E'
  });
});

test('charger parser does not infer a model from arbitrary label text', () => {
  const result = parseChargerOcr('Fast safe charging for everyday use');

  assert.deepEqual(result, {});
});
