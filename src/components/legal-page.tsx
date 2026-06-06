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
    <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
      <p className="eyebrow text-primary">Policy</p>
      <h1 className="mt-3 font-display text-4xl sm:text-5xl">{title}</h1>
      <p className="mt-2 text-sm text-muted">Last updated: {updated}</p>
      {intro ? <p className="mt-6 text-muted">{intro}</p> : null}

      <div className="mt-10 space-y-8">
        {sections.map((s) => (
          <section key={s.heading}>
            <h2 className="font-display text-2xl">{s.heading}</h2>
            <div className="mt-3 space-y-3 text-sm leading-relaxed text-muted">
              {s.body.map((p, i) => (
                <p key={i}>{p}</p>
              ))}
            </div>
          </section>
        ))}
      </div>

      <p className="mt-12 rounded-card border border-line bg-cream-dark p-4 text-xs text-muted">
        This is placeholder policy text. Please review and replace with your
        finalised terms (and have them checked for legal compliance) before
        launch.
      </p>
    </div>
  );
}
