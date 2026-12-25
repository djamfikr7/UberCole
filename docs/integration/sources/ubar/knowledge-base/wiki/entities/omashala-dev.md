---
tags: [entity, person, creator, youtube, inspiration]
sources: [youtube-tutorial-yumya.md]
created: 2026-06-21
updated: 2026-06-21
---

# Omashala Dev

The YouTube creator behind the Yumya e-commerce build tutorial ([[youtube-tutorial-yumya]]) that established the "one brain, two apps" architecture pattern Ubar is built on.

## Role in this project

Omashala Dev is **not a collaborator, vendor, or stakeholder** on [[Ubar]]. They are an external reference whose public tutorial we studied and adapted. They have no responsibility for Ubar's deliverables, timeline, or correctness.

Their contribution to this project is indirect: a clear, end-to-end demonstration that Supabase + React Native + Expo + a React admin dashboard can carry a full e-commerce product with real-time sync between clients. That demonstration unblocked the choice of [[Supabase]] as [[Ubar]]'s backend (see ADR-001 in [[Decisions]]).

## Why we cite them

The Yumya tutorial is the single most influential external input into Ubar's architecture. Quoting the source lets every reader of this wiki find the original reasoning, watch the video, and understand exactly which choices we inherited and which we replaced. The mapping is in [[youtube-tutorial-yumya]].

## What we should not assume

- **No claim of endorsement.** Omashala Dev has not reviewed, endorsed, or licensed Ubar. Their video is a tutorial; their code patterns are educational references.
- **No claim of code reuse.** Ubar does not copy Yumya source files. The architectural pattern transfers; the code does not.
- **No claim of product parity.** Yumya is a generic Stripe-based e-commerce demo. [[Ubar]] is an Algerian COD delivery app with a different payment model, different data model (wilayas/communes/addresses), and a different brand.

## Where to find the original work

- The video is at `https://www.youtube.com/watch?v=Y4iiYie0ajM` (title: "Building an e-commerce app (Yumya) — Supabase + React Native + Admin Dashboard").
- Local copy of the transcript: `/media/fi/NewVolume10/project01/Ubar/.transcripts/Y4iiYie0ajM.txt`
- Local copy of the captions: `/media/fi/NewVolume10/project01/Ubar/.transcripts/Y4iiYie0ajM.srt`

## Related

- [[youtube-tutorial-yumya]] — the source citation page with the full adaptation table.
- [[Supabase]] — the backend their tutorial popularized for us.
- [[Ubar]] — what we built using their pattern.
