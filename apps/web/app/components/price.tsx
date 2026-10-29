import { discountPct, formatINR } from "@lux/core/format";

export default function Price({
  price,
  mrp,
  className = "",
  size = "md",
}: {
  price: number;
  mrp: number;
  className?: string;
  size?: "sm" | "md" | "lg";
}) {
  const off = discountPct(price, mrp);
  const priceSize =
    size === "lg" ? "text-3xl" : size === "sm" ? "text-base" : "text-xl";

  return (
    <div className={`flex items-baseline gap-2.5 ${className}`}>
      <span className={`${priceSize} font-semibold text-ink`}>
        {formatINR(price)}
      </span>
      {off > 0 ? (
        <>
          <span className="text-sm text-muted line-through">
            {formatINR(mrp)}
          </span>
          <span className="text-xs font-semibold text-berry">{off}% off</span>
        </>
      ) : null}
    </div>
  );
}
