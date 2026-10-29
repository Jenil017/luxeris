import Stars from "./stars";
import { CheckIcon } from "@lux/ui/icons";
import type { Review } from "@lux/core/reviews";

export default function Reviews({
  rating,
  count,
  reviews,
}: {
  rating: number;
  count: number;
  reviews: Review[];
}) {
  if (!reviews.length) return null;

  return (
    <section id="reviews" className="mt-20 border-t border-line pt-12">
      <div className="grid gap-8 md:grid-cols-[260px_1fr]">
        <div className="md:sticky md:top-28 md:self-start">
          <h2 className="font-display text-3xl">Reviews</h2>
          <div className="mt-4 flex items-end gap-3">
            <span className="font-display text-5xl leading-none">
              {rating.toFixed(1)}
            </span>
            <div className="pb-1">
              <Stars rating={rating} showNumber={false} size={18} />
              <p className="mt-1 text-sm text-muted">{count} reviews</p>
            </div>
          </div>
        </div>

        <ul className="space-y-6">
          {reviews.map((r, i) => (
            <li key={i} className="border-b border-line pb-6 last:border-0">
              <div className="flex items-center justify-between gap-3">
                <Stars rating={r.rating} showNumber={false} size={14} />
                <span className="text-xs text-muted">{r.date}</span>
              </div>
              <h3 className="mt-2 font-medium">{r.title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-muted">{r.body}</p>
              <p className="mt-2 flex items-center gap-1.5 text-xs text-muted">
                {r.author}
                {r.verified ? (
                  <span className="inline-flex items-center gap-0.5 text-leaf">
                    <CheckIcon size={12} /> Verified buyer
                  </span>
                ) : null}
              </p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
