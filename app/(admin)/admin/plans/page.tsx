import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/data-view";
import { PLAN_SERVICE_CATALOG } from "@/lib/billing/plan-policy.mjs";
import Link from "next/link";
import { requireAdminPageCapability } from "@/lib/authorization/server";
import { hasAdminCapability } from "@/lib/authorization/capabilities.mjs";
import { getCommercialPolicyAdminData } from "@/lib/billing/commercial-policy";
import { getStudentUsageMeters, listGranularPolicies } from "@/lib/billing/granular-policy";
import { savePlanAvailabilityAction, saveMandateOfferBindingAction, validateProviderPolicyAction, saveDraftOfferBindingAction, createPolicyDraftAction, createPromotionAction, grantOverrideAction, publishPolicyAction, savePolicyBasicsAction, savePolicyFeatureAction, savePolicyOfferTermsAction, savePolicyPageAction, schedulePlanChangeAction } from "./actions";

export const dynamic="force-dynamic";
type Row=Record<string,unknown>;
const field:React.CSSProperties={display:"grid",gap:5};
const sections=[
  {key:"plans",label:"Plans"},
  {key:"features",label:"Feature Access"},
  {key:"pricing",label:"Pricing Versions"},
  {key:"scheduled",label:"Scheduled Changes"},
  {key:"usage",label:"Usage"},
] as const;
type SectionKey=(typeof sections)[number]["key"];
const advertised=["study_timer","advanced_analytics","advanced_planner_calendar","customisation_reminders","study_csv","expanded_study_buddy","detailed_goals_reports","full_backup"];
const money=(value:unknown)=>new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:0}).format(Number(value??0)/100);
const label=(tier:unknown)=>String(tier)==="basic"?"Basic":String(tier)==="pro"?"Pro":"Free";
const when=(value:unknown)=>value?new Date(String(value)).toLocaleString("en-IN",{dateStyle:"medium",timeStyle:"short"}):"—";
const localDate=(value:unknown)=>{if(!value)return"";const date=new Date(String(value));if(Number.isNaN(date.getTime()))return"";return new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,16);};
const isSection=(value:string|undefined):value is SectionKey=>sections.some(item=>item.key===value);

function PageTabs({section,view}:{section:SectionKey;view?:string}){
  return <nav className="ui-card" aria-label="Commercial policy areas" style={{padding:10,display:"flex",gap:8,flexWrap:"wrap",marginTop:16}}>
    {sections.map(item=><Link key={item.key} className={`ui-button ${section===item.key?"ui-button--primary":"ui-button--ghost"}`} href={`/admin/plans?section=${item.key}${view?`&view=${encodeURIComponent(view)}`:""}`}>{item.label}</Link>)}
  </nav>;
}

function PlanFilter({section,view,plans}:{section:SectionKey;view?:string;plans:Row[]}){
  return <form method="get" className="ui-card" style={{padding:16,display:"flex",gap:8,flexWrap:"wrap",marginTop:12}}>
    <input type="hidden" name="section" value={section}/>
    <select name="view" defaultValue={view??""}>
      <option value="">All products</option>
      {plans.filter(p=>Number(p.is_live)===1).map(p=><option key={String(p.id)} value={String(p.plan_id)}>{label(p.tier_key)} · {String(p.billing_cycle)}</option>)}
    </select>
    <button className="ui-button ui-button--secondary">Filter</button>
  </form>;
}

