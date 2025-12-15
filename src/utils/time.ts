import dayjs from 'dayjs'
export function toDayKey(date: Date) {
return dayjs(date).format('YYYY-MM-DD')
}
export function overlaps(aStart: Date, aEnd: Date, bStart: Date, bEnd: Date) {
return aStart < bEnd && aEnd > bStart
}