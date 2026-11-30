import { cache } from "react";
import { getPhase7CommunityHomeModel } from "@/lib/community/phase7";

export const getPreviewHomeModel = cache(getPhase7CommunityHomeModel);
