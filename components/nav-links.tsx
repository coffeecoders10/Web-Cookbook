"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "@/app/(cookbook)/shell.module.css";

const LINKS = [["/", "Recipes"], ["/search", "By ingredient"], ["/random", "Random"]] as const;

/** Also the fallback while the address is not yet known. */
export function NavList({ current }: { current?: string }) {
  return LINKS.map(([href, label]) => (
    <Link key={href} href={href} className={`button-quiet ${styles.tab}`} aria-current={current === href ? "page" : undefined}>
      {label}
    </Link>
  ));
}

export function NavLinks() {
  return <NavList current={usePathname()} />;
}
