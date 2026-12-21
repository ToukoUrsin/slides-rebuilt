// The header of the static pages (proof, benchmark).
const REPO = 'https://github.com/ToukoUrsin/slides-rebuilt';
export function PageHeader({ active }: { active: 'bench' | 'proof' }) {
  return (
    <header className="ph">
      <a href="/" className="ph-brand"><span className="ph-logo" aria-hidden="true" />Slides and Sheets, rebuilt</a>
      <nav>
        <a href="/">Slides (the dossier)</a>
        <a href="/sheets">Sheets</a>
        <a href="/proof" aria-current={active === 'proof' ? 'page' : undefined}>Check it yourself</a>
        <a href="/bench" aria-current={active === 'bench' ? 'page' : undefined}>Benchmark</a>
        <a href={REPO}>Source</a>
      </nav>
      <span className="ph-label">Clone Hackathon build · not affiliated with Google</span>
    </header>
  );
}
