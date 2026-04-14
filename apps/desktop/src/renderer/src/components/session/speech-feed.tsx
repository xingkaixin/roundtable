import type { ClaimJudgement, MeetingClaim, MeetingDetail, MeetingSpeech } from "@roundtable/shared";
import { Badge, Card, CardContent, CardHeader, CardTitle, ScrollArea } from "@/components/ui";
import { formatDateTime } from "@/lib/utils";

type SpeechFeedProps = {
  detail: MeetingDetail;
};

export function SpeechFeed({ detail }: SpeechFeedProps) {
  const rounds = detail.rounds.filter((round) => round.phase === "speak");

  return (
    <Card className="h-full border-white/60 bg-white/75 shadow-xl backdrop-blur-xl">
      <CardHeader className="pb-4">
        <div className="flex items-center justify-between">
          <CardTitle>讨论推进</CardTitle>
          <Badge variant="outline">
            {detail.speeches.length} 条发言 · {detail.claims.length} 张观点卡
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="h-[720px] pt-0">
        <ScrollArea className="h-full pr-4">
          <div className="flex flex-col gap-5">
            {rounds.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border bg-background/70 px-4 py-10 text-center text-sm text-muted-foreground">
                会议开始后，这里会按轮次展示发言、观点卡片、评审结果与轮次结论。
              </div>
            ) : null}
            {rounds.map((round) => {
              const speeches = detail.speeches.filter((speech) => speech.roundId === round.id);
              const claims = detail.claims.filter((claim) => claim.roundId === round.id);
              const reviewRound = detail.rounds.find((item) => item.roundIndex === round.roundIndex && item.phase === "review");
              const judgements = detail.judgements.filter((judgement) => reviewRound && judgement.roundId === reviewRound.id);
              const conclusion = detail.roundConclusions.find((item) => reviewRound && item.roundId === reviewRound.id);

              return (
                <section key={round.id} className="rounded-[28px] border border-border/70 bg-[#fbf8f2] p-4 shadow-sm">
                  <div className="mb-4 flex items-center justify-between">
                    <div>
                      <div className="text-sm font-semibold">第 {round.roundIndex} 轮</div>
                      <div className="text-xs text-muted-foreground">
                        {formatDateTime(round.startedAt || round.createdAt)}
                      </div>
                    </div>
                    <Badge variant="secondary">{reviewRound ? "已评审" : "发言中"}</Badge>
                  </div>

                  <div className="flex flex-col gap-4">
                    {speeches.map((speech) => (
                      <SpeechCard
                        key={speech.id}
                        speech={speech}
                        claims={claims.filter((claim) => claim.sourceSpeechId === speech.id)}
                        agentName={detail.agents.find((agent) => agent.id === speech.agentId)?.name ?? speech.agentId}
                      />
                    ))}
                  </div>

                  {reviewRound ? (
                    <ReviewCard
                      roundIndex={round.roundIndex}
                      claims={claims}
                      allClaims={detail.claims}
                      judgements={judgements}
                      agentNameById={Object.fromEntries(detail.agents.map((agent) => [agent.id, agent.name]))}
                      conclusion={conclusion}
                    />
                  ) : null}
                </section>
              );
            })}
          </div>
        </ScrollArea>
      </CardContent>
    </Card>
  );
}

