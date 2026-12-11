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

  it("normalises doubles and submission division labels to board keys", () => {
    const board = {
      updated: "2026-09-21",
      divisions: {
        "doubles-men": {
          label: "Men Doubles",
          results: [
            {
              athlete: "Standy Tjandra & Stephen Kusuma",
              time: "57:43",
              category: "Pro · national record",
              event: "Hyrox Mumbai",
              date: "2026-09",
              city: "Mumbai",
            },
          ],
        },
      },
    };
    const changes = diffAgainstBoard(board, [
      {
        division: "Men Doubles",
        athlete: "Standy Tjandra & Stephen Kusuma",
        time: "57:40",
        category: "Pro",
        event: "Hyrox Singapore",
      },
    ]);
    expect(changes).toHaveLength(1);
    expect(changes[0].isRecord).toBe(true);
    const next = applyBoardChanges(board, changes, "2026-12-11");
    expect(next.divisions["doubles-men"].results[0].time).toBe("57:40");
  });

  it("keeps national record on the fastest finisher when two record-beating times are approved", () => {
    const board = {
      updated: "2026-09-21",
      divisions: {
        men: {
          label: "Men Singles",
          results: [
            {
              athlete: "Old Holder",
              time: "1:05:00",
              category: "Open · national record",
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
          athlete: "Fastest Athlete",
          time: "1:00:58",
          category: "Open",
          isRecord: true,
        },
        {
          division: "men",
          athlete: "Second Fastest",
          time: "1:02:10",
          category: "Open",
          isRecord: true,
        },
      ],
      "2026-12-11",
    );
    expect(next.divisions.men.results[0].athlete).toBe("Fastest Athlete");
    expect(next.divisions.men.results[0].category).toBe(
      "Open · national record",
    );
    expect(next.divisions.men.results[1].athlete).toBe("Second Fastest");
    expect(next.divisions.men.results[1].category).toBe("Open");
  });

  it("never demotes unrelated relay sub-category records", () => {
    const board = {
      updated: "2026-09-21",
      divisions: {
        relay: {
          label: "Team Relay",
          results: [
            {
              athlete: "Mixed Team",
              time: "1:06:56",
              category: "Mixed · national record",
            },
            {
              athlete: "Men Team",
              time: "1:09:25",
              category: "Men · national record",
            },
            {
              athlete: "Women Team",
              time: "1:09:41",
              category: "Women · national record",
            },
          ],
        },
      },
    };
    const next = applyBoardChanges(
      board,
      [
        {
          division: "relay",
          athlete: "New Relay Team",
          time: "1:05:00",
          category: "",
          isRecord: true,
        },
      ],
      "2026-12-11",
    );
    const mixed = next.divisions.relay.results.find(
      (r) => r.athlete === "Mixed Team",
    );
    const men = next.divisions.relay.results.find(
      (r) => r.athlete === "Men Team",
    );
    const women = next.divisions.relay.results.find(
      (r) => r.athlete === "Women Team",
    );
    expect(mixed.category).toBe("Mixed · national record");
    expect(men.category).toBe("Men · national record");
    expect(women.category).toBe("Women · national record");
  });

  it("does not let a faster Open PB hide a new Pro national record by the same athlete", () => {
    const board = {
      updated: "2026-09-21",
      divisions: {
        "doubles-men": {
          label: "Men Doubles",
          results: [
            {
              athlete: "Standy Tjandra & Stephen Kusuma",
              time: "55:44",
              category: "Open · national record",
            },
            {
              athlete: "Standy Tjandra & Stephen Kusuma",
              time: "57:43",
              category: "Pro · national record",
            },
          ],
        },
      },
    };
    const changes = diffAgainstBoard(board, [
      {
        division: "doubles-men",
        athlete: "Standy Tjandra & Stephen Kusuma",
        time: "57:40",
        category: "Pro",
        event: "Hyrox Singapore",
      },
    ]);
    expect(changes).toHaveLength(1);
    expect(changes[0].isRecord).toBe(true);
    expect(changes[0].time).toBe("57:40");
  });
});
