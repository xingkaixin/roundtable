import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import type { MeetingDetail } from "@roundtable/shared";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";
import { SpeechFeed } from "@/components/session/speech-feed";
import { SidebarPanels } from "@/components/session/sidebar-panels";

export function HistoryDetailPage() {
  const { meetingId = "" } = useParams();
  const [detail, setDetail] = useState<MeetingDetail | null>(null);
  const [exportPath, setExportPath] = useState<string>("");

  useEffect(() => {
    void window.roundtable.meetings.get(meetingId).then(setDetail);
  }, [meetingId]);

  if (!detail) {
    return <div className="p-10 text-sm text-muted-foreground">加载中...</div>;
  }

  return (
    <div className="flex flex-col gap-6 px-8 py-10">
      <Card className="border-white/60 bg-white/80 shadow-xl">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>{detail.meeting.title}</CardTitle>
              <CardDescription>{detail.meeting.topic}</CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant="outline">{detail.meeting.status}</Badge>
              <Button
                variant="outline"
                onClick={async () => {
                  const result = await window.roundtable.meetings.exportMarkdown({ meetingId });
                  setExportPath(result.path);
                }}
              >
                导出 Markdown
              </Button>
            </div>
          </div>
          {exportPath ? <div className="text-xs text-muted-foreground">已导出到 {exportPath}</div> : null}
        </CardHeader>
      </Card>

      <div className="grid gap-6 xl:grid-cols-[320px_1fr]">
        <SidebarPanels detail={detail} />
        <SpeechFeed detail={detail} />
      </div>
    </div>
  );
}
