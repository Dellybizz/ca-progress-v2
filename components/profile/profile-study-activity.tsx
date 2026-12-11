"use client";

import { useId, useState, type CSSProperties } from "react";
import Link from "next/link";
import { Icon } from "@/components/ui/icon";
import { profileActivityPeriods, profileActivityWindow, type ActivityDay, type ProfileActivityPeriod } from "@/lib/profile/activity";

function duration(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  if (seconds > 0 && minutes === 0) return `${Math.max(1, Math.floor(seconds))}s`;
  if (minutes > 0 && minutes < 60) return `${minutes}m`;
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

const tickSizes = [1, 2, 5, 10, 15, 20, 30, 60, 120, 180, 300, 600, 900, 1200, 1800, 3600, 7200, 10800, 14400, 21600];
const ticks = [3, 2, 1, 0];
const dateLabel = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

export function studyActivityState(total: number, previous: boolean, lifetimeSeconds: number) {
  if (total > 0) return "populated";
  if (previous) return "historical-empty";
  return lifetimeSeconds > 0 ? "recent-empty" : "first-time-empty";
}

const emptyCopy = {
  "first-time-empty": "No study activity yet",
  "recent-empty": "No study time in this period",
  "historical-empty": "No study time in this period",
} as const;

function tickLabel(seconds: number) {
  if (seconds === 0) return "0";
  if (seconds % 3600 === 0) return `${seconds / 3600}h`;
  if (seconds % 60 === 0) return `${seconds / 60}m`;
  return `${seconds}s`;
}

export function ProfileStudyActivity({ activity, lifetimeSeconds }: { activity: ActivityDay[]; lifetimeSeconds: number }) {
  const titleId = useId();
  const [period, setPeriod] = useState<ProfileActivityPeriod>("latest");
  const { days, bars, comparison, historical } = profileActivityWindow(activity, period);
  const total = days.reduce((sum, day) => sum + day.seconds, 0);
  const prior = comparison.reduce((sum, day) => sum + day.seconds, 0);
  const state = studyActivityState(total, historical, lifetimeSeconds);
  const dateRange = days.length === 1 ? dateLabel.format(new Date(days[0].date)) : days.length ? `${dateLabel.format(new Date(days[0].date))} – ${dateLabel.format(new Date(days[days.length - 1].date))}` : null;
  const change = prior > 0 ? Math.round((total - prior) / prior * 100) : null;
  const peak = Math.max(0, ...bars.map(day => day.seconds));
  const step = tickSizes.find(seconds => seconds * 3 >= peak) ?? Math.ceil(peak / 10800) * 3600;
  const maximum = step * 3;

  return <section className="student-profile-card profile-activity" data-activity-state={state} aria-labelledby={titleId}>
    <header>
      <h2 id={titleId}><span className="profile-activity-icon"><Icon name="chart" size={23} /></span>Study activity</h2>
      <div className="profile-activity-period-controls">
      {dateRange ? <span className="profile-activity-dates">{dateRange}</span> : null}
      {activity.length >= 14 ? <select aria-label="Study activity period" value={period} onChange={event => setPeriod(event.target.value as ProfileActivityPeriod)}>
        {profileActivityPeriods.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select> : <span className="profile-activity-period">Last 7 days</span>}
      </div>
    </header>
    <div className="profile-activity-body">
      <div className="profile-activity-total">
        <span>Total study time</span>
        <strong>{duration(total)}</strong>
        {state === "populated" && change !== null ? <small>
          <b className={change > 0 ? "profile-activity-note" : undefined}>{change > 0 ? "+" : ""}{change}%</b> vs preceding period
        </small> : null}
      </div>
      <div className={`profile-activity-chart${total ? "" : " profile-activity-chart--empty"}`}>
        {state === "populated" ? <div className="profile-activity-axis" aria-hidden="true">
          {ticks.map(tick => <span key={tick} style={{ top: `${(3 - tick) / 3 * 100}%` }}>{tickLabel(tick * step)}</span>)}
        </div> : <div className="profile-activity-empty">
          <h3>{emptyCopy[state]}</h3>
          {state === "historical-empty"
            ? <button className="profile-activity-return" type="button" onClick={() => setPeriod("latest")}>View last 7 days</button>
            : <Link href="/study" className="profile-activity-start">Start studying <Icon name="arrow" size={16} /></Link>}
        </div>}
        <div className="profile-activity-plot" role={total ? "img" : undefined}
          aria-label={total ? bars.map(day => `${day.accessibleDate}: ${duration(day.seconds)}`).join(", ") : undefined}>
          {total > 0 ? <div className="profile-activity-grid" aria-hidden="true"><i/><i/><i/><i/></div> : null}
          <div className="profile-activity-days" style={{ "--activity-columns": Math.max(1, bars.length) } as CSSProperties}>
            {bars.map(day => {
              const height = day.seconds / maximum * 100;
              return <div className="profile-activity-day" key={day.date}>
                <div className="profile-activity-bar-space" aria-hidden="true">
                  {total > 0 && day.seconds > 0 ? <>
                    <span className="profile-activity-bar-label" style={{ bottom: `${height}%` }}>{duration(day.seconds)}</span>
                    <i className="profile-activity-bar" style={{ height: `${height}%` }} />
                  </> : total === 0 ? <i className="profile-activity-bar profile-activity-bar--placeholder" /> : null}
                </div>
                <small>{day.label}</small>
              </div>;
            })}
          </div>
        </div>
      </div>
    </div>
  </section>;
}
