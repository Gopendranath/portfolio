const IST_FORMATTER = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Kolkata',
  hour: '2-digit',
  minute: '2-digit',
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour12: false,
})

function part(parts: Intl.DateTimeFormatPart[], type: Intl.DateTimeFormatPartTypes): string {
  return parts.find((entry) => entry.type === type)?.value ?? ''
}

export function formatIstTime(date: Date): string {
  const parts = IST_FORMATTER.formatToParts(date)
  return `${part(parts, 'hour')}:${part(parts, 'minute')} IST · ${part(parts, 'day')} ${part(parts, 'month')} ${part(parts, 'year')}`
}
