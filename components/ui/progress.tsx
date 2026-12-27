export function Progress({ value, max = 100, label, showValue = false, size = "md" }: { value: number; max?: number; label?: string; showValue?: boolean; size?: "sm" | "md" | "lg" }) {
  const safeMax = Number.isFinite(max) && max > 0 ? max : 100;
  const safe = Math.max(0, Math.min(Number.isFinite(value) ? value : 0, safeMax));
  const percent = Math.round((safe / safeMax) * 100);
  return (
    <div className="ui-progress-group">
      {(label || showValue) ? <div className="ui-progress-meta"><span>{label}</span>{showValue ? <strong>{percent}%</strong> : null}</div> : null}
      <div className={`ui-progress ui-progress--${size}`} data-slot="progress" role="progressbar" aria-valuemin={0} aria-valuemax={safeMax} aria-valuenow={safe} aria-label={label || "Progress"}>
        <span data-slot="progress-indicator" style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}
