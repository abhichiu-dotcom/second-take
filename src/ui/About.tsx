import { useEffect, useRef } from "react";

export function About({ close }: { close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} onClose={close} onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }}><div>
      <h2>How it works</h2>
      <p>Second Take listens to the shape of the sound every 20 milliseconds in both recordings. Then it finds the way of stretching one over the other that keeps the same sounds together. That's how it knows where a line in take 1 happens in take 2, even when one is much slower. The method is called dynamic time warping.</p>
      <p>It cuts both takes wherever either one pauses for at least a quarter of a second.</p>
      <h3>What it measures</h3>
      <ul>
        <li><b>Pace</b> counts the loud, voiced center of each syllable. In tests with generated speech it was within about 10% on average, and up to 20% off on a single sentence.</li>
        <li><b>Pitch</b> uses the YIN method. On test tones it was within 1%.</li>
        <li><b>Pitch movement</b> is the distance between your lower and higher notes in that phrase. Twelve semitones is an octave.</li>
        <li><b>Loudness</b> is only compared within the same take, since moving closer to the microphone changes it.</li>
      </ul>
      <h3>What to be careful about</h3>
      <ul>
        <li>The words are placed by timing and punctuation. It doesn't recognize speech, so a word can land on the wrong side of a cut.</li>
        <li>It was tested on generated voices. Music, echo or other people talking will confuse it.</li>
        <li>It can't tell you which take is better.</li>
      </ul>
      <h3>Privacy</h3>
      <p>Recordings stay in this tab's memory. Nothing is uploaded, and closing the page deletes them.</p>
      <p>The sample takes are a computer voice (eSpeak NG) reading Hamlet. <a href="https://github.com/abhichiu-dotcom/second-take">Source code on GitHub</a></p>
      <button className="solid" onClick={() => ref.current?.close()}>Close</button>
    </div></dialog>
  );
}
