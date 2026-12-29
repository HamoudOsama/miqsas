export const TRASH_FOLDER = '_للحذف'
/** كل ملف مؤقت يكتبه التطبيق يبدأ بهذه البادئة حتى لا يُعرض كمقطع */
export const TEMP_PREFIX = '~miqsas-'
/** ومعها بادئة الاسم السابق للتطبيق، «قصقصها» */
export const isTemp = (name: string): boolean => name.startsWith(TEMP_PREFIX) || name.startsWith('~qasqasha-')

const FORBIDDEN = /[<>:"/\\|?*\u0000-\u001f\u007f]/g
// محارف تحكم غير مرئية (اتجاه النص وما شابه) تجعل اسمين متطابقين شكلاً مختلفين فعلاً
const INVISIBLE = /[\u200b\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g
const RESERVED = /^(con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³]|conin\$|conout\$)(\.|$)/i
const MAX_LENGTH = 120

/** يحول ما كتبه المستخدم إلى اسم صالح في Windows، أو نصاً فارغاً إن لم يبق شيء */
export function cleanName(input: string): string {
  let name = input
    .normalize('NFC')
    .replace(INVISIBLE, '')
    .replace(FORBIDDEN, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  name = truncate(name, MAX_LENGTH).replace(/[. ]+$/, '').trimStart()
  if (!name) return ''
  if (RESERVED.test(name)) name = `_${name}`
  if (isTemp(name)) name = name.slice(1)
  return name
}

function truncate(text: string, max: number): string {
  if (text.length <= max) return text
  let out = ''
  for (const { segment } of new Intl.Segmenter('ar').segment(text)) {
    if (out.length + segment.length > max) break
    out += segment
  }
  return out
}

/** «اسم» ثم «اسم (2)» ثم «اسم (3)»... */
export function numbered(name: string, attempt: number): string {
  return attempt <= 1 ? name : `${name} (${attempt})`
}
