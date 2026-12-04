import 'katex/dist/katex.min.css';
import Link from 'next/link';
import {requireAdminPageCapability} from '@/lib/authorization/server';
import {DirectQuestionUpload} from '@/components/resources/direct-question-upload';
import {QuestionUploadReview} from '@/components/resources/question-upload-review';

export const dynamic='force-dynamic';

export default async function QuestionUploadsPage(){
 await requireAdminPageCapability('resources.configure');
 return <section aria-labelledby="uploads-heading">
  <Link href="/admin/resources/questions">Question Bank</Link>
  <h1 id="uploads-heading">Question uploads</h1>
  <DirectQuestionUpload showHistory={false}/>
  <QuestionUploadReview/>
 </section>;
}
