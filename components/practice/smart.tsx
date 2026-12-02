import Link from "next/link";
import { Icon } from "@/components/ui/icon";
import { smartCategories } from "@/lib/academic/practice-bank/categories.mjs";
import { getBankContext } from "@/lib/academic/practice-bank/page-data";
import { bankHref, type SearchParams } from "@/lib/academic/practice-bank/urls";
import styles from "./smart.module.css";

export async function SmartPractice({params}:{params:SearchParams}) {
  const {service,facets,filters,owner}=await getBankContext({target:params.target});
  const counts=await service.categoryCounts(filters,owner);
  const target=facets.attempts.find(attempt=>attempt.id===filters.target);
  const toCategory=(id:string)=>bankHref({target:filters.target,category:id});
  const metric=(item:typeof smartCategories[number])=>{
    if(item.personal&&!owner) return "Sign in to see your progress";
    if(!target&&["hot","easy","medium","hard","important-topics","amendments"].includes(item.id)) return "Select a target attempt";
    if(!counts[item.id]) return item.id==="weak-topics"?"More evaluated practice needed":"No verified matches yet";
    return `${counts[item.id]} ${counts[item.id]===1?"question":"questions"}`;
  };
  return <section className={styles.surface}>
    <header><h1>Smart Practice</h1><p>Find the questions that fit what you want to practise.</p></header>
    <form action="/practice/smart" className={styles.target}>
      <Icon name="calendar" size={21}/><label htmlFor="smart-target">Target examination</label>
      <select id="smart-target" name="target" defaultValue={filters.target}>
        <option value="">Independent practice</option>
        {facets.attempts.map(row=><option key={row.id} value={row.id}>{row.month} · {row.schemeId.replaceAll("."," · ").replaceAll("-"," ")}</option>)}
      </select><button type="submit">Apply</button>
    </form>
    <div className={styles.tiles}>{smartCategories.filter(item=>!item.difficulty).map(item=>
      <Link href={toCategory(item.id)} className={styles.tile} data-tone={item.tone} key={item.id}>
        <Icon name={item.icon} size={21}/><strong>{item.label}</strong><small>{item.detail}</small><span>{metric(item)}</span>
      </Link>)}</div>
    <section aria-labelledby="smart-difficulty"><h2 id="smart-difficulty">Practice by difficulty</h2>
      <div className={styles.difficulty}>{smartCategories.filter(item=>item.difficulty).map(item=>
        <Link href={toCategory(item.id)} className={styles.difficultyRow} data-tone={item.tone} key={item.id}>
          <Icon name={item.icon} size={20}/><div><strong>{item.label}</strong><small>{item.detail}</small></div><span>{metric(item)}</span>
          <Icon name="chevron" size={16}/>
        </Link>)}</div>
    </section>
    <p className={styles.hint}>Hot Questions use reviewed priority scores for the selected attempt. Exam content can differ.</p>
  </section>;
}
