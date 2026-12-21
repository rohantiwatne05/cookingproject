function dateKey(date: Date) {
  return [
    date.getUTCFullYear(),
    String(date.getUTCMonth() + 1).padStart(2, "0"),
    String(date.getUTCDate()).padStart(2, "0"),
  ].join("-");
}

function parseDate(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return dateKey(parsed) === date ? { year, month, day } : null;
}

export function getMonthlyVisitDate(startDate: string, monthOffset: number) {
  const start = parseDate(startDate);
  if (!start || !Number.isInteger(monthOffset) || monthOffset < 0) return null;

  const targetMonth = new Date(
    Date.UTC(start.year, start.month - 1 + monthOffset, 1),
  );
  const lastDay = new Date(
    Date.UTC(targetMonth.getUTCFullYear(), targetMonth.getUTCMonth() + 1, 0),
  ).getUTCDate();
  targetMonth.setUTCDate(Math.min(start.day, lastDay));

  return dateKey(targetMonth);
}

export function getMonthlyVisitDates(startDate: string, endDate: string) {
  const start = parseDate(startDate);
  const end = parseDate(endDate);
  if (!start || !end || endDate < startDate) return [];

  const lastMonthOffset =
    (end.year - start.year) * 12 + end.month - start.month;

  return Array.from({ length: lastMonthOffset + 1 }, (_, offset) =>
    getMonthlyVisitDate(startDate, offset),
  ).filter((date): date is string => date !== null && date <= endDate);
}

export function getMonthOffset(startDate: string, targetDate: string) {
  const start = parseDate(startDate);
  const target = parseDate(targetDate);
  if (!start || !target) return null;

  return (target.year - start.year) * 12 + target.month - start.month;
}
