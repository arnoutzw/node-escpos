import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import * as briefingPrinter from '../src/briefing-printer.js';
import { validateReceiptDocument } from '../src/receipt-schema.js';

const { buildBriefingReceipt } = briefingPrinter;

function makeBriefing(overrides = {}) {
  return {
    generatedAt: '2026-05-24T08:00:00.000Z',
    weather: {
      location: 'Amsterdam',
      date: '2026-05-24',
      timezone: 'Europe/Amsterdam',
      condition: 'Partly cloudy',
      currentTemperature: '15 °C',
      feelsLike: '13 °C',
      high: '18 °C',
      low: '9 °C',
      precipitation: '0.5 mm',
      precipitationProbability: '30%',
      currentWind: '22 km/h',
      gusts: '35 km/h',
      sunrise: '05:32',
      sunset: '21:45',
      observedAt: '2026-05-24T08:00'
    },
    headlines: [
      {
        title: 'EU reaches landmark trade deal with Southeast Asian nations',
        url: 'https://www.reuters.com/world/eu-trade-deal-2026-05-24/',
        source: 'Reuters',
        publishedAt: '2026-05-24T06:30:00Z'
      },
      {
        title: 'Global markets rally as central banks signal rate stability',
        url: 'https://www.reuters.com/business/markets-rally-2026-05-24/',
        source: 'Reuters',
        publishedAt: null
      }
    ],
    sources: {
      reuters: 'https://www.reuters.com/',
      openMeteo: 'https://open-meteo.com/'
    },
    ...overrides
  };
}

function makeMockFetch() {
  return async (url) => {
    const urlStr = String(url);
    const isOpenMeteo = urlStr.includes('open-meteo');
    return {
      ok: true,
      status: 200,
      text: async () => (isOpenMeteo ? '' : '<a href="/world/story-2026-05-24/">Test headline from Reuters today</a>'),
      json: async () => ({
        timezone: 'Europe/Amsterdam',
        current: {
          time: '2026-05-24T08:00',
          temperature_2m: 15,
          apparent_temperature: 13,
          weather_code: 2,
          wind_speed_10m: 22,
          wind_gusts_10m: 35,
          precipitation: 0.5
        },
        current_units: {
          temperature_2m: '°C',
          apparent_temperature: '°C',
          wind_speed_10m: 'km/h',
          wind_gusts_10m: 'km/h',
          precipitation: 'mm'
        },
        daily: {
          time: ['2026-05-24'],
          weather_code: [2],
          temperature_2m_max: [18],
          temperature_2m_min: [9],
          precipitation_probability_max: [30],
          precipitation_sum: [0.5],
          wind_speed_10m_max: [26],
          sunrise: ['2026-05-24T05:32'],
          sunset: ['2026-05-24T21:45']
        },
        daily_units: {
          temperature_2m_max: '°C',
          temperature_2m_min: '°C',
          precipitation_probability_max: '%',
          precipitation_sum: 'mm',
          wind_speed_10m_max: 'km/h'
        }
      })
    };
  };
}

