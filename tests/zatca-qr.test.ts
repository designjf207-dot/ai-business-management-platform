import { describe, expect, it } from "vitest";
import {
  decodeZatcaTlvQr,
  encodeZatcaPhase1Qr,
  isValidSaudiVat,
} from "../src/lib/zatca-qr";

describe("ZATCA Phase-1 TLV Base64 QR utility", () => {
  it("encodes Arabic multi-byte seller names with exact UTF-8 byte lengths and round-trips", () => {
    const encoded = encodeZatcaPhase1Qr({
      sellerName: "مؤسسة نور الهدى للتصميم",
      vatNumber: "300000000000003",
      timestamp: "2027-01-01T10:30:00Z",
      totalWithVat: 1150,
      vatTotal: "150.00",
    });

    const decoded = decodeZatcaTlvQr(encoded);
    expect(decoded).toEqual([
      { tag: 1, value: "مؤسسة نور الهدى للتصميم" },
      { tag: 2, value: "300000000000003" },
      { tag: 3, value: "2027-01-01T10:30:00Z" },
      { tag: 4, value: "1150.00" },
      { tag: 5, value: "150.00" },
    ]);
  });

  it("validates 15-digit Saudi VAT format starting and ending with 3", () => {
    expect(isValidSaudiVat("300000000000003")).toBe(true);
    expect(isValidSaudiVat("312345678901233")).toBe(true);
    expect(isValidSaudiVat("200000000000003")).toBe(false);
    expect(isValidSaudiVat("30000000000003")).toBe(false);
  });

  it("rejects fields exceeding 255 UTF-8 bytes and invalid amounts", () => {
    expect(() =>
      encodeZatcaPhase1Qr({
        sellerName: "أ".repeat(130), // 260 UTF-8 bytes
        vatNumber: "300000000000003",
        timestamp: "2027-01-01T10:30:00Z",
        totalWithVat: 100,
        vatTotal: 15,
      }),
    ).toThrow(/exceeds 255 UTF-8 bytes/);

    expect(() =>
      encodeZatcaPhase1Qr({
        sellerName: "JF Design",
        vatNumber: "300000000000003",
        timestamp: "2027-01-01T10:30:00Z",
        totalWithVat: -10,
        vatTotal: 0,
      }),
    ).toThrow(/Invalid invoice monetary value/);
  });
});