function PlansSection({plans,canEdit,canManage}:{plans:Row[];canEdit:boolean;canManage:boolean}){
  return <>
    <section style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(260px,1fr))",gap:12,marginTop:16}}>
      {plans.filter(p=>Number(p.is_live)===1).map(p=><article key={String(p.id)} className="ui-card" style={{padding:18}}>
        <p className="eyebrow">{label(p.tier_key)} · {String(p.billing_cycle)}</p>
        <h2>{String(p.name)}</h2><p>{String(p.description??"")}</p><strong>{money(p.price_subunits)}</strong>
        <p>{String(p.billing_duration_value)} {String(p.billing_duration_unit)} · {Number(p.trial_days??0)} trial days · {Number(p.grace_days??0)} grace days</p>
        {canEdit?<form action={createPolicyDraftAction} style={{display:"grid",gap:8}}><input type="hidden" name="planId" value={String(p.plan_id)}/><input name="reason" required minLength={8} placeholder="Reason for a new version"/><button className="ui-button ui-button--secondary">Create pricing/access draft</button></form>:null}
      </article>)}
    </section>
    {canManage?<details className="ui-card" style={{padding:18,marginTop:16}}><summary><strong>Grant a time-limited promotion</strong></summary><form action={createPromotionAction} style={{display:"grid",gap:10,marginTop:12}}>
      <label style={field}>Promotion name<input name="name" required/></label><label style={field}>Student user ID<input name="userId" required/></label>
      <label style={field}>Published policy<select name="policyId" required>{plans.filter(p=>Number(p.is_live)===1).map(p=><option key={String(p.id)} value={String(p.id)}>{label(p.tier_key)} · {String(p.billing_cycle)} · v{String(p.version)}</option>)}</select></label>
      <label style={field}>Starts<input name="startsAt" type="datetime-local" required/></label><label style={field}>Ends<input name="endsAt" type="datetime-local" required/></label><label style={field}>Reason<textarea name="reason" required minLength={8}/></label><button className="ui-button ui-button--secondary">Grant promotion</button>
    </form></details>:null}
  </>;
}

function FeatureEditor({policy}:{policy:Row}){
  return <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(300px,1fr))",gap:12,marginTop:14}}>
    <details><summary>Set page access</summary><form action={savePolicyPageAction} style={{display:"grid",gap:10,marginTop:12}}><input type="hidden" name="policyId" value={String(policy.id)}/><label style={field}>Page key<input name="pageKey" required placeholder="planner"/></label><label><input type="checkbox" name="enabled" defaultChecked/> Allow page</label><label style={field}>Reason<textarea name="reason" required minLength={8}/></label><button className="ui-button ui-button--secondary">Save page access</button></form></details>
    <details><summary>Edit feature rule</summary><form action={savePolicyFeatureAction} style={{display:"grid",gap:10,marginTop:12}}><input type="hidden" name="policyId" value={String(policy.id)}/><label style={field}>Page key<input name="pageKey" required/></label><label style={field}>Feature key<input name="featureKey" required list={`implemented-plan-services-${String(policy.id)}`}/><datalist id={`implemented-plan-services-${String(policy.id)}`}>{PLAN_SERVICE_CATALOG.map(service=><option key={service.key} value={service.key}>{service.label}</option>)}</datalist></label><label><input type="checkbox" name="enabled" defaultChecked/> Allow access</label><label style={field}>Quantity limit<input name="quantityLimit" type="number" min="0" step="any"/></label><label style={field}>Time limit (minutes)<input name="timeLimit" type="number" min="0" step="any"/></label><label style={field}>Storage limit (MB)<input name="storageLimitMb" type="number" min="0" step="any"/></label><label style={field}>File-size limit (MB)<input name="fileSizeLimitMb" type="number" min="0" step="any"/></label><label style={field}>Reset period<select name="resetPeriod"><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option><option value="lifetime">Lifetime</option></select></label><label style={field}>Retention days<input name="retentionDays" type="number" min="0"/></label><label style={field}>Required feature keys (JSON array)<input name="dependencies" defaultValue="[]"/></label><label style={field}>Upgrade message<input name="upgradeMessage" required defaultValue="Upgrade your plan to use this feature."/></label><label style={field}>Reason<textarea name="reason" required minLength={8}/></label><button className="ui-button ui-button--secondary">Save feature</button></form></details>
  </div>;
}

