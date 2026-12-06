import { matchesOriginalPaperPattern } from "@/lib/academic/assessment/original-paper-pattern";
import { getBankContext } from "@/lib/academic/practice-bank/page-data";
import { getD1RuntimeDatabase } from "@/lib/data/d1/client";
import { boundedBytes } from "@/lib/resources/inspection";
import { beginTest } from "@/lib/tests/centre-service";
import { eligibilityCte } from "@/lib/academic/applicability/service.mjs";
import { freezeReviewedOriginal, freezeSelectedPaper, originalBuilderPapers } from "@/lib/academic/assessment/builder-page";
import { policies } from "@/lib/academic/assessment/policy-catalogue";
import { chooseWeightedPaper } from "@/lib/academic/assessment/weighted-selection.mjs";
import { choosePaper } from "@/lib/academic/assessment/paper-builder.mjs";
import { parseUnifiedPractice, unifiedPracticePolicy } from "@/lib/academic/assessment/unified-practice-policy.mjs";

const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
const unavailable=(message:string)=>reply({code:"PAPER_UNAVAILABLE",error:message},422);

async function paperId(owner:string,requestId:string){
  const hash=new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(["unified-practice",owner,requestId]))));
  hash[6]=(hash[6]&15)|128;
  hash[8]=(hash[8]&63)|128;
  const hex=Array.from(hash.slice(0,16),byte=>byte.toString(16).padStart(2,"0")).join("");
  return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join("-");
}

