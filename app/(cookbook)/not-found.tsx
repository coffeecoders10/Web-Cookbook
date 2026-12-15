import Link from "next/link";

export default function NotFound() {
  return (
    <>
      <h1>That recipe isn’t here</h1>
      <p>It may have been deleted.</p>
      <p><Link href="/">Back to all recipes</Link></p>
    </>
  );
}
