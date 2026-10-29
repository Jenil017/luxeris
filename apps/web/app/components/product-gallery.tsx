import { useState } from "react";

export default function ProductGallery({
  images,
  alt,
  badge,
}: {
  images: string[];
  alt: string;
  badge?: string;
}) {
  const [active, setActive] = useState(0);
  const gallery = images.length ? images : ["/products/placeholder.svg"];
  const current = gallery[Math.min(active, gallery.length - 1)];

  return (
    <div className="lg:sticky lg:top-28 lg:self-start">
      <div className="relative aspect-square overflow-hidden rounded-card bg-cream-dark shadow-soft">
        {/* LCP image — no lazy loading */}
        <img
          src={current}
          alt={alt}
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover"
        />
        {badge ? (
          <span className="absolute left-4 top-4 rounded-full bg-cream/90 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-berry backdrop-blur">
            {badge}
          </span>
        ) : null}
      </div>

      {gallery.length > 1 ? (
        <div className="mt-3 grid grid-cols-5 gap-3">
          {gallery.map((src, i) => (
            <button
              key={src}
              type="button"
              onClick={() => setActive(i)}
              aria-label={`View image ${i + 1}`}
              aria-current={i === active}
              className={`relative aspect-square overflow-hidden rounded-lg bg-cream-dark transition-all ${
                i === active
                  ? "ring-2 ring-primary ring-offset-2 ring-offset-cream"
                  : "opacity-70 hover:opacity-100"
              }`}
            >
              <img
                src={src}
                alt={`${alt} thumbnail ${i + 1}`}
                loading="lazy"
                decoding="async"
                className="absolute inset-0 h-full w-full object-cover"
              />
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
