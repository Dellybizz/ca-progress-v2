"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { Icon } from "@/components/ui/icon";
import type { ActivityDay } from "@/lib/profile/activity";

function duration(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  if (seconds > 0 && minutes === 0) return "<1m";
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

export function ProfileStudyActivity({ activity }: { activity: ActivityDay[] }) {
  const titleId = useId();
  const [previous, setPrevious] = useState(false);
  const end = activity.length - (previous ? 7 : 0);
  const days = activity.slice(Math.max(0, end - 7), end);
  const comparison = activity.slice(Math.max(0, end - 14), Math.max(0, end - 7));
  const total = days.reduce((sum, day) => sum + day.seconds, 0);
  const prior = comparison.reduce((sum, day) => sum + day.seconds, 0);
  const change = prior > 0 ? Math.round((total - prior) / prior * 100) : null;
  const step = Math.max(1, Math.ceil(Math.max(0, ...days.map(day => day.seconds)) / 10800));
  const maximum = step * 10800;

  return <section className="student-profile-card profile-activity" aria-labelledby={titleId}>
    <header>
      <h2 id={titleId}><span className="profile-activity-icon"><Icon name="chart" size={23} /></span>Study activity</h2>
      {activity.length >= 14 ? <select aria-label="Study activity period" value={previous ? "previous" : "latest"} onChange={event => setPrevious(event.target.value === "previous")}>
        <option value="latest">Last 7 days</option>
        <option value="previous">Previous 7 days</option>
      </select> : <span className="profile-activity-period">Last 7 days</span>}
    </header>
    <div className="profile-activity-body">
      <div className="profile-activity-total">
        <span>Total study time</span>
        <strong>{duration(total)}</strong>
        {total === 0 ? <small className="profile-activity-note">− No activity yet</small>
          : change === null ? <small>No activity in the preceding 7 days</small>
          : <small><b className="profile-activity-note">{change > 0 ? "+" : ""}{change}%</b> vs preceding 7 days</small>}
      </div>
      <div className={`profile-activity-chart${total ? "" : " profile-activity-chart--empty"}`}>
        {total > 0 ? <div className="profile-activity-axis" aria-hidden="true">
          {[3, 2, 1, 0].map(tick => <span key={tick}>{tick * step}h</span>)}
        </div> : <div className="profile-activity-empty">
          <h3>No study activity yet</h3>
          <Link href="/study" className="profile-activity-start">Start studying <Icon name="arrow" size={16} /></Link>
        </div>}
        <div className="profile-activity-plot" role={total ? "img" : undefined}
          aria-label={total ? days.map(day => `${day.date}: ${duration(day.seconds)}`).join(", ") : undefined}>
          {total > 0 ? <div className="profile-activity-grid" aria-hidden="true"><i/><i/><i/><i/></div> : null}
          <div className="profile-activity-days">
            {days.map(day => {
              const height = day.seconds / maximum * 100;
              return <div className="profile-activity-day" key={day.date}>
                <div className="profile-activity-bar-space" aria-hidden="true">
                  {total > 0 && day.seconds > 0 ? <>
                    <span className="profile-activity-bar-label" style={{ bottom: `${height}%` }}>{duration(day.seconds)}</span>
                    <i className="profile-activity-bar" style={{ height: `${height}%` }} />
                  </> : <i className="profile-activity-bar profile-activity-bar--placeholder" />}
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