function FeaturesSection({plans,features,canEdit,missingGuards}:{plans:Row[];features:Row[];canEdit:boolean;missingGuards:string[]}){
  return <>
    <section className={`ui-notice ${missingGuards.length?"ui-notice--warning":"ui-notice--success"}`} style={{marginTop:16}}><strong>Advertised feature guard coverage</strong><p>{missingGuards.length?`Missing a published server rule for: ${missingGuards.join(", ")}. Do not market these as included until the guard exists.`:"Every currently advertised paid capability has a published server-side feature rule."}</p></section>
    <div style={{display:"grid",gap:12,marginTop:12}}>{plans.map(p=>{const own=features.filter(f=>String(f.policy_version_id)===String(p.id));return <article key={String(p.id)} className="ui-card" style={{padding:18}}><h2>{label(p.tier_key)} · {String(p.billing_cycle)} · v{String(p.version)} {Number(p.is_live)===1?"(effective)":p.state==="draft"?"(draft)":""}</h2><Table label="Plan feature access" layout="scroll" framed width="wide" highlightOnHover><TableHeader><TableRow><TableHead>Page / feature</TableHead><TableHead>Access</TableHead><TableHead>Quantity</TableHead><TableHead>Time</TableHead><TableHead>Storage</TableHead><TableHead>Reset</TableHead><TableHead>Retention</TableHead></TableRow></TableHeader><TableBody>{own.map(f=><TableRow key={`${String(p.id)}:${String(f.feature_key)}`}><TableCell>{String(f.page_key)} / {String(f.feature_key)}</TableCell><TableCell>{Number(f.enabled)===1?"Included":"Blocked"}</TableCell><TableCell>{f.quantity_limit==null?"Unlimited":String(f.quantity_limit)}</TableCell><TableCell>{f.time_limit_minutes==null?"—":`${String(f.time_limit_minutes)} min`}</TableCell><TableCell>{f.storage_limit_bytes==null?"—":`${Math.round(Number(f.storage_limit_bytes)/1048576)} MB`}</TableCell><TableCell>{String(f.reset_period)}</TableCell><TableCell>{f.retention_days==null?"Keep data":`${String(f.retention_days)} days`}</TableCell></TableRow>)}</TableBody></Table>{canEdit&&p.state==="draft"?<FeatureEditor policy={p}/>:null}</article>;})}</div>
  </>;
}

function PricingEditor({policy,offer,issues,nowMs}:{policy:Row;offer:Row;issues:string[];nowMs:number}){
  const intro=offer.intro_price_subunits==null?null:Number(offer.intro_price_subunits);
  const future=Boolean(policy.effective_at&&Date.parse(String(policy.effective_at))>nowMs);
  return <>
    <details open><summary>Edit recurring policy</summary><form action={savePolicyBasicsAction} style={{display:"grid",gap:10,marginTop:12}}><input type="hidden" name="policyId" value={String(policy.id)}/><label style={field}>Name<input name="name" required defaultValue={String(policy.name)}/></label><label style={field}>Description<textarea name="description" defaultValue={String(policy.description??"")}/></label><label style={field}>Recurring price (₹)<input name="priceRupees" type="number" min="0" step="0.01" required defaultValue={Number(policy.price_subunits??0)/100}/></label><label style={field}>Billing duration<input name="durationValue" type="number" min="0" required defaultValue={Number(policy.billing_duration_value)}/></label><label style={field}>Duration unit<select name="durationUnit" defaultValue={String(policy.billing_duration_unit)}><option value="day">Day</option><option value="week">Week</option><option value="month">Month</option><option value="year">Year</option><option value="lifetime">Lifetime</option></select></label><label style={field}>Trial days<input name="trialDays" type="number" min="0" max="365" defaultValue={Number(policy.trial_days??0)}/></label><label style={field}>Grace days<input name="graceDays" type="number" min="0" max="90" defaultValue={Number(policy.grace_days??0)}/></label><label style={field}>Effective at<input name="effectiveAt" type="datetime-local" defaultValue={localDate(policy.effective_at)}/></label><label style={field}>Reason<textarea name="reason" required minLength={8}/></label><button className="ui-button ui-button--secondary">Save recurring policy</button></form></details>
    <details><summary>Introductory and cancellation terms</summary><form action={savePolicyOfferTermsAction} style={{display:"grid",gap:10,marginTop:12}}><input type="hidden" name="policyId" value={String(policy.id)}/><label style={field}>Intro price (₹, optional)<input disabled={policy.billing_cycle==="annual"} name="introPriceRupees" type="number" min="1" step="0.01" defaultValue={intro===null?"":intro/100}/></label><label style={field}>Intro billing periods<input disabled={policy.billing_cycle==="annual"} name="introBillingCycles" type="number" min="0" max="1" defaultValue={Number(offer.intro_billing_cycles??0)}/></label><label style={field}>Cancellation policy<select name="cancellationMode" defaultValue={String(offer.cancellation_mode??"period_end")}><option value="period_end">Cancel at period end</option><option value="immediate_if_unpaid">Immediate only when unpaid</option></select></label><label style={field}>Student-facing terms note<textarea name="termsNote" maxLength={500} defaultValue={String(offer.terms_note??"")}/></label><label style={field}>Reason<textarea name="reason" required minLength={8}/></label><button className="ui-button ui-button--secondary">Save offer terms</button></form></details>
    <form action={publishPolicyAction} style={{display:"flex",gap:8,marginTop:12,flexWrap:"wrap"}}><input type="hidden" name="policyId" value={String(policy.id)}/><input name="reason" required minLength={8} placeholder={future?"Reason for scheduled publication":"Publish reason"}/><button className="ui-button ui-button--primary" disabled={issues.length>0}>{future?"Schedule published policy":"Publish policy"}</button></form>
  </>;
}

