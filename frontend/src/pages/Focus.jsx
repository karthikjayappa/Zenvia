import PageHeader from "../components/PageHeader.jsx";

export default function Focus() {
  return (
    <>
      <PageHeader title="Focus & reset" description="Create a little breathing room before your next step." />
      <section className="card feature-card">
        <div className="breathing-orb" aria-hidden="true">Breathe</div>
        <h2>A moment for yourself</h2>
        <p>Try a slow breath in, then gently breathe out. Repeat for as long as it feels helpful.</p>
      </section>
    </>
  );
}
