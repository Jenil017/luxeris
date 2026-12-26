import { useState } from "react";
import { responsive } from "~/lib/image";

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
    <div className="lg:sticky lg:top-32 lg:self-start">
      <div className="relative aspect-square overflow-hidden rounded-card bg-cream-dark">
        {/* LCP image: eager, high priority. Keyed so each change cross-fades in. */}
        <img
          key={current}
          src={current}
          {...responsive(current, "(min-width: 1024px) 45vw, 100vw")}
          alt={active === 0 ? alt : `${alt}, image ${active + 1} of ${gallery.length}`}
          width={1000}
          height={1000}
          fetchPriority={active === 0 ? "high" : "auto"}
          decoding="async"
          className="animate-fade-up absolute inset-0 h-full w-full object-cover [animation-duration:0.45s]"
        />
        {badge ? (
          <span className="absolute left-4 top-4 rounded-full bg-cream px-3 py-1 text-xs font-medium text-ink">
            {badge}
          </span>
        ) : null}
      </div>

      {gallery.length > 1 ? (
        <div className="no-scrollbar -mx-1 mt-2 flex gap-2.5 overflow-x-auto p-1">
          {gallery.map((src, i) => (
            <button
              key={src}
              type="button"
              onClick={() => setActive(i)}
              aria-label={`Show image ${i + 1} of ${gallery.length}`}
              aria-pressed={i === active}
              className={`relative size-16 shrink-0 overflow-hidden rounded-lg bg-cream-dark transition-[opacity,box-shadow] duration-300 sm:size-20 ${
                i === active
                  ? "ring-2 ring-ink ring-offset-2 ring-offset-cream"
                  : "opacity-60 hover:opacity-100"
              }`}
            >
              <img
                src={src}
                alt=""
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