function PricingSection({plans,terms,contracts,canEdit,nowMs}:{plans:Row[];terms:Map<string,Row>;contracts:Map<string,number>;canEdit:boolean;nowMs:number}){
  const planContracts=(planId:unknown)=>plans.filter(p=>String(p.plan_id)===String(planId)).reduce((sum,p)=>sum+(contracts.get(String(p.id))??0),0);
  return <div style={{display:"grid",gap:12,marginTop:16}}>{plans.map(p=>{
    const offer=terms.get(String(p.id))??{},live=plans.find(candidate=>String(candidate.plan_id)===String(p.plan_id)&&Number(candidate.is_live)===1),intro=offer.intro_price_subunits==null?null:Number(offer.intro_price_subunits),trial=Number(p.trial_days??0),today=trial>0?0:intro??Number(p.price_subunits??0),scheduled=Boolean(p.state==="published"&&Number(p.is_live)!==1&&p.effective_at&&Date.parse(String(p.effective_at))>nowMs),issues:string[]=[];
    if(String(p.tier_key)!=="free"&&Number(p.price_subunits??0)<100)issues.push("Paid recurring price must be at least ₹1.");
    if(intro!==null&&p.billing_cycle==="annual")issues.push("Yearly subscriptions cannot have introductory discounts.");
    if(intro!==null&&intro>Number(p.price_subunits??0))issues.push("Intro price cannot exceed recurring price.");
    if(intro!==null&&Number(offer.intro_billing_cycles??0)<1)issues.push("Intro price needs at least one billing period.");
    const diffs=live&&String(live.id)!==String(p.id)?[`Price ${money(live.price_subunits)} → ${money(p.price_subunits)}`,`Trial ${Number(live.trial_days??0)} → ${trial} days`,`Grace ${Number(live.grace_days??0)} → ${Number(p.grace_days??0)} days`]:[];
    const history=plans.filter(candidate=>String(candidate.plan_id)===String(p.plan_id)&&candidate.state==="retired");
    return <article key={String(p.id)} className="ui-card" style={{padding:18}}>
      <div style={{display:"flex",justifyContent:"space-between",gap:12,flexWrap:"wrap"}}><div><p className="eyebrow">{label(p.tier_key)} · {String(p.billing_cycle)}</p><h2>Pricing version {String(p.version)}</h2></div><strong>{Number(p.is_live)===1?"Effective now":scheduled?"Scheduled":p.state==="draft"?"Draft":"Previous"}</strong></div>
      <p>Recurring {money(p.price_subunits)} · {String(p.billing_duration_value)} {String(p.billing_duration_unit)} · effective {p.effective_at?when(p.effective_at):"on publish"}</p>
      {issues.length?<div className="ui-notice ui-notice--warning"><strong>Validation errors</strong><p>{issues.join(" ")}</p></div>:null}
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(250px,1fr))",gap:12}}>
        <div className="ui-card" style={{padding:14}}><strong>Preview as student</strong><p>Card / eMandate first charge: {money(p.price_subunits)}. Introductory offers require UPI and verified provider evidence.</p><p>Due today with eligible UPI: {money(today)}</p><p>Recurring: {money(p.price_subunits)} every {String(p.billing_duration_value)} {String(p.billing_duration_unit)}.</p>{intro!==null?<p>UPI-only intro price: {money(intro)} for {String(offer.intro_billing_cycles??0)} billing period(s).</p>:null}{trial>0?<p>Trial: {trial} days. Order checkout remains blocked until recurring subscription checkout can honor the deferred charge.</p>:null}<p>Cancellation: {String(offer.cancellation_mode??"period_end")==="period_end"?"paid-through access continues to period end":"immediate only when no paid-through access remains"}.</p></div>
        <div className="ui-card" style={{padding:14}}><strong>Draft diff</strong>{diffs.length?diffs.map(item=><p key={item}>{item}</p>):<p>This version matches the effective commercial basics or is already effective.</p>}</div>
        <div className="ui-card" style={{padding:14}}><strong>Publish impact</strong><p>{planContracts(p.plan_id)} existing contracted subscription(s) remain pinned to their purchased policy unless a valid transition is scheduled.</p><p>New checkouts resolve the effective published version and snapshot amount, currency, interval and offer terms.</p></div>
        <div className="ui-card" style={{padding:14}}><strong>Rollback history</strong><p>{history.length?history.map(item=>`v${String(item.version)}`).join(", "):"No retired pricing versions yet."}</p></div>
      </div>
      {canEdit&&String(p.tier_key)!=="free"?<form action={validateProviderPolicyAction} style={{display:"grid",gap:8,marginTop:12}}><input type="hidden" name="policyId" value={String(p.id)}/><input name="reason" required minLength={8} placeholder="Provider validation reason"/><button className="ui-button ui-button--secondary">Validate / provision recurring Razorpay mapping</button></form>:null}
      {canEdit&&Number(p.is_live)===1&&p.tier_key!=="free"?<form action={savePlanAvailabilityAction} style={{display:"grid",gap:8,marginTop:12}}><input type="hidden" name="planId" value={String(p.plan_id)}/><label>Plan availability<select name="mode" defaultValue={String(p.availability_mode??(Number(p.checkout_enabled)===1?"enabled":"stop_new_purchases"))}><option value="enabled">Accept new subscriptions</option><option value="stop_new_purchases">Stop new purchases; keep existing renewals</option><option value="retire">Retire plan; stop existing renewals</option></select></label><input name="reason" required minLength={8} aria-label="Availability change reason" placeholder="Reason for this change"/><button className="ui-button ui-button--secondary">Save availability</button></form>:null}
      {canEdit&&Number(p.is_live)===1&&p.billing_cycle==="monthly"&&p.tier_key!=="free"?<details style={{marginTop:12}}><summary>Single-checkout first-month offer</summary><p>In Razorpay Live Mode, create a subscription offer for exactly one cycle. Use a flat discount equal to the regular price minus the configured first-month price, with minimum payment equal to the regular price. Choose whether payment is blocked or continues at the regular price if offer validation fails. Match the dashboard setting below. Bind UPI and card offers separately. Bank debit offers are not supported by this flow.</p><form action={saveMandateOfferBindingAction} style={{display:"grid",gap:8}}><input type="hidden" name="policyId" value={String(p.id)}/><label>Payment method<select name="method"><option value="upi">UPI AutoPay</option><option value="card">Card</option></select></label><label>Razorpay subscription Offer ID<input name="offerId" required pattern="offer_[A-Za-z0-9]+"/></label><label>Dashboard evidence reference<input name="evidence" required minLength={12}/></label><label><input type="checkbox" name="confirmed" required/> I verified the live offer: correct discount, one cycle, all customers of this payment method, no bank or card restrictions, and the failure setting selected below.</label><label><input type="checkbox" name="allowRegularPriceFallback"/> Allow regular-price payment if the discount fails (customers must accept this before checkout).</label><input name="reason" required minLength={8} placeholder="Binding reason"/><button className="ui-button ui-button--secondary">Enable single checkout for this method</button></form></details>:null}
      {canEdit&&p.state==="draft"&&intro!==null?<details style={{marginTop:12}}><summary>Bind dashboard-verified UPI Subscription Offer</summary><form action={saveDraftOfferBindingAction} style={{display:"grid",gap:8}}><input type="hidden" name="policyId" value={String(p.id)}/><label>Razorpay Subscription Offer ID<input name="offerId" required pattern="offer_[A-Za-z0-9]+" defaultValue={String(offer.provider_offer_id??"")}/></label><label>Dashboard evidence reference<input name="evidence" required minLength={12}/></label><label><input type="checkbox" name="confirmed" required/> I reviewed the dashboard: UPI only, flat {money(Number(p.price_subunits)-Number(intro))} discount, minimum {money(p.price_subunits)}, one redemption, block payment when the offer fails.</label><input name="reason" required minLength={8} placeholder="Binding reason"/><button className="ui-button ui-button--secondary">Record offer evidence</button></form></details>:null}
      {canEdit&&p.state==="draft"?<PricingEditor policy={p} offer={offer} issues={issues} nowMs={nowMs}/>:null}
      {canEdit&&p.state==="retired"?<form action={publishPolicyAction} style={{display:"flex",gap:8,marginTop:12}}><input type="hidden" name="policyId" value={String(p.id)}/><input name="reason" required minLength={8} placeholder="Rollback reason"/><button className="ui-button ui-button--secondary">Restore this version</button></form>:null}
    </article>;
  })}</div>;
}

