export interface LegalSection {
  heading: string;
  body: string[];
}

export default function LegalPage({
  title,
  updated,
  intro,
  sections,
}: {
  title: string;
  updated: string;
  intro?: string;
  sections: LegalSection[];
}) {
  return (
    <div className="mx-auto max-w-3xl px-4 pb-8 pt-10 sm:px-6 sm:pt-16">
      <h1 className="text-section">{title}</h1>
      <p className="mt-3 text-sm text-muted">Last updated {updated}</p>
      {intro ? <p className="mt-6 max-w-[65ch] text-lg leading-relaxed text-ink">{intro}</p> : null}

      <div className="mt-12 divide-y divide-line border-t border-line">
        {sections.map((s) => (
          <section key={s.heading} className="grid gap-3 py-8 sm:grid-cols-[14rem_1fr] sm:gap-10">
            <h2 className="text-lg font-medium leading-snug tracking-[-0.015em]">{s.heading}</h2>
            <div className="max-w-[65ch] space-y-3 leading-relaxed text-muted">
              {s.body.map((p, i) => (
                <p key={i}>{p}</p>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
