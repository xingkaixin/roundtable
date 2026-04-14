import { contextBridge, ipcRenderer } from "electron";
import { ipcChannelNames, type WindowRoundtableApi } from "@roundtable/shared";

const api: WindowRoundtableApi = {
  meetings: {
    list: () => ipcRenderer.invoke(ipcChannelNames.meetingsList),
    create: (input) => ipcRenderer.invoke(ipcChannelNames.meetingsCreate, input),
    get: (meetingId) => ipcRenderer.invoke(ipcChannelNames.meetingsGet, meetingId),
    start: (meetingId) => ipcRenderer.invoke(ipcChannelNames.meetingsStart, meetingId),
    advance: (meetingId) => ipcRenderer.invoke(ipcChannelNames.meetingsAdvance, meetingId),
    pause: (meetingId) => ipcRenderer.invoke(ipcChannelNames.meetingsPause, meetingId),
    finish: (meetingId) => ipcRenderer.invoke(ipcChannelNames.meetingsFinish, meetingId),
    addAnnotation: (input) => ipcRenderer.invoke(ipcChannelNames.meetingsAddAnnotation, input),
    addResource: (input) => ipcRenderer.invoke(ipcChannelNames.meetingsAddResource, input),
    deprecateResource: (meetingId, resourceId) =>
      ipcRenderer.invoke(ipcChannelNames.meetingsDeprecateResource, meetingId, resourceId),
    exportMarkdown: (input) => ipcRenderer.invoke(ipcChannelNames.meetingsExportMarkdown, input)
  },
  settings: {
    get: () => ipcRenderer.invoke(ipcChannelNames.settingsGet),
    save: (input) => ipcRenderer.invoke(ipcChannelNames.settingsSave, input),
    saveProviders: (input) => ipcRenderer.invoke(ipcChannelNames.settingsSaveProviders, input)
  },
  system: {
    checkAcpx: () => ipcRenderer.invoke(ipcChannelNames.systemCheckAcpx),
    pickFile: () => ipcRenderer.invoke(ipcChannelNames.systemPickFile),
    pickDirectory: () => ipcRenderer.invoke(ipcChannelNames.systemPickDirectory)
  },
  events: {
    subscribe: (listener) => {
      const wrapped = (_event: Electron.IpcRendererEvent, payload: Parameters<typeof listener>[0]) => listener(payload);
      ipcRenderer.on(ipcChannelNames.eventsSubscribe, wrapped);
      ipcRenderer.send(ipcChannelNames.eventsSubscribe);
      return () => {
        ipcRenderer.removeListener(ipcChannelNames.eventsSubscribe, wrapped);
      };
    }
  }
};

contextBridge.exposeInMainWorld("roundtable", api);
