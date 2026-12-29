"use client";

import { useEffect, useState } from "react";
import { filterRailOpen, useFilterRailDesktop } from "@/lib/design/filter-rail-viewport";
import { ResourceFilterRail } from "../resources-preview/resources-preview";
import { Accordion, FilterSheet } from "@/components/ui/adaptive";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { CollectionViewSwitch, FilterChoice } from "@/components/ui/collection-controls";
import { Icon } from "@/components/ui/icon";
import { AdaptiveGrid } from "@/components/ui/layout";
import { LayoutItem, LayoutMotionGroup } from "@/components/ui/layout-motion";
import { Input } from "@/components/ui/input";
import { Drawer, Modal } from "@/components/ui/overlay";
import { Menu } from "@/components/ui/popover";
import { Progress } from "@/components/ui/progress";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { Tabs } from "@/components/ui/tabs";
import { Toast, useNotifications } from "@/components/ui/toast";
import { Tooltip } from "@/components/ui/tooltip";
import { useMotionMode } from "@/lib/design/use-motion-mode";
import { AppearanceControls } from "@/components/preferences/appearance-controls";
import { SortableExample } from "../design-system-test/sortable-example";
import { SwipeExample } from "../design-system-test/swipe-example";

const sampleCards = ["Accounting", "Law", "Tax"];

type Surface = "dialog" | "drawer" | "sheet";
export function AnimationTest() {
  const desktop = useFilterRailDesktop();
  const [desktopOpen,setDesktopOpen] = useState<boolean>();
  const [compactOpen,setCompactOpen] = useState<boolean>();
  const open=filterRailOpen(desktop,desktopOpen,compactOpen);
  const [group,setGroup] = useState("both");
  const [subject,setSubject] = useState("all");
  const [layout,setLayout] = useState<"cards"|"list">("cards");
  const [surface,setSurface] = useState<Surface|null>(null);
  const [saved,setSaved] = useState(false);
  const [progress,setProgress] = useState(20);
  const [loading,setLoading] = useState(false);
  const notifications = useNotifications();
  const notify = () => notifications.show({id:"motion-feedback",title:"Sample notification",description:"No data was changed.",tone:"success"});
  const close = () => setSurface(null);

  const filters = <>
    <FilterChoice kind="academic" label="Group" value={group} options={[["both","Both"],["1","Group 1"],["2","Group 2"]]}
      onChange={value=>{setGroup(value);setSubject("all");}}/>
    <FilterChoice kind="academic" label="Subject" value={subject} options={[["all","All subjects"],["accounts","Accounts"],["law","Law"]]}
      onChange={setSubject}/>
  </>;

  return <section aria-labelledby="animation-test-title" className="ca:grid ca:gap-4">
    <header>
      <h1 id="animation-test-title" className="text-heading">Animation test</h1>
      <p>Try the real shared interactions with sample data. Close and reopen quickly, use keyboard and touch, and compare standard, lightweight and reduced motion.</p>
    </header>
    <Card>
      <CardHeader title="Filter rail and adjacent content" description="The actual Resources filter: desktop rail or compact modal sheet."/>
      <CardBody>
        <ResourceFilterRail open={open} onToggle={()=>desktop?setDesktopOpen(!open):setCompactOpen(!open)} fields={filters} label="Demo filter rail">
          <Input aria-label="Sample resource search" placeholder="Search resources" leading={<Icon name="search" size="control"/>}/>
          <div className="ca:flex ca:flex-wrap ca:gap-2 ca:items-center">
            <CollectionViewSwitch layout={layout} onChange={setLayout}/>
            <span role="status">{layout === "cards" ? "Card layout" : "List layout"} · {subject === "all" ? "All subjects" : subject}</span>
          </div>
          <Card><CardHeader title="Sample resource" description="Adjacent content follows the filter rail without a separate timing curve."/></Card>
        </ResourceFilterRail>
      </CardBody>
    </Card>
    <Card>
      <CardHeader title="Overlays" description="Open and dismiss with Escape, backdrop or close button. Check focus restoration and exit transitions."/>
      <CardBody>
        <div className="ca:flex ca:flex-wrap ca:gap-2">
          <Button onClick={()=>setSurface("dialog")}>Open modal</Button>
          <Button variant="secondary" onClick={()=>setSurface("drawer")}>Open side drawer</Button>
          <Button variant="secondary" onClick={()=>setSurface("sheet")}>Open filter sheet</Button>
          <Menu label="Animation menu" items={[{id:"notify",label:"Show notification",onSelect:notify},{id:"disabled",label:"Disabled action",disabled:true,onSelect:()=>{}}]}
            trigger={({open,toggle,controlsId,onKeyDown})=><Button variant="secondary" aria-haspopup="menu" aria-expanded={open} aria-controls={controlsId} onClick={toggle} onKeyDown={onKeyDown}>Open menu <Icon name="chevronDown" size="small"/></Button>}/>
          <Tooltip label="Hover or focus to display the tooltip"><Button variant="secondary">Tooltip</Button></Tooltip>
        </div>
      </CardBody>
    </Card>
    <Modal open={surface==="dialog"} onClose={close} title="Modal transition"><Button onClick={close}>Done</Button></Modal>
    <Drawer open={surface==="drawer"} onClose={close} title="Side drawer transition"><p>Test the panel and backdrop on entry and exit.</p><Button onClick={close}>Done</Button></Drawer>
    <FilterSheet open={surface==="sheet"} onClose={close} title="Filter sheet transition">{filters}<Button onClick={close}>Apply filters</Button></FilterSheet>
    <Card>
      <CardHeader title="Hover, press and selection"/>
      <CardBody>
        <div className="ca:flex ca:flex-wrap ca:gap-2">
          <Button onClick={notify}>Primary button</Button><Button variant="secondary" onClick={notify}>Secondary button</Button>
          <Button variant="danger" onClick={notify}>Danger button</Button><Button disabled>Disabled button</Button>
          <Button variant="ghost" aria-pressed={saved} onClick={()=>setSaved(value=>!value)}><Icon name="bookmark" size="control" data-selection-indicator=""/>{saved?"Saved":"Save resource"}</Button>
        </div>
        <Tabs ariaLabel="Sample animated tabs" items={[{value:"one",label:"Overview",content:<p>Overview content</p>},{value:"two",label:"Details",content:<p>Details content</p>}]}/>
        <Accordion title="Expand section"><p>Expandable content with the shared disclosure.</p></Accordion>
      </CardBody>
    </Card>
    <Card>
      <CardHeader title="Progress, loading and feedback"/>
      <CardBody>
        <div className="ca:flex ca:flex-wrap ca:gap-2">
          <Button variant="secondary" onClick={()=>setProgress(value=>value===100?0:Math.min(100,value+20))}>Change progress</Button>
          <Button variant="secondary" onClick={()=>setLoading(value=>!value)}>{loading?"Stop loading":"Show loading"}</Button>
          <Button variant="secondary" onClick={notify}>Show notification</Button>
        </div>
        <Progress label="Sample progress" value={progress} showValue/>
        {loading && <><LoadingRegion label="Loading sample" className="ca:grid ca:gap-2"><Skeleton width="60%"/><Skeleton/><Skeleton width="80%"/></LoadingRegion><Progress label="Preparing sample" value={null} size="sm"/></>}
        {notifications.visible.map(item=><Toast key={item.id} title={item.title} description={item.description} tone={item.tone} onDismiss={()=>notifications.dismiss(item.id)}/>)}
      </CardBody>
    </Card>
    <LayoutMotionGroup><CardLayoutExample/></LayoutMotionGroup>
    <SortableExample/><SwipeExample/>
    <Card><CardHeader title="Appearance and reduced motion" description="Compare motion in the examples above."/><CardBody><MotionPreview/><AppearanceControls/></CardBody></Card>
  </section>;
}

