import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Clock3, Laptop } from "lucide-react";
import type { CheckAcpxResult, Meeting } from "@roundtable/shared";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";
import { formatDateTime } from "@/lib/utils";

export function HomePage() {
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [agentCli, setAgentCli] = useState<CheckAcpxResult | null>(null);

  useEffect(() => {
    void window.roundtable.meetings.list().then(setMeetings);
    void window.roundtable.system.checkAcpx().then(setAgentCli);
  }, []);

  const resumable = meetings.filter((meeting) => ["ready", "speaking", "reviewing", "paused", "failed"].includes(meeting.status));

  return (
    <div className="flex min-h-screen flex-col gap-8 px-8 py-10">
      <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
        <Card className="border-[#d4c7b5] bg-[#173b45] text-white shadow-2xl">
          <CardHeader>
            <Badge variant="secondary" className="w-fit bg-white/10 text-white">
              Roundtable v1
            </Badge>
            <CardTitle className="max-w-2xl text-4xl leading-tight">把多模型讨论做成一个可追溯、可恢复、可导出的桌面工作台。</CardTitle>
            <CardDescription className="max-w-xl text-white/70">
              当前版本已经具备本地 SQLite 持久化、会议编排、系统 CLI 检测和桌面闭环交互。
            </CardDescription>
          </CardHeader>
          <CardContent className="flex items-center gap-3">
            <Link to="/setup">
              <Button size="lg" className="bg-[#f4efe8] text-[#173b45] hover:bg-white">
                新建会议
                <ArrowRight className="size-4" />
              </Button>
            </Link>
          </CardContent>
        </Card>

        <Card className="border-white/60 bg-white/75 shadow-xl">
          <CardHeader>
            <CardTitle>系统状态</CardTitle>
            <CardDescription>系统 Agent CLI、当前恢复会议与环境就绪度。</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            <div className="rounded-2xl bg-background/70 p-4">
              <div className="mb-2 flex items-center gap-2 text-sm font-medium">
                <Laptop className="size-4" />
                系统 Agent CLI
              </div>
              <div className="text-sm text-muted-foreground">{agentCli?.message ?? "检测中..."}</div>
            </div>
            <div className="rounded-2xl bg-background/70 p-4">
              <div className="mb-2 flex items-center gap-2 text-sm font-medium">
                <Clock3 className="size-4" />
                可恢复会议
              </div>
              <div className="text-sm text-muted-foreground">{resumable.length} 场</div>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="border-white/60 bg-white/75 shadow-xl">
        <CardHeader>
          <CardTitle>会议列表</CardTitle>
          <CardDescription>启动后会自动从本地数据库恢复历史。</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          {meetings.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-background/60 px-4 py-10 text-center text-sm text-muted-foreground">
              当前还没有会议记录。
            </div>
          ) : null}
          {meetings.map((meeting) => (
            <Link key={meeting.id} to={`/history/${meeting.id}`} className="rounded-2xl border border-border bg-background/80 p-4 transition hover:border-[#173b45] hover:shadow-lg">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <div className="text-lg font-semibold">{meeting.title}</div>
                  <div className="mt-1 text-sm text-muted-foreground">{meeting.topic}</div>
                </div>
                <div className="text-right">
                  <Badge variant="outline">{meeting.status}</Badge>
                  <div className="mt-2 text-xs text-muted-foreground">{formatDateTime(meeting.updatedAt)}</div>
                </div>
              </div>
            </Link>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
