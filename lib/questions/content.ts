export type Block =
 | {type:'text'|'equation';text:string}
 | {type:'table';headers:string[];rows:string[][]}
 | {type:'image';url:string;alt:string};
export type Part={label:string;choice:string;prompt:Block[];solution:Block[];rubric:{criterion:string;marks:number}[]};
export const questionTypes = ['practical','theory','mcq'] as const;
export type Content={caseStudy:Block[];parts:Part[];questionType?:typeof questionTypes[number];topic?:string};

function object(value:unknown) {
 if(!value||typeof value!=='object'||Array.isArray(value)) throw Error('Expected a JSON object.');
 return value as Record<string,unknown>;
}
export function field(value:unknown,name:string,max=240,optional=false) {
 const text=typeof value==='string'?value.trim():'';
 if((!optional&&!text)||text.length>max) throw Error('Check '+name+'.');
 return text;
}
function array(value:unknown,max:number,min=0):unknown[] {
 if(!Array.isArray(value)||value.length<min||value.length>max) throw Error('Check the number of items in each section.');
 return value;
}
function blocks(value:unknown,min=0):Block[] {
 return array(value,24,min).map(item=>{
  const b=object(item);
  if(b.type==='text'||b.type==='equation') return {type:b.type,text:field(b.text,'block text',b.type==='equation'?500:5000)};
  if(b.type==='table'){
   const headers=array(b.headers,12,1).map(cell=>field(cell,'table header'));
   const rows=array(b.rows,60,1).map(row=>array(row,headers.length,headers.length).map(cell=>field(cell,'table cell',500,true)));
   return {type:'table',headers,rows};
  }
  if(b.type==='image'){
   const url=field(b.url,'image path');
   if(!/^\/images\/[a-z0-9_/-]+\.(png|jpe?g|webp)$/i.test(url)) throw Error('Use a local /images/ image path.');
   return {type:'image',url,alt:field(b.alt,'image description')};
  }
  throw Error('Choose text, equation, table or image for every block.');
 });
}
export function validateContent(raw:string, tags?:{questionType:unknown;topic:unknown}) {
 if(raw.length>60000) throw Error('Question content exceeds the size limit.');
 let parsed:unknown;
 try{parsed=JSON.parse(raw);}catch{throw Error('Enter valid question JSON.');}
 const value=object(parsed),labels=new Set<string>(),groups=new Map<string,{marks:number;count:number}>();
 let marksHalf=0;
 const parts=array(value.parts,24,1).map(item=>{
  const part=object(item),label=field(part.label,'part label',40),choice=field(part.choice,'choice group',40,true);
  if(labels.has(label)) throw Error('Part labels must be unique.');
  labels.add(label);
  const rubric=array(part.rubric,24,1).map(item=>{
   const step=object(item),marks=step.marks;
   if(typeof marks!=='number'||!Number.isInteger(marks*2)||marks<=0||marks>100) throw Error('Use positive whole or half marks.');
   return {criterion:field(step.criterion,'criterion',500),marks};
  });
  const marks=rubric.reduce((sum,step)=>sum+step.marks*2,0);
  if(choice){
   const prior=groups.get(choice);
   if(prior&&prior.marks!==marks) throw Error('Alternatives must have equal marks.');
   groups.set(choice,{marks,count:(prior?.count??0)+1});
   if(!prior) marksHalf+=marks;
  }else marksHalf+=marks;
  return {label,choice,prompt:blocks(part.prompt,1),solution:blocks(part.solution,1),rubric};
 });
 if([...groups.values()].some(group=>group.count<2)) throw Error('Each choice group needs two or more alternatives.');
 if(marksHalf>400) throw Error('A question cannot exceed 200 marks.');
 const type=field((tags ?? value).questionType,'question type',20,true);
 const questionType=questionTypes.find(item=>item===type);
 if(type&&!questionType)throw Error('Choose a recognised question type.');
 const topic=field((tags ?? value).topic,'topic',160,true);
 return {content:{caseStudy:blocks(value.caseStudy??[]),parts,...questionType&&{questionType},...topic&&{topic}} satisfies Content,marksHalf};
}
