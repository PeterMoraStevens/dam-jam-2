"use client";

import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { toast } from "@/components/ui/toast";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { errorMessage } from "@/lib/format";

type QueueState = NonNullable<FunctionReturnType<typeof api.queue.state>>;

type PlayerContextValue = {
  queue: QueueState | null | undefined;
  current: QueueState["current"];
  isPlaying: boolean;
  /** True while the current song is still being downloaded by the worker. */
  isWaitingForDownload: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  toggle: () => void;
  pause: () => void;
  next: () => void;
  previous: () => void;
  seek: (seconds: number) => void;
  setVolume: (volume: number) => void;
  playList: (songIds: Id<"songs">[], startIndex: number) => void;
  playNow: (songId: Id<"songs">) => void;
  skipTo: (itemId: Id<"queueItems">) => void;
};

const PlayerContext = createContext<PlayerContextValue | null>(null);

export function usePlayer() {
  const ctx = useContext(PlayerContext);
  if (!ctx) throw new Error("usePlayer must be used inside PlayerProvider");
  return ctx;
}

const VOLUME_KEY = "damjam:volume";

export function PlayerProvider({ children }: { children: ReactNode }) {
  const queue = useQuery(api.queue.state);
  const audioRef = useRef<HTMLAudioElement>(null);
  const preloadRef = useRef<HTMLAudioElement>(null);
  // Set while we swap `src`, so the browser's resulting pause event isn't read as the user pausing.
  const switchingRef = useRef(false);

  // `wantsToPlay` is the user's intent; actual playback may wait for a download.
  const [wantsToPlay, setWantsToPlay] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState(() => {
    if (typeof window === "undefined") return 0.8;
    const saved = Number.parseFloat(localStorage.getItem(VOLUME_KEY) ?? "");
    return saved >= 0 && saved <= 1 ? saved : 0.8;
  });

  const playListMutation = useMutation(api.queue.playList);
  const playNowMutation = useMutation(api.queue.playNow);
  const skipToMutation = useMutation(api.queue.skipTo);
  const stepMutation = useMutation(api.queue.step);

  const current = queue?.current ?? null;
  const currentUrl = current?.url ?? null;
  const nextUrl = queue?.next?.url ?? null;
  const isWaitingForDownload = !!current && !currentUrl && current.song.status !== "error";

  // When the queue empties (cleared here or on another device), drop the intent to play,
  // so adding a song later doesn't start playback on its own.
  const [hadCurrent, setHadCurrent] = useState(false);
  if (!!current !== hadCurrent) {
    setHadCurrent(!!current);
    if (!current) setWantsToPlay(false);
  }

  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = volume;
  }, [volume]);

  // Load the current track when it changes (or when its download finishes).
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (!currentUrl) {
      switchingRef.current = true;
      audio.removeAttribute("src");
      audio.load();
      return;
    }
    if (audio.src !== currentUrl) {
      switchingRef.current = true;
      audio.src = currentUrl;
    }
    // Only the identity of the track matters here, not every field of `current`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUrl, current?.itemId]);

  // Start/stop playback to match the user's intent.
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !currentUrl) return;
    if (wantsToPlay && audio.paused) {
      audio.play().catch((err: DOMException) => {
        if (err.name === "NotAllowedError") setWantsToPlay(false);
      });
    } else if (!wantsToPlay && !audio.paused) {
      audio.pause();
    }
  }, [wantsToPlay, currentUrl]);

  // Warm the browser cache with the next track so the switch is instant.
  useEffect(() => {
    const el = preloadRef.current;
    if (!el) return;
    if (nextUrl && el.src !== nextUrl) {
      el.src = nextUrl;
      el.load();
    }
  }, [nextUrl]);

  const run = useCallback((promise: Promise<unknown>) => {
    promise.catch((err) => toast.add({ type: "error", title: "Player error", description: errorMessage(err) }));
  }, []);

  const next = useCallback(() => {
    if (!current) return;
    setWantsToPlay(true);
    run(stepMutation({ fromItemId: current.itemId, direction: "next" }));
  }, [current, run, stepMutation]);

  const previous = useCallback(() => {
    const audio = audioRef.current;
    if (!current) return;
    if (audio && audio.currentTime > 3) {
      audio.currentTime = 0;
      return;
    }
    setWantsToPlay(true);
    run(stepMutation({ fromItemId: current.itemId, direction: "prev" }));
  }, [current, run, stepMutation]);

  const onEnded = useCallback(() => {
    if (!current) return;
    stepMutation({ fromItemId: current.itemId, direction: "next" })
      .then(({ moved }) => {
        if (!moved) setWantsToPlay(false);
      })
      .catch(() => setWantsToPlay(false));
  }, [current, stepMutation]);

  const toggle = useCallback(() => {
    if (!current) return;
    setWantsToPlay((w) => !w);
  }, [current]);

  const pause = useCallback(() => setWantsToPlay(false), []);

  const seek = useCallback((seconds: number) => {
    if (audioRef.current) audioRef.current.currentTime = seconds;
    setCurrentTime(seconds);
  }, []);

  const setVolume = useCallback((v: number) => {
    setVolumeState(v);
    localStorage.setItem(VOLUME_KEY, String(v));
  }, []);

  const playList = useCallback(
    (songIds: Id<"songs">[], startIndex: number) => {
      setWantsToPlay(true);
      run(playListMutation({ songIds, startIndex }));
    },
    [playListMutation, run],
  );

  const playNow = useCallback(
    (songId: Id<"songs">) => {
      setWantsToPlay(true);
      run(playNowMutation({ songId }));
    },
    [playNowMutation, run],
  );

  const skipTo = useCallback(
    (itemId: Id<"queueItems">) => {
      setWantsToPlay(true);
      run(skipToMutation({ itemId }));
    },
    [run, skipToMutation],
  );

  // Hardware media keys / lock screen controls.
  useEffect(() => {
    if (!("mediaSession" in navigator)) return;
    const song = current?.song;
    navigator.mediaSession.metadata = song
      ? new MediaMetadata({
          title: song.title,
          artist: song.artist,
          artwork: song.thumbnailUrl ? [{ src: song.thumbnailUrl, sizes: "320x180" }] : [],
        })
      : null;
    navigator.mediaSession.setActionHandler("play", () => setWantsToPlay(true));
    navigator.mediaSession.setActionHandler("pause", () => setWantsToPlay(false));
    navigator.mediaSession.setActionHandler("nexttrack", next);
    navigator.mediaSession.setActionHandler("previoustrack", previous);
  }, [current?.song, next, previous]);

  const value = useMemo<PlayerContextValue>(
    () => ({
      queue,
      current,
      isPlaying,
      isWaitingForDownload: isWaitingForDownload && wantsToPlay,
      currentTime,
      duration,
      volume,
      toggle,
      pause,
      next,
      previous,
      seek,
      setVolume,
      playList,
      playNow,
      skipTo,
    }),
    [
      queue,
      current,
      isPlaying,
      isWaitingForDownload,
      wantsToPlay,
      currentTime,
      duration,
      volume,
      toggle,
      pause,
      next,
      previous,
      seek,
      setVolume,
      playList,
      playNow,
      skipTo,
    ],
  );

  return (
    <PlayerContext.Provider value={value}>
      {children}
      <audio
        ref={audioRef}
        preload="auto"
        onPlay={() => {
          switchingRef.current = false;
          setIsPlaying(true);
          setWantsToPlay(true);
        }}
        onPause={() => {
          setIsPlaying(false);
          if (!audioRef.current?.ended && !switchingRef.current) setWantsToPlay(false);
        }}
        onEmptied={() => {
          setCurrentTime(0);
          setDuration(0);
        }}
        onLoadedData={() => {
          switchingRef.current = false;
        }}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
        onEnded={onEnded}
        onError={() => {
          if (audioRef.current?.getAttribute("src")) {
            toast.add({ type: "error", title: "Couldn't play this track" });
            setWantsToPlay(false);
          }
        }}
      />
      <audio ref={preloadRef} preload="auto" muted className="hidden" />
    </PlayerContext.Provider>
  );
}
