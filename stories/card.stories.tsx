import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Card, CardHeader, CardBody } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Progress } from "../components/ui/progress";
const meta={title:"Layout/Card",component:Card,args:{children:<><CardHeader title="Advanced Accounting" description="Chapter progress" action={<Button variant="ghost">Open</Button>}/><CardBody><Progress label="Completed" value={65} showValue/></CardBody></>}} satisfies Meta<typeof Card>;
export default meta;
type Story=StoryObj<typeof meta>;
export const Default:Story={};
export const Interactive:Story={args:{interactive:true}};
