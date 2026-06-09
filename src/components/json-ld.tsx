// Renders a JSON-LD structured-data block. Safe: the data is our own
// server-built object, serialised with JSON.stringify (no user HTML).
export default function JsonLd({ data }: { data: unknown }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }}
    />
  );
}
