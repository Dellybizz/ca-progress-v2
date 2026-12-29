import {VideoMiniPlayerProvider} from "@/components/viewers/video-mini-player";
import {TransferProvider} from "@/components/resources/transfer-provider";
import { AppShell } from "@/components/shell/app-shell";
import { TimezoneSync } from "@/components/study/timezone-sync";
import { StudentContextProvider } from "@/components/academic/student-context-provider";
import { getStudentContext } from "@/lib/academic/student-context";
import { OfflineRuntime } from "@/components/offline/offline-runtime";
import { getProfileForUser, loadAttemptOptions } from "@/lib/auth/server";
import { isCurrentGuestTestUser } from "@/lib/auth/cloudflare";
import { getProfileAvatarAccessUrl } from "@/lib/profile/service";
import { SessionRuntime } from "@/components/auth/session-runtime";

export default async function StudentLayout({ children }: { children: React.ReactNode }) {
  const context = await getStudentContext();
  const [attempts, guestSession] = await Promise.all([
    context.mode === "ready" ? loadAttemptOptions() : [],
    context.userId ? isCurrentGuestTestUser(context.userId) : context.mode === "guest",
  ]);
  const authenticated = !guestSession && context.mode !== "guest";
  const profile = authenticated && context.userId ? await getProfileForUser(context.userId) : null;
  const avatarUrl = profile && context.userId ? await getProfileAvatarAccessUrl(context.userId, profile.avatar_url) : null;
  const viewer = { authenticated, avatarUrl, label: context.displayName, initial: context.displayName.charAt(0).toUpperCase() || "S", role: context.role };
  return <StudentContextProvider value={context}><TransferProvider><VideoMiniPlayerProvider key={context.userId||'guest'}><AppShell area="student" viewer={viewer} studentContext={context} attempts={attempts}><SessionRuntime authenticated={viewer.authenticated}/><TimezoneSync/><OfflineRuntime/>{children}</AppShell></VideoMiniPlayerProvider></TransferProvider></StudentContextProvider>;
}
