import type { Faq } from "@lux/core/faqs";
import { PlusIcon } from "@lux/ui/icons";

export default function FaqList({
  items,
  className = "",
}: {
  items: Faq[];
  className?: string;
}) {
  if (!items.length) return null;
  return (
    <div className={`divide-y divide-line border-y border-line ${className}`}>
      {items.map((item) => (
        <details key={item.q} className="group py-4">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium">
            {item.q}
            <PlusIcon
              size={18}
              className="shrink-0 text-primary transition-transform duration-200 group-open:rotate-45"
            />
          </summary>
          <p className="mt-3 text-sm leading-relaxed text-muted">{item.a}</p>
        </details>
      ))}
    </div>
  );
}
