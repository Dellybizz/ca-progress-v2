import {Fragment, type CSSProperties, type ReactNode} from 'react';
import Image from 'next/image';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import styles from './structured-question.module.css';
import type {AcademicBlock, AcademicCell, AcademicPart, AcademicRun} from '@/lib/academic/question-bank/server.mjs';

const tags = {bold:'strong', italic:'em', underline:'u', strike:'s', subscript:'sub', superscript:'sup', code:'code'} as const;

function MathContent({latex,display=false}:{latex:string;display?:boolean}) {
  return <span className={display?styles.displayMath:undefined} dangerouslySetInnerHTML={{
    __html:katex.renderToString(latex,{displayMode:display,trust:false,throwOnError:false,maxExpand:500,maxSize:12}),
  }}/>;
}

function Inline({runs,text}:{runs?:AcademicRun[];text?:string}) {
  if (!runs) return text;
  return runs.map((run,index)=>{
    if (run.type==='break') return <br key={index}/>;
    if (run.type==='math') return <MathContent key={index} latex={run.latex}/>;
    const content=(run.marks??[]).reduce<ReactNode>((children,mark)=>{
      const Tag=tags[mark];
      return <Tag>{children}</Tag>;
    },run.text);
    return <Fragment key={index}>{content}</Fragment>;
  });
}

function Cell({cell}:{cell:AcademicCell}) {
  const value:Exclude<AcademicCell,string>=typeof cell==='string'?{text:cell}:cell;
  const numeric=typeof cell==='string'&&/^(?:[₹$]\s*)?\(?[-−]?\d[\d,. ]*%?\)?$/.test(cell.trim());
  const Tag=value.scope?'th':'td';
  return <Tag colSpan={value.colSpan} rowSpan={value.rowSpan} scope={value.scope} data-number={numeric||value.align==="end"||undefined}
    data-rule={value.rule} style={{textAlign:value.align,paddingInlineStart:value.indent==null?undefined:`${.75+value.indent*.65}rem`}}>
    <Inline runs={value.runs} text={value.text}/>
  </Tag>;
}

function Presentation({block}:{block:AcademicBlock}) {
  if (block.type==='table'||block.type==='accounting-statement') {
    const rows=block.rows??[];
    // Only explicit column headers qualify. Keep any span crossing into the body intact.
    const firstBodyRow=rows.findIndex(row=>!row.length||row.some(cell=>
      typeof cell==='string'||!['col','colgroup'].includes(cell.scope??'')));
    const candidate=firstBodyRow<0?0:firstBodyRow;
    const headerCount=rows.slice(0,candidate).some((row,i)=>row.some(cell=>
      typeof cell!=='string'&&i+(cell.rowSpan??1)>candidate))?0:candidate;
    const renderRows=(entries:AcademicCell[][])=>entries.map((row,i)=><tr key={i}>
      {row.map((cell,j)=><Cell key={j} cell={cell}/>)}
    </tr>);
    return <div tabIndex={0} role="region" aria-label={block.caption||'Question table'} className={styles.table}>
      <table data-question-table data-statement={block.type==='accounting-statement'||undefined}>{block.caption&&<caption>{block.caption}</caption>}
        {headerCount>0&&<thead>{renderRows(rows.slice(0,headerCount))}</thead>}
        <tbody>{renderRows(rows.slice(headerCount))}</tbody>
      </table>
    </div>;
  }
  if (block.type==='formula'&&block.latex) return <MathContent latex={block.latex} display={block.display??true}/>;
  if (block.type==='image'||block.type==='diagram') {
    const src=block.src;
    const safe=src&&/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(src);
    return <figure className={styles.figure}>
      {safe&&block.width&&block.height?<Image src={src} width={block.width} height={block.height}
        alt={block.alt??''} unoptimized loading="lazy"/>:<p>{block.alt}</p>}
      {block.caption&&<figcaption>{block.caption}</figcaption>}
    </figure>;
  }
  if (block.type==='heading') {
    const Heading=({2:'h2',3:'h3',4:'h4',5:'h5',6:'h6'} as const)[(block.level??3) as 2|3|4|5|6]??'h3';
    return <Heading className={styles.contentHeading}><Inline runs={block.runs} text={block.text}/></Heading>;
  }
  return <p className={styles.paragraph} data-kind={block.type}>
    {block.type==='footnote'&&block.label&&<><sup>{block.label}</sup>{' '}</>}
    <Inline runs={block.runs} text={block.text}/>
  </p>;
}

export function StructuredBlocks({blocks}:{blocks:AcademicBlock[]}) {
  return <div className={styles.blocks}>{blocks.map((block,index)=>{
    const {indent,spaceBefore,spaceAfter,align}=block.layout??{};
    const layout:CSSProperties={
      paddingInlineStart:indent==null?undefined:`min(${indent*.8}rem, 20%)`,
      marginBlockStart:spaceBefore,marginBlockEnd:spaceAfter,textAlign:align,
    };
    return <div key={index} className={styles.block} style={layout}><Presentation block={block}/></div>;
  })}</div>;
}

export function StructuredParts({parts,isCorrect,hideRootHeading=false}:{
  parts:AcademicPart[];isCorrect?:(part:string,option:string)=>boolean;hideRootHeading?:boolean;
}) {
  return parts.map((part,index)=>{
    const group=part.choiceGroup;
    const previous=parts[index-1];
    const showChoice=group && (!previous || previous.choiceGroup!==group);
    const showOr=group && previous?.choiceGroup===group;
    return <Fragment key={part.key}>
      {showChoice&&<p className={styles.choice}>Answer one of the following alternatives.</p>}
      {showOr&&<p className={styles.choice}>OR</p>}
      <section className={styles.part} data-question-part>
        {!hideRootHeading&&<header className={styles.partHeader} data-question-part-header><h2>{part.label}</h2>
          {part.marksHalf!=null&&<span>{part.marksHalf/2} marks</span>}</header>}
        {part.scenario&&<aside className={styles.scenario}><StructuredBlocks blocks={part.scenario}/></aside>}
        <StructuredBlocks blocks={part.blocks}/>
        {part.options.length>0&&<ol className={styles.options}>{part.options.map(option=>{
          const correct=isCorrect?.(part.key,option.key);
          return <li key={option.key} data-correct={correct||undefined}><b>{option.label}</b><div>
            <StructuredBlocks blocks={option.blocks}/>{correct&&<strong className={styles.correct}>Correct option</strong>}
          </div></li>;
        })}</ol>}
        <StructuredParts parts={part.children} isCorrect={isCorrect}/>
      </section>
    </Fragment>;
  });
}
