export function formatTimeInIndia(time: string) {
  const [hourText, minuteText] = time.split(":");
  const hours = Number(hourText);
  const minutes = Number(minuteText);

  if (
    !/^\d{2}$/.test(hourText ?? "") ||
    !/^\d{2}$/.test(minuteText ?? "") ||
    hours > 23 ||
    minutes > 59
  ) {
    throw new RangeError("Time must be a valid 24-hour time.");
  }

  return `${hours % 12 || 12}:${String(minutes).padStart(2, "0")} ${hours < 12 ? "am" : "pm"} IST`;
}