function ScheduledSection({plans,scheduledChanges,commercialChanges,canManage,nowMs}:{plans:Row[];scheduledChanges:Row[];commercialChanges:Row[];canManage:boolean;nowMs:number}){
  const futurePolicies=plans.filter(p=>p.state==="published"&&Number(p.is_live)!==1&&p.effective_at&&Date.parse(String(p.effective_at))>nowMs);
  return <>
    <section className="ui-card" style={{padding:18,marginTop:16}}><h2>Scheduled Changes</h2><p>Future pricing versions activate by their effective timestamp for new checkout and server entitlement resolution. Existing subscriber contracts remain grandfathered.</p>{futurePolicies.length?futurePolicies.map(p=><p key={String(p.id)}><strong>{label(p.tier_key)} · {String(p.billing_cycle)} v{String(p.version)}</strong> — {when(p.effective_at)} · {money(p.price_subunits)}</p>):<p>No pricing versions are waiting for a future effective date.</p>}</section>
    <section className="ui-card" style={{padding:18,marginTop:12}}><h2>Commercial renewal transitions</h2><p>Published price decreases and plan retirements are recorded here. Pending entries require renewal-worker processing; existing paid periods and contracted prices stay unchanged until that transition is applied.</p>{commercialChanges.length?<Table label="Commercial renewal transitions" layout="scroll" framed width="wide" highlightOnHover><TableHeader><TableRow><TableHead>Student</TableHead><TableHead>Change</TableHead><TableHead>Effective</TableHead><TableHead>Price</TableHead><TableHead>Approval grace</TableHead><TableHead>Status</TableHead></TableRow></TableHeader><TableBody>{commercialChanges.map(change=><TableRow key={String(change.id)}><TableCell>{String(change.user_id)}</TableCell><TableCell>{String(change.kind).replaceAll("_"," ")}</TableCell><TableCell>{when(change.effective_at)}</TableCell><TableCell>{change.target_price_subunits==null?"—":money(change.target_price_subunits)}</TableCell><TableCell>{String(change.approval_grace_days)} days</TableCell><TableCell>{String(change.state)}</TableCell></TableRow>)}</TableBody></Table>:<p>No commercial renewal changes queued.</p>}</section>
    <section className="ui-card" style={{padding:18,marginTop:12}}><h2>User plan transitions</h2>{scheduledChanges.length?scheduledChanges.map(change=><p key={String(change.id)}><code>{String(change.user_id)}</code> → {String(change.to_plan_name)} · {when(change.effective_at)} · {String(change.state)}</p>):<p>No user plan changes scheduled.</p>}{canManage?<form action={schedulePlanChangeAction} style={{display:"grid",gap:10,marginTop:14}}><label style={field}>Student user ID<input name="userId" required/></label><label style={field}>New plan<select name="toPlanId" required>{plans.filter(p=>Number(p.is_live)===1).map(p=><option key={String(p.plan_id)} value={String(p.plan_id)}>{label(p.tier_key)} · {String(p.billing_cycle)}</option>)}</select></label><label style={field}>Effective at<input name="effectiveAt" type="datetime-local" required/></label><label style={field}>Reason<textarea name="reason" required minLength={8}/></label><button className="ui-button ui-button--secondary">Schedule user plan change</button></form>:null}</section>
  </>;
}

