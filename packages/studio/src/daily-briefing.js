const DEFAULT_LOCATION = {
  name: process.env.BRIEFING_LOCATION_NAME || 'Amsterdam',
  latitude: Number(process.env.BRIEFING_LATITUDE) || 52.3676,
  longitude: Number(process.env.BRIEFING_LONGITUDE) || 4.9041
};

const DEFAULT_REUTERS_URL = process.env.REUTERS_HEADLINES_URL || 'https://www.reutersagency.com/en/reutersbest/reuters-best-rss-feeds/';
const REUTERS_ORIGIN = 'https://www.reuters.com';
const OPEN_METEO_SOURCE = 'https://open-meteo.com/';
const REUTERS_SOURCE = 'https://www.reuters.com/';

const WEATHER_CODE_LABELS = new Map([
  [0, 'Clear'],
  [1, 'Mainly clear'],
  [2, 'Partly cloudy'],
  [3, 'Overcast'],
  [45, 'Fog'],
  [48, 'Freezing fog'],
  [51, 'Light drizzle'],
  [53, 'Drizzle'],
  [55, 'Dense drizzle'],
  [56, 'Freezing drizzle'],
  [57, 'Freezing drizzle'],
  [61, 'Rain'],
  [63, 'Rain'],
  [65, 'Heavy rain'],
  [66, 'Freezing rain'],
  [67, 'Freezing rain'],
  [71, 'Snow'],
  [73, 'Snow'],
  [75, 'Heavy snow'],
  [77, 'Snow grains'],
  [80, 'Rain showers'],
  [81, 'Rain showers'],
  [82, 'Violent rain showers'],
  [85, 'Snow showers'],
  [86, 'Heavy snow showers'],
  [95, 'Thunderstorm'],
  [96, 'Thunderstorm with hail'],
  [99, 'Thunderstorm with hail']
]);

export async function buildDailyBriefing(options = {}) {
  const fetchImpl = options.fetchImpl || fetch;
  const now = options.now || new Date();
  const location = await resolveBriefingLocation(fetchImpl, options);
  const reutersUrl = options.reutersUrl || DEFAULT_REUTERS_URL;

  const [reutersResponse, openMeteoResponse] = await Promise.all([
    fetchText(fetchImpl, reutersUrl),
    fetchJson(fetchImpl, buildOpenMeteoForecastUrl(location))
  ]);

  return {
    generatedAt: now.toISOString(),
    headlines: parseReutersHeadlines(reutersResponse, { limit: 8 }),
    weather: summarizeOpenMeteoForecast(openMeteoResponse, { locationName: location.name }),
    sources: {
      reuters: REUTERS_SOURCE,
      openMeteo: OPEN_METEO_SOURCE
    }
  };
}

export { buildDailyBriefing as getDailyBriefing };

export async function resolveBriefingLocation(fetchImpl, options = {}) {
  if (options.location) return options.location;
  const query = String(options.locationQuery || '').trim();
  if (!query || query.toLowerCase() === DEFAULT_LOCATION.name.toLowerCase()) return DEFAULT_LOCATION;

  const response = await fetchImpl(buildOpenMeteoGeocodingUrl(query));
  assertOk(response, 'Open-Meteo geocoding');
  const payload = await response.json();
  const result = payload.results?.[0];
  if (!result) throw new Error(`No Open-Meteo location found for "${query}".`);

  return {
    name: [result.name, result.country_code].filter(Boolean).join(', '),
    latitude: result.latitude,
    longitude: result.longitude
  };
}

export function buildOpenMeteoGeocodingUrl(query) {
  const url = new URL('https://geocoding-api.open-meteo.com/v1/search');
  url.searchParams.set('name', query);
  url.searchParams.set('count', '1');
  url.searchParams.set('language', 'en');
  url.searchParams.set('format', 'json');
  return url;
}

