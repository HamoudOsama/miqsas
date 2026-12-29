import path from 'node:path'
import koffi from 'koffi'

interface Native {
  move(from: string, to: string): void
  setTimes(file: string, birthNs: bigint, mtimeNs: bigint): void
}

const ERRORS: Record<number, string> = {
  2: 'ENOENT',
  3: 'ENOENT',
  5: 'EPERM',
  17: 'EXDEV',
  19: 'EROFS',
  32: 'EBUSY',
  33: 'EBUSY',
  80: 'EEXIST',
  112: 'ENOSPC',
  183: 'EEXIST'
}

function load(): Native {
  const k32 = koffi.load('kernel32.dll')
  const MoveFileExW = k32.func('int __stdcall MoveFileExW(const char16_t *from, const char16_t *to, uint32_t flags)')
  const CreateFileW = k32.func(
    'intptr_t __stdcall CreateFileW(const char16_t *name, uint32_t access, uint32_t share, void *security, uint32_t disposition, uint32_t flags, void *template)'
  )
  const SetFileTime = k32.func(
    'int __stdcall SetFileTime(intptr_t file, const void *creation, const void *access, const void *write)'
  )
  const CloseHandle = k32.func('int __stdcall CloseHandle(intptr_t handle)')
  const GetLastError = k32.func('uint32_t __stdcall GetLastError()')

  const fail = (what: string): never => {
    const n = GetLastError() as number
    throw Object.assign(new Error(`${what} (Windows ${n})`), { code: ERRORS[n] ?? 'EIO' })
  }

  // 1601-01-01 إلى 1970-01-01 بوحدة 100 نانوثانية
  const EPOCH = 116444736000000000n
  const filetime = (ns: bigint): Buffer => {
    const b = Buffer.alloc(8)
    b.writeBigUInt64LE(ns / 100n + EPOCH)
    return b
  }

  return {
    move(from, to) {
      // دون MOVEFILE_REPLACE_EXISTING: يفشل إن وُجد الهدف
      if (!MoveFileExW(path.toNamespacedPath(from), path.toNamespacedPath(to), 0)) fail('MoveFileEx')
    },
    setTimes(file, birthNs, mtimeNs) {
      const FILE_WRITE_ATTRIBUTES = 0x100
      const SHARE_ALL = 7
      const OPEN_EXISTING = 3
      const h = CreateFileW(path.toNamespacedPath(file), FILE_WRITE_ATTRIBUTES, SHARE_ALL, null, OPEN_EXISTING, 0x80, null)
      if (Number(h) === -1) fail('CreateFile')
      try {
        if (!SetFileTime(h, filetime(birthNs), null, filetime(mtimeNs))) fail('SetFileTime')
      } finally {
        CloseHandle(h)
      }
    }
  }
}

export const native: Native | null = process.platform === 'win32' ? load() : null
