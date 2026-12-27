import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { ChartFrame } from "../components/ui/chart-frame";
import { Progress } from "../components/ui/progress";
const meta={title:"Data/Chart frame",component:ChartFrame,args:{title:"Study completion",summary:"Accounting: 65%, Law: 40%",children:<div className="ca:grid ca:gap-2"><Progress label="Accounting" value={65} showValue/><Progress label="Law" value={40} showValue/></div>,dataTable:<table><caption>Completion by subject</caption><thead><tr><th scope="col">Subject</th><th scope="col">Completion</th></tr></thead><tbody><tr><td>Accounting</td><td>65%</td></tr><tr><td>Law</td><td>40%</td></tr></tbody></table>}} satisfies Meta<typeof ChartFrame>;
export default meta;
type Story=StoryObj<typeof meta>;
export const AccessibleData:Story={};