export function buildOpenMeteoForecastUrl(location = DEFAULT_LOCATION) {
  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.searchParams.set('latitude', String(location.latitude));
  url.searchParams.set('longitude', String(location.longitude));
  url.searchParams.set('current', [
    'temperature_2m',
    'apparent_temperature',
    'weather_code',
    'wind_speed_10m',
    'wind_gusts_10m',
    'precipitation'
  ].join(','));
  url.searchParams.set('daily', [
    'weather_code',
    'temperature_2m_max',
    'temperature_2m_min',
    'precipitation_probability_max',
    'precipitation_sum',
    'wind_speed_10m_max',
    'sunrise',
    'sunset'
  ].join(','));
  url.searchParams.set('forecast_days', '1');
  url.searchParams.set('timezone', 'auto');
  return url;
}

export function parseReutersHeadlines(markup, options = {}) {
  const limit = options.limit || 8;
  const candidates = [
    ...parseRssItems(markup),
    ...parseJsonHeadlines(markup),
    ...parseArticleAnchors(markup),
    ...parseAnchors(markup)
  ];
  const seen = new Set();
  const headlines = [];

  for (const candidate of candidates) {
    const normalized = normalizeHeadline(candidate);
    if (!normalized || seen.has(normalized.url)) continue;
    seen.add(normalized.url);
    headlines.push(normalized);
    if (headlines.length >= limit) break;
  }

  return headlines;
}

export function summarizeOpenMeteoForecast(payload, options = {}) {
  const current = payload.current || {};
  const currentUnits = payload.current_units || {};
  const daily = payload.daily || {};
  const dailyUnits = payload.daily_units || {};
  const dailyWeatherCode = first(daily.weather_code);
  const currentWeatherCode = current.weather_code;
  const weatherCode = dailyWeatherCode ?? currentWeatherCode;

  return {
    location: options.locationName || DEFAULT_LOCATION.name,
    date: first(daily.time) || null,
    timezone: payload.timezone || 'auto',
    condition: WEATHER_CODE_LABELS.get(Number(weatherCode)) || 'Mixed conditions',
    currentTemperature: formatMeasurement(current.temperature_2m, currentUnits.temperature_2m),
    feelsLike: formatMeasurement(current.apparent_temperature, currentUnits.apparent_temperature),
    high: formatMeasurement(first(daily.temperature_2m_max), dailyUnits.temperature_2m_max),
    low: formatMeasurement(first(daily.temperature_2m_min), dailyUnits.temperature_2m_min),
    precipitation: formatMeasurement(first(daily.precipitation_sum), dailyUnits.precipitation_sum),
    precipitationProbability: formatMeasurement(first(daily.precipitation_probability_max), dailyUnits.precipitation_probability_max),
    wind: formatMeasurement(first(daily.wind_speed_10m_max), dailyUnits.wind_speed_10m_max),
    currentWind: formatMeasurement(current.wind_speed_10m, currentUnits.wind_speed_10m),
    gusts: formatMeasurement(current.wind_gusts_10m, currentUnits.wind_gusts_10m),
    currentPrecipitation: formatMeasurement(current.precipitation, currentUnits.precipitation),
    sunrise: formatClock(first(daily.sunrise)),
    sunset: formatClock(first(daily.sunset)),
    observedAt: current.time || null
  };
}

async function fetchText(fetchImpl, url) {
  const response = await fetchImpl(url);
  assertOk(response, url);
  return response.text();
}

async function fetchJson(fetchImpl, url) {
  const response = await fetchImpl(url);
  assertOk(response, url);
  return response.json();
}

function assertOk(response, url) {
  if (!response?.ok) {
    throw new Error(`Briefing request failed for ${url}: HTTP ${response?.status || 'unknown'}`);
  }
}

function parseRssItems(markup) {
  return [...String(markup || '').matchAll(/<item\b[\s\S]*?<\/item>/gi)].map((match) => {
    const item = match[0];
    return {
      title: textFromTag(item, 'title'),
      url: textFromTag(item, 'link'),
      publishedAt: textFromTag(item, 'pubDate') || null
    };
  });
}

