import { Suspense } from "react";
import Link from "next/link";
import { AccountMenu } from "@/components/account-menu";
import { NavLinks, NavList } from "@/components/nav-links";
import { getUser } from "@/lib/auth/session";
import styles from "./shell.module.css";

async function Account() {
  const user = await getUser();
  return (
    <>
      {!user && <Link href="/login" className="button-quiet">Sign in</Link>}
      <div className={styles.account}>
        <AccountMenu name={user?.fullName ?? null} />
      </div>
    </>
  );
}

export default function CookbookLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <a href="#main" className={`card ${styles.skip}`}>Skip to content</a>
      <header className={`${styles.header} no-print`}>
        <Link href="/" className={styles.mark}>Cookbook</Link>
        <nav className={styles.nav} aria-label="Main">
          <Suspense fallback={<NavList />}>
            <NavLinks />
          </Suspense>
        </nav>
        <div className={styles.side}>
          <Link href="/recipes/new" className={`button ${styles.new}`}>New recipe</Link>
          <Suspense fallback={<div className={styles.account} />}>
            <Account />
          </Suspense>
        </div>
      </header>
      <main id="main" className="page">{children}</main>
    </>
  );
}
