import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { PageHeader } from "../components/ui/page-header";
import { Button } from "../components/ui/button";
const meta={title:"Layout/Page header",component:PageHeader,args:{eyebrow:"Study",title:"Accounting",description:"Review your chapter progress.",actions:<Button>Resume study</Button>}} satisfies Meta<typeof PageHeader>;
export default meta;
type Story=StoryObj<typeof meta>;
export const Default:Story={};
export const Mobile:Story={globals:{viewport:{value:"phone",isRotated:false}}};
