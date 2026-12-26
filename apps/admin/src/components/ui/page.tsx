// Page frame pieces: header, back link, skeletons and the empty / error / not-found states.
import type { ReactNode } from "react";
import { useNavigate } from "react-router";
import { ApiError, humanizeError } from "@lux/ui/api";
import { AlertIcon, ArrowLeftIcon, ImageIcon } from "./icons";
import { Button, ButtonLink } from "./button";
import { cx, mediaUrl } from "../../lib";

export function PageHeader({
  title,
  subtitle,
  badge,
  actions,
  back,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  badge?: ReactNode;
  actions?: ReactNode;
  back?: { to: string; label: string };
}) {
  return (
    <header className="mb-5 sm:mb-6">
      {back ? <BackLink {...back} /> : null}
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h1 className="text-2xl leading-tight font-medium text-balance sm:text-[1.75rem]">{title}</h1>
            {badge}
          </div>
          {subtitle ? <div className="mt-1 text-sm text-muted">{subtitle}</div> : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
    </header>
  );
}

/** Goes back when we came from inside the app (keeps filters + scroll), else to `to`. */
export function BackLink({ to, label }: { to: string; label: string }) {
  const navigate = useNavigate();
  return (
    <a
      href={to}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
        if (idx > 0) navigate(-1);
        else navigate(to);
      }}
      className="-ml-2 mb-2 inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm text-muted hover:text-primary md:min-h-9"
    >
      <ArrowLeftIcon size={16} />
      {label}
    </a>
  );
}

/** Square product photo; decorative (the product name sits beside it), so alt="". */
export function Thumb({ src, size = "md" }: { src: string | null | undefined; size?: "sm" | "md" | "lg" }) {
  return (
    <span
      className={cx(
        "relative flex shrink-0 items-center justify-center overflow-hidden rounded-lg bg-cream-dark text-muted",
        { sm: "size-9", md: "size-10", lg: "size-14" }[size],
      )}
    >
      {src ? <img src={mediaUrl(src)} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" /> : <ImageIcon size={16} />}
    </span>
  );
}

/** "Rosemary Shampoo" or "Rosemary Shampoo + 2 more". */
export function ItemSummary({ name, image, lines }: { name: string | null; image: string | null; lines: number }) {
  if (!name) return <span className="text-muted">—</span>;
  return (
    <span className="flex min-w-0 items-center gap-3">
      <Thumb src={image} size="sm" />
      <span className="min-w-0">
        <span className="line-clamp-2 leading-snug">{name}</span>
        {lines > 1 ? <span className="block text-xs text-muted">+ {lines - 1} more</span> : null}
      </span>
    </span>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <span aria-hidden="true" className={cx("block animate-pulse rounded-md bg-cream-dark", className)} />;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      {icon ? <span className="mb-3 flex size-11 items-center justify-center rounded-xl bg-cream-dark text-primary">{icon}</span> : null}
      <p className="font-semibold text-ink">{title}</p>
      <p className="mt-1 max-w-sm text-sm text-muted">{description}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center rounded-xl border border-berry/20 bg-white px-6 py-10 text-center">
      <span className="mb-3 text-berry">
        <AlertIcon size={24} />
      </span>
      <p className="max-w-sm text-sm text-ink">{humanizeError(error, "We couldn't load this. Please try again.")}</p>
      <Button className="mt-4" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}

export const isNotFound = (err: unknown) => err instanceof ApiError && err.status === 404;

export function NotFound({ backTo, backLabel }: { backTo: string; backLabel: string }) {
  return (
    <EmptyState
      icon={<AlertIcon size={20} />}
      title="We couldn't find this — it may have been deleted."
      description="Check the link, or go back to the list and search for it."
      action={
        <ButtonLink to={backTo} variant="secondary">
          {backLabel}
        </ButtonLink>
      }
    />
  );
}

/** A white section card with an optional heading row. */
export function Panel({
  title,
  action,
  className,
  children,
}: {
  title?: string;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={cx("min-w-0 rounded-xl border border-line bg-white", className)}>
      {title ? (
        <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
          <h2 className="font-sans text-[15px] font-semibold tracking-normal">{title}</h2>
          {action}
        </div>
      ) : null}
      {children}
    </section>
  );
}

/** Label → value list. Rows with no value are dropped, not rendered as dashes. */
export function DetailRows({ rows, className }: { rows: { label: string; value: ReactNode; wide?: boolean }[]; className?: string }) {
  return (
    <dl className={cx("grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3", className)}>
      {rows
        .filter((r) => r.value !== null && r.value !== undefined && r.value !== "")
        .map((r) => (
          <div key={r.label} className={cx("min-w-0", r.wide && "col-span-2 sm:col-span-3")}>
            <dt className="text-xs font-semibold text-muted">{r.label}</dt>
            <dd className="mt-0.5 text-sm break-words text-ink">{r.value}</dd>
          </div>
        ))}
    </dl>
  );
}
