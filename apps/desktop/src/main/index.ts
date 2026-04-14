import path from "node:path";
import { app, BrowserWindow, dialog, ipcMain, nativeImage } from "electron";
import { electronApp, is } from "@electron-toolkit/utils";
import log from "electron-log/main.js";
import {
  addAnnotationInputSchema,
  addResourceInputSchema,
  appSettingsSchema,
  checkAcpxResultSchema,
  createMeetingInputSchema,
  exportMeetingInputSchema,
  fileSelectionSchema,
  ipcChannelNames,
  meetingDetailSchema,
  meetingIdInputSchema,
  saveProvidersInputSchema
} from "@roundtable/shared";
import { MeetingService } from "./services/meeting-service";

let mainWindow: BrowserWindow | null = null;

const databasePath = path.join(app.getPath("userData"), "roundtable.db");
const service = new MeetingService(databasePath);

function resolveLogoPath(): string {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, "assets", "logo-dock.png");
  }
  return path.resolve(__dirname, "../../assets/logo-dock.png");
}

function applyAppIcon(): void {
  const iconPath = resolveLogoPath();
  const icon = nativeImage.createFromPath(iconPath);
  if (icon.isEmpty()) {
    return;
  }
  if (process.platform === "darwin") {
    app.dock?.setIcon(icon);
  }
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1520,
    height: 980,
    minWidth: 1280,
    minHeight: 820,
    show: false,
    autoHideMenuBar: true,
    icon: resolveLogoPath(),
    title: "Roundtable",
    webPreferences: {
      preload: path.join(__dirname, "../preload/index.mjs"),
      sandbox: false
    }
  });

  mainWindow.on("ready-to-show", () => {
    mainWindow?.show();
  });

  mainWindow.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  if (is.dev && process.env.ELECTRON_RENDERER_URL) {
    void mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL);
  } else {
    void mainWindow.loadFile(path.join(__dirname, "../renderer/index.html"));
  }
}

app.whenReady().then(() => {
  electronApp.setAppUserModelId("com.roundtable.app");
  log.initialize();
  applyAppIcon();
  registerIpcHandlers();
  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

app.on("before-quit", () => {
  service.dispose();
});

function registerIpcHandlers(): void {
  ipcMain.handle(ipcChannelNames.meetingsList, () => service.listMeetings());
  ipcMain.handle(ipcChannelNames.meetingsCreate, (_, input) => {
    return meetingDetailSchema.parse(service.createMeeting(createMeetingInputSchema.parse(input)));
  });
  ipcMain.handle(ipcChannelNames.meetingsGet, (_, meetingId) => {
    const parsed = meetingIdInputSchema.parse({ meetingId });
    return meetingDetailSchema.parse(service.getMeeting(parsed.meetingId));
  });
  ipcMain.handle(ipcChannelNames.meetingsStart, async (_, meetingId) => {
    const parsed = meetingIdInputSchema.parse({ meetingId });
    return meetingDetailSchema.parse(await service.startMeeting(parsed.meetingId));
  });
  ipcMain.handle(ipcChannelNames.meetingsAdvance, async (_, meetingId) => {
    const parsed = meetingIdInputSchema.parse({ meetingId });
    return meetingDetailSchema.parse(await service.advanceMeeting(parsed.meetingId));
  });
  ipcMain.handle(ipcChannelNames.meetingsPause, (_, meetingId) => {
    const parsed = meetingIdInputSchema.parse({ meetingId });
    return meetingDetailSchema.parse(service.pauseMeeting(parsed.meetingId));
  });
  ipcMain.handle(ipcChannelNames.meetingsFinish, async (_, meetingId) => {
    const parsed = meetingIdInputSchema.parse({ meetingId });
    return meetingDetailSchema.parse(await service.finishMeeting(parsed.meetingId));
  });
  ipcMain.handle(ipcChannelNames.meetingsAddAnnotation, (_, input) => service.addAnnotation(addAnnotationInputSchema.parse(input)));
  ipcMain.handle(ipcChannelNames.meetingsAddResource, (_, input) => service.addResource(addResourceInputSchema.parse(input)));
  ipcMain.handle(ipcChannelNames.meetingsDeprecateResource, (_, meetingId, resourceId) => {
    const parsed = meetingIdInputSchema.parse({ meetingId });
    return service.deprecateResource(parsed.meetingId, String(resourceId));
  });
  ipcMain.handle(ipcChannelNames.meetingsExportMarkdown, async (_, input) => {
    return service.exportMeetingMarkdown(exportMeetingInputSchema.parse(input));
  });
  ipcMain.handle(ipcChannelNames.settingsGet, () => appSettingsSchema.parse(service.getSettings()));
  ipcMain.handle(ipcChannelNames.settingsSave, (_, input) => appSettingsSchema.parse(service.saveSettings(appSettingsSchema.parse(input))));
  ipcMain.handle(ipcChannelNames.settingsSaveProviders, (_, input) =>
    appSettingsSchema.parse(service.saveProviders(saveProvidersInputSchema.parse(input)))
  );
  ipcMain.handle(ipcChannelNames.systemCheckAcpx, async () => checkAcpxResultSchema.parse(await service.checkAcpx()));
  ipcMain.handle(ipcChannelNames.systemPickFile, async () => {
    const result = await dialog.showOpenDialog(mainWindow!, {
      properties: ["openFile", "multiSelections"]
    });
    return fileSelectionSchema.parse({
      canceled: result.canceled,
      paths: result.filePaths
    });
  });
  ipcMain.handle(ipcChannelNames.systemPickDirectory, async () => {
    const result = await dialog.showOpenDialog(mainWindow!, {
      properties: ["openDirectory"]
    });
    return fileSelectionSchema.parse({
      canceled: result.canceled,
      paths: result.filePaths
    });
  });
  ipcMain.on(ipcChannelNames.eventsSubscribe, (event) => {
    const unsubscribe = service.subscribe((runtimeEvent) => {
      event.sender.send(ipcChannelNames.eventsSubscribe, runtimeEvent);
    });
    event.sender.once("destroyed", unsubscribe);
  });
}
