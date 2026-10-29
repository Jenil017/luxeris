import type { ComponentProps } from "react";
import { Link, type LinkProps } from "react-router";
import { cx } from "../../lib";

const VARIANTS = {
  primary: "bg-primary text-cream hover:bg-primary-dark",
  secondary: "border border-line bg-white text-ink hover:border-primary/50 hover:text-primary-dark",
  ghost: "text-ink hover:bg-cream-dark",
  danger: "border border-berry/40 bg-white text-berry hover:bg-berry/5",
  dangerSolid: "bg-berry text-cream hover:bg-berry-light",
} as const;

const SIZES = {
  md: "h-11 px-4 md:h-10",
  sm: "h-11 px-3 md:h-9",
  icon: "size-11 md:size-10",
} as const;

export type ButtonVariant = keyof typeof VARIANTS;

export function buttonClass(variant: ButtonVariant = "secondary", size: keyof typeof SIZES = "md") {
  return cx(
    "relative inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60",
    VARIANTS[variant],
    SIZES[size],
  );
}

export function Spinner({ className = "" }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cx("inline-block size-4 animate-spin rounded-full border-2 border-current border-r-transparent", className)}
    />
  );
}

type ButtonProps = ComponentProps<"button"> & {
  variant?: ButtonVariant;
  size?: keyof typeof SIZES;
  /** Swaps the label for a spinner in place — the button never changes size. */
  loading?: boolean;
};

export function Button({ variant, size, loading = false, className, children, disabled, type = "button", ...props }: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cx(buttonClass(variant, size), className)}
      {...props}
    >
      <span className={cx("inline-flex items-center gap-2", loading && "invisible")}>{children}</span>
      {loading ? (
        <span className="absolute inset-0 flex items-center justify-center">
          <Spinner />
        </span>
      ) : null}
    </button>
  );
}

export function ButtonLink({
  variant,
  size,
  className,
  ...props
}: LinkProps & { variant?: ButtonVariant; size?: keyof typeof SIZES }) {
  return <Link className={cx(buttonClass(variant, size), className)} {...props} />;
}
