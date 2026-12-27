import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { DataTable, DataList, DataListItem } from "../components/ui/data-view";
import { Badge } from "../components/ui/badge";
import { EmptyState } from "../components/ui/empty-state";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { useState } from "react";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { DataListActions, DataListContent, DataListDescription, DataListMedia, DataListTitle } from "../components/ui/data-view";
import { Icon } from "../components/ui/icon";
import { containerWidths } from "../lib/design/responsive";

const rows=[{id:"1",subject:"Accounting",status:"Reviewed"},{id:"2",subject:"Law",status:"Pending"}];
function Example({empty=false}:{empty?:boolean}){return <DataTable caption="Study resources" rows={empty?[]:rows} rowKey={row=>row.id} columns={[{key:"subject",label:"Subject",render:row=>row.subject,priority:"primary"},{key:"status",label:"Status",render:row=><Badge tone={row.status==="Reviewed"?"success":"neutral"}>{row.status}</Badge>}]} empty={<EmptyState title="No resources" description="Try a different filter."/>}/>;}
const meta={title:"Data/Table and list",component:Example} satisfies Meta<typeof Example>;
export default meta;
type Story=StoryObj<typeof meta>;
export const Table:Story={};
export const Empty:Story={args:{empty:true}};
export const List:Story={render:()=> <DataList label="Subjects">{rows.map(row=><DataListItem key={row.id}>{row.subject} · {row.status}</DataListItem>)}</DataList>};


function EditableTable() {
  const [width, setWidth] = useState(containerWidths["data-table"] - 1);
  return <div className="ca:grid ca:min-w-0 ca:gap-3">
    <div className="ca:flex ca:flex-wrap ca:gap-2">
      <Button onClick={() => setWidth(containerWidths["data-table"])}>Table width</Button>
      <Button onClick={() => setWidth(280)}>Card width</Button>
    </div>
    <div data-testid="table-panel" style={{width, maxWidth:"100%"}}>
      <DataTable caption="Editable resources" rows={rows} rowKey={row=>row.id} framed columns={[
        {key:"subject",label:"Subject",priority:"primary",render:row=>row.subject},
        {key:"draft",label:"Draft",render:row=><Input label={row.subject+" draft"} defaultValue=""/>},
      ]}/>
    </div>
  </div>;
}

export const SingleTreeResponsive: Story = {
  render: () => <EditableTable/>,
  play: async ({canvasElement}) => {
    const canvas = within(canvasElement);
    const panel = canvas.getByTestId("table-panel");
    const input = canvas.getByRole("textbox",{name:"Accounting draft"});
    const table = canvas.getByRole("table",{name:"Editable resources"});
    const row = table.querySelector("tbody tr")!;
    const check = async () => {
      const wide = panel.getBoundingClientRect().width >= containerWidths["data-table"];
      await expect(getComputedStyle(row).display).toBe(wide ? "table-row" : "grid");
      await expect(panel.querySelectorAll("tbody tr").length).toBe(rows.length);
      await expect(panel.querySelectorAll("input").length).toBe(rows.length);
      await expect(canvas.getByRole("textbox",{name:"Accounting draft"})).toBe(input);
      await expect(panel.scrollWidth).toBeLessThanOrEqual(panel.clientWidth + 1);
    };
    await waitFor(check);
    await userEvent.type(input,"Keep my draft");
    await userEvent.click(canvas.getByRole("button",{name:"Table width"}));
    await waitFor(check);
    await expect(input).toHaveValue("Keep my draft");
    await userEvent.click(canvas.getByRole("button",{name:"Card width"}));
    await waitFor(check);
    await expect(input).toHaveValue("Keep my draft");
  },
};

export const DenseScrollable: Story = {
  render: () => <div style={{width:280,maxWidth:"100%"}}><DataTable caption="Dense audit matrix" rows={rows} rowKey={row=>row.id} columns={[{key:"subject",label:"Subject",render:row=>row.subject},{key:"status",label:"Status",render:row=>row.status}]} layout="scroll" width="wide" stickyHeader density="compact" striped="odd" highlightOnHover framed/></div>,
  play: async ({canvasElement}) => {
    const region = within(canvasElement).getByRole("region",{name:"Dense audit matrix scroll area"});
    await expect(region.scrollWidth).toBeGreaterThan(region.clientWidth);
    await expect(region).toHaveAttribute("tabindex","0");
    region.focus();
    await expect(region).toHaveFocus();
    await expect(getComputedStyle(region.querySelector("th")!).position).toBe("sticky");
  },
};

export const StructuredList: Story = {
  render: () => <DataList label="Study items">{rows.map(row=><DataListItem key={row.id} variant="outline"><DataListMedia><Icon name="book"/></DataListMedia><DataListContent><DataListTitle>{row.subject}</DataListTitle><DataListDescription>{row.status}</DataListDescription></DataListContent><DataListActions><Button variant="secondary" size="sm">Open {row.subject}</Button></DataListActions></DataListItem>)}</DataList>,
};
