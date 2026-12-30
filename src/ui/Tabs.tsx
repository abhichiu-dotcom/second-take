export function Tabs<T extends string>({ all, on, pick }: { all: readonly T[]; on: T; pick: (t: T) => void }) {
  const move = (e: React.KeyboardEvent) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0; if (!step) return;
    e.preventDefault(); const next = all[(all.indexOf(on) + step + all.length) % all.length]!; pick(next); document.getElementById(`tab-${next}`)?.focus();
  };
  return <div className="tabs" role="tablist" aria-label="Compare by" onKeyDown={move}>{all.map((t) => <button key={t} id={`tab-${t}`} role="tab" aria-selected={t === on} aria-controls="panel" tabIndex={t === on ? 0 : -1} onClick={() => pick(t)}>{t}</button>)}</div>;
}
