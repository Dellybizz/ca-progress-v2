import 'katex/dist/katex.min.css';
import Link from 'next/link';
import {requireAdminPageCapability} from '@/lib/authorization/server';
import {listManagedResources} from '@/lib/resources/curated-service';
import {latestQuestions} from '@/lib/questions/service';
import {DirectQuestionUpload} from '@/components/resources/direct-question-upload';
import {QuestionEditor} from '@/components/questions/editor';

export const dynamic='force-dynamic';
export default async function QuestionBankAdmin(){
 await requireAdminPageCapability('resources.configure');
 const [questions,resources]=await Promise.all([latestQuestions(),listManagedResources()]);
 return <><Link className="ui-button" href="/admin/resources/tests">Test Builder</Link> <Link className="ui-button" href="/admin/resources/questions/uploads">Manage question uploads</Link><DirectQuestionUpload/><QuestionEditor questions={questions} resources={resources.map(({id,title,level,state})=>({id,title,level,state}))}/></>;
}
