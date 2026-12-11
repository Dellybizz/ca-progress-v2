"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { Icon } from "@/components/ui/icon";
import type { ActivityDay } from "@/lib/profile/activity";

function duration(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  if (seconds > 0 && minutes === 0) return `${Math.max(1, Math.floor(seconds))}s`;
  if (minutes > 0 && minutes < 60) return `${minutes}m`;
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

const tickSizes = [1, 2, 5, 10, 15, 20, 30, 60, 120, 180, 300, 600, 900, 1200, 1800, 3600, 7200, 10800, 14400, 21600];
const ticks = [3, 2, 1, 0];

function tickLabel(seconds: number) {
  if (seconds === 0) return "0";
  if (seconds % 3600 === 0) return `${seconds / 3600}h`;
  if (seconds % 60 === 0) return `${seconds / 60}m`;
  return `${seconds}s`;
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
  const peak = Math.max(0, ...days.map(day => day.seconds));
  const step = tickSizes.find(seconds => seconds * 3 >= peak) ?? Math.ceil(peak / 10800) * 3600;
  const maximum = step * 3;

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
          {ticks.map(tick => <span key={tick} style={{ top: `${(3 - tick) / 3 * 100}%` }}>{tickLabel(tick * step)}</span>)}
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
