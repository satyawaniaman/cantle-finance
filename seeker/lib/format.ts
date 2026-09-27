// Display formatting for prices.
//
// Thousands are always grouped, so "4368.73" reads as "4,368.73" rather than a
// price a reader has to count digits on.
//
// Grouping is pinned to en-US rather than the viewer's locale. Every other
// figure in the app is written that way, and a locale that groups with periods
// would disagree with them on screen. It also keeps the server and client
// renders identical, which a locale-dependent string does not.

export function formatUsdPrice(price: number, subDollarDigits = 4): string {
  // Below a dollar the cents are not the interesting digits, so the caller
  // decides how many to keep.
  const digits = price >= 1 ? 2 : subDollarDigits
  return price.toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
}
