---
title: "Raw Transcripts"
tags:
  - appendix
  - transcripts
  - reference
  - ubar
created: 2026-06-21
type: reference
---

# 📚 Raw Transcripts

> The source-of-truth transcripts from the two YouTube videos that bootstrapped UBAR. Use these as the audit log when in doubt about a design decision.

## 🎙️ Video 1 — Rider App Build

| Field | Value |
|---|---|
| **Title** | *Uber App Clone — Rider's App Build (Part 1)* |
| **Channel** | Omashola Dev (vibe coding series) |
| **URL** | https://youtu.be/__EQCL3g2J8 |
| **ID** | `__EQCL3g2J8` |
| **Files** | `/.transcripts/__EQCL3g2J8/transcript.md` (clean MD), `__EQCL3g2J8.txt`, `.srt`, `.vtt`, `.json` |
| **Covered topics** | Tech stack (RN, Expo, TS, Supabase, react-native-maps, expo-location); Home screen; Destination search; Choose ride; Polyline route; Distance + ETA via Google APIs; Pricing formula; Cloud console setup; `EXPO_PUBLIC_*` env vars. |

## 🎙️ Video 2 — Driver App Build

| Field | Value |
|---|---|
| **Title** | *Uber App Clone — Driver's App & Full-Stack Realtime Build (Part 2)* |
| **Channel** | Omashola Dev (vibe coding series) |
| **URL** | https://youtu.be/KEx-ZJYK17o |
| **ID** | `KEx-ZJYK17o` |
| **Files** | `/.transcripts/KEx-ZJYK17o/transcript.md` (clean MD), `KEx-ZJYK17o.txt`, `.srt`, `.vtt`, `.json` |
| **Covered topics** | Driver auth (Supabase email/pw); Drivers table + RLS; Go online / Stop; Rides table + RLS; Realtime publication; Choose-ride → INSERT ride; Driver app subscribes to realtime; 10 s accept window; Pricing fix (Google Distance Matrix mismatch); Cancel flow + new RLS policy; Debugging errors (`record has no field id`, `presentation: 'modal'`, AsyncStorage persistence, missing realtime publication). |

## 🔬 How to Cross-Reference

Each wiki page has `Source:` links back to a timestamp. For example:

- [[../30-rider-app/01-screen-inventory|Home Screen]] ← Video 1, 03:50
- [[../40-driver-app/01-screen-inventory|Incoming Ride Modal]] ← Video 2, 32:30

If a spec contradicts a transcript, the **spec wins** (we've elevated to production-grade). If a transcript mentions a topic the spec omits, please file an issue.

## 🔗 Related

- [[01-glossary]]
- [[../../.transcripts/__EQCL3g2J8/transcript.md|Transcript 1 (MD)]]
- [[../../.transcripts/KEx-ZJYK17o/transcript.md|Transcript 2 (MD)]]