import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { DataTable, DataList, DataListItem } from "../components/ui/data-view";
import { Badge } from "../components/ui/badge";
import { EmptyState } from "../components/ui/empty-state";
const rows=[{id:"1",subject:"Accounting",status:"Reviewed"},{id:"2",subject:"Law",status:"Pending"}];
function Example({empty=false}:{empty?:boolean}){return <DataTable caption="Study resources" rows={empty?[]:rows} rowKey={row=>row.id} columns={[{key:"subject",label:"Subject",render:row=>row.subject,priority:"primary"},{key:"status",label:"Status",render:row=><Badge tone={row.status==="Reviewed"?"success":"neutral"}>{row.status}</Badge>}]} empty={<EmptyState title="No resources" description="Try a different filter."/>}/>;}
const meta={title:"Data/Table and list",component:Example} satisfies Meta<typeof Example>;
export default meta;
type Story=StoryObj<typeof meta>;
export const Table:Story={};
export const Empty:Story={args:{empty:true}};
export const List:Story={render:()=> <DataList label="Subjects">{rows.map(row=><DataListItem key={row.id}>{row.subject} · {row.status}</DataListItem>)}</DataList>};
