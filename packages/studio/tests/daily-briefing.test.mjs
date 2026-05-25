import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  buildDailyBriefing,
  parseReutersHeadlines,
  summarizeOpenMeteoForecast
} from '../src/daily-briefing.js';

describe('daily briefing data service', () => {
  it('parses Reuters headline links from public page markup', () => {
    const html = `
      <article>
        <a href="/world/europe/eu-leaders-discuss-trade-2026-05-23/">EU leaders discuss trade safeguards</a>
        <time datetime="2026-05-23T06:30:00Z"></time>
      </article>
      <article>
        <a href="https://www.reuters.com/business/markets/stocks-rise-rate-outlook-2026-05-23/">Stocks rise as rate outlook steadies</a>
      </article>
      <a href="/video/">Video</a>
    `;

    const headlines = parseReutersHeadlines(html);

    assert.deepEqual(headlines, [
      {
        title: 'EU leaders discuss trade safeguards',
        url: 'https://www.reuters.com/world/europe/eu-leaders-discuss-trade-2026-05-23/',
        source: 'Reuters',
        publishedAt: '2026-05-23T06:30:00Z'
      },
      {
        title: 'Stocks rise as rate outlook steadies',
        url: 'https://www.reuters.com/business/markets/stocks-rise-rate-outlook-2026-05-23/',
        source: 'Reuters',
        publishedAt: null
      }
    ]);
  });

  it('summarizes the Open-Meteo forecast for the current day', () => {
    const forecast = summarizeOpenMeteoForecast({
      timezone: 'Europe/Amsterdam',
      current: {
        time: '2026-05-23T09:00',
        temperature_2m: 16.4,
        apparent_temperature: 15.8,
        weather_code: 61,
        wind_speed_10m: 18.2,
        wind_gusts_10m: 33.5,
        precipitation: 0.4
      },
      current_units: {
        temperature_2m: '°C',
        apparent_temperature: '°C',
        wind_speed_10m: 'km/h',
        wind_gusts_10m: 'km/h',
        precipitation: 'mm'
      },
      daily: {
        time: ['2026-05-23'],
        weather_code: [61],
        temperature_2m_max: [18.2],
        temperature_2m_min: [11.7],
        precipitation_probability_max: [72],
        precipitation_sum: [3.1],
        wind_speed_10m_max: [24.6],
        sunrise: ['2026-05-23T05:34'],
        sunset: ['2026-05-23T21:40']
      },
      daily_units: {
        temperature_2m_max: '°C',
        temperature_2m_min: '°C',
        precipitation_probability_max: '%',
        precipitation_sum: 'mm',
        wind_speed_10m_max: 'km/h'
      }
    }, { locationName: 'Amsterdam' });

    assert.deepEqual(forecast, {
      location: 'Amsterdam',
      date: '2026-05-23',
      timezone: 'Europe/Amsterdam',
      condition: 'Rain',
      currentTemperature: '16.4 °C',
      feelsLike: '15.8 °C',
      high: '18.2 °C',
      low: '11.7 °C',
      precipitation: '3.1 mm',
      precipitationProbability: '72%',
      wind: '24.6 km/h',
      currentWind: '18.2 km/h',
      gusts: '33.5 km/h',
      currentPrecipitation: '0.4 mm',
      sunrise: '05:34',
      sunset: '21:40',
      observedAt: '2026-05-23T09:00'
    });
  });

  it('builds a combined daily briefing from Reuters and Open-Meteo responses', async () => {
    const responses = new Map([
      ['reuters', '<a href="/world/us/story-2026-05-23/">Reuters headline from today</a>'],
      ['openmeteo', {
        timezone: 'Europe/Amsterdam',
        current: {
          time: '2026-05-23T08:00',
          temperature_2m: 14,
          apparent_temperature: 13,
          weather_code: 3,
          wind_speed_10m: 11,
          wind_gusts_10m: 20,
          precipitation: 0
        },
        current_units: {
          temperature_2m: '°C',
          apparent_temperature: '°C',
          wind_speed_10m: 'km/h',
          wind_gusts_10m: 'km/h',
          precipitation: 'mm'
        },
        daily: {
          time: ['2026-05-23'],
          weather_code: [3],
          temperature_2m_max: [19],
          temperature_2m_min: [12],
          precipitation_probability_max: [20],
          precipitation_sum: [0],
          wind_speed_10m_max: [18],
          sunrise: ['2026-05-23T05:34'],
          sunset: ['2026-05-23T21:40']
        },
        daily_units: {
          temperature_2m_max: '°C',
          temperature_2m_min: '°C',
          precipitation_probability_max: '%',
          precipitation_sum: 'mm',
          wind_speed_10m_max: 'km/h'
        }
      }]
    ]);
    const fetchImpl = async (url) => {
      const key = String(url).includes('open-meteo') ? 'openmeteo' : 'reuters';
      return {
        ok: true,
        status: 200,
        text: async () => responses.get(key),
        json: async () => responses.get(key)
      };
    };

    const briefing = await buildDailyBriefing({ fetchImpl, now: new Date('2026-05-23T07:30:00Z') });

    assert.equal(briefing.generatedAt, '2026-05-23T07:30:00.000Z');
    assert.equal(briefing.headlines.length, 1);
    assert.equal(briefing.headlines[0].source, 'Reuters');
    assert.equal(briefing.weather.location, 'Amsterdam');
    assert.equal(briefing.weather.condition, 'Overcast');
    assert.equal(briefing.sources.openMeteo, 'https://open-meteo.com/');
    assert.equal(briefing.sources.reuters, 'https://www.reuters.com/');
  });

  it('geocodes an editable location before requesting the forecast', async () => {
    const requestedUrls = [];
    const responses = {
      geocoding: {
        results: [{
          name: 'Rotterdam',
          country_code: 'NL',
          latitude: 51.9244,
          longitude: 4.4777,
          timezone: 'Europe/Amsterdam'
        }]
      },
      reuters: '<a href="/world/europe/story-2026-05-23/">Reuters headline from Rotterdam</a>',
      openmeteo: {
        timezone: 'Europe/Amsterdam',
        current: {
          time: '2026-05-23T08:00',
          temperature_2m: 14,
          apparent_temperature: 13,
          weather_code: 3,
          wind_speed_10m: 11,
          wind_gusts_10m: 20,
          precipitation: 0
        },
        current_units: {
          temperature_2m: '°C',
          apparent_temperature: '°C',
          wind_speed_10m: 'km/h',
          wind_gusts_10m: 'km/h',
          precipitation: 'mm'
        },
        daily: {
          time: ['2026-05-23'],
          weather_code: [3],
          temperature_2m_max: [18],
          temperature_2m_min: [11],
          precipitation_probability_max: [12],
          precipitation_sum: [0],
          wind_speed_10m_max: [22],
          sunrise: ['2026-05-23T05:36'],
          sunset: ['2026-05-23T21:42']
        },
        daily_units: {
          temperature_2m_max: '°C',
          temperature_2m_min: '°C',
          precipitation_probability_max: '%',
          precipitation_sum: 'mm',
          wind_speed_10m_max: 'km/h'
        }
      }
    };
    const fetchImpl = async (url) => {
      requestedUrls.push(String(url));
      const key = String(url).includes('geocoding-api') ? 'geocoding' : String(url).includes('open-meteo') ? 'openmeteo' : 'reuters';
      return {
        ok: true,
        status: 200,
        text: async () => responses[key],
        json: async () => responses[key]
      };
    };

    const briefing = await buildDailyBriefing({ fetchImpl, locationQuery: 'Rotterdam' });

    assert.equal(briefing.weather.location, 'Rotterdam, NL');
    assert.ok(requestedUrls.some((url) => url.includes('geocoding-api.open-meteo.com') && url.includes('name=Rotterdam')));
    assert.ok(requestedUrls.some((url) => url.includes('latitude=51.9244') && url.includes('longitude=4.4777')));
  });
});
