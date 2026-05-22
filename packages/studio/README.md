# ESC/POS Receipt Studio

Electron front-end for composing POS-80 receipts and sending them to a network ESC/POS printer.

## Run

From the repository root:

```bash
npm install --prefix packages/studio
npm run studio
```

The default printer target is `192.168.2.100:9100`.

## Test

```bash
npm run studio:test
```

## MCP Server

```bash
npm run studio:mcp
```

The stdio MCP server exposes tools for creating a default receipt, validating receipt JSON, encoding ESC/POS bytes, and sending a receipt to the configured network printer. Physical printer writes require `confirmSend: true`.

## Build macOS Artifacts

```bash
npm run studio:build:mac
```

The build writes unsigned local macOS artifacts to `packages/studio/dist/`.

## Current Receipt Blocks

- Text blocks with alignment, bold, underline, and ESC/POS size controls
- Standard itemization with quantity, unit price, subtotal, tax, and total
- Divider and spacer blocks
- Linear barcodes: UPC-A, UPC-E, EAN-13, EAN-8, Code 39, ITF, Codabar/NW7, Code 93, Code 128
- QR codes
