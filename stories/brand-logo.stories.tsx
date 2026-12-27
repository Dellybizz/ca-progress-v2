import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { BrandLogo } from "../components/brand/brand-logo";
import { brandPlacements } from "../config/assets/placements";
const meta={title:"Foundation/Brand logo",component:BrandLogo,args:{placement:"desktopNavigation"},argTypes:{placement:{control:"select",options:Object.keys(brandPlacements)}}} satisfies Meta<typeof BrandLogo>;
export default meta;
type Story=StoryObj<typeof meta>;
export const Desktop:Story={};
export const Compact:Story={args:{placement:"compactNavigation"}};
export const Authentication:Story={args:{placement:"authentication"}};
