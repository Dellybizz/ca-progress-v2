"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { practiceDestinations, practiceHref } from "./destinations";
import { testCentreHref, testNavigation } from "./test-destinations";
import styles from "./practice.module.css";

export function PracticeNavigation() {
  const pathname = usePathname();
  const query = useSearchParams();
  const current = practiceDestinations.find(item => practiceHref(item.slug) === pathname);
  const label = current?.label ?? (pathname.startsWith("/practice/session/") ? "Practice session" : "Question insights");
  const testLinks = current?.slug==="tests" && <div className={styles.testLinks} role="group" aria-label="Examination navigation">
    {testNavigation.map(([id,title])=>{
      const level=query.get("level");
      const suffix=level&&["foundation","intermediate","final"].includes(level) ? `${id?"&":"?"}level=${level}` : "";
      return <Link key={id} href={testCentreHref(id)+suffix} aria-current={(query.get("view")??"")===id?"page":undefined}>{title}</Link>;
    })}
  </div>;
  return <nav className={styles.navigation} aria-label="Practice workspace">
    <div className={styles.navTitle}><Icon name="book" size={19}/> Practice</div>
    <details className={styles.destinationSelect} key={pathname}>
      <summary><Icon name="book" size={18}/><span>{label}</span><Icon name="chevron" size={16}/></summary>
      {practiceDestinations.map(item => <div key={item.slug}><Link href={practiceHref(item.slug)} aria-current={item === current && item.slug!=="tests" ? "page" : undefined}>
        <Icon name={item.icon} size={16}/> {item.label}
      </Link>{item.slug==="tests"&&testLinks}</div>)}
    </details>
    {practiceDestinations.map(item => {
      const href = practiceHref(item.slug);
      return <div key={href} className={styles.desktopDestination}><Link href={href} aria-current={pathname === href && item.slug!=="tests" ? "page" : undefined}>
        <Icon name={item.icon} size={16}/><span>{item.label}</span>
      </Link>{item.slug==="tests"&&testLinks}</div>;
    })}
  </nav>;
}
