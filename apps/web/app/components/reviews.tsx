import Stars from "./stars";
import { hasWhatsapp, whatsappLink } from "@lux/core/store";
import { useStore } from "~/lib/store";
import { reviewMonth, type Review, type ReviewSummary } from "@lux/core/reviews";

export default function Reviews({
  productName,
  summary,
  reviews,
}: {
  productName: string;
  summary: ReviewSummary | null;
  reviews: Review[];
}) {
  const { whatsapp } = useStore();
  const askLink = hasWhatsapp(whatsapp) ? whatsappLink(whatsapp, `Review for ${productName}: `) : null;

  return (
    <section id="reviews" aria-labelledby="reviews-title" className="mt-20 border-t border-line pt-12">
      <div className="grid gap-8 md:grid-cols-[280px_1fr] md:gap-12">
        <div className="md:sticky md:top-32 md:self-start">
          <h2 id="reviews-title" className="text-section">
            Reviews
          </h2>
          {summary ? (
            <div className="mt-5 flex items-end gap-3">
              <span className="font-display text-6xl leading-none tabular-nums">
                {summary.average.toFixed(1)}
              </span>
              <div className="pb-1">
                <Stars rating={summary.average} showNumber={false} size={18} />
                <p className="mt-1 text-sm text-muted">
                  {summary.count} {summary.count === 1 ? "review" : "reviews"}
                </p>
              </div>
            </div>
          ) : null}
          {askLink ? (
            <a
              href={askLink}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-6 inline-flex min-h-11 items-center rounded-full border border-ink/20 px-5 text-sm font-medium transition-colors hover:border-primary hover:text-primary"
            >
              Used it? Send us your review
            </a>
          ) : null}
        </div>

        {reviews.length ? (
          <ul className="divide-y divide-line">
            {reviews.map((r, i) => (
              <li key={`${r.author}-${r.date}-${i}`} className="py-7 first:pt-0">
                <Stars rating={r.rating} showNumber={false} size={15} />
                <blockquote className="mt-3 max-w-[65ch] text-lg leading-relaxed text-ink">
                  {r.body}
                </blockquote>
                <p className="mt-3 text-sm text-muted">
                  <span className="font-medium text-ink">{r.author}</span>
                  {r.city ? `, ${r.city}` : ""} · {reviewMonth(r.date)}
                  {r.source ? ` · via ${r.source}` : ""}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <div className="max-w-[60ch] rounded-card bg-cream-dark p-6 sm:p-8">
            <p className="font-display text-2xl">No reviews yet.</p>
            <p className="mt-3 leading-relaxed text-muted">
              Luxeris is a new label, and this page only shows reviews that real customers
              send us. Questions before you order? Message us and a person will reply.
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
