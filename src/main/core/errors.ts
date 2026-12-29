/** خطأ رسالته مكتوبة للمستخدم */
export class UserError extends Error {}

export function describeError(e: unknown): string {
  if (e instanceof UserError) return e.message
  const code = (e as NodeJS.ErrnoException)?.code
  switch (code) {
    case 'ENOSPC':
      return 'لا توجد مساحة كافية على القرص لكتابة المقطع الجديد. الأصل لم يتغير.'
    case 'EBUSY':
      return 'الملف مفتوح في برنامج آخر. أغلقه ثم أعد المحاولة.'
    case 'EPERM':
    case 'EACCES':
      return 'لا يملك التطبيق صلاحية تعديل هذا الملف. تحقق من صلاحيات المجلد أو أغلق أي برنامج يستخدمه.'
    case 'ENOENT':
      return 'لم يعد الملف في مكانه. ربما نُقل أو حُذف من خارج التطبيق.'
    case 'EROFS':
      return 'القرص للقراءة فقط، فلا يمكن تعديل ملفاته.'
  }
  return `حدث خطأ غير متوقع: ${(e as Error)?.message ?? String(e)}`
}
