"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { practiceDestinations, practiceHref } from "./destinations";
import styles from "./practice.module.css";

export function PracticeNavigation() {
  const pathname = usePathname();
  const current = practiceDestinations.find(item => practiceHref(item.slug) === pathname);
  const label = current?.label ?? (pathname.startsWith("/practice/session/") ? "Practice session" : "Question insights");
  return <nav className={styles.navigation} aria-label="Practice workspace">
    <div className={styles.navTitle}><Icon name="book" size={19}/> Practice</div>
    <details className={styles.destinationSelect} key={pathname}>
      <summary><Icon name="book" size={18}/> {label}</summary>
      {practiceDestinations.map(item => <Link key={item.slug} href={practiceHref(item.slug)} aria-current={item === current ? "page" : undefined}>
        <Icon name={item.icon} size={16}/> {item.label}
      </Link>)}
    </details>
    {practiceDestinations.map(item => {
      const href = practiceHref(item.slug);
      return <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined}>
        <Icon name={item.icon} size={16}/><span>{item.label}</span>
      </Link>;
    })}
  </nav>;
}
