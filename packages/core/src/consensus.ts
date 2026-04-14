import type { DivergenceItem, MeetingSpeech, MeetingVote } from "@roundtable/shared";

export function buildConsensusAndDivergences(input: {
  roundIndex: number;
  speeches: MeetingSpeech[];
  votes: MeetingVote[];
  reviewerCount: number;
}): { consensus: string[]; divergences: string[] } {
  const threshold = Math.ceil(input.reviewerCount / 2);
  return input.speeches.reduce(
    (accumulator, speech) => {
      const speechVotes = input.votes.filter((vote) => vote.targetSpeechId === speech.id);
      const agree = speechVotes.filter((vote) => vote.value === "agree").length;
      const dissent = speechVotes.filter((vote) => vote.value === "dissent").length;

      if (agree >= threshold && dissent === 0) {
        accumulator.consensus.push(speech.content);
      }

      if (dissent > 0) {
        accumulator.divergences.push(speech.content);
      }

      return accumulator;
    },
    { consensus: [] as string[], divergences: [] as string[] }
  );
}

export function markResolved(divergences: DivergenceItem[], latestConsensus: string[]): DivergenceItem[] {
  const resolvedContent = new Set(latestConsensus);
  return divergences.map((item) => ({
    ...item,
    resolved: item.resolved || resolvedContent.has(item.content)
  }));
}