function SpeechCard({
  speech,
  claims,
  agentName
}: {
  speech: MeetingSpeech;
  claims: MeetingClaim[];
  agentName: string;
}) {
  return (
    <div className="rounded-2xl border border-border bg-white/90 px-4 py-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <div className="font-medium">{agentName}</div>
          <div className="text-xs text-muted-foreground">{formatDateTime(speech.createdAt)}</div>
        </div>
        <Badge variant="outline">发言</Badge>
      </div>
      <p className="whitespace-pre-wrap text-sm leading-6 text-foreground/90">{speech.content}</p>
      <div className="mt-4 flex flex-col gap-2">
        <div className="text-xs font-medium uppercase tracking-[0.18em] text-muted-foreground">观点卡片</div>
        {claims.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border px-3 py-3 text-sm text-muted-foreground">本条发言没有产出结构化观点。</div>
        ) : (
          claims.map((claim) => (
            <div key={claim.id} className="rounded-xl border border-emerald-100 bg-emerald-50/70 px-3 py-3">
              <div className="flex items-center gap-2">
                <Badge variant="success">{claim.status}</Badge>
                {claim.category ? <Badge variant="outline">{claim.category}</Badge> : null}
              </div>
              <div className="mt-2 text-sm font-medium">{claim.title}</div>
              <div className="mt-1 text-sm text-foreground/80">{claim.statement}</div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

function ReviewCard({
  roundIndex,
  claims,
  allClaims,
  judgements,
  agentNameById,
  conclusion
}: {
  roundIndex: number;
  claims: MeetingClaim[];
  allClaims: MeetingClaim[];
  judgements: ClaimJudgement[];
  agentNameById: Record<string, string>;
  conclusion?: MeetingDetail["roundConclusions"][number];
}) {
  return (
    <div className="mt-4 rounded-2xl border border-sky-100 bg-sky-50/70 px-4 py-4">
      <div className="mb-3 flex items-center justify-between">
        <div className="font-medium">第 {roundIndex} 轮评审</div>
        <Badge variant="secondary">{judgements.length} 条 judgement</Badge>
      </div>
      <div className="flex flex-col gap-3">
        {claims.map((claim) => {
          const claimJudgements = judgements.filter((judgement) => judgement.claimId === claim.id);
          return (
            <div key={claim.id} className="rounded-xl border border-white/80 bg-white/80 px-3 py-3">
              <div className="text-sm font-medium">{claim.title}</div>
              <div className="mt-1 text-sm text-foreground/75">{claim.statement}</div>
              <div className="mt-3 flex flex-col gap-2">
                {claimJudgements.length === 0 ? (
                  <div className="text-sm text-muted-foreground">本条观点暂无有效评审。</div>
                ) : (
                  claimJudgements.map((judgement) => (
                    <div key={judgement.id} className="rounded-lg border border-border/70 px-3 py-2">
                      <div className="flex items-center gap-2">
                        <Badge variant={judgement.stance === "agree" ? "success" : judgement.stance === "dissent" ? "destructive" : "outline"}>
                          {judgement.stance}
                        </Badge>
                        <div className="text-sm font-medium">{agentNameById[judgement.reviewerAgentId] ?? judgement.reviewerAgentId}</div>
                        <div className="text-xs text-muted-foreground">置信度 {judgement.confidence.toFixed(2)}</div>
                      </div>
                      <div className="mt-1 text-sm text-foreground/80">{judgement.rationale}</div>
                      {judgement.revisedStatement ? (
                        <div className="mt-1 text-xs text-muted-foreground">修订建议：{judgement.revisedStatement}</div>
                      ) : null}
                    </div>
                  ))
                )}
              </div>
            </div>
          );
        })}

        {conclusion ? (
          <div className="rounded-xl border border-[#d8c5a7] bg-[#fff7ec] px-4 py-4">
            <div className="text-sm font-semibold">轮次结论</div>
            <div className="mt-2 text-sm text-foreground/85">{conclusion.summary}</div>
            <div className="mt-3 grid gap-3 md:grid-cols-3">
              <ConclusionList title="新增共识" items={conclusion.consensusClaimIds.map((item) => claimLabel(item, allClaims))} />
              <ConclusionList title="核心分歧" items={conclusion.divergentClaimIds.map((item) => claimLabel(item, allClaims))} />
              <ConclusionList title="下一轮焦点" items={conclusion.nextFocus} />
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function claimLabel(claimId: string, claims: MeetingClaim[]): string {
  const claim = claims.find((item) => item.id === claimId);
  return claim ? `${claim.title}：${claim.statement}` : claimId;
}

function ConclusionList({ title, items }: { title: string; items: string[] }) {
  return (
    <div>
      <div className="text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">{title}</div>
      <div className="mt-2 flex flex-col gap-1">
        {items.length === 0 ? <div className="text-sm text-muted-foreground">（暂无）</div> : null}
        {items.map((item) => (
          <div key={item} className="text-sm text-foreground/80">
            {item}
          </div>
        ))}
      </div>
    </div>
  );
}
