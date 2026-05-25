import { DEFAULT_PRINTER, DEFAULT_PAPER } from './receipt-schema.js';
import { buildDailyBriefing } from './daily-briefing.js';
import { sendReceiptToPrinter } from './printer-client.js';

const HEADER_LINE = '═══ DAILY BRIEFING ═══';
const SECTION_CHAR = '-';

let blockIdCounter = 0;

function nextBlockId() {
  blockIdCounter += 1;
  return `brief-${blockIdCounter.toString(36).padStart(3, '0')}`;
}

export function buildBriefingReceipt(briefingData, options = {}) {
  const locationName = options.locationName || briefingData.weather?.location || 'Unknown';
  const generatedAt = formatTimestamp(briefingData.generatedAt);
  const blocks = [];

  blocks.push(textBlock('═══ DAILY BRIEFING ═══', { align: 'center', bold: true, width: 2, height: 2 }));
  blocks.push(textBlock(formatDateLine(briefingData.generatedAt, locationName), { align: 'center' }));
  blocks.push(dividerBlock());
  blocks.push(spacerBlock(1));

  const weather = briefingData.weather || {};
  const weatherLines = [
    `Weather now: ${weather.currentTemperature || 'n/a'}, ${weather.condition || 'n/a'}`,
    `Feels like: ${weather.feelsLike || 'n/a'}`,
    `High: ${weather.high || 'n/a'} / Low: ${weather.low || 'n/a'}`,
    `Precip: ${weather.precipitation || 'n/a'} (${weather.precipitationProbability || 'n/a'} chance)`,
    `Wind: ${weather.currentWind || 'n/a'}, gusts ${weather.gusts || 'n/a'}`,
    sunriseSunsetLine(weather)
  ];
  blocks.push(textBlock(weatherLines.join('\n'), { align: 'left' }));
  blocks.push(spacerBlock(1));
  blocks.push(dividerBlock());
  blocks.push(spacerBlock(1));

  const headlines = briefingData.headlines || [];
  blocks.push(textBlock('HEADLINES — Reuters', { align: 'center', bold: true }));
  blocks.push(dividerBlock());

  headlines.forEach((headline, index) => {
    blocks.push(textBlock(`${index + 1}. ${headline.title}`, { align: 'left' }));
  });

  blocks.push(spacerBlock(1));
  blocks.push(dividerBlock());
  blocks.push(textBlock(`Sources: Reuters, Open-Meteo`, { align: 'center' }));
  blocks.push(textBlock(`Generated: ${generatedAt}`, { align: 'center' }));

  return {
    version: 1,
    name: `Daily Briefing — ${locationName}`,
    printer: options.printer ? { ...DEFAULT_PRINTER, ...options.printer } : { ...DEFAULT_PRINTER },
    paper: { ...DEFAULT_PAPER },
    blocks
  };
}

export async function printDailyBriefing(options = {}) {
  const fetchImpl = options.fetchImpl || fetch;
  const locationQuery = options.locationQuery || null;

  const briefingData = await buildDailyBriefing({
    fetchImpl,
    locationQuery,
    now: options.now
  });

  const receipt = buildBriefingReceipt(briefingData, {
    locationName: briefingData.weather?.location,
    printer: options.printer
  });

  return sendReceiptToPrinter(receipt, options.transport);
}

function formatTimestamp(isoString) {
  if (!isoString) return 'n/a';
  try {
    const date = new Date(isoString);
    if (isNaN(date.getTime())) return isoString;
    return date.toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
  } catch {
    return isoString;
  }
}

function formatDateLine(isoString, locationName) {
  if (!isoString) return locationName;
  try {
    const date = new Date(isoString);
    if (isNaN(date.getTime())) return locationName;
    const dayName = date.toLocaleDateString('en-US', { weekday: 'short' });
    const monthDay = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    const year = date.getFullYear();
    return `${dayName}, ${monthDay} ${year} — ${locationName}`;
  } catch {
    return locationName;
  }
}

function sunriseSunsetLine(weather) {
  const sunrise = weather.sunrise || 'n/a';
  const sunset = weather.sunset || 'n/a';
  if (sunrise === 'n/a' && sunset === 'n/a') return 'Sunrise: n/a  Sunset: n/a';
  return `Sunrise: ${sunrise}  Sunset: ${sunset}`;
}

function textBlock(text, { align = 'left', bold = false, underline = false, width = 1, height = 1 } = {}) {
  return {
    id: nextBlockId(),
    type: 'text',
    text,
    align,
    bold,
    underline,
    width,
    height
  };
}

function dividerBlock() {
  return {
    id: nextBlockId(),
    type: 'divider',
    character: SECTION_CHAR
  };
}

function spacerBlock(lines = 1) {
  return {
    id: nextBlockId(),
    type: 'spacer',
    lines
  };
}

export { HEADER_LINE, SECTION_CHAR };
