import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createDevServer } = require('../src/dev-server.cjs');

describe('studio development server', () => {
  it('serves the daily briefing API for non-Electron browser previews', async () => {
    const server = createDevServer({
      getDailyBriefing: async (options = {}) => ({
        generatedAt: '2026-05-23T08:00:00.000Z',
        headlines: [{ title: 'Reuters headline', source: 'Reuters', url: 'https://reutersbest.com/story/', publishedAt: null }],
        weather: { location: options.locationQuery || 'Amsterdam', condition: 'Clear' },
        sources: { reuters: 'https://www.reuters.com/', openMeteo: 'https://open-meteo.com/' }
      })
    });

    const response = await requestServer(server, '/api/daily-briefing?location=Rotterdam');
    const body = JSON.parse(response.body);

    assert.equal(response.statusCode, 200);
    assert.equal(body.headlines[0].source, 'Reuters');
    assert.equal(body.weather.location, 'Rotterdam');
  });

  it('passes the editable location through the default briefing loader', async () => {
    let receivedOptions;
    const server = createDevServer({
      importDailyBriefing: async () => ({
        getDailyBriefing: async (options = {}) => {
          receivedOptions = options;
          return {
            generatedAt: '2026-05-23T08:00:00.000Z',
            headlines: [],
            weather: { location: options.locationQuery },
            sources: { reuters: 'https://www.reuters.com/', openMeteo: 'https://open-meteo.com/' }
          };
        }
      })
    });

    const response = await requestServer(server, '/api/daily-briefing?location=Rotterdam');

    assert.equal(response.statusCode, 200);
    assert.deepEqual(receivedOptions, { locationQuery: 'Rotterdam' });
  });

  it('serves a print daily briefing API for browser previews', async () => {
    let receivedOptions;
    const server = createDevServer({
      getPrintDailyBriefing: async (options = {}) => {
        receivedOptions = options;
        return {
          bytesWritten: 128,
          target: { host: '10.0.0.5', port: 9101 }
        };
      }
    });

    const response = await requestServer(server, '/api/print-daily-briefing', {
      method: 'POST',
      body: {
        locationQuery: 'Rotterdam',
        printer: { host: '10.0.0.5', port: 9101 }
      }
    });
    const body = JSON.parse(response.body);

    assert.equal(response.statusCode, 200);
    assert.deepEqual(receivedOptions, {
      locationQuery: 'Rotterdam',
      printer: { host: '10.0.0.5', port: 9101 }
    });
    assert.deepEqual(body, {
      sent: true,
      bytesWritten: 128,
      target: { host: '10.0.0.5', port: 9101 }
    });
  });

  it('passes print options through the default print briefing loader', async () => {
    let receivedOptions;
    const server = createDevServer({
      importPrintDailyBriefing: async () => ({
        printDailyBriefing: async (options = {}) => {
          receivedOptions = options;
          return {
            bytesWritten: 42,
            target: { host: options.printer.host, port: options.printer.port }
          };
        }
      })
    });

    const response = await requestServer(server, '/api/print-daily-briefing', {
      method: 'POST',
      body: {
        locationQuery: 'Rotterdam',
        printer: { host: '10.0.0.6', port: 9102 }
      }
    });

    assert.equal(response.statusCode, 200);
    assert.deepEqual(receivedOptions, {
      locationQuery: 'Rotterdam',
      printer: { host: '10.0.0.6', port: 9102 }
    });
  });
});

async function requestServer(server, url, options = {}) {
  const handler = server.listeners('request')[0];
  const response = {
    statusCode: 200,
    headers: {},
    body: '',
    writeHead(statusCode, headers) {
      this.statusCode = statusCode;
      this.headers = headers;
    },
    end(body = '') {
      this.body = Buffer.isBuffer(body) ? body.toString('utf8') : String(body);
    }
  };
  const request = makeRequest(url, options);

  await handler(request, response);
  return response;
}

function makeRequest(url, options = {}) {
  const body = options.body ? JSON.stringify(options.body) : '';
  return {
    url,
    method: options.method || 'GET',
    async *[Symbol.asyncIterator]() {
      if (body) yield Buffer.from(body);
    }
  };
}