function parseJsonHeadlines(markup) {
  const text = String(markup || '');
  const candidates = [];
  const titleThenUrl = /"(?:title|headline)"\s*:\s*"([^"]{16,})"[\s\S]{0,700}?"(?:canonical_url|url|href)"\s*:\s*"([^"]+)"/g;
  const urlThenTitle = /"(?:canonical_url|url|href)"\s*:\s*"([^"]+)"[\s\S]{0,700}?"(?:title|headline)"\s*:\s*"([^"]{16,})"/g;

  for (const match of text.matchAll(titleThenUrl)) {
    candidates.push({ title: decodeJsonString(match[1]), url: decodeJsonString(match[2]), publishedAt: publishedNear(text, match.index) });
  }

  for (const match of text.matchAll(urlThenTitle)) {
    candidates.push({ title: decodeJsonString(match[2]), url: decodeJsonString(match[1]), publishedAt: publishedNear(text, match.index) });
  }

  return candidates;
}

function parseArticleAnchors(markup) {
  return [...String(markup || '').matchAll(/<article\b[\s\S]*?<\/article>/gi)]
    .flatMap((match) => parseAnchors(match[0], extractDatetime(match[0])));
}

function parseAnchors(markup, publishedAt = null) {
  return [...String(markup || '').matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)].map((match) => ({
    title: stripTags(match[2]),
    url: match[1],
    publishedAt
  }));
}

function normalizeHeadline(candidate) {
  const title = cleanText(candidate.title);
  const url = normalizeReutersUrl(candidate.url);
  if (!title || title.length < 16 || !url) return null;
  return {
    title,
    url,
    source: 'Reuters',
    publishedAt: candidate.publishedAt || null
  };
}

function normalizeReutersUrl(value) {
  const raw = cleanText(value);
  if (!raw) return null;
  let url;
  try {
    url = new URL(raw, REUTERS_ORIGIN);
  } catch {
    return null;
  }
  if (url.hostname === 'reutersbest.com' || url.hostname === 'www.reutersbest.com') return url.href;
  if (url.hostname !== 'www.reuters.com' && url.hostname !== 'reuters.com') return null;
  if (!/20\d{2}-\d{2}-\d{2}/.test(url.pathname) && !/\/20\d{2}\/\d{2}\/\d{2}\//.test(url.pathname)) return null;
  return url.href;
}

function publishedNear(text, index = 0) {
  const nearby = text.slice(Math.max(0, index - 500), index + 900);
  return extractDatetime(nearby);
}

function extractDatetime(markup) {
  const timeMatch = String(markup || '').match(/<time\b[^>]*datetime="([^"]+)"/i);
  if (timeMatch) return decodeHtml(timeMatch[1]);
  const jsonMatch = String(markup || '').match(/"(?:published_time|publishedAt|datePublished)"\s*:\s*"([^"]+)"/i);
  return jsonMatch ? decodeJsonString(jsonMatch[1]) : null;
}

function textFromTag(markup, tagName) {
  const match = String(markup || '').match(new RegExp(`<${tagName}\\b[^>]*>([\\s\\S]*?)<\\/${tagName}>`, 'i'));
  return match ? stripTags(match[1]) : '';
}

function stripTags(value) {
  return decodeHtml(String(value || '').replaceAll('<![CDATA[', '').replaceAll(']]>', '').replace(/<[^>]+>/g, ' '));
}

function cleanText(value) {
  return decodeHtml(String(value || '').replace(/\s+/g, ' ').trim());
}

function decodeJsonString(value) {
  try {
    return JSON.parse(`"${String(value).replace(/"/g, '\\"')}"`);
  } catch {
    return value;
  }
}

function decodeHtml(value) {
  return String(value || '')
    .replaceAll('&amp;', '&')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&#039;', "'")
    .replaceAll('&apos;', "'");
}

function first(value) {
  return Array.isArray(value) ? value[0] : value;
}

function formatMeasurement(value, unit = '') {
  if (value === undefined || value === null || Number.isNaN(Number(value))) return 'n/a';
  if (unit === '%') return `${Number(value).toLocaleString('en-US', { maximumFractionDigits: 1 })}%`;
  const suffix = unit ? ` ${unit}` : '';
  return `${Number(value).toLocaleString('en-US', { maximumFractionDigits: 1 })}${suffix}`;
}

function formatClock(value) {
  if (!value) return null;
  const match = String(value).match(/T(\d{2}:\d{2})/);
  return match ? match[1] : String(value);
}
