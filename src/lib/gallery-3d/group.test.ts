import { describe, expect, it } from "vitest";
import {
  cleanGroupCode,
  currentLeader,
  hear,
  hearsOut,
  isGroupCode,
  newGroupCode,
  parseGroupState,
  pickLeader,
  sameGroupState,
} from "./group";

describe("group codes", () => {
  it("are five digits", () => {
    expect(newGroupCode(() => 0.42)).toBe("44444");
    expect(newGroupCode(() => 0.999)).toBe("99999");
    expect(isGroupCode("04213")).toBe(true);
    expect(isGroupCode("4213")).toBe(false);
    expect(isGroupCode("4213a")).toBe(false);
  });

  it("keep only the digits typed", () => {
    expect(cleanGroupCode(" 42-13 9x7")).toBe("42139");
  });
});

const SAID = { room: "anime", painting: "abc123", narrating: true, paused: false, finished: false };

describe("parseGroupState", () => {
  it("accepts what the leader sends", () => {
    expect(parseGroupState(SAID)).toEqual(SAID);
    const hall = { room: "lobby", painting: null, narrating: false, paused: false, finished: false };
    expect(parseGroupState(hall)).toEqual(hall);
  });

  it("refuses anything that is not a room, a work's code and flags", () => {
    expect(parseGroupState({ ...SAID, room: 3 })).toBeNull();
    expect(parseGroupState({ ...SAID, painting: 3 })).toBeNull();
    expect(parseGroupState({ ...SAID, painting: "Hello there" })).toBeNull();
    expect(parseGroupState({ ...SAID, narrating: "yes" })).toBeNull();
    expect(parseGroupState({ room: "anime", painting: "abc123", narrating: true })).toBeNull();
    expect(parseGroupState("anime")).toBeNull();
  });

  it("pauses only a narration that is playing, and finishes only one that is not", () => {
    expect(parseGroupState({ ...SAID, paused: true })?.paused).toBe(true);
    expect(parseGroupState({ ...SAID, narrating: false, paused: true })?.paused).toBe(false);
    expect(parseGroupState({ ...SAID, finished: true })?.finished).toBe(false);
    expect(parseGroupState({ ...SAID, narrating: false, finished: true })?.finished).toBe(true);
  });

  it("never narrates without a painting", () => {
    expect(parseGroupState({ ...SAID, painting: null })?.narrating).toBe(false);
  });
});

describe("helpers", () => {
  it("compares states and picks one leader the same way everywhere", () => {
    expect(sameGroupState(SAID, { ...SAID })).toBe(true);
    expect(sameGroupState(SAID, { ...SAID, narrating: false })).toBe(false);
    expect(sameGroupState(SAID, { ...SAID, finished: true })).toBe(false);
    expect(sameGroupState(null, SAID)).toBe(false);
    expect(pickLeader(["b", "a"])).toBe("a");
    expect(pickLeader([])).toBeNull();
  });
});

describe("hearsOut", () => {
  const ended = { ...SAID, narrating: false, finished: true };

  it("lets a follower hear the narration out when the leader's ended", () => {
    expect(hearsOut(ended, "anime", "abc123")).toBe(true);
    expect(hearsOut({ ...ended, painting: null }, "anime", "abc123")).toBe(true);
  });

  it("does not when the leader stopped it, or went to another painting or room", () => {
    expect(hearsOut({ ...ended, finished: false }, "anime", "abc123")).toBe(false);
    expect(hearsOut({ ...ended, painting: "zzz999" }, "anime", "abc123")).toBe(false);
    expect(hearsOut({ ...ended, painting: null, room: "game" }, "anime", "abc123")).toBe(false);
    expect(hearsOut(ended, "anime", null)).toBe(false);
  });
});

describe("hear", () => {
  it("still hears a teacher who comes back under a new id again and again", () => {
    const heard = new Map<string, number>();
    for (let i = 0; i < 12; i++) hear(heard, `t${i}`, i * 13_000, 12_000);
    expect([...heard.keys()]).toEqual(["t11"]);
  });

  it("keeps a handful of senders at once", () => {
    const heard = new Map<string, number>();
    for (let i = 0; i < 12; i++) hear(heard, `t${i}`, i, 12_000);
    expect(heard.size).toBe(8);
  });
});

describe("currentLeader", () => {
  it("follows the sender heard lately, the same one everywhere when two teachers share a code", () => {
    expect(currentLeader(new Map(), 1000, 12_000)).toBeNull();
    expect(currentLeader(new Map([["t2", 900]]), 1000, 12_000)).toBe("t2");
    expect(currentLeader(new Map([["t2", 900], ["t1", 500]]), 1000, 12_000)).toBe("t1");
  });

  it("moves on from a teacher who has gone quiet", () => {
    const heard = new Map([["t1", 0], ["t2", 20_000]]);
    expect(currentLeader(heard, 12_000, 12_000)).toBe("t1");
    expect(currentLeader(heard, 21_000, 12_000)).toBe("t2");
    expect(currentLeader(heard, 40_000, 12_000)).toBeNull();
  });
});
