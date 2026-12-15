import styles from "./auth.module.css";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <main className={styles.page}>
      <h1 className={styles.title}>Cookbook</h1>
      <p className={styles.lead}>Your own recipes, ready when you cook.</p>
      {children}
    </main>
  );
}
