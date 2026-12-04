export function CatiExplainer({ impact }: { impact: string }) {
  const sections = [
    {
      label: "Context",
      text: "Agents can retry, switch models, or fail without making the dollar cost of a completed task visible.",
    },
    {
      label: "Architecture",
      text: "AgentGuard ingests execution events, groups them into logical tasks, and attributes recorded model costs.",
    },
    {
      label: "Trade-offs",
      text: "This is not a general-purpose APM replacement. It needs compatible execution logs and cannot fix an inefficient agent design.",
    },
    { label: "Impact", text: impact },
  ];

  return (
    <section className="cati-grid" aria-label="How AgentGuard makes task costs visible">
      {sections.map((section, index) => (
        <article className="cati-part" key={section.label}>
          <span className="cati-index">{String(index + 1).padStart(2, "0")}</span>
          <h3>{section.label}</h3>
          <p>{section.text}</p>
        </article>
      ))}
    </section>
  );
}
