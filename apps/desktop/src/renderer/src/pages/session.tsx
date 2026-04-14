import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import type { MeetingDetail, RuntimeEvent } from "@roundtable/shared";
import { RoundtableCanvas } from "@/components/session/roundtable-canvas";
import { SidebarPanels } from "@/components/session/sidebar-panels";
import { SpeechFeed } from "@/components/session/speech-feed";
import { HostControls } from "@/components/session/host-controls";
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";
import { useRuntimeEvents } from "@/hooks/use-runtime-events";

export function SessionPage() {
  const { meetingId = "" } = useParams();
  const [detail, setDetail] = useState<MeetingDetail | null>(null);
  const [lastEvent, setLastEvent] = useState<RuntimeEvent | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const nextDetail = await window.roundtable.meetings.get(meetingId);
    setDetail(nextDetail);
  }, [meetingId]);

  useEffect(() => {
    void load();
  }, [load]);

  useRuntimeEvents(
    useCallback(
      (event) => {
        if (event.meetingId !== meetingId) {
          return;
        }
        setLastEvent(event);
        const updated = event.payload.detail;
        if (updated) {
          setDetail(updated as MeetingDetail);
          return;
        }
        void load();
      },
      [load, meetingId]
    )
  );

  if (!detail) {
    return <div className="p-10 text-sm text-muted-foreground">加载会议中...</div>;
  }

  async function run(task: () => Promise<void>) {
    setBusy(true);
    try {
      await task();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-6 px-8 py-10">
      <Card className="border-[#d9ccb9] bg-[linear-gradient(135deg,_rgba(23,59,69,0.96),_rgba(45,95,110,0.93))] text-white shadow-2xl">
        <CardHeader>
          <div className="flex items-start justify-between gap-4">
            <div>
              <CardTitle className="text-3xl">{detail.meeting.title}</CardTitle>
              <CardDescription className="mt-1 max-w-3xl text-white/70">{detail.meeting.topic}</CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant="secondary" className="bg-white/10 text-white">
                {detail.meeting.status}
              </Badge>
              <Badge variant="secondary" className="bg-white/10 text-white">
                第 {detail.meeting.currentRound} / {detail.meeting.totalRounds} 轮
              </Badge>
            </div>
          </div>
        </CardHeader>
        <CardContent className="grid gap-6 xl:grid-cols-[1.15fr_0.85fr]">
          <div className="rounded-[28px] bg-[#f7f2e9] p-4 text-foreground">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <div className="text-xs uppercase tracking-[0.24em] text-muted-foreground">Canvas</div>
                <div className="mt-1 text-lg font-semibold">圆桌态势</div>
              </div>
              <Badge variant="outline">{detail.meeting.currentPhase ?? "idle"}</Badge>
            </div>
            <RoundtableCanvas detail={detail} />
          </div>
          <div className="flex flex-col gap-4">
            <Card className="border-white/10 bg-white/10 text-white">
              <CardHeader className="pb-3">
                <CardTitle className="text-lg">实时状态</CardTitle>
              </CardHeader>
              <CardContent className="text-sm text-white/80">
                {lastEvent ? `${lastEvent.type} · ${new Date(lastEvent.createdAt).toLocaleTimeString("zh-CN")}` : "等待会议事件"}
                {busy ? <div className="mt-2 text-xs text-white/60">处理中...</div> : null}
              </CardContent>
            </Card>
            <HostControls
              detail={detail}
              onStart={() =>
                run(async () => {
                  const nextDetail = await window.roundtable.meetings.start(meetingId);
                  setDetail(nextDetail);
                })
              }
              onAdvance={() =>
                run(async () => {
                  const nextDetail = await window.roundtable.meetings.advance(meetingId);
                  setDetail(nextDetail);
                })
              }
              onPause={() =>
                run(async () => {
                  const nextDetail = await window.roundtable.meetings.pause(meetingId);
                  setDetail(nextDetail);
                })
              }
              onFinish={() =>
                run(async () => {
                  const nextDetail = await window.roundtable.meetings.finish(meetingId);
                  setDetail(nextDetail);
                })
              }
              onExport={() =>
                run(async () => {
                  await window.roundtable.meetings.exportMarkdown({ meetingId });
                })
              }
              onAddAnnotation={(content) =>
                run(async () => {
                  await window.roundtable.meetings.addAnnotation({
                    meetingId,
                    roundIndex: Math.max(detail.meeting.currentRound, 1),
                    content,
                    targetType: "broadcast"
                  });
                  await load();
                })
              }
              onAddResource={(resource) =>
                run(async () => {
                  await window.roundtable.meetings.addResource({ meetingId, ...resource });
                  await load();
                })
              }
              onDeprecateResource={(resourceId) =>
                run(async () => {
                  await window.roundtable.meetings.deprecateResource(meetingId, resourceId);
                  await load();
                })
              }
            />
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 xl:grid-cols-[320px_1fr]">
        <SidebarPanels detail={detail} />
        <SpeechFeed detail={detail} />
      </div>

      {detail.finalReport ? (
        <Card className="border-[#d9ccb9] bg-[#fffaf2] shadow-xl">
          <CardHeader>
            <CardTitle>结构化结论报告</CardTitle>
            <CardDescription>{detail.finalReport.overview}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 lg:grid-cols-2">
            <ReportBlock title="共识" items={detail.finalReport.consensus} />
            <ReportBlock title="分歧" items={detail.finalReport.disagreements} />
            <ReportBlock title="待决策" items={detail.finalReport.pendingDecisions} />
            <div className="rounded-2xl border border-border/70 bg-white/80 p-4">
              <div className="text-sm font-semibold">建议方案</div>
              <div className="mt-2 whitespace-pre-wrap text-sm text-foreground/85">{detail.finalReport.recommendedPlan}</div>
              <div className="mt-4 text-sm font-semibold">决策依据</div>
              <div className="mt-2 whitespace-pre-wrap text-sm text-foreground/75">{detail.finalReport.decisionRationale}</div>
            </div>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}

function ReportBlock({ title, items }: { title: string; items: string[] }) {
  return (
    <div className="rounded-2xl border border-border/70 bg-white/80 p-4">
      <div className="text-sm font-semibold">{title}</div>
      <div className="mt-2 flex flex-col gap-2">
        {items.length === 0 ? <div className="text-sm text-muted-foreground">（暂无）</div> : null}
        {items.map((item) => (
          <div key={item} className="text-sm text-foreground/85">
            {item}
          </div>
        ))}
      </div>
    </div>
  );
}
