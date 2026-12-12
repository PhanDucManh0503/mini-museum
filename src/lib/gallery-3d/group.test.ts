import { describe, expect, it } from "vitest";
import { cleanGroupCode, isGroupCode, newGroupCode, parseGroupState, pickLeader, sameGroupState } from "./group";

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
    expect(parseGroupState({ room: "anime", painting: 3, narrating: true }, rooms, 10)).toEqual({
      room: "anime",
      painting: 3,
      narrating: true,
    });
    expect(parseGroupState({ room: "lobby", painting: null, narrating: false }, rooms, 10)).toEqual({
      room: "lobby",
      painting: null,
      narrating: false,
    });
  });

  it("rejects rooms and paintings this exhibition does not have", () => {
    expect(parseGroupState({ room: "nowhere", painting: 1, narrating: false }, rooms, 10)).toBeNull();
    expect(parseGroupState({ room: "anime", painting: 10, narrating: false }, rooms, 10)).toBeNull();
    expect(parseGroupState({ room: "anime", painting: 1.5, narrating: false }, rooms, 10)).toBeNull();
    expect(parseGroupState({ room: "anime", painting: "1", narrating: false }, rooms, 10)).toBeNull();
    expect(parseGroupState({ room: "anime", painting: 1, narrating: "yes" }, rooms, 10)).toBeNull();
    expect(parseGroupState("anime", rooms, 10)).toBeNull();
  });

  it("never narrates without a painting", () => {
    expect(parseGroupState({ room: "anime", painting: null, narrating: true }, rooms, 10)?.narrating).toBe(false);
  });
});

describe("helpers", () => {
  it("compares states and picks one leader the same way everywhere", () => {
    const a = { room: "anime", painting: 2, narrating: false };
    expect(sameGroupState(a, { ...a })).toBe(true);
    expect(sameGroupState(a, { ...a, narrating: true })).toBe(false);
    expect(sameGroupState(null, a)).toBe(false);
    expect(pickLeader(["b", "a"])).toBe("a");
    expect(pickLeader([])).toBeNull();
  });
});
