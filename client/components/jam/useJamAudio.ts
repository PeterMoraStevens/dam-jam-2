"use client";

import { useMutation } from "convex/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePlayer } from "@/components/player/PlayerProvider";
import { api } from "@/convex/_generated/api";
import type { JamState } from "./types";

/** Allowed drift before we seek back into sync, in seconds. */
const MAX_DRIFT = 1.5;
const VOLUME_KEY = "damjam:jam-volume";

/**
 * Plays the jam's current song in sync with everyone else. The server stores
 * when the song started; we correct for this device's clock skew and seek to
 * the shared position. Audio only plays after the user tunes in (browsers
 * need a click before playing sound).
 */
export function useJamAudio(jam: JamState | null | undefined) {
  const player = usePlayer();
  const serverNow = useMutation(api.jams.now);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const preloadRef = useRef<HTMLAudioElement | null>(null);
  const offsetRef = useRef(0);
  const [listening, setListening] = useState(false);
  const [position, setPosition] = useState(0);
  const [volume, setVolumeState] = useState(() => {
    if (typeof window === "undefined") return 0.8;
    const saved = Number.parseFloat(localStorage.getItem(VOLUME_KEY) ?? "");
    return saved >= 0 && saved <= 1 ? saved : 0.8;
  });

  const url = jam?.current?.url ?? null;
  const startedAt = jam?.startedAt;
  const pausedAt = jam?.pausedAt;
  const nextUrl = jam?.queue[0]?.url ?? null;
  const live = jam?.status === "live";

  // Estimate the server clock offset once (NTP-style midpoint).
  useEffect(() => {
    const t0 = Date.now();
    serverNow({})
      .then((server) => {
        const t1 = Date.now();
        offsetRef.current = server - (t0 + t1) / 2;
      })
      .catch(() => {});
  }, [serverNow]);

  useEffect(() => {
    const audio = new Audio();
    audio.preload = "auto";
    audioRef.current = audio;
    const preload = new Audio();
    preload.preload = "auto";
    preload.muted = true;
    preloadRef.current = preload;
    return () => {
      audio.pause();
      audio.removeAttribute("src");
      preload.removeAttribute("src");
    };
  }, []);

  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = volume;
  }, [volume]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (url && audio.src !== url) audio.src = url;
    if (!url) audio.removeAttribute("src");
  }, [url]);

  useEffect(() => {
    const el = preloadRef.current;
    if (el && nextUrl && el.src !== nextUrl) {
      el.src = nextUrl;
      el.load();
    }
  }, [nextUrl]);

  // Keep the local audio element aligned with the shared clock.
  useEffect(() => {
    const tick = () => {
      const audio = audioRef.current;
      if (!audio) return;
      if (startedAt === undefined || !url || !live) {
        setPosition(0);
        if (!audio.paused) audio.pause();
        return;
      }
      const now = Date.now() + offsetRef.current;
      const target = ((pausedAt ?? now) - startedAt) / 1000;
      setPosition(Math.max(0, target));
      if (!listening || pausedAt !== undefined || target < 0) {
        if (!audio.paused) audio.pause();
        if (target < 0 && audio.currentTime !== 0) audio.currentTime = 0;
        return;
      }
      if (Math.abs(audio.currentTime - target) > MAX_DRIFT) audio.currentTime = target;
      if (audio.paused) {
        audio.play().catch((err: DOMException) => {
          if (err.name === "NotAllowedError") setListening(false);
        });
      }
    };
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 500);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [startedAt, pausedAt, url, listening, live]);

  const tuneIn = useCallback(() => {
    player.pause(); // one thing at a time
    setListening(true);
  }, [player]);

  const tuneOut = useCallback(() => setListening(false), []);

  const setVolume = useCallback((v: number) => {
    setVolumeState(v);
    localStorage.setItem(VOLUME_KEY, String(v));
  }, []);

  return { listening, tuneIn, tuneOut, position, volume, setVolume };
}