function UsageSection({user,meters,canOverride}:{user?:string;meters:Row[];canOverride:boolean}){
  return <>
    <form method="get" className="ui-card" style={{padding:16,display:"flex",gap:8,flexWrap:"wrap",marginTop:16}}><input type="hidden" name="section" value="usage"/><input name="user" defaultValue={user??""} placeholder="Student user ID for usage meters"/><button className="ui-button ui-button--secondary">Load usage</button></form>
    {user?<section className="ui-card" style={{padding:16,marginTop:12}}><h2>Student usage meters</h2>{meters.length?meters.map(m=><p key={`${String(m.feature_key)}:${String(m.bucket_key)}`}><strong>{String(m.feature_key)}</strong> · {String(m.used_value)} used in {String(m.bucket_key)}</p>):<p>No metered usage recorded for this student.</p>}</section>:null}
    {canOverride?<details className="ui-card" style={{padding:18,marginTop:12}}><summary><strong>Per-student feature override</strong></summary><form action={grantOverrideAction} style={{display:"grid",gap:10,marginTop:12}}><label style={field}>Student user ID<input name="userId" required defaultValue={user??""}/></label><label style={field}>Feature key<input name="featureKey" required list={"implemented-plan-services-override"}/><datalist id={"implemented-plan-services-override"}>{PLAN_SERVICE_CATALOG.map(service=><option key={service.key} value={service.key}>{service.label}</option>)}</datalist></label><label><input type="checkbox" name="enabled" defaultChecked/> Allow feature</label><label style={field}>Quantity limit<input name="quantityLimit" type="number" min="0" step="any"/></label><label style={field}>Expires at<input name="expiresAt" type="datetime-local"/></label><label style={field}>Reason<textarea name="reason" required minLength={8}/></label><button className="ui-button ui-button--secondary">Save override</button></form></details>:null}
  </>;
}

