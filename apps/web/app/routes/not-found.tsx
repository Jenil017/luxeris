import { data } from "react-router";

// The `*` catch-all throws a 404 so root.tsx's ErrorBoundary renders the
// "Page not found" view with the correct HTTP status.
export function loader() {
  throw data(null, { status: 404 });
}

// Component never renders (loader always throws), but is required by the
// module contract.
export default function NotFound() {
  return null;
}
