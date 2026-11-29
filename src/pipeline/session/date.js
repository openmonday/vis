// The local calendar date of an ISO timestamp, as YYYY-MM-DD.
export function formatLocalDate(isoTimestamp) {
  const d = new Date(isoTimestamp);
  if (Number.isNaN(d.getTime())) throw new Error(`invalid timestamp: ${isoTimestamp}`);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
