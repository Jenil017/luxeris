// Real customer reviews only — never write these yourself. Add one entry per
// review a customer actually sent (WhatsApp, email, Instagram, Flipkart), in
// their own words. Hinglish and Gujlish are welcome: keep the text as written.
// Ratings shown on the site and in search results are computed from this list,
// so an empty list shows "No reviews yet" instead of made-up numbers.
//
// Example:
//   "pomegranate-night-cream-retinol-bakuchiol": [
//     {
//       author: "Riya P.",
//       city: "Surat",
//       rating: 5,
//       date: "2027-01",
//       body: "Cream bahu j smooth che, 2 week ma skin soft lagi.",
//       source: "WhatsApp",
//     },
//   ],

export interface Review {
  /** First name + initial, as the customer agreed to be shown. */
  author: string;
  city?: string;
  rating: 1 | 2 | 3 | 4 | 5;
  /** Month the review was received, "YYYY-MM". */
  date: string;
  body: string;
  /** Where the review came from, shown as "via WhatsApp". */
  source?: string;
}

export interface ReviewSummary {
  average: number;
  count: number;
}

const REVIEWS: Record<string, Review[]> = {};

export function getReviews(slug: string): Review[] {
  return REVIEWS[slug] ?? [];
}

export function summarize(reviews: Review[]): ReviewSummary | null {
  if (!reviews.length) return null;
  const total = reviews.reduce((sum, r) => sum + r.rating, 0);
  return { average: Math.round((total / reviews.length) * 10) / 10, count: reviews.length };
}

/** Newest reviews across every product, for the home page. */
export function latestReviews(limit: number): (Review & { slug: string })[] {
  return Object.entries(REVIEWS)
    .flatMap(([slug, list]) => list.map((r) => ({ ...r, slug })))
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, limit);
}

/** "2027-01" → "Jan 2027". */
export function reviewMonth(date: string): string {
  const [y, m] = date.split("-").map(Number);
  if (!y || !m) return date;
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-IN", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}
