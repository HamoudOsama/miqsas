import { createHash } from 'node:crypto'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import type { Clip, SortOrder } from '../../shared/types'
import { TEMP_PREFIX, TRASH_FOLDER } from '../../shared/names'
import type { Store } from './store'

const VIDEO = new Set([
  '.mp4', '.m4v', '.mov', '.mkv', '.webm', '.avi', '.flv', '.ts', '.m2ts', '.mts', '.wmv'
])

export const clipId = (file: string): string => createHash('sha1').update(file).digest('hex').slice(0, 16)

export interface ScannedClip extends Clip {
  path: string
}

export async function toClip(file: string, root: string): Promise<ScannedClip> {
  const s = await fs.stat(file)
  const { name, ext, dir } = path.parse(file)
  return {
    id: clipId(file),
    path: file,
    title: name,
    ext,
    folder: path.relative(root, dir).split(path.sep).join(' / '),
    size: s.size,
    mtimeMs: s.mtimeMs
  }
}

export async function scan(
  root: string,
  store: Pick<Store, 'isReviewed'>
): Promise<{ clips: ScannedClip[]; reviewed: number }> {
  const files: string[] = []
  const walk = async (dir: string, top: boolean): Promise<void> => {
    let entries
    try {
      entries = await fs.readdir(dir, { withFileTypes: true })
    } catch (e) {
      if (top) throw e
      return // مجلد فرعي محمي لا يمنع عرض البقية
    }
    for (const e of entries) {
      if (e.name.startsWith('.') || e.name.startsWith('$') || e.name.startsWith(TEMP_PREFIX)) continue
      const p = path.join(dir, e.name)
      if (e.isDirectory()) {
        if (e.name !== TRASH_FOLDER) await walk(p, false)
      } else if (e.isFile() && VIDEO.has(path.extname(e.name).toLowerCase())) files.push(p)
    }
  }
  await walk(root, true)

  const clips: ScannedClip[] = []
  let reviewed = 0
  let next = 0
  await Promise.all(
    Array.from({ length: 8 }, async () => {
      while (next < files.length) {
        const file = files[next++]
        const clip = await toClip(file, root).catch(() => null)
        if (!clip || clip.size === 0) continue
        if (await store.isReviewed(file, clip.size, clip.mtimeMs)) reviewed++
        else clips.push(clip)
      }
    })
  )
  return { clips, reviewed }
}

export function sortClips<T extends Clip>(clips: T[], order: SortOrder): T[] {
  const by = {
    newest: (a: T, b: T) => b.mtimeMs - a.mtimeMs,
    oldest: (a: T, b: T) => a.mtimeMs - b.mtimeMs,
    largest: (a: T, b: T) => b.size - a.size
  }[order]
  return [...clips].sort((a, b) => by(a, b) || a.title.localeCompare(b.title))
}
