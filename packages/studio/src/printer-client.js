import net from 'node:net';

import { buildEscposJob } from './escpos-encoder.js';

const TRANSIENT_PRINTER_ERROR_CODES = new Set([
  'EHOSTUNREACH',
  'ENETUNREACH',
  'ETIMEDOUT',
  'ECONNRESET'
]);

export async function sendReceiptToPrinter(receipt, transport = tcpEscposTransport) {
  const payload = buildEscposJob(receipt);
  const target = {
    host: receipt.printer.host,
    port: Number(receipt.printer.port),
    timeoutMs: Number(receipt.printer.timeoutMs) || 8000
  };
  const result = await sendWithTransientRetry(target, payload, transport);

  return {
    bytesWritten: payload.length,
    ...result,
    target
  };
}

async function sendWithTransientRetry(target, payload, transport) {
  try {
    return await transport(target, payload);
  } catch (error) {
    if (!isTransientPrinterError(error)) {
      throw error;
    }
    await delay(500);
    return transport(target, payload);
  }
}

function isTransientPrinterError(error) {
  return TRANSIENT_PRINTER_ERROR_CODES.has(error?.code);
}

function delay(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export function tcpEscposTransport(target, payload) {
  return new Promise((resolve, reject) => {
    const socket = net.createConnection({
      host: target.host,
      port: target.port
    });
    let settled = false;

    const timeout = setTimeout(() => {
      fail(new Error(`Printer connection timed out after ${target.timeoutMs}ms.`));
      socket.destroy();
    }, target.timeoutMs);

    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      resolve(result);
    };

    const fail = (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      reject(error);
    };

    socket.once('error', fail);
    socket.once('connect', () => {
      const buffer = Buffer.from(payload);
      socket.write(buffer, (error) => {
        if (error) {
          fail(error);
          return;
        }
        socket.end();
        finish({ bytesWritten: buffer.length });
      });
    });
  });
}
