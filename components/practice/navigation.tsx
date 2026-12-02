"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { practiceDestinations, practiceHref } from "./destinations";
import styles from "./practice.module.css";

export function PracticeNavigation() {
  const pathname = usePathname();
  return <nav className={styles.navigation} aria-label="Practice workspace">
    <div className={styles.navTitle}><Icon name="book" size={19}/> Practice</div>
    {practiceDestinations.map(item => {
      const href = practiceHref(item.slug);
      return <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined}>
        <Icon name={item.icon} size={16}/><span>{item.label}</span>
      </Link>;
    })}
  </nav>;
}
