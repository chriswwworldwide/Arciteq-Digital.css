import { describe, it, expect } from "vitest";
import {
  parseTimeToSeconds,
  formatChipTime,
  normalizeAthleteName,
  parseOfficialResultsPaste,
  diffAgainstBoard,
  applyBoardChanges,
} from "../src/results-desk.js";

describe("results-desk helpers", () => {
  it("parses and formats official chip times", () => {
    expect(parseTimeToSeconds("01:04:40")).toBe(3880);
    expect(parseTimeToSeconds("57:40")).toBe(3460);
    expect(formatChipTime(3880)).toBe("1:04:40");
    expect(formatChipTime(3460)).toBe("57:40");
    expect(parseTimeToSeconds("invalid")).toBeNull();
  });

  it("normalises singles and doubles names from results.hyrox.com", () => {
    expect(normalizeAthleteName("Tjandra, Standy (INA)")).toBe(
      "Standy Tjandra",
    );
    expect(
      normalizeAthleteName("Timothy Tjahja, Gladys Fabiola Christanto"),
    ).toBe("Timothy Tjahja & Gladys Fabiola Christanto");
    expect(normalizeAthleteName("Sherlia, Sherlia (INA)")).toBe("Sherlia");
  });

  it("parses tab-separated official results paste", () => {
    const paste = [
      "Rank\tRank AG\tAthlete\tAge Group\tTime\tTotal",
      "5\t2\tTjandra, Standy (INA)\t25-29\t-\t01:04:40",
      "12\t4\tHardy, Kendrick (INA)\t25-29\t-\t01:07:48",
    ].join("\n");
    const rows = parseOfficialResultsPaste(paste, {
      division: "men",
      subCategory: "Pro",
      event: "Hyrox Kuala Lumpur",
      date: "2026-12",
      city: "Kuala Lumpur",
    });
    expect(rows).toHaveLength(2);
    expect(rows[0].athlete).toBe("Standy Tjandra");
    expect(rows[0].time).toBe("1:04:40");
    expect(rows[0].category).toBe("Pro · AG 25–29");
  });

  it("diffs candidates and returns only new records and faster PBs", () => {
    const board = {
      updated: "2026-09-21",
      divisions: {
        men: {
          label: "Men Singles (Open & Pro)",
          results: [
            {
              athlete: "Standy Tjandra",
              time: "1:09:41",
              category: "Pro · national record",
              event: "Hyrox Jakarta",
              date: "2026-06",
              city: "Jakarta",
            },
            {
              athlete: "Kendrick Hardy",
              time: "1:10:21",
              category: "Pro",
              event: "Hyrox Jakarta",
              date: "2026-06",
              city: "Jakarta",
            },
          ],
        },
      },
    };
    const changes = diffAgainstBoard(board, [
      {
        division: "men",
        athlete: "Standy Tjandra",
        time: "1:04:40",
        category: "Pro · AG 25–29",
        event: "Hyrox Kuala Lumpur",
        date: "2026-12",
        city: "Kuala Lumpur",
      },
      {
        division: "men",
        athlete: "Kendrick Hardy",
        time: "1:11:00",
        category: "Pro",
        event: "Hyrox Kuala Lumpur",
        date: "2026-12",
        city: "Kuala Lumpur",
      },
    ]);
    expect(changes).toHaveLength(1);
    expect(changes[0].changeType).toBe("new_record");
    expect(changes[0].isRecord).toBe(true);
    expect(changes[0].time).toBe("1:04:40");
  });

  it("applies approved changes, demotes former record, sorts and updates date", () => {
    const board = {
      updated: "2026-09-21",
      divisions: {
        men: {
          label: "Men Singles (Open & Pro)",
          results: [
            {
              athlete: "Standy Tjandra",
              time: "1:09:41",
              category: "Pro · national record",
              event: "Hyrox Jakarta",
              date: "2026-06",
              city: "Jakarta",
            },
          ],
        },
      },
    };
    const next = applyBoardChanges(
      board,
      [
        {
          division: "men",
          athlete: "Standy Tjandra",
          time: "1:04:40",
          category: "Pro",
          event: "Hyrox Kuala Lumpur",
          date: "2026-12",
          city: "Kuala Lumpur",
          isRecord: true,
        },
      ],
      "2026-12-11",
    );
    expect(next.updated).toBe("2026-12-11");
    expect(next.divisions.men.results[0].time).toBe("1:04:40");
    expect(next.divisions.men.results[0].category).toContain("national record");
    expect(next.divisions.men.results[1].category).toContain(
      "former national record",
    );
  });
});
