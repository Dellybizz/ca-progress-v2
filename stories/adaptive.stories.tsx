import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useState } from "react";
import { Accordion, FilterSheet, MobileSummary, StickyActionArea } from "../components/ui/adaptive";
import { Button } from "../components/ui/button";
import { Select } from "../components/ui/select";
function Example(){const [open,setOpen]=useState(false);return <div className="ca:grid ca:gap-3"><MobileSummary title="Today" detail="3 chapters to review"/><Accordion title="Study details"><p>Two subjects in progress.</p></Accordion><StickyActionArea><Button onClick={()=>setOpen(true)}>Filters</Button></StickyActionArea><FilterSheet open={open} onClose={()=>setOpen(false)}><Select label="Subject" name="subject"><option>Accounting</option><option>Law</option></Select><Button onClick={()=>setOpen(false)}>Apply</Button></FilterSheet></div>;}
const meta={title:"Layout/Adaptive controls",component:Example} satisfies Meta<typeof Example>;
export default meta;
type Story=StoryObj<typeof meta>;
export const Mobile:Story={globals:{viewport:{value:"phone",isRotated:false}}};
