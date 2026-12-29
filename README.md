# Second Take

[![Test and deploy](https://github.com/abhichiu-dotcom/second-take/actions/workflows/deploy.yml/badge.svg)](https://github.com/abhichiu-dotcom/second-take/actions/workflows/deploy.yml)

Record the same lines two different ways and compare them line by line. It's for actors with a monologue, or anyone with a speech to give.

**[Open the live app](https://abhichiu-dotcom.github.io/second-take/)**. Recordings stay in your browser and are never uploaded. There are two sample takes if you don't have a microphone handy.

![Two takes of the same speech, matched phrase by phrase](docs/compare.png)

## What it does

Most voice tools chart one recording. Second Take joins two, so you can put any line next to itself.

- **Matches the takes**, even when one is much slower.
- **Shows what changed**: pauses, pace, pitch and how much the pitch moves.
- **Plays any phrase** from either take, or back to back.
- **Places your script** on the recordings by timing and punctuation.

It describes the difference and doesn't score you.

## How it works

| Step | Method |
|---|---|
| Pitch | YIN ([de Cheveigné and Kawahara, 2002](https://doi.org/10.1121/1.1458024)) |
| Syllables | Loud, voiced centers with a dip on each side (after [de Jong and Wempe, 2009](https://doi.org/10.3758/BRM.41.2.385)) |
| Matching the takes | Dynamic time warping on MFCCs, every 20 ms |
| Pauses | Gaps of at least a quarter of a second, measured against the recording's own background noise |

All of it is written from scratch in TypeScript, with no audio libraries. It runs in a Web Worker.

## How well it works

Tested on generated speech (eSpeak NG) and test tones, where the right answer is known:

| Check | Result |
|---|---|
| Pitch of test tones, 80 to 400 Hz | Within 1% |
| Pause length | Within 30 ms |
| Start of a line, matched across two takes | Within 0.15 s |
| Syllables, 36 clips at three speeds | Within about 10% on average, up to 20% off on one clip |
| Telling the same sentence from a different one, 630 pairs | All separated |

It **hasn't been measured on a set of real voices** yet. Music, echo and other people talking will confuse it. It doesn't recognize words, so a word in your script can land on the wrong side of a cut.

## Run it yourself

You need Node 22.18 or newer.

```bash
npm install
npm run dev
npm test
```

```
src/audio/analyze.ts   loudness, pitch, pauses, syllables, MFCCs
src/audio/compare.ts   matching, phrases, script placement, notes
src/audio/browser.ts   recording, decoding, playback
src/ui/                the two strips and the record buttons
```

Built with AI assistance.
