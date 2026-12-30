"use client";

export default function CookbookError({ retry }: { error: Error; retry: () => void }) {
  return (
    <div className="card" style={{ maxWidth: "34rem", padding: "1.5rem" }} role="alert">
      <h1 className="card-head">Your cookbook didn’t open</h1>
      <p style={{ marginTop: "1rem" }}>The server that keeps your recipes did not answer. Your recipes have not been changed.</p>
      <p style={{ marginTop: "1.5rem" }}>
        <button className="button" onClick={() => retry()}>Try again</button>
      </p>
    </div>
  );
}
