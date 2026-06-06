import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center px-4 py-28 text-center sm:px-6">
      <p className="eyebrow text-primary">404</p>
      <h1 className="mt-3 font-display text-5xl">Page not found</h1>
      <p className="mt-4 text-muted">
        The page you&apos;re looking for doesn&apos;t exist or has moved.
      </p>
      <Link
        href="/"
        className="mt-8 rounded-full bg-primary px-7 py-3.5 text-sm font-medium text-cream transition-colors hover:bg-primary-dark"
      >
        Back to home
      </Link>
    </div>
  );
}
