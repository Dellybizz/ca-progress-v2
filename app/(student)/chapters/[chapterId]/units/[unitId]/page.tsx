import type {Metadata} from "next";
import Link from "next/link";
import {notFound} from "next/navigation";
import {LoginRequired} from "@/components/auth/login-required";
import {ChapterHub} from "@/components/chapter-hub/chapter-hub";
import {getUnitHubModel} from "@/lib/chapter-hub/unit-service";
export const dynamic="force-dynamic";
export const metadata:Metadata={title:"Sub-unit Hub | CA Progress"};
export default async function UnitHubPage({params}:{params:Promise<{chapterId:string;unitId:string}>}){
 const {chapterId,unitId}=await params;
 const model=await getUnitHubModel(chapterId,unitId);
 if(model.mode==="missing"||model.mode==="scope_mismatch")notFound();
 if(model.mode==="guest")return <LoginRequired next={`/chapters/${encodeURIComponent(chapterId)}/units/${encodeURIComponent(unitId)}`} title="Sign in to open this sub-unit hub"/>;
 if(model.mode==="setup")return <Link className="ui-button ui-button--primary" href="/settings/profile">Complete your academic profile</Link>;
 return <ChapterHub model={model}/>;
}
