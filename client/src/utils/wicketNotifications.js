/**
 * Pure helpers for browser Wicket Push Notifications (while tab is open).
 */

export function isNotificationSupported() {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getNotificationPermission() {
  if (!isNotificationSupported()) return 'unsupported';
  return window.Notification.permission;
}

export function shouldNotifyWicket({
  ball,
  alertsEnabled,
  permission,
  notifiedSeqs,
  isReplay = false,
}) {
  if (!ball || !ball.is_wicket) return false;
  if (isReplay) return false;
  if (!alertsEnabled) return false;
  if (permission !== 'granted') return false;
  if (notifiedSeqs && notifiedSeqs.has(ball.seq)) return false;
  return true;
}

export function buildWicketNotificationPayload(ball, scoreboard) {
  const wicketDesc = ball.wicket_type ? ` (${ball.wicket_type})` : '';
  const scorePart = scoreboard
    ? ` · ${scoreboard.teamBatting} ${scoreboard.runs}/${scoreboard.wickets} (${scoreboard.overs} ov)`
    : '';
  return {
    title: `WICKET! ${ball.batter} OUT${wicketDesc}`,
    body: `${ball.bowler} strikes at ${ball.over_num}.${ball.ball_in_over}${scorePart}`,
    tag: `wicket-${ball.match_id || 'demo'}-${ball.seq}`,
  };
}
