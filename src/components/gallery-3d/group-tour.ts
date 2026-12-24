"use client";

/**
 * Visiting as a group (docs/PLAN.md, 3D.13) over Supabase Realtime, on a private channel per group code, whose
 * policies (supabase/schema.sql) let anyone follow but only a teacher send:
 * - the leader tracks presence as leader and broadcasts its GroupState when it changes, when someone joins, and
 *   every few seconds (a follower whose message was lost catches up);
 * - followers track presence (so the leader sees how many follow) and hand each new state from the leader they
 *   picked among the senders (currentLeader) to `onState`.
 * Nothing but the state's room id, the work's code and flags travels; followers look them up in their own layout.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { browserSupabase } from "@/lib/supabase/browser";
import { currentLeader, hear, parseGroupState, sameGroupState, type GroupState } from "@/lib/gallery-3d/group";

export type GroupRole = { kind: "lead" | "follow"; code: string };

const RESEND_MS = 3000;
/** A follower that has not heard its leader for this long says the group has ended. */
const LEADER_GONE_MS = 12000;

export type GroupStatus = "connecting" | "on" | "no-leader";

export function useGroupTour({
  role,
  state,
  onState,
}: {
  role: GroupRole | null;
  /** The leader's own state, sent to the group (ignored when following). */
  state: GroupState;
  /** A follower's copy of a new state from the leader. */
  onState: (state: GroupState) => void;
}) {
  const [selfId] = useState(() => crypto.randomUUID());
  const [status, setStatus] = useState<GroupStatus>("connecting");
  const [followers, setFollowers] = useState(0);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const stateRef = useRef(state);
  const onStateRef = useRef(onState);
  /** The leader's state a follower copied last. */
  const lastApplied = useRef<GroupState | null>(null);
  useEffect(() => {
    onStateRef.current = onState;
  });

  const kind = role?.kind;
  const code = role?.code;

  useEffect(() => {
    const supabase = browserSupabase();
    if (!supabase || !kind || !code) return;
    const leading = kind === "lead";
    /** This effect has been cleaned up: its channel still reports CLOSED once the server answers, seconds later. */
    let left = false;
    let heardAt = performance.now();
    /** When each sender was last heard. Only teachers can send, so a code has a handful at most. */
    const heard = new Map<string, number>();
    const apply = (payload: unknown) => {
      const next = parseGroupState(payload);
      if (!next) return;
      heardAt = performance.now();
      setStatus("on");
      if (sameGroupState(next, lastApplied.current)) return;
      lastApplied.current = next;
      onStateRef.current(next);
    };
    const channel = supabase.channel(`museum:group:${code}`, {
      config: { private: true, presence: { key: selfId }, broadcast: { self: false } },
    });
    const send = () => {
      if (channelRef.current !== channel) return;
      void channel.send({ type: "broadcast", event: "state", payload: { id: selfId, ...stateRef.current } });
    };

    channel
      .on("presence", { event: "sync" }, () => {
        if (!leading) return;
        const present = channel.presenceState<{ leader?: unknown }>();
        const ids = Object.keys(present).filter((id) => id !== selfId);
        setFollowers(ids.filter((id) => present[id]?.at(-1)?.leader !== true).length);
      })
      .on("presence", { event: "join" }, ({ key }) => {
        if (leading && key !== selfId) send();
      })
      .on("broadcast", { event: "state" }, ({ payload }) => {
        if (leading) return;
        const from = (payload as { id?: unknown } | undefined)?.id;
        if (typeof from !== "string" || from.length > 40) return;
        const now = performance.now();
        hear(heard, from, now, LEADER_GONE_MS);
        if (from === currentLeader(heard, now, LEADER_GONE_MS)) apply(payload);
      })
      .subscribe((s) => {
        if (left) return;
        if (s === "SUBSCRIBED") {
          channelRef.current = channel;
          void channel.track({ leader: leading });
          if (leading) {
            setStatus("on");
            send();
          }
        } else if (s === "CHANNEL_ERROR" || s === "TIMED_OUT" || s === "CLOSED") {
          channelRef.current = null;
          setStatus("connecting");
        }
      });

    const timer = setInterval(() => {
      if (leading) send();
      else if (performance.now() - heardAt > LEADER_GONE_MS) setStatus("no-leader");
    }, RESEND_MS);
    return () => {
      left = true;
      lastApplied.current = null;
      clearInterval(timer);
      channelRef.current = null;
      setStatus("connecting");
      setFollowers(0);
      void supabase.removeChannel(channel);
    };
  }, [kind, code, selfId]);

  // The leader sends each change at once.
  const stateKey = `${state.room}|${state.painting}|${state.narrating}|${state.paused}|${state.finished}`;
  useEffect(() => {
    stateRef.current = state;
    const channel = channelRef.current;
    if (kind !== "lead" || !channel) return;
    void channel.send({ type: "broadcast", event: "state", payload: { id: selfId, ...state } });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sent when its content changes, not its identity
  }, [stateKey, kind, selfId]);

  /** Copies the leader again, for a follower who went off by themselves. */
  const rejoin = useCallback(() => {
    if (lastApplied.current) onStateRef.current(lastApplied.current);
  }, []);

  return { status, followers, rejoin };
}

/**
 * Whether the signed-in account may lead group tours (an active teacher), to show the "Lead a group" button. Only for
 * the page: the group channel's policies are what stop anyone else from leading.
 */
export function useCanLeadGroups(): boolean {
  const [canLead, setCanLead] = useState(false);
  useEffect(() => {
    const supabase = browserSupabase();
    if (!supabase) return;
    let live = true;
    void (async () => {
      const { data } = await supabase.auth.getSession();
      if (!data.session) return;
      const { data: admin } = await supabase.rpc("is_admin");
      if (live) setCanLead(admin === true);
    })();
    return () => {
      live = false;
    };
  }, []);
  return canLead;
}
