import Link from "next/link";
import styles from "./auth.module.css";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <main className={styles.page}>
      <div className={`card ${styles.sheet}`}>
        <h1 className={`card-head ${styles.title}`}>Cookbook</h1>
        <p className={styles.lead}>Sign in to add your own recipes.</p>
        {children}
      </div>
      <p className={styles.back}><Link href="/">Browse recipes without signing in</Link></p>
    </main>
  );
}
