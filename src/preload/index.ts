import { contextBridge, ipcRenderer, webUtils, type IpcRendererEvent } from 'electron'
import type { Api } from '../shared/types'

const listen =
  <T>(channel: string) =>
  (cb: (payload: T) => void): (() => void) => {
    const fn = (_e: IpcRendererEvent, payload: T): void => cb(payload)
    ipcRenderer.on(channel, fn)
    return () => ipcRenderer.off(channel, fn)
  }

const api: Api = {
  state: () => ipcRenderer.invoke('state'),
  chooseFolder: () => ipcRenderer.invoke('choose-folder'),
  pathForFile: (file) => webUtils.getPathForFile(file),
  openFolder: (path) => ipcRenderer.invoke('open-folder', path),
  probe: (id) => ipcRenderer.invoke('probe', id),
  waveform: (id) => ipcRenderer.invoke('waveform', id),
  requestThumbs: (id, count) => ipcRenderer.send('thumbs', id, count),
  keyframe: (id, time) => ipcRenderer.invoke('keyframe', id, time),
  proxy: (id) => ipcRenderer.invoke('proxy', id),
  prefetch: (id) => ipcRenderer.send('prefetch', id),
  commit: (r) => ipcRenderer.invoke('commit', r),
  keep: (id) => ipcRenderer.invoke('keep', id),
  discard: (id) => ipcRenderer.invoke('discard', id),
  undo: (id) => ipcRenderer.invoke('undo', id),
  history: () => ipcRenderer.invoke('history'),
  showOutput: (id) => ipcRenderer.send('show-output', id),
  saveSettings: (patch) => ipcRenderer.invoke('settings', patch),
  openBin: () => ipcRenderer.send('open-bin'),
  reveal: () => ipcRenderer.send('reveal'),
  onJob: listen('job'),
  onThumb: listen('thumb'),
  onProxyProgress: listen('proxy')
}

contextBridge.exposeInMainWorld('api', api)
