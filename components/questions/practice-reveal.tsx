'use client';

import { useState } from 'react';
import type { AcademicBlock } from '@/lib/academic/question-bank/server.mjs';
import { StructuredBlocks } from './structured-question';

type Answer = {blocks: AcademicBlock[]; keys: {partKey: string; optionKey: string}[]};

export function PracticeReveal({id, revision}: {id: string; revision: number}) {
 const [answer, setAnswer] = useState<Answer>();
 const [message, setMessage] = useState('');
 const [pending, setPending] = useState(false);
 async function reveal() {
  setPending(true);
  setMessage('');
  try {
   const result = await fetch(`/api/academic/question-bank?question=${encodeURIComponent(id)}&revision=${revision}`, {
    method: 'POST', headers: {'x-ca-practice-reveal':'1'},
   });
   if (!result.ok) {
    setMessage('This solution is currently unavailable.');
    return;
   }
   setAnswer(await result.json());
  } catch {
   setMessage('Could not load the solution. Try again.');
  } finally { setPending(false); }
 }
 if (answer) return <section>
  <h2>Solution</h2><StructuredBlocks blocks={answer.blocks}/>
  {answer.keys.map(key => <p key={`${key.partKey}:${key.optionKey}`}>Correct option {key.optionKey.toUpperCase()}</p>)}
 </section>;
 return <><button type="button" onClick={reveal} disabled={pending}>{pending?'Loading solution…':'Show solution'}</button>
  {message && <p role="status">{message}</p>}</>;
}
