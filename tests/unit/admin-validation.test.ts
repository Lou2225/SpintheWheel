import {
  adminCreateInviteSchema,
  adminEventFormSchema,
  adminInviteMessageSchema,
  adminPayoutRefSchema,
  adminPrizeWedgeSchema,
  sanitizeIntegerInput,
  sanitizeInviteCodeInput,
  sanitizePercentInput,
} from "@/lib/validation/admin";
import { describe, expect, it } from "vitest";

describe("admin input sanitizers", () => {
  it("strips non-digits and enforces maxDigits in sanitizeIntegerInput", () => {
    expect(sanitizeIntegerInput("₱ 12,345abc")).toBe("12345");
    expect(sanitizeIntegerInput("1234567890", 6)).toBe("123456");
    expect(sanitizeIntegerInput("-500")).toBe("500");
  });

  it("allows at most one decimal point and two decimal places in sanitizePercentInput", () => {
    expect(sanitizePercentInput("25.5%")).toBe("25.5");
    expect(sanitizePercentInput("12.345.67")).toBe("12.34");
    expect(sanitizePercentInput("abc99.99")).toBe("99.99");
    expect(sanitizePercentInput("1000")).toBe("100");
  });

  it("uppercases and strips invalid symbols in sanitizeInviteCodeInput", () => {
    expect(sanitizeInviteCodeInput("ab12-cd34!")).toBe("AB12-CD34");
    expect(sanitizeInviteCodeInput("1234567890123456")).toBe("1234567890123");
  });
});

describe("adminEventFormSchema", () => {
  it("accepts a valid event payload", () => {
    const res = adminEventFormSchema.safeParse({
      status: "live",
      budgetCapPhp: 5000,
      titleEn: "Pasko 2026 Aguinaldo Wheel",
      titleFil: "Pasko 2026 Gulong ng Biyaya",
      wallTitleEn: "Wall of Blessings",
      subtitleEn: "Enter your details below to spin!",
      endsDate: "2026-12-31",
    });
    expect(res.success).toBe(true);
  });

  it("rejects short titles, HTML tags, negative budgets, and malformed dates", () => {
    expect(
      adminEventFormSchema.safeParse({
        status: "draft",
        budgetCapPhp: 0,
        titleEn: "A",
      }).success,
    ).toBe(false);

    expect(
      adminEventFormSchema.safeParse({
        status: "draft",
        budgetCapPhp: 500,
        titleEn: "<script>alert(1)</script>",
      }).success,
    ).toBe(false);

    expect(
      adminEventFormSchema.safeParse({
        status: "draft",
        budgetCapPhp: -100,
        titleEn: "Valid Event",
      }).success,
    ).toBe(false);

    expect(
      adminEventFormSchema.safeParse({
        status: "draft",
        budgetCapPhp: 1000,
        titleEn: "Valid Event",
        endsDate: "12/31/2026",
      }).success,
    ).toBe(false);
  });
});

describe("adminPrizeWedgeSchema", () => {
  const baseWedge = {
    id: "w-1",
    rewardType: "cash" as const,
    tierName: "Gold Tier",
    label: "₱ 500 Cash Reward",
    amountPhp: 500,
    weight: 25,
    stockRemaining: 10,
    color: "#E5B84B",
    isActive: true,
  };

  it("accepts a valid active cash wedge and non-cash wedges with 0 amount", () => {
    expect(adminPrizeWedgeSchema.safeParse(baseWedge).success).toBe(true);
    expect(
      adminPrizeWedgeSchema.safeParse({
        ...baseWedge,
        rewardType: "try_again",
        amountPhp: 0,
        stockRemaining: null,
      }).success,
    ).toBe(true);
  });

  it("rejects active cash wedges with 0 amountPhp", () => {
    const res = adminPrizeWedgeSchema.safeParse({ ...baseWedge, amountPhp: 0 });
    expect(res.success).toBe(false);
    if (!res.success) {
      expect(res.error.issues[0]?.path).toEqual(["amountPhp"]);
    }
  });

  it("rejects invalid hex colors, weights > 100, and HTML in labels", () => {
    expect(adminPrizeWedgeSchema.safeParse({ ...baseWedge, color: "gold" }).success).toBe(false);
    expect(adminPrizeWedgeSchema.safeParse({ ...baseWedge, weight: 101 }).success).toBe(false);
    expect(adminPrizeWedgeSchema.safeParse({ ...baseWedge, label: "<b>Win</b>" }).success).toBe(
      false,
    );
  });
});

describe("adminCreateInviteSchema", () => {
  it("accepts blank optional fields or valid custom codes and ISO dates", () => {
    expect(adminCreateInviteSchema.safeParse({}).success).toBe(true);
    expect(
      adminCreateInviteSchema.safeParse({
        nicknameHint: "Pia Santos",
        customCode: "PASKO-2026",
        expiresDate: "2026-12-30",
      }).success,
    ).toBe(true);
  });

  it("rejects too-short custom codes and HTML tags in nickname", () => {
    expect(adminCreateInviteSchema.safeParse({ customCode: "ABC" }).success).toBe(false);
    expect(adminCreateInviteSchema.safeParse({ nicknameHint: "<img src=x>" }).success).toBe(false);
    expect(adminCreateInviteSchema.safeParse({ expiresDate: "Dec 30" }).success).toBe(false);
  });
});

describe("adminInviteMessageSchema & adminPayoutRefSchema", () => {
  it("validates invite message length bounds", () => {
    expect(adminInviteMessageSchema.safeParse("Hi!").success).toBe(false);
    expect(adminInviteMessageSchema.safeParse("You are invited to spin!").success).toBe(true);
    expect(adminInviteMessageSchema.safeParse("a".repeat(601)).success).toBe(false);
  });

  it("validates payout reference allowed characters and max length", () => {
    expect(adminPayoutRefSchema.safeParse("").success).toBe(true);
    expect(adminPayoutRefSchema.safeParse("GC-904812731 #1").success).toBe(true);
    expect(adminPayoutRefSchema.safeParse("<script>").success).toBe(false);
    expect(adminPayoutRefSchema.safeParse("A".repeat(49)).success).toBe(false);
  });
});
