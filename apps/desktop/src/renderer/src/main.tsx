import React from "react";
import ReactDOM from "react-dom/client";
import { createHashRouter, RouterProvider } from "react-router-dom";
import { AppShell } from "@/components/layout/app-shell";
import { HistoryDetailPage } from "@/pages/history-detail";
import { HomePage } from "@/pages/home";
import { SessionPage } from "@/pages/session";
import { SettingsPage } from "@/pages/settings";
import { SetupPage } from "@/pages/setup";
import "./styles.css";

const router = createHashRouter([
  {
    path: "/",
    element: <AppShell />,
    children: [
      { index: true, element: <HomePage /> },
      { path: "setup", element: <SetupPage /> },
      { path: "session/:meetingId", element: <SessionPage /> },
      { path: "settings", element: <SettingsPage /> },
      { path: "history/:meetingId", element: <HistoryDetailPage /> }
    ]
  }
]);

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <RouterProvider router={router} />
  </React.StrictMode>
);
