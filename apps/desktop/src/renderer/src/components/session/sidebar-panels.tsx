import type { MeetingDetail } from "@roundtable/shared";
import { Badge, Card, CardContent, CardHeader, CardTitle, ScrollArea } from "@/components/ui";
import { formatDateTime } from "@/lib/utils";

type SidebarPanelsProps = {
  detail: MeetingDetail;
};

export function SidebarPanels({ detail }: SidebarPanelsProps) {
  const consensusClaims = detail.claims.filter((claim) => claim.status === "resolved");
  const divergentClaims = detail.claims.filter((claim) => claim.status === "active");
  const latestConclusion = detail.roundConclusions.at(-1);

  return (
    <div className="grid gap-4">
      <PanelCard title="参与者" badge={`${detail.agents.length}`}>
        {detail.agents.map((agent) => (
          <div key={agent.id} className="flex items-center justify-between rounded-xl bg-background/80 px-3 py-2">
            <div>
              <div className="text-sm font-medium">{agent.name}</div>
              <div className="text-xs text-muted-foreground">{agent.role}</div>
            </div>
            <Badge variant="outline">{agent.provider}</Badge>
          </div>
        ))}
      </PanelCard>

      <PanelCard title="资源" badge={`${detail.resources.length}`}>
        {detail.resources.map((resource) => (
          <div key={resource.id} className="rounded-xl bg-background/80 px-3 py-2">
            <div className="flex items-center justify-between gap-3">
              <div className="text-sm font-medium">{resource.label}</div>
              <Badge variant={resource.status === "active" ? "success" : "warning"}>{resource.status}</Badge>
            </div>
            <div className="mt-1 text-xs text-muted-foreground">{resource.value}</div>
          </div>
        ))}
      </PanelCard>

      <PanelCard title="共识" badge={`${consensusClaims.length}`}>
        {consensusClaims.map((claim) => (
          <ClaimCard key={claim.id} claim={`${claim.title}：${claim.statement}`} roundIndex={claim.roundIndex} tone="consensus" />
        ))}
      </PanelCard>

      <PanelCard title="分歧" badge={`${divergentClaims.length}`}>
        {divergentClaims.map((claim) => (
          <ClaimCard key={claim.id} claim={`${claim.title}：${claim.statement}`} roundIndex={claim.roundIndex} tone="divergence" />
        ))}
      </PanelCard>

      <PanelCard title="待决策" badge={`${latestConclusion?.openQuestions.length ?? 0}`}>
        {(latestConclusion?.openQuestions ?? []).map((item) => (
          <div key={item} className="rounded-xl bg-rose-50 px-3 py-2 text-sm">
            {item}
          </div>
        ))}
      </PanelCard>

      <PanelCard title="轮次结论" badge={`${detail.roundConclusions.length}`}>
        {detail.roundConclusions.map((roundConclusion) => (
          <div key={roundConclusion.id} className="rounded-xl bg-[#f6f1e8] px-3 py-3">
            <div className="text-sm font-medium">第 {roundConclusion.roundIndex} 轮</div>
            <div className="mt-1 text-sm text-foreground/80">{roundConclusion.summary}</div>
            <div className="mt-2 text-xs text-muted-foreground">
              下一轮聚焦：{roundConclusion.nextFocus.join(" / ") || "（暂无）"}
            </div>
          </div>
        ))}
      </PanelCard>

      <PanelCard title="进度" badge={`R${detail.meeting.currentRound}/${detail.meeting.totalRounds}`}>
        <div className="space-y-2">
          {detail.rounds.map((round) => (
            <div key={round.id} className="flex items-center justify-between rounded-xl bg-background/80 px-3 py-2 text-sm">
              <div>
                第 {round.roundIndex} 轮 · {round.phase === "speak" ? "发言" : "评审"}
              </div>
              <div className="text-xs text-muted-foreground">{formatDateTime(round.completedAt || round.startedAt)}</div>
            </div>
          ))}
        </div>
      </PanelCard>
    </div>
  );
}

function ClaimCard({
  claim,
  roundIndex,
  tone
}: {
  claim: string;
  roundIndex: number;
  tone: "consensus" | "divergence";
}) {
  return (
    <div className={`rounded-xl px-3 py-2 text-sm ${tone === "consensus" ? "bg-emerald-50" : "bg-amber-50"}`}>
      <div>{claim}</div>
      <div className="mt-1 text-xs text-muted-foreground">第 {roundIndex} 轮</div>
    </div>
  );
}

function PanelCard({
  title,
  badge,
  children
}: {
  title: string;
  badge: string;
  children: React.ReactNode;
}) {
  return (
    <Card className="border-white/60 bg-white/75 shadow-lg backdrop-blur-xl">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base">{title}</CardTitle>
          <Badge variant="outline">{badge}</Badge>
        </div>
      </CardHeader>
      <CardContent className="pt-0">
        <ScrollArea className="max-h-56 pr-4">
          <div className="flex flex-col gap-2">
            {Array.isArray(children) && children.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border px-3 py-3 text-sm text-muted-foreground">（暂无）</div>
            ) : (
              children
            )}
          </div>
        </ScrollArea>
      </CardContent>
    </Card>
  );
}
