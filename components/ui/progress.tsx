type ProgressProps = {
  value: number | null;
  max?: number;
  label?: string;
  size?: "sm" | "md" | "lg";
};

function progressValue(value: number | null, max = 100) {
  const limit = Number.isFinite(max) && max > 0 ? max : 100;
  const current = value === null ? undefined : Math.max(0, Math.min(Number.isFinite(value) ? value : 0, limit));
  return { limit, current, percent: current === undefined ? undefined : current / limit * 100 };
}

/** Pass null when the amount of work is genuinely unknown. Zero means known zero. */
export function ProgressTrack({ value, max, label, size = "md", className }: ProgressProps & { className?: string }) {
  const { limit, current, percent } = progressValue(value, max);
  return (
    <div className={["ui-progress", `ui-progress--${size}`, className].filter(Boolean).join(" ")}
      data-slot="progress" data-indeterminate={current === undefined ? "" : undefined}
      role="progressbar" aria-valuemin={0} aria-valuemax={limit} aria-valuenow={current} aria-label={label || "Progress"}>
      <span data-slot="progress-indicator" aria-hidden="true" style={percent === undefined ? undefined : { width: `${percent}%` }} />
    </div>
  );
}

export function Progress({ label, showValue = false, ...props }: ProgressProps & { showValue?: boolean }) {
  const percent = showValue ? progressValue(props.value, props.max).percent : undefined;
  return (
    <div className="ui-progress-group">
      {(label || percent !== undefined) ? <div className="ui-progress-meta"><span>{label}</span>{percent !== undefined ? <strong>{Math.round(percent)}%</strong> : null}</div> : null}
      <ProgressTrack label={label} {...props} />
    </div>
  );
}
