export function arabicNumber(value: number | string): string {
  return String(value).replace(/\d/g, (digit) => "٠١٢٣٤٥٦٧٨٩"[Number(digit)]);
}

export function formatClock(date: Date): string {
  return new Intl.DateTimeFormat("ar-EG", {
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

export function formatHijri(date: Date, offsetDays = 0): string {
  const adjusted = offsetDays === 0 ? date : new Date(date.getTime() + offsetDays * 86_400_000);
  return new Intl.DateTimeFormat("ar-EG-u-ca-islamic", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(adjusted);
}

export function formatRemaining(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const clock =
    hours > 0
      ? `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`
      : `${minutes}:${String(seconds).padStart(2, "0")}`;
  return arabicNumber(clock);
}

export function dayKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}
