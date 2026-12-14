import { describe, expect, it } from "vitest";
import {
  cleanGroupCode,
  currentLeader,
  isGroupCode,
  newGroupCode,
  parseGroupState,
  pickLeader,
  sameGroupState,
} from "./group";

const rooms = new Set(["lobby", "anime", "game.genshin"]);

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

describe("parseGroupState", () => {
  it("accepts what the leader sends", () => {
    expect(parseGroupState({ room: "anime", painting: 3, narrating: true, paused: false }, rooms, 10)).toEqual({
      room: "anime",
      painting: 3,
      narrating: true,
      paused: false,
    });
    expect(parseGroupState({ room: "lobby", painting: null, narrating: false, paused: false }, rooms, 10)).toEqual({
      room: "lobby",
      painting: null,
      narrating: false,
      paused: false,
    });
  });

  it("rejects rooms and paintings this exhibition does not have", () => {
    expect(parseGroupState({ room: "nowhere", painting: 1, narrating: false, paused: false }, rooms, 10)).toBeNull();
    expect(parseGroupState({ room: "anime", painting: 10, narrating: false, paused: false }, rooms, 10)).toBeNull();
    expect(parseGroupState({ room: "anime", painting: 1.5, narrating: false, paused: false }, rooms, 10)).toBeNull();
    expect(parseGroupState({ room: "anime", painting: "1", narrating: false, paused: false }, rooms, 10)).toBeNull();
    expect(parseGroupState({ room: "anime", painting: 1, narrating: "yes", paused: false }, rooms, 10)).toBeNull();
    expect(parseGroupState("anime", rooms, 10)).toBeNull();
  });

  it("pauses only a narration that is playing", () => {
    expect(parseGroupState({ room: "anime", painting: 2, narrating: true, paused: true }, rooms, 10)?.paused).toBe(true);
    expect(parseGroupState({ room: "anime", painting: 2, narrating: false, paused: true }, rooms, 10)?.paused).toBe(false);
    expect(parseGroupState({ room: "anime", painting: 2, narrating: true }, rooms, 10)).toBeNull();
  });

  it("never narrates without a painting", () => {
    expect(parseGroupState({ room: "anime", painting: null, narrating: true, paused: false }, rooms, 10)?.narrating).toBe(false);
  });
});

describe("helpers", () => {
  it("compares states and picks one leader the same way everywhere", () => {
    const a = { room: "anime", painting: 2, narrating: false, paused: false };
    expect(sameGroupState(a, { ...a })).toBe(true);
    expect(sameGroupState(a, { ...a, narrating: true, paused: false })).toBe(false);
    expect(sameGroupState(null, a)).toBe(false);
    expect(pickLeader(["b", "a"])).toBe("a");
    expect(pickLeader([])).toBeNull();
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
