import { StarIcon } from "@lux/ui/icons";

export default function Stars({
  rating,
  count,
  size = 15,
  showNumber = true,
}: {
  rating: number;
  count?: number;
  size?: number;
  showNumber?: boolean;
}) {
  const rounded = Math.round(rating);
  return (
    <div className="flex items-center gap-1.5">
      <div className="flex text-gold" aria-hidden>
        {Array.from({ length: 5 }).map((_, i) => (
          <StarIcon
            key={i}
            size={size}
            className={i < rounded ? "text-gold" : "text-line"}
          />
        ))}
      </div>
      {showNumber ? (
        <span className="text-xs text-muted">
          {rating.toFixed(1)}
          {count != null ? ` (${count})` : ""}
        </span>
      ) : null}
      <span className="sr-only">
        Rated {rating.toFixed(1)} out of 5{count != null ? `, ${count} reviews` : ""}
      </span>
    </div>
  );
}
