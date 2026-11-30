import { formatPesos } from "@/lib/format";
import { describe, expect, it } from "vitest";

describe("formatPesos (src/lib/format.ts)", () => {
  it("formats integer pesos with a single space between the peso sign and amount", () => {
    expect(formatPesos(0)).toBe("₱ 0");
    expect(formatPesos(500)).toBe("₱ 500");
    expect(formatPesos(1000)).toBe("₱ 1,000");
    expect(formatPesos(10400)).toBe("₱ 10,400");
  });
});
