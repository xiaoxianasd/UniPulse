export function formatCountdownParts(targetTs, nowTs = Date.now()) {
  const diff = targetTs - nowTs;
  if (diff <= 0) {
    return { overdue: true, days: 0, hours: 0, minutes: 0, seconds: 0, label: '已截止', short: '已逾期' };
  }
  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;

  let short = '';
  if (days > 0) short = `剩 ${days}天 ${hours}小时`;
  else if (hours > 0) short = `剩 ${hours}小时 ${minutes}分`;
  else short = `剩 ${minutes}分 ${seconds}秒`;

  return {
    overdue: false,
    days,
    hours,
    minutes,
    seconds,
    padH: String(hours).padStart(2, '0'),
    padM: String(minutes).padStart(2, '0'),
    padS: String(seconds).padStart(2, '0'),
    label: `${days}天 ${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`,
    short
  };
}

export function getUrgencyLevel(dueAt, completed, nowTs = Date.now()) {
  if (completed) return 'done';
  const diffHours = (dueAt - nowTs) / 3600000;
  if (diffHours <= 24) return 'urgent';
  if (diffHours <= 72) return 'warning';
  return 'normal';
}

export function formatRelativeTime(ts) {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return '刚刚';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}分钟前`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}小时前`;
  const d = new Date(ts);
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function formatDateTime(ts) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
