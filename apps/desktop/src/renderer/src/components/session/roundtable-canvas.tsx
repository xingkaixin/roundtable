import type { MeetingAgent, MeetingDetail, RoundPhase } from "@roundtable/shared";
import { Badge } from "@/components/ui";
import { cn } from "@/lib/utils";

type RoundtableCanvasProps = {
  detail: MeetingDetail;
};

function seatCoordinates(index: number, total: number) {
  const radius = 168;
  const center = 210;
  const angle = (index / total) * Math.PI * 2 - Math.PI / 2;
  return {
    left: center + radius * Math.cos(angle),
    top: center + radius * Math.sin(angle)
  };
}

function statusClass(agent: MeetingAgent, detail: MeetingDetail): string {
  const latestSpeech = [...detail.speeches].reverse().find((speech) => speech.agentId === agent.id);
  if (detail.meeting.status === "reviewing") {
    return "border-violet-400 bg-violet-50";
  }
  if (detail.meeting.status === "speaking" && latestSpeech?.roundIndex === detail.meeting.currentRound) {
    return "border-emerald-500 bg-emerald-50";
  }
  if (latestSpeech) {
    return "border-lime-600 bg-lime-50";
  }
  return "border-slate-300 bg-white/90";
}

export function RoundtableCanvas({ detail }: RoundtableCanvasProps) {
  const phase = detail.meeting.currentPhase;
  return (
    <div className="relative mx-auto h-[420px] w-[420px]">
      <div className="absolute left-1/2 top-1/2 flex size-44 -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full border border-[#8ca38d] bg-[#f9f6ef] shadow-inner">
        <div className="text-xs uppercase tracking-[0.28em] text-muted-foreground">Round</div>
        <div className="mt-1 text-4xl font-semibold text-[#173b45]">
          {detail.meeting.currentRound > 0 ? `R${detail.meeting.currentRound}` : "R0"}
        </div>
        <Badge variant={phase === "review" ? "secondary" : "success"} className="mt-3 rounded-full px-3 py-1">
          {phaseLabel(phase)}
        </Badge>
      </div>

      {detail.agents.map((agent, index) => {
        const coord = seatCoordinates(index, detail.agents.length);
        return (
          <div
            key={agent.id}
            className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-2"
            style={{ left: coord.left, top: coord.top }}
          >
            <div
              className={cn(
                "flex size-16 items-center justify-center rounded-full border-2 text-sm font-semibold shadow-md transition-transform hover:scale-105",
                statusClass(agent, detail)
              )}
              style={{ color: agent.avatarColor, borderColor: agent.avatarColor }}
            >
              {agent.name.slice(0, 2)}
            </div>
            <div className="rounded-full bg-white/80 px-2 py-1 text-xs text-muted-foreground shadow-sm">{agent.name}</div>
          </div>
        );
      })}
    </div>
  );
}

function phaseLabel(phase?: RoundPhase) {
  if (phase === "review") {
    return "评审轮";
  }
  if (phase === "speak") {
    return "发言轮";
  }
  return "待开始";
}
