import { BrandLogo } from "../../brand/brand-logo";
import {ProviderTile} from './provider-tile';
/* eslint-disable @next/next/no-img-element -- Local assets also run in the native app. */
import {useRef} from 'react';
import {motion} from 'motion/react';
import {SwipeViewport,useSwipeCarousel} from '../../ui/swipe-carousel';
import {OnboardingFrame,OnboardingProgress,OnboardingMascot,OnboardingHeading,OnboardingActions,webOnboardingAssets,type OnboardingAssets} from './design-system';
import './welcome.css';

export const onboardingFeatures=[
 {title:'Every chapter.\nA little closer.',description:'Track chapters, revisions and tests in one place.',kind:'progress'},
 {title:'A plan for\nyour next chapter.',description:'Turn your preparation into a clear daily study plan.',kind:'planner'},
 {title:'Your study space.\nAlways with you.',description:'Keep your study tools close. The app saves your work locally and syncs when connected.',kind:'offline'},
] as const;
export function BookWelcome({onBegin,assets=webOnboardingAssets}:{onBegin:()=>void;assets?:OnboardingAssets}){
 const opened=useRef(false);
 const dragged=useRef(false);
 function begin(){if(opened.current)return;opened.current=true;onBegin();}
 return <main className="ca-book-welcome" style={{backgroundImage:`url("${assets.stationery}")`}}>
   <span className="ca-book-brand"><BrandLogo placement="authentication"/></span>
   <div className="ca-book-title"><h1>CA<br/>Progress</h1><p>Your chapters, plans and progress. Together.</p></div>
   <div className="ca-book-entry">
     <motion.button type="button" className="ca-book-trigger" aria-label="Begin CA Progress welcome"
       drag dragSnapToOrigin dragMomentum={false}
       onPointerDown={()=>{dragged.current=false;}}
       onDragStart={()=>{dragged.current=true;}}
       onDragEnd={(event,{offset})=>{if(event.type!=="pointercancel"&&Math.hypot(offset.x,offset.y)>=24)begin();}}
       onClick={event=>{if(event.detail===0||!dragged.current)begin();}}>
       <img src={assets.book} draggable={false} width={120} height={120} alt=""/>
     </motion.button>
     <p>Move the book or tap to begin</p>
   </div>
   <footer><span>Track your progress</span><span>Plan your study</span><span>Keep your notes</span></footer>
 </main>;
}
function FeatureExample({kind}:{kind:typeof onboardingFeatures[number]['kind']}){
 return <div className="ca-feature-example" aria-label="Illustrative feature preview"><span className="ca-feature-example-label">Feature preview</span>{kind==='progress'?<><header><strong>Your progress</strong><small>Example</small></header>{[['Accounting Standards',72],['Company Accounts',48],['Taxation',24]].map(([name,value])=><div className="ca-feature-progress-row" key={name}><span>{name}</span><span className="ca-feature-mini-bar"><span style={{width:`${value}%`}}/></span></div>)}<footer>Chapters · Revisions · Tests</footer></>:kind==='planner'?<><header><strong>A little structure, every day</strong></header>{['Choose today’s chapters','Make time for revision','Practice a few questions'].map((name,index)=><div className="ca-feature-plan-row" key={name}><span>{index+1}</span>{name}</div>)}</>:<><header><strong>Ready when you are</strong></header><div className="ca-feature-offline"><span aria-hidden="true">✓</span><strong>Saved on your device</strong><p>Study tools and saved work stay close, even offline.</p><small>Cloud updates sync when connected.</small></div></>}</div>;
}
export function FeatureSignup({onGoogle,onLinkedIn,onLogin,onBack,assets=webOnboardingAssets,online=true,busy=false,error,onOfflineSetup}:{onGoogle:()=>void;onLinkedIn:()=>void;onLogin:()=>void;onBack:()=>void;assets?:OnboardingAssets;online?:boolean;busy?:boolean;error?:string;onOfflineSetup?:()=>void}){
 const {index,select,viewportRef}=useSwipeCarousel();
 const feature=onboardingFeatures[index];
 const slides=onboardingFeatures.map(slide=>({
   id:slide.kind,
   label:slide.title.replace('\n',' '),
   content:<><OnboardingMascot assets={assets} message="Your next chapter starts here."/>
     <OnboardingHeading title={slide.title.replace('\n',' ')} description={slide.description}/>
     <FeatureExample kind={slide.kind}/></>,
 }));
 const example=<FeatureExample kind={feature.kind}/>;
 return <OnboardingFrame className="ca-feature-frame" assets={assets} aside={<div className="ca-feature-desktop"><h2>{feature.title.split('\n').map((line,i)=><span key={line}>{i?<br/>:null}{line}</span>)}</h2>{example}<p>{feature.description}</p></div>}><OnboardingProgress step={index+1} total={onboardingFeatures.length} onBack={onBack}/><SwipeViewport viewportRef={viewportRef} selectedIndex={index} slides={slides} className="ca-feature-mobile"/><nav className="ca-feature-navigation" aria-label="Feature slides"><button type="button" disabled={index===0} aria-label="Previous feature" onClick={()=>select(index-1)}>‹</button><div>{onboardingFeatures.map((slide,i)=><button type="button" key={slide.kind} aria-label={`Feature ${i+1}: ${slide.description}`} aria-current={i===index?'step':undefined} onClick={()=>select(i)}><span/></button>)}</div><button type="button" disabled={index===onboardingFeatures.length-1} aria-label="Next feature" onClick={()=>select(index+1)}>›</button></nav><div className="ca-feature-announcement" aria-live="polite">Feature {index+1} of {onboardingFeatures.length}</div><div className="ca-feature-signup-heading"><h2>Your CA journey starts here.</h2><p>Connect your identity, then create your own login.</p></div>{!online?<p className="ca-feature-status" role="status">Welcome screens work offline. Connect to sign in or create an account.</p>:null}{error?<p className="ca-feature-status" role="alert">{error}</p>:null}<OnboardingActions><div className="ca-feature-provider-row"><ProviderTile target={assets?.assetTarget??(assets?.book.startsWith("assets/")?"native":"web")} provider="google" disabled={!online||busy} onClick={onGoogle}/><ProviderTile target={assets?.assetTarget??(assets?.book.startsWith("assets/")?"native":"web")} provider="linkedin" disabled={!online||busy} onClick={onLinkedIn}/></div><button type="button" className="ca-feature-login" disabled={!online||busy} onClick={onLogin}>Already have an account? Log in</button>{onOfflineSetup?<button type="button" className="ca-feature-login" onClick={onOfflineSetup}>Set up on this device</button>:null}</OnboardingActions></OnboardingFrame>;
}
