import Link from 'next/link';
import {requireAdminPageCapability} from '@/lib/authorization/server';
import {publishedTestOptions} from '@/lib/tests/centre-service';
import {TestBuilder} from '@/components/tests/centre-builder';
import {LiveMockAdmin} from '@/components/tests/live-mock-admin';
import styles from '@/components/questions/question-bank.module.css';

export const dynamic='force-dynamic';
export default async function AdminTests(){
 await requireAdminPageCapability('resources.configure');
 const questions=await publishedTestOptions();
 return <main className={styles.bank}><Link href="/admin/resources/questions">Question Bank</Link><h1>Test Builder</h1>
 <Link href="/admin/resources/tests/expert">Expert paper checking</Link>
 <TestBuilder questions={questions}/><LiveMockAdmin now={new Date().getTime()}/></main>;
}
