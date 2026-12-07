import PageHeader from "../components/PageHeader.jsx";

export default function Progress() {
  return (
    <>
      <PageHeader title="Your progress" description="Progress can be quiet, gradual, and still meaningful." />
      <section className="card feature-card">
        <h2>Your journey, your pace</h2>
        <p>As you use tasks and mood check-ins, this space can grow into a view of your personal patterns and milestones.</p>
      </section>
    </>
  );
}
