const stages = ["Person", "Motive", "Research", "Opener", "Rehearsal", "Connect"] as const;

export function OutreachProgress({ current }: { current: (typeof stages)[number] }) {
  return (
    <ol className="cc-outreach-progress" aria-label="Outreach stages">
      {stages.map((stage) => (
        <li key={stage} aria-current={stage === current ? "step" : undefined}>
          {stage}
        </li>
      ))}
    </ol>
  );
}
