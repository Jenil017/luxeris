// Renders a JSON-LD structured-data block. `<` is escaped so a product field
// containing "</script>" can never break out of the tag.
export default function JsonLd({ data }: { data: unknown }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\u003c") }}
    />
  );
}
