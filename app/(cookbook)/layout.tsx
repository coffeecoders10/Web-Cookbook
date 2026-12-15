import { Suspense } from "react";
import Link from "next/link";
import { AccountMenu } from "@/components/account-menu";
import { getUser } from "@/lib/auth/session";
import styles from "./shell.module.css";

async function Account() {
  const user = await getUser();
  return user ? <AccountMenu name={user.fullName} /> : null;
}

export default function CookbookLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <a href="#main" className={styles.skip}>Skip to content</a>
      <header className={`${styles.header} no-print`}>
        <Link href="/" className={styles.mark}>Cookbook</Link>
        <nav className={styles.nav} aria-label="Main">
          <Link href="/recipes/new" className={`button-quiet ${styles.new}`}>New recipe</Link>
          <div className={styles.account}>
            <Suspense>
              <Account />
            </Suspense>
          </div>
        </nav>
      </header>
      <main id="main" className="page">{children}</main>
    </>
  );
}