describe('buildBriefingReceipt', () => {
  it('produces a valid receipt document', () => {
    const briefing = makeBriefing();
    const receipt = buildBriefingReceipt(briefing);
    const validation = validateReceiptDocument(receipt);

    assert.equal(validation.valid, true, validation.errors.join('; '));
  });

  it('sets receipt name with location', () => {
    const receipt = buildBriefingReceipt(makeBriefing());

    assert.ok(receipt.name.includes('Amsterdam'));
  });

  it('includes the location name in the date header line', () => {
    const receipt = buildBriefingReceipt(makeBriefing());

    const dateBlock = receipt.blocks[1];
    assert.equal(dateBlock.type, 'text');
    assert.ok(dateBlock.text.includes('Amsterdam'));
  });

  it('uses options.locationName over briefing weather location', () => {
    const receipt = buildBriefingReceipt(makeBriefing(), { locationName: 'Rotterdam' });

    assert.ok(receipt.name.includes('Rotterdam'));
    assert.ok(receipt.blocks[1].text.includes('Rotterdam'));
  });

  it('starts with a bold centered header', () => {
    const receipt = buildBriefingReceipt(makeBriefing());
    const header = receipt.blocks[0];

    assert.equal(header.type, 'text');
    assert.equal(header.align, 'center');
    assert.equal(header.bold, true);
    assert.equal(header.width, 2);
    assert.equal(header.height, 2);
    assert.ok(header.text.includes('DAILY BRIEFING'));
  });

  it('numbers headlines sequentially', () => {
    const receipt = buildBriefingReceipt(makeBriefing());

    const headlineBlocks = receipt.blocks.filter(
      (block) => block.type === 'text' && block.align === 'left' && /^\d+\./.test(block.text)
    );
    assert.equal(headlineBlocks.length, 2);
    assert.ok(headlineBlocks[0].text.startsWith('1.'));
    assert.ok(headlineBlocks[1].text.startsWith('2.'));
  });

  it('handles empty headlines array', () => {
    const briefing = makeBriefing({ headlines: [] });
    const receipt = buildBriefingReceipt(briefing);
    const validation = validateReceiptDocument(receipt);

    assert.equal(validation.valid, true);
    const newsHeader = receipt.blocks.find(
      (block) => block.type === 'text' && block.text === 'HEADLINES — Reuters'
    );
    assert.ok(newsHeader);
  });

  it('handles missing weather fields gracefully', () => {
    const briefing = makeBriefing({
      weather: {
        location: 'Amsterdam',
        condition: 'Clear',
        currentTemperature: '20 °C'
      }
    });
    const receipt = buildBriefingReceipt(briefing);
    const validation = validateReceiptDocument(receipt);

    assert.equal(validation.valid, true);
    const weatherBlock = receipt.blocks.find(
      (block) => block.type === 'text' && block.text.startsWith('Weather now:')
    );
    assert.ok(weatherBlock.text.includes('n/a'));
  });

  it('includes divider blocks in expected positions', () => {
    const receipt = buildBriefingReceipt(makeBriefing());

    const dividers = receipt.blocks.filter((block) => block.type === 'divider');
    assert.ok(dividers.length >= 3);
  });

  it('uses custom printer config when provided', () => {
    const receipt = buildBriefingReceipt(makeBriefing(), {
      printer: { host: '10.0.0.5', port: 9101 }
    });

    assert.equal(receipt.printer.host, '10.0.0.5');
    assert.equal(receipt.printer.port, 9101);
  });

  it('defaults printer to 192.168.2.100:9100', () => {
    const receipt = buildBriefingReceipt(makeBriefing());

    assert.equal(receipt.printer.host, '192.168.2.100');
    assert.equal(receipt.printer.port, 9100);
  });

  it('uses 80mm paper with 42 printable columns', () => {
    const receipt = buildBriefingReceipt(makeBriefing());

    assert.equal(receipt.paper.widthMm, 80);
    assert.equal(receipt.paper.printableColumns, 42);
  });
});

describe('printDailyBriefing', () => {
  it('fetches briefing data, builds receipt, and sends to printer', async () => {
    assert.equal(typeof briefingPrinter.printDailyBriefing, 'function');
    let transportCalled = false;

    const result = await briefingPrinter.printDailyBriefing({
      fetchImpl: makeMockFetch(),
      locationQuery: 'Amsterdam',
      transport: async (_target, payload) => {
        transportCalled = true;
        return { bytesWritten: payload.length };
      }
    });

    assert.equal(transportCalled, true);
    assert.ok(result.bytesWritten > 0);
  });

  it('propagates fetch errors', async () => {
    assert.equal(typeof briefingPrinter.printDailyBriefing, 'function');
    const failingFetch = async () => ({
      ok: false,
      status: 500,
      text: async () => 'Server error',
      json: async () => ({}),
      url: 'https://example.com'
    });

    await assert.rejects(
      () =>
        briefingPrinter.printDailyBriefing({
          fetchImpl: failingFetch,
          locationQuery: 'Amsterdam',
          transport: async () => ({ bytesWritten: 0 })
        }),
      /HTTP 500/
    );
  });

  it('propagates printer transport errors', async () => {
    assert.equal(typeof briefingPrinter.printDailyBriefing, 'function');
    await assert.rejects(
      () =>
        briefingPrinter.printDailyBriefing({
          fetchImpl: makeMockFetch(),
          locationQuery: 'Amsterdam',
          transport: async () => {
            throw new Error('ECONNREFUSED');
          }
        }),
      /ECONNREFUSED/
    );
  });
});
