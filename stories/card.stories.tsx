import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Card, CardHeader, CardBody } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Progress } from "../components/ui/progress";
import { CardAction, CardContent, CardDescription, CardFooter, CardSection, CardTitle } from "../components/ui/card";

const meta={title:"Layout/Card",component:Card,args:{children:<><CardHeader title="Advanced Accounting" description="Chapter progress" action={<Button variant="ghost">Open</Button>}/><CardBody><Progress label="Completed" value={65} showValue/></CardBody></>}} satisfies Meta<typeof Card>;
export default meta;
type Story=StoryObj<typeof meta>;
export const Default:Story={};
export const Interactive:Story={args:{interactive:true}};

export const ComposableCard: Story = {
  render: () => <Card><CardSection><div className="ca:bg-ui-bg-subtle ca:p-4">Study material</div></CardSection><CardHeader><div><CardTitle>Course overview</CardTitle><CardDescription>Review your current study plan.</CardDescription></div><CardAction><Button variant="secondary" size="sm">Open</Button></CardAction></CardHeader><CardContent>Accounting and Tax</CardContent><CardFooter><Button>Continue studying</Button></CardFooter></Card>,
};
