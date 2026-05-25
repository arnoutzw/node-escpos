const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');

const MIME_TYPES = new Map([
  ['.html', 'text/html; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'],
  ['.svg', 'image/svg+xml; charset=utf-8']
]);

function createDevServer(options = {}) {
  const root = options.root || __dirname;
  const getDailyBriefing = options.getDailyBriefing || ((briefingOptions) => defaultGetDailyBriefing(briefingOptions, options.importDailyBriefing));
  const getPrintDailyBriefing = options.getPrintDailyBriefing || ((printOptions) => defaultPrintDailyBriefing(printOptions, options.importPrintDailyBriefing));

  return http.createServer(async (request, response) => {
    try {
      const url = new URL(request.url, 'http://127.0.0.1');
      if (url.pathname === '/api/daily-briefing') {
        await serveDailyBriefing(response, getDailyBriefing, url.searchParams.get('location'));
        return;
      }

      if (url.pathname === '/api/print-daily-briefing' && request.method === 'POST') {
        await servePrintDailyBriefing(response, getPrintDailyBriefing, request);
        return;
      }

      await serveStaticFile(response, root, url.pathname);
    } catch (error) {
      sendJson(response, 500, { error: error.message || String(error) });
    }
  });
}

async function serveDailyBriefing(response, getDailyBriefing, locationQuery) {
  const briefing = await getDailyBriefing({ locationQuery });
  sendJson(response, 200, briefing);
}

async function servePrintDailyBriefing(response, getPrintDailyBriefing, request) {
  try {
    const buffers = [];
    for await (const chunk of request) {
      buffers.push(chunk);
    }
    const rawBody = Buffer.concat(buffers).toString();
    const body = rawBody ? JSON.parse(rawBody) : {};
    const result = await getPrintDailyBriefing({
      locationQuery: body.locationQuery || null,
      printer: body.printer || {}
    });
    sendJson(response, 200, { sent: true, ...result });
  } catch (error) {
    sendJson(response, 500, { error: error.message || String(error) });
  }
}

async function serveStaticFile(response, root, pathname) {
  const requestedPath = pathname === '/' ? '/index.html' : pathname;
  const safePath = path.normalize(requestedPath).replace(/^(\.\.[/\\])+/, '');
  const filePath = path.join(root, safePath);
  const relativePath = path.relative(root, filePath);

  if (relativePath.startsWith('..') || path.isAbsolute(relativePath)) {
    sendText(response, 403, 'Forbidden');
    return;
  }

  try {
    const body = await fs.readFile(filePath);
    response.writeHead(200, {
      'Content-Type': MIME_TYPES.get(path.extname(filePath)) || 'application/octet-stream'
    });
    response.end(body);
  } catch (error) {
    if (error.code === 'ENOENT') {
      sendText(response, 404, 'Not found');
      return;
    }
    throw error;
  }
}

async function defaultGetDailyBriefing(options = {}, importDailyBriefing = () => import('./daily-briefing.js')) {
  const { getDailyBriefing } = await importDailyBriefing();
  return getDailyBriefing(options);
}

async function defaultPrintDailyBriefing(options = {}, importPrintDailyBriefing = () => import('./briefing-printer.js')) {
  const { printDailyBriefing } = await importPrintDailyBriefing();
  return printDailyBriefing(options);
}

function sendJson(response, statusCode, body) {
  response.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(body));
}

function sendText(response, statusCode, body) {
  response.writeHead(statusCode, { 'Content-Type': 'text/plain; charset=utf-8' });
  response.end(body);
}

if (require.main === module) {
  const port = Number(process.env.PORT) || 8765;
  createDevServer().listen(port, '127.0.0.1', () => {
    console.log(`Receipt Studio dev server listening at http://127.0.0.1:${port}/`);
  });
}

module.exports = {
  createDevServer
};
