"use client";

export default function CookbookError({ retry }: { error: Error; retry: () => void }) {
  return (
    <div role="alert">
      <h1>Your cookbook didn’t open</h1>
      <p>The server that keeps your recipes did not answer. Your recipes have not been changed.</p>
      <p style={{ marginTop: "1.5rem" }}>
        <button className="button" onClick={() => retry()}>Try again</button>
      </p>
    </div>
  );
}
