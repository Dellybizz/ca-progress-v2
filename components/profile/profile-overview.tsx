import Link from 'next/link';
import { ProfilePhotoEditor } from './profile-photo-editor';
import type { CSSProperties } from 'react';
import { Icon } from '@/components/ui/icon';
import { ProfileAboutRows } from './profile-about-rows';
import { ProfileInlineSection, type ProfileStudyOptions } from './profile-inline-section';
import type { OwnerStudyProfileSettings } from '@/lib/profile/study-profile';
import { ShareProfile } from './share-profile';
import { ProfileStudyActivity } from './profile-study-activity';
import type { ActivityDay } from '@/lib/profile/activity';

export type ProfileOverviewProps = {
  userId:string; name:string; avatar:string|null; avatarPath?:string|null; bio:string; level:string; group:string; attempt:string; dailyMinutes:number; visibility:string; buddyCount:number;
  studyOptions?: ProfileStudyOptions; privacySettings?: OwnerStudyProfileSettings;
  stats:{completed:number|null;chapters:number|null;streak:number;totalSeconds:number;activity:ActivityDay[]};
};
export function ProfileOverview({userId,name,avatar,avatarPath,bio,level,group,attempt,dailyMinutes,visibility,buddyCount,studyOptions,privacySettings,stats}:ProfileOverviewProps) {
  const percent = stats.chapters ? Math.round((stats.completed ?? 0)/stats.chapters*100) : 0;
  const hours = (seconds:number) => `${Number((seconds/3600).toFixed(1))}h`;
  const aboutRows = <ProfileAboutRows values={[level, group, attempt, `${dailyMinutes} minutes`]} />;
  const visibilityText = visibility === 'public' ? 'Your profile is visible to everyone.' : visibility === 'buddies' ? 'Your profile is visible to eligible study buddies.' : 'Your profile is visible only to you.';
  return <div className="student-profile">
    <section className="student-profile-identity" aria-label="Your profile">
      <div className="student-profile-identity-main">
        <ProfilePhotoEditor name={name} avatar={avatar} avatarPath={avatarPath} large />
        <div className="student-profile-intro"><p className="student-profile-eyebrow">My study profile</p><ProfileInlineSection section="identity" name={name} bio={bio}><h1>{name}</h1><p>{bio || 'Steady steps. A stronger you.'}</p></ProfileInlineSection><div className="student-profile-tags"><span>CA {level}</span><span>{group}</span><span>{attempt}</span></div><Link href="/study-buddy"><strong>{buddyCount}</strong> study {buddyCount === 1 ? 'buddy' : 'buddies'}</Link></div>
      </div>
      <nav className="student-profile-tabs" aria-label="Profile sections"><span aria-current="page">Overview</span><Link href="/progress">Progress</Link><Link href="/analytics">Study stats</Link><Link href="/calendar">Calendar</Link><Link href="/notes">Notes</Link><Link href="/activity">Activity</Link></nav>
    </section>
    <div className="student-profile-columns"><div className="student-profile-primary">
      <section className="student-profile-journey" aria-labelledby="journey-title">
        <div className="student-profile-journey-heading"><div><h2 id="journey-title">Your study journey</h2><p>Steady steps. A stronger you.</p></div><span><Icon name="calendar" size={16}/>{attempt} attempt</span></div>
        <div className="student-profile-coverage"><div className="student-profile-ring" style={{'--coverage':`${percent}%`} as CSSProperties}><Icon name="book" size={36}/></div><div><p className="student-profile-count">{stats.completed ?? '—'} <span>/ {stats.chapters ?? '—'}</span></p><p>chapters completed</p><small>{stats.chapters ? `${percent}% of your syllabus` : 'Syllabus not available for this selection'}</small></div></div>
        <div className="student-profile-metrics">{[{icon:'sparkles' as const,value:`${stats.streak} days`,label:'Current streak'},{icon:'clock' as const,value:hours(stats.totalSeconds),label:'Study time'},{icon:'target' as const,value:`${dailyMinutes}m`,label:'Daily goal'}].map(item=><div key={item.label}><Icon name={item.icon} size={29}/><div><strong>{item.value}</strong><span>{item.label}</span></div></div>)}</div>
      </section>
      <ProfileStudyActivity activity={stats.activity} />
    </div><aside className="student-profile-secondary">
      <section className="student-profile-card"><header><h2>About</h2></header>{studyOptions ? <ProfileInlineSection section="about" options={studyOptions}>{aboutRows}</ProfileInlineSection> : aboutRows}</section>
      <section className="student-profile-card student-profile-visibility"><div className="student-profile-lock"><Icon name="lock"/></div><div><h2>Profile visibility</h2>{privacySettings ? <ProfileInlineSection section="privacy" userId={userId} settings={privacySettings}><p>{visibilityText} You control what others see.</p></ProfileInlineSection> : <p>{visibilityText} You control what others see.</p>}<div className="profile-visibility-actions"><ShareProfile userId={userId} visibility={visibility}/><Link href={`/study-profile/${encodeURIComponent(userId)}`}>View profile</Link></div></div></section>
    </aside></div>
  </div>;
}
