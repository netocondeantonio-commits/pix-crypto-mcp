import { describe, expect, it } from "vitest";
import {
  assertPositiveCents,
  centsToMinorUnits,
  feeFromBps,
  formatBrlFromCents,
  mulDivFloor,
} from "../src/money.js";

describe("integer-cents math", () => {
  it("formats BRL from integer cents without floating-point reais", () => {
    expect(formatBrlFromCents(0)).toBe("R$ 0.00");
    expect(formatBrlFromCents(1)).toBe("R$ 0.01");
    expect(formatBrlFromCents(1000)).toBe("R$ 10.00");
    expect(formatBrlFromCents(123456)).toBe("R$ 1234.56");
  });

  it("rejects floats and unsafe integers", () => {
    expect(() => assertPositiveCents(10.01)).toThrow(/integer/);
    expect(() => assertPositiveCents(Number.NaN)).toThrow(/integer/);
    expect(() => assertPositiveCents(0)).toThrow(/greater than zero/);
  });

  it("computes fees and minor units with integer arithmetic", () => {
    expect(feeFromBps(10_000, 100)).toBe(100);
    expect(feeFromBps(1, 100)).toBe(1);
    expect(centsToMinorUnits(150, 8)).toBe("150000000");
    expect(mulDivFloor(550n, 100_000_000n, 550n)).toBe(100_000_000n);
  });
});
