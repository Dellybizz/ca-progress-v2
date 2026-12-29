"use client";

import Link from "next/link";
import { VirtualList } from "@/components/ui/virtual-list";
import { Icon } from "@/components/ui/icon";
import { questionHref } from "./destinations";
import styles from "./practice.module.css";

type Bookmark = { id: string; revision: number; title: string; subject: string; chapter: string };
const bookmarkKey = (question: Bookmark) => `${question.id}:${question.revision}`;

export function PracticeBookmarks({ collection }: { collection: { guest: boolean; questions: Bookmark[] } | null }) {
  return <section className={styles.overview}>
    <header className={styles.heading}>
      <div><h1>Bookmarked Questions</h1><p>Revisit questions you saved.</p></div>
      {!!collection?.questions.length && !collection.guest && <Link className={styles.attempt} href="/practice/question-bank?bookmarked=1">Practise bookmarked questions</Link>}
    </header>
    {!collection ? <div className={styles.empty}><p role="status">This list is temporarily unavailable.</p><Link href="/practice/bookmarks">Try again</Link></div>
      : collection.guest ? <div className={styles.empty}><p>Sign in to see your private practice activity.</p><Link href="/login?next=%2Fpractice%2Fbookmarks">Sign in</Link></div>
      : collection.questions.length ? <VirtualList label="Bookmarked questions" className={`${styles.rows} ca:m-0 ca:list-none ca:p-0`} items={collection.questions}
        itemKey={bookmarkKey} renderItem={question => <Link href={questionHref(question.id,question.revision)}>
          <Icon name="book" size={17}/><span>{question.title}<small>{question.subject} · {question.chapter}</small></span><Icon name="chevron" size={14}/>
        </Link>} /> : <div className={styles.empty}><p>No saved questions yet.</p><Link href="/practice/question-bank">Browse questions <Icon name="arrow" size={15}/></Link></div>}
  </section>;
}
