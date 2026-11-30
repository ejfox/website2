---
title: "MorningRadio"
draft: true
date: 2025-08-10T00:00:00-04:00
category: "Apps"
featured: false
modified: 2025-08-13T11:26:19-04:00
tech: ["Swift", "iOS", "Audio Streaming", "Mobile UX", "TypeScript", "Piper TTS", "ffmpeg"]
state: evolved
case-study: /case-study/morning-radio
ai-involvement: ai-assisted
tags:
  - ios
  - health
---

## MorningRadio

Designed to be a healthy "first screen" in the morning. News summaries, updates, and enough information about the latest events that you don't feel the need to endlessly doomscroll.

The goal was to repurpose the tik-tok style endless vertical scroll but instead fill it with interesting and useful websites, tools, and news articles (populated through my Pinboard bookmarks)

![Home — an audio digest up top, then "Top Picks" and a recent feed pulled from my Pinboard bookmarks](https://res.cloudinary.com/ejf/image/upload/projects/morning-radio/home.png)

![The morning audio briefing — a generated "Morning Radio" segment with scrubber and skip controls](https://res.cloudinary.com/ejf/image/upload/projects/morning-radio/player.png)

I even experimented (unsuccessfully) with creating a home screen widget.

## Then it became a radio station

In 2026 the audio briefing grew into its own show. Every morning a program on my server collected the river gauges, the weather, the ships on the Hudson and the links I'd saved, wrote a script, and handed it to nine synthetic voices. It ran 176 episodes, from New Year's Day to November 1.

```mermaid
flowchart LR
  A[15 sources] --> B[Curate]
  B --> C[Language model drafts and polishes]
  C --> D[Fact-check and music director]
  D --> E[Nine voices and an ffmpeg mix]
  E --> F[Published]
```

The whole story, with a clip you can play: [Morning Radio](/case-study/morning-radio).
