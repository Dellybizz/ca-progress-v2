// An expired but unfinalized strict attempt stays locked.
export const noOpenStrictTestSql = `NOT EXISTS(
  SELECT 1 FROM centre_attempts active
  WHERE active.user_id=? AND active.mode='exam' AND (active.submitted_at IS NULL OR EXISTS(
    SELECT 1 FROM centre_live_mocks event WHERE event.test_id=active.test_id AND event.published_at IS NULL
  ))
)`;