export default async function PlansPage({searchParams}:{searchParams:Promise<Record<string,string|undefined>>}){
  const actor=await requireAdminPageCapability("billing.read"),query=await searchParams;
  const [{plans,features},operations]=await Promise.all([listGranularPolicies(),getCommercialPolicyAdminData()]);
  const section:SectionKey=isSection(query.section)?query.section:"pricing",meters=query.user?await getStudentUsageMeters(query.user):[];
  const canEdit=hasAdminCapability(actor.role,"billing.plan.configure"),canOverride=hasAdminCapability(actor.role,"entitlements.override"),canManage=hasAdminCapability(actor.role,"billing.manage");
  const filtered=plans.filter(p=>!query.view||String(p.plan_id)===query.view),terms=new Map<string,Row>(operations.offerTerms.map(row=>[String(row.policy_version_id),row])),contracts=new Map<string,number>(operations.contractCounts.map(row=>[String(row.policy_version_id),Number(row.contract_count??0)]));
  const liveIds=new Set(plans.filter(p=>Number(p.is_live)===1).map(p=>String(p.id))),guarded=new Set(features.filter(f=>liveIds.has(String(f.policy_version_id))&&Number(f.enabled)===1).map(f=>String(f.feature_key))),missingGuards=advertised.filter(feature=>!guarded.has(feature));
  const nowMs=Date.parse(operations.nowIso);
  return <main style={{maxWidth:1220,margin:"0 auto",padding:"28px 22px 52px"}}>
    <p className="eyebrow">COMMERCIAL CONTROL CENTRE</p><h1>Plans, access and pricing</h1><p>Draft safely, compare against the effective policy, preview student terms and publish only validated commercial contracts. Existing paid subscriptions keep their contracted policy unless an explicit transition is scheduled.</p>{query.notice?<p className="ui-notice ui-notice--success" role="status">{query.notice}</p>:null}
    <PageTabs section={section} view={query.view}/><PlanFilter section={section} view={query.view} plans={plans}/>
    {section==="plans"?<PlansSection plans={filtered} canEdit={canEdit} canManage={canManage}/>:null}
    {section==="features"?<FeaturesSection plans={filtered} features={features} canEdit={canEdit} missingGuards={missingGuards}/>:null}
    {section==="pricing"?<PricingSection plans={filtered} terms={terms} contracts={contracts} canEdit={canEdit} nowMs={nowMs}/>:null}
    {section==="scheduled"?<ScheduledSection plans={filtered} scheduledChanges={operations.scheduledChanges} commercialChanges={operations.commercialChanges} canManage={canManage} nowMs={nowMs}/>:null}
    {section==="usage"?<UsageSection user={query.user} meters={meters} canOverride={canOverride}/>:null}
  </main>;
}