export function CardLayoutExample() {
  const [cardOrder, setCardOrder] = useState(sampleCards);
  return <Card>
      <CardHeader title="Card layout transitions" action={<Button variant="secondary" onClick={() => setCardOrder(order => [...order.slice(1), order[0]])}>Rotate cards</Button>}/>
      <CardBody>
          <AdaptiveGrid role="list" aria-label="Reflow example cards" density="compact" equalRows>
            {cardOrder.map(subject => <LayoutItem key={subject} version={cardOrder.join(",")} role="listitem" className="ca:grid">
              <Card><CardHeader title={subject}/></Card>
            </LayoutItem>)}
          </AdaptiveGrid>
      </CardBody>
    </Card>;
}


function MotionPreview() {
  const [preview, setPreview] = useState(false);
  const mode = useMotionMode();
  useEffect(() => {
    if (!preview) return;
    const root = document.documentElement;
    root.dataset.motionPreview = "lightweight";
    return () => { delete root.dataset.motionPreview; };
  }, [preview]);

  return <div className="ca:flex ca:flex-wrap ca:items-center ca:gap-2">
    <Button variant="secondary" aria-pressed={preview} onClick={() => setPreview(enabled => !enabled)}>Preview lightweight motion</Button>
    <span role="status">Motion mode: {mode === "full" ? "Standard" : mode === "lightweight" ? "Lightweight" : "Reduced"}</span>
  </div>;
}
