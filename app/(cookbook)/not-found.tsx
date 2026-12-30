import Link from "next/link";

export default function NotFound() {
  return (
    <div className="card" style={{ maxWidth: "34rem", padding: "1.5rem" }}>
      <h1 className="card-head">That recipe isn’t here</h1>
      <p style={{ margin: "1rem 0" }}>It may have been deleted.</p>
      <p><Link href="/">Back to all recipes</Link></p>
    </div>
  );
}
