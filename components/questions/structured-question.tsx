import katex from 'katex';
import styles from './structured-question.module.css';
import type { AcademicBlock, AcademicPart } from '@/lib/academic/question-bank/server.mjs';

export function StructuredBlocks({ blocks }: { blocks: AcademicBlock[] }) {
 return blocks.map((block, index) => {
  if (block.type === 'table') return <div key={index} tabIndex={0} role="region" aria-label={block.caption || 'Question table'} className={styles.table}><table>
   {block.caption && <caption>{block.caption}</caption>}
   <tbody>{block.rows?.map((row, rowIndex) => <tr key={rowIndex}>{row.map((cell, cellIndex) => <td key={cellIndex} data-number={/^(?:[₹$]\s*)?\(?[-−]?\d[\d,. ]*%?\)?$/.test(cell.trim())||undefined}>{cell}</td>)}</tr>)}</tbody>
  </table></div>;
  if (block.type === 'formula' && block.latex) return <p key={index} dangerouslySetInnerHTML={{
   __html: katex.renderToString(block.latex, { trust: false, throwOnError: false }),
  }}/>;
  if (block.type === 'image' || block.type === 'diagram') return <p key={index}>{block.alt}</p>;
  return <p key={index} className={styles.paragraph}>{block.text?.replace(/\s*₹[ \t]*\r?\n[ \t]*(?=\d)/gu, ' ₹')}</p>;
 });
}

export function StructuredParts({ parts }: { parts: AcademicPart[] }) {
 return parts.map(part => <section key={part.key} className={styles.part}>
  {part.scenario && <StructuredBlocks blocks={part.scenario}/>}
  <header className={styles.partHeader}><h2>{part.label}</h2>{part.marksHalf !== null && <span>{part.marksHalf / 2} marks</span>}</header>
  {part.choiceGroup && <p>Choose one part from {part.choiceGroup}.</p>}
  <StructuredBlocks blocks={part.blocks}/>
  {part.options.length > 0 && <ul className={styles.options}>{part.options.map(option => <li key={option.key}><b>{option.label}</b><div><StructuredBlocks blocks={option.blocks}/></div></li>)}</ul>}
  <StructuredParts parts={part.children}/>
 </section>);
}