export async function POST(request:Request){
  if(request.headers.get("origin")!==new URL(request.url).origin||request.headers.get("sec-fetch-site")==="cross-site"||
    request.headers.get("x-ca-unified-practice")!=="1")return reply({error:"Invalid request."},403);
  let input:ReturnType<typeof parseUnifiedPractice>;
  try{
    if(!request.body)return reply({error:"Missing test setup."},400);
    input=parseUnifiedPractice(JSON.parse(new TextDecoder().decode(await boundedBytes(request.body,65536))));
  }catch(error){
    return reply({error:error instanceof SyntaxError?"Invalid test setup.":(error as Error).message},400);
  }

  try{
    const {owner,facets,filters,service}=await getBankContext({paper:input.paper,order:"priority"});
    if(!owner)return reply({error:"Sign in to start a test."},401);
    const db=getD1RuntimeDatabase();
    const id=await paperId(owner,input.requestId);
    const selection={type:input.type,level:input.level,paper:input.paper,chapters:input.chapters,
      marksHalf:input.marksHalf,durationMinutes:input.durationMinutes};
    const setup=JSON.stringify(selection);
    const savedPaper=()=>db.prepare(`SELECT json_extract(b.blueprint,'$.unifiedPractice.setup') AS setup
      FROM cp_test_papers p JOIN cp_test_templates b ON (b.id,b.revision)=(p.template_id,p.template_revision)
      JOIN centre_tests t ON t.id=p.test_id WHERE p.test_id=? AND t.owner_id=? AND p.state='frozen'`)
      .bind(id,owner).first<{setup:string|null}>();
    let saved=await savedPaper();

    if(!saved){
      const paper=facets.nodes.find(node=>node.id===input.paper&&node.kind==="paper"&&node.path[0]===input.level);
      if(!paper||filters.paper!==input.paper)return reply({error:"Choose a subject in the selected level."},400);
      const selected=facets.attempts.find(attempt=>attempt.id===filters.target);
      const schemes=new Set(paper.path);
      const target=selected?.schemeId.startsWith(input.level+".")?selected.id:(await db.prepare(`SELECT a.id FROM cp_attempt_keys a
        WHERE a.scheme_node_id IN (SELECT value FROM json_each(?))
          AND EXISTS(SELECT 1 FROM cp_attempt_syllabus_pins p WHERE p.attempt_id=a.id)
        ORDER BY a.attempt_key DESC,a.id LIMIT 1`).bind(JSON.stringify([...schemes])).first<{id:string}>())?.id;
      const targetAttempt=facets.attempts.find(attempt=>attempt.id===target);
      if(!target||!targetAttempt||!schemes.has(targetAttempt.schemeId))return unavailable("No reviewed target attempt is available for this subject.");
      const syllabus=await db.prepare(`SELECT m.node_id AS id
        FROM cp_attempt_syllabus_pins p JOIN cp_taxonomy_memberships m ON m.revision_id=p.taxonomy_revision_id
        WHERE p.attempt_id=?1 AND p.generation=(SELECT max(generation) FROM cp_attempt_syllabus_pins WHERE attempt_id=?1)
        AND m.node_id IN (SELECT value FROM json_each(?2))`).bind(target,JSON.stringify([input.paper,...input.chapters])).all<{id:string}>();
      if(syllabus.results?.length!==input.chapters.length+1)return unavailable("The selected subject or chapters are outside the reviewed syllabus for this attempt.");
      const allowed=new Set(facets.nodes.filter(node=>node.kind==="chapter"&&node.path.includes(input.paper)).map(node=>node.id));
      if(input.chapters.some(chapter=>!allowed.has(chapter)))return reply({error:"Choose chapters within the selected subject."},400);
      const policy=policies.find(item=>item.paperId===input.paper&&item.levelId===input.level);
      const seed=parseInt(id.slice(0,8),16);
      const identity={id,request:JSON.stringify({setup,target,policyVersion:unifiedPracticePolicy.version,
        ...(policy&&input.type!=="full"?{subjectPolicyVersion:policy.policyVersion,seed}:{})})};

      try{
        if(input.type==="full"){
          const sources=await originalBuilderPapers(input.level,"pyq",input.paper,target);
          let frozen=false;
          for(const source of sources){
            const pins=await db.prepare(`${eligibilityCte}
              SELECT COUNT(*) AS total,
                SUM(CASE WHEN e.status='applicable' AND e.answerId=i.answer_id THEN 1 ELSE 0 END) AS eligible
              FROM cp_test_paper_items i LEFT JOIN eligibility e ON e.id=i.question_id AND e.revision=i.question_revision
              WHERE i.test_id=?`).bind(target,source.id).first<{total:number;eligible:number}>();
            if(!pins?.total||pins.eligible!==pins.total)continue;
            if(policy){
              if(source.duration!==policy.modes.full.durationMinutes||source.marksHalf!==policy.modes.full.marks*2)continue;
              const [paperItems,template]=await Promise.all([
                db.prepare(`SELECT i.item_key AS key,i.marks_half AS marksHalf,q.format
                  FROM cp_test_paper_items i JOIN cp_question_bank_versions q
                  ON q.question_id=i.question_id AND q.revision=i.question_revision WHERE i.test_id=?`)
                  .bind(source.id).all<{key:string;marksHalf:number;format:string}>(),
                db.prepare(`SELECT b.blueprint FROM cp_test_papers p JOIN cp_test_templates b
                  ON (b.id,b.revision)=(p.template_id,p.template_revision) WHERE p.test_id=?`)
                  .bind(source.id).first<{blueprint:string}>(),
              ]);
              if(!template||!matchesOriginalPaperPattern(paperItems.results??[],JSON.parse(template.blueprint),policy.modes.full))continue;
            }
            await freezeReviewedOriginal(owner,source,"handwritten",identity);
            frozen=true;
            break;
          }
          if(!frozen)return unavailable("No verified full paper with the required sections and choices is available for this examination attempt.");
        }else{
          const marksHalf=input.marksHalf!,durationMinutes=input.durationMinutes!;
          if(input.chapters.length>marksHalf)return unavailable("Increase the test marks to include a question from each selected chapter.");
          const pools=await Promise.all(input.chapters.map(async chapter=>{
            const items=await service.examinationCandidates({...filters,chapter,target,...(policy?{source:["PYQ","RTP","MTP"]}:{})},input.level,false);
            return items.map(item=>({...item,chapter}));
          }));
          const candidates=pools.flat();
          if(candidates.length>400)return unavailable("The selected chapter scope exceeds the current paper selection limit.");
          candidates.sort((left,right)=>(right.priorityScore??-1)-(left.priorityScore??-1)||
            right.repeatCount-left.repeatCount||left.id.localeCompare(right.id));
          let items;
          try{
            const variants=await service.examinationVariants(candidates);
            items=policy
              ?chooseWeightedPaper(candidates,variants,marksHalf,input.chapters,policy.selection.sourceTargetPercentByMarks,seed)
              :choosePaper(candidates,variants,{count:null,marksHalf},input.chapters);
          }catch(error){
            if(!(error instanceof Error)||!error.message.startsWith("Narrow the filters"))throw error;
            return unavailable("An exact paper could not be verified for the selected chapters and marks.");
          }
          if(!items.length)return unavailable(`There are not enough eligible questions to make a ${marksHalf/2}-mark paper covering the selected chapters.`);
          const config={kind:input.type==="chapter"?"chapter":"multi-chapter",mode:"handwritten",
            evaluation:"reviewed-rubric",marksHalf,durationMinutes,count:items.length};
          await freezeSelectedPaper({config,items,owner,target,difficulty:null},input.level,identity);
        }
      }catch(error){
        if(!await savedPaper())throw error;
      }
      saved=await savedPaper();
    }

    if(saved?.setup!==setup)return reply({error:"This start request was already used for a different test setup."},409);
    const existing=()=>db.prepare("SELECT id FROM centre_attempts WHERE user_id=? AND test_id=? AND mode='exam'")
      .bind(owner,id).first<{id:string}>();
    let attemptId=(await existing())?.id;
    if(!attemptId){
      try{attemptId=await beginTest(owner,id,"exam",true);}
      catch(error){
        attemptId=(await existing())?.id;
        if(!attemptId)throw error;
      }
    }
    return reply({id:attemptId,href:`/tests/centre?attempt=${attemptId}`});
  }catch(error){
    console.error("Unified Practice start failed",{type:error instanceof Error?error.name:"unknown"});
    return reply({error:"The test could not be started. Try again."},500);
  }
}
