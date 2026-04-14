import { afterEach, describe, expect, it } from "vitest";
import { RoundtableRepository } from "../src/repository";

const repositories: RoundtableRepository[] = [];

afterEach(() => {
  repositories.splice(0).forEach((repository) => repository.close());
});

describe("RoundtableRepository", () => {
  it("creates meeting and returns detail", () => {
    const repository = new RoundtableRepository(":memory:");
    repositories.push(repository);

    const detail = repository.createMeeting({
      title: "Roundtable",
      topic: "Build product",
      totalRounds: 2,
      agents: [
        {
          id: "a1",
          name: "Codex",
          role: "Architect",
          kind: "acp",
          provider: "codex",
          model: "gpt-5.4",
          avatarColor: "#123456"
        }
      ],
      resources: []
    });

    expect(detail.meeting.title).toBe("Roundtable");
    expect(repository.listMeetings()).toHaveLength(1);
    expect(detail.agents[0]?.provider).toBe("codex");
    expect(detail.claims).toEqual([]);
    expect(detail.judgements).toEqual([]);
    expect(detail.roundConclusions).toEqual([]);
    expect(detail.finalReport).toBeUndefined();
  });
});
