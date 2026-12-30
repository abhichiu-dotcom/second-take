# Second Take

[![Test and deploy](https://github.com/abhichiu-dotcom/second-take/actions/workflows/deploy.yml/badge.svg)](https://github.com/abhichiu-dotcom/second-take/actions/workflows/deploy.yml)

Record the same lines two different ways and see what changed: emotion, pitch, emphasis, pace and pauses, phrase by phrase. It's for actors with a monologue, or anyone with a speech to give.

**[Open the live app](https://abhichiu-dotcom.github.io/second-take/)**. Recordings stay in your browser and are never uploaded. There are two sample takes if you don't have a microphone handy.

![Two takes of the same lines, with the emotion of one phrase compared](docs/compare.png)

## What it does

Most voice tools chart one recording. Second Take joins two, so you can put any line next to itself.

- **Matches the takes**, even when one is much slower.
- **Emotion**: which take sounds angrier, happier, sadder, more fearful, more disgusted or more neutral. Say what you're going for and it shows which take is closer.
- **Pitch**: both melodies drawn over each other, with the lowest, highest and typical pitch and whether each line rises or falls at the end.
- **Emphasis**: which syllables stand out, and roughly which words they are.
- **Pace, pauses and volume**, for each phrase and for the whole take.
- **Plays any phrase** from either take, or back to back. Good takes can be saved.

It describes the difference and doesn't score you.

## How it works

| Step | Method |
|---|---|
| Pitch | YIN ([de Cheveigné and Kawahara, 2002](https://doi.org/10.1121/1.1458024)), then the smoothest path through its best guesses |
| Syllables | Loud, voiced centers with a dip on each side (after [de Jong and Wempe, 2009](https://doi.org/10.3758/BRM.41.2.385)) |
| Matching the takes | Dynamic time warping on MFCCs, every 20 ms |
| Pauses | Gaps of at least a quarter of a second, measured against the recording's own background noise |
| Emphasis | How much louder, higher or longer a syllable is than its neighbors, after removing the line's natural drift |
| Emotion | A linear model on 70 measurements of pitch, loudness, rhythm and tone, trained on [CREMA-D](https://github.com/CheyneyComputerScience/CREMA-D) |

All of it is written from scratch in TypeScript, with no audio libraries. It runs in a Web Worker.

### Why emotion is a comparison

The first version labeled each recording by itself. It named the right emotion 53% of the time on new actors from the same dataset, but on two other datasets it fell to 21% and 31%. Guessing gets 17%. It had partly learned the microphone.

This version never looks at one take alone. It sets both recordings to the same loudness and background noise, and reads only the difference between them. The speaker and the microphone mostly cancel out, and the result holds up on recordings it never saw.

## How well it works

**Emotion.** Trained on 73 actors, tested on people it had never heard. Each test is two clips by one person.

| Tested on | Right about which clip had more of an emotion | Named the exact emotion |
|---|---|---|
| 18 other CREMA-D actors | 87% | 49% |
| [EMO-DB](http://emodb.bilderbar.info/), 10 actors speaking German | 90% | 45% |
| [RAVDESS](https://doi.org/10.1371/journal.pone.0196391), 9 actors | 82% | 37% |
| Guessing | 50% | 17% |

For comparison, people who only heard the CREMA-D clips named the intended emotion 41% of the time ([Cao and others, 2014](https://pmc.ncbi.nlm.nih.gov/articles/PMC4313618/)). These were all performances, so quiet everyday speech may read differently. The other two datasets were used for testing only.

**Everything else**, on generated speech (eSpeak NG) and test tones, where the right answer is known:

| Check | Result |
|---|---|
| Pitch of test tones, 80 to 400 Hz | Within 1% |
| Pause length | Within 30 ms |
| Start of a line, matched across two takes | Within 0.15 s |
| Syllables | Within about 10% on average, but a single sentence can be off by a third |
| Naming the stressed word, give or take one word | About 3 times in 4, over 134 clips |

Music, echo and other people talking will confuse it. It doesn't recognize words, so a word in your script can land on the wrong side of a cut.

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
src/audio/features.ts  the measurements the emotion model reads
src/audio/emotion.ts   comparing emotion between takes
src/audio/emphasis.ts  which syllables stand out
src/audio/browser.ts   recording, decoding, playback
training/              how the emotion model was trained
src/ui/                the timeline, the four views and the record buttons
```

## Credits

The emotion model and the sample takes use CREMA-D: Cao H, Cooper DG, Keutmann MK, Gur RC, Nenkova A, Verma R (2014), [CREMA-D: Crowd-sourced Emotional Multimodal Actors Dataset](https://doi.org/10.1109/TAFFC.2014.2336244), under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/). The samples are one actor's single sentences joined together.

Built with AI assistance.
