/**
 * ZATCA Phase-1 TLV (Tag-Length-Value) Base64 QR payload encoder & decoder.
 *
 * Scope note:
 * This utility generates the 5 mandatory Phase-1 fields required by ZATCA Fatoora
 * (Seller Name, VAT Number, ISO-8601 Timestamp, Total with VAT, VAT Total).
 * It is NOT a certified ZATCA Phase-2 cryptographic clearance integration
 * (Tags 6-9 XML hash, ECDSA signature, public key, and CSID stamp).
 */

export interface ZatcaPhase1Input {
  sellerName: string;
  vatNumber: string;
  timestamp: string | Date;
  totalWithVat: number | string;
  vatTotal: number | string;
}

export interface ZatcaTlvEntry {
  tag: number;
  value: string;
}

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder("utf-8", { fatal: true });

export function isValidSaudiVat(vatNumber: string): boolean {
  return /^3\d{13}3$/.test(vatNumber.trim());
}

function encodeTlvField(tag: number, rawValue: string): Uint8Array {
  if (!Number.isInteger(tag) || tag < 1 || tag > 255) {
    throw new Error(`Invalid TLV tag: ${tag}`);
  }
  const valueBytes = textEncoder.encode(rawValue);
  if (valueBytes.length > 255) {
    throw new Error(`TLV field ${tag} exceeds 255 UTF-8 bytes (${valueBytes.length})`);
  }
  const chunk = new Uint8Array(2 + valueBytes.length);
  chunk[0] = tag;
  chunk[1] = valueBytes.length;
  chunk.set(valueBytes, 2);
  return chunk;
}

function formatMoney(value: number | string): string {
  const num = typeof value === "number" ? value : Number.parseFloat(value);
  if (!Number.isFinite(num) || num < 0) {
    throw new Error(`Invalid invoice monetary value: ${String(value)}`);
  }
  return num.toFixed(2);
}

function formatTimestamp(timestamp: string | Date): string {
  const date = timestamp instanceof Date ? timestamp : new Date(timestamp);
  if (Number.isNaN(date.getTime())) {
    throw new Error(`Invalid invoice timestamp: ${String(timestamp)}`);
  }
  return date.toISOString().replace(/\.\d{3}Z$/, "Z");
}

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(bytes).toString("base64");
  }
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array {
  if (typeof Buffer !== "undefined") {
    return new Uint8Array(Buffer.from(base64, "base64"));
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function encodeZatcaPhase1Qr(input: ZatcaPhase1Input): string {
  const seller = input.sellerName.trim();
  const vat = input.vatNumber.trim();
  if (!seller) {
    throw new Error("Seller name is required for ZATCA QR");
  }
  if (!vat) {
    throw new Error("VAT registration number is required for ZATCA QR");
  }

  const parts = [
    encodeTlvField(1, seller),
    encodeTlvField(2, vat),
    encodeTlvField(3, formatTimestamp(input.timestamp)),
    encodeTlvField(4, formatMoney(input.totalWithVat)),
    encodeTlvField(5, formatMoney(input.vatTotal)),
  ];

  const totalLength = parts.reduce((sum, part) => sum + part.length, 0);
  const combined = new Uint8Array(totalLength);
  let offset = 0;
  for (const part of parts) {
    combined.set(part, offset);
    offset += part.length;
  }

  return bytesToBase64(combined);
}

export function decodeZatcaTlvQr(base64: string): ZatcaTlvEntry[] {
  const bytes = base64ToBytes(base64.trim());
  const entries: ZatcaTlvEntry[] = [];
  let offset = 0;

  while (offset < bytes.length) {
    if (offset + 2 > bytes.length) {
      throw new Error("Truncated TLV header");
    }
    const tag = bytes[offset];
    const length = bytes[offset + 1];
    offset += 2;
    if (offset + length > bytes.length) {
      throw new Error(`Truncated TLV value for tag ${tag}`);
    }
    const slice = bytes.subarray(offset, offset + length);
    entries.push({ tag, value: textDecoder.decode(slice) });
    offset += length;
  }

  return entries;
}
