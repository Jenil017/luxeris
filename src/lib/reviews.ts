// Placeholder reviews. Swap in real customer reviews before launch, or wire
// to a reviews source. Keyed by product slug.

export interface Review {
  author: string;
  rating: number;
  date: string;
  title: string;
  body: string;
  verified?: boolean;
}

const REVIEWS: Record<string, Review[]> = {
  "pomegranate-night-cream-retinol-bakuchiol": [
    {
      author: "Ananya R.",
      rating: 5,
      date: "Apr 2026",
      title: "Skin feels smoother in 2 weeks",
      body: "Gentle enough for my sensitive skin and I've noticed my texture looking much more even. No irritation at all.",
      verified: true,
    },
    {
      author: "Meera S.",
      rating: 5,
      date: "Mar 2026",
      title: "Worth every rupee",
      body: "Rich but absorbs fast. Wake up with plump, glowing skin. Repurchasing for sure.",
      verified: true,
    },
    {
      author: "Karthik V.",
      rating: 4,
      date: "Mar 2026",
      title: "Good results, lovely finish",
      body: "Started slow as suggested. A month in and fine lines around my eyes look softer.",
      verified: true,
    },
  ],
  "pomegranate-night-cream-classic": [
    {
      author: "Priya N.",
      rating: 5,
      date: "Apr 2026",
      title: "My winter staple",
      body: "So nourishing without feeling greasy. My dry patches are gone.",
      verified: true,
    },
    {
      author: "Sneha T.",
      rating: 4,
      date: "Feb 2026",
      title: "Lovely everyday cream",
      body: "Light pomegranate scent, sinks in beautifully. Great value.",
      verified: true,
    },
  ],
  "pomegranate-youth-renewal-night-cream": [
    {
      author: "Divya M.",
      rating: 5,
      date: "Apr 2026",
      title: "Radiance boost",
      body: "The 100g pack lasts ages. Skin looks brighter and more refined.",
      verified: true,
    },
    {
      author: "Aisha K.",
      rating: 4,
      date: "Mar 2026",
      title: "Gentle retinol",
      body: "First retinol that didn't make me peel. Building up slowly and loving it.",
      verified: true,
    },
  ],
  "rosemary-hair-growth-shampoo": [
    {
      author: "Rahul D.",
      rating: 5,
      date: "Apr 2026",
      title: "Less hair fall already",
      body: "Three weeks in and noticeably less shedding in the shower. Smells amazing too.",
      verified: true,
    },
    {
      author: "Pooja G.",
      rating: 4,
      date: "Mar 2026",
      title: "Hair feels thicker",
      body: "Doesn't dry out my scalp like other rosemary shampoos. The pack of 2 is great value.",
      verified: true,
    },
    {
      author: "Nikhil B.",
      rating: 5,
      date: "Feb 2026",
      title: "Switched the whole family",
      body: "Gentle and effective. We all use it now.",
      verified: true,
    },
  ],
  "magic-bubble-drain-toilet-cleaner-tablets": [
    {
      author: "Sunita P.",
      rating: 5,
      date: "Apr 2026",
      title: "So easy and effective",
      body: "Drop, fizz, flush. My drains are finally odour-free. The lemon scent is fresh.",
      verified: true,
    },
    {
      author: "Arjun L.",
      rating: 4,
      date: "Mar 2026",
      title: "No more scrubbing",
      body: "Works well for weekly maintenance. Great value pack.",
      verified: true,
    },
  ],
};

export interface FeaturedTestimonial extends Review {
  product: string;
}

export const FEATURED_TESTIMONIALS: FeaturedTestimonial[] = [
  {
    author: "Ananya R.",
    rating: 5,
    date: "Apr 2026",
    title: "Skin feels smoother in 2 weeks",
    body: "Gentle enough for my sensitive skin and my texture looks much more even. No irritation at all.",
    product: "Pomegranate Night Cream",
    verified: true,
  },
  {
    author: "Rahul D.",
    rating: 5,
    date: "Apr 2026",
    title: "Less hair fall already",
    body: "Three weeks in and noticeably less shedding in the shower. Smells amazing too.",
    product: "Rosemary Hair Growth Shampoo",
    verified: true,
  },
  {
    author: "Sunita P.",
    rating: 5,
    date: "Apr 2026",
    title: "So easy and effective",
    body: "Drop, fizz, flush. My drains are finally odour-free and the lemon scent is fresh.",
    product: "Drain & Toilet Cleaner Tablets",
    verified: true,
  },
];

export function getReviews(slug: string): Review[] {
  return REVIEWS[slug] ?? [];
}
