import katex from 'katex';
import Image from 'next/image';
import type {Block} from '@/lib/questions/content';
import styles from './question-bank.module.css';

export function QuestionBlocks({blocks}:{blocks:Block[]}) {
 return blocks.map((block,index)=>{
  switch(block.type){
   case 'text':return <p key={index} className={styles.text}>{block.text}</p>;
   case 'equation':return <div key={index} className={styles.scroll} dangerouslySetInnerHTML={{__html:katex.renderToString(block.text,{displayMode:true,trust:false,throwOnError:false})}}/>;
   case 'image':return <Image key={index} src={block.url} alt={block.alt} width={760} height={480} className={styles.image} unoptimized/>;
   case 'table':return <div key={index} className={styles.scroll}><table><thead><tr>{block.headers.map((cell,i)=><th scope="col" key={i}>{cell}</th>)}</tr></thead>
    <tbody>{block.rows.map((row,i)=><tr key={i}>{row.map((cell,j)=><td key={j}>{cell}</td>)}</tr>)}</tbody></table></div>;
  }
 });
}
