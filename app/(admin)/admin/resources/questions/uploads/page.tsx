import 'katex/dist/katex.min.css';
import Link from 'next/link';
import styles from '@/components/resources/resource-manager.module.css';
import {requireAdminPageCapability} from '@/lib/authorization/server';
import {DirectQuestionUpload} from '@/components/resources/direct-question-upload';
import {QuestionUploadReview} from '@/components/resources/question-upload-review';

export const dynamic='force-dynamic';

export default async function QuestionUploadsPage(){
 await requireAdminPageCapability('resources.configure');
 return <section aria-labelledby="uploads-heading">
  <header className={styles.heading}><h1 id="uploads-heading">Questions Manager</h1><div><Link href="/admin/resources/library">Resources Manager</Link> <Link href="/admin/resources/questions">Question Bank</Link></div></header>
  <QuestionUploadReview/>
  <DirectQuestionUpload showHistory={false}/>
 </section>;
}
