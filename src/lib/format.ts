const phpCurrencyFormatter = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  maximumFractionDigits: 0,
});

/**
 * Formats integer Philippine Pesos with a space between the peso sign and number (`₱ 1,000`).
 */
export function formatPesos(amount: number): string {
  return phpCurrencyFormatter.format(amount).replace(/^₱\s?/, "₱ ");
}
