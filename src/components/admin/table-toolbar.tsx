import Link from "next/link";

// Server-rendered search box (GET form) shared by the admin tables.
export function AdminSearch({
  q,
  placeholder,
}: {
  q: string;
  placeholder: string;
}) {
  return (
    <form method="get" className="flex max-w-md gap-2">
      <input
        type="search"
        name="q"
        defaultValue={q}
        placeholder={placeholder}
        className="w-full rounded-lg border border-line bg-cream px-3 py-2 text-sm outline-none focus:border-primary"
      />
      <button
        type="submit"
        className="shrink-0 rounded-lg border border-primary px-4 py-2 text-sm font-medium text-primary transition-colors hover:bg-primary hover:text-cream"
      >
        Search
      </button>
    </form>
  );
}

// Prev/next pager that preserves the active search query.
export function AdminPager({
  basePath,
  q,
  page,
  pageSize,
  total,
}: {
  basePath: string;
  q: string;
  page: number;
  pageSize: number;
  total: number;
}) {
  const lastPage = Math.max(1, Math.ceil(total / pageSize));
  const href = (p: number) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (p > 1) params.set("page", String(p));
    const qs = params.toString();
    return qs ? `${basePath}?${qs}` : basePath;
  };

  const linkClass =
    "rounded-full border border-line px-4 py-1.5 text-sm transition-colors hover:border-primary hover:text-primary";
  const disabledClass =
    "rounded-full border border-line px-4 py-1.5 text-sm text-muted opacity-50";

  return (
    <div className="mt-6 flex items-center justify-between">
      <span className="text-sm text-muted">
        Page {page} of {lastPage} · {total} total
      </span>
      <div className="flex gap-2">
        {page > 1 ? (
          <Link href={href(page - 1)} className={linkClass}>
            ← Prev
          </Link>
        ) : (
          <span className={disabledClass}>← Prev</span>
        )}
        {page < lastPage ? (
          <Link href={href(page + 1)} className={linkClass}>
            Next →
          </Link>
        ) : (
          <span className={disabledClass}>Next →</span>
        )}
      </div>
    </div>
  );
}
