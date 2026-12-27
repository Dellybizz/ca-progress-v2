import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Icon, type IconName } from "../components/ui/icon";
import catalog from "../config/assets/icon-catalog.json";
const names=Object.keys(catalog.icons) as IconName[];
const meta={title:"Foundation/Icon",component:Icon,args:{name:"book",size:"large"},argTypes:{name:{control:"select",options:names},size:{control:"select",options:Object.keys(catalog.metrics.sizes)}}} satisfies Meta<typeof Icon>;
export default meta;
type Story=StoryObj<typeof meta>;
export const Playground:Story={};
export const Catalog:Story={render:()=> <div className="ca:grid ca:grid-cols-3 ca:tablet:grid-cols-6 ca:gap-3">{names.map(name=><div className="ca:flex ca:flex-col ca:items-center ca:gap-1 ca:p-2 ca:text-ui-xs" key={name}><Icon name={name} size="large"/><span>{name}</span></div>)}</div>};
