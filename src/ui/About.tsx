import { useEffect, useRef } from "react";
import { EMOTIONS } from "../audio/emotion.ts";
import m from "../audio/emotion-metrics.json";

const pct = (x: number) => `${Math.round(x * 100)}%`;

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
        <li><b>Pace</b> counts the loud, voiced center of each syllable. In tests with generated speech it was within about 10% on average, but a single sentence can be off by a third.</li>
        <li><b>Pitch</b> uses the YIN method, then follows the smoothest path so it doesn't hop an octave. On test tones it was within 1%.</li>
        <li><b>Pitch movement</b> is the distance between your lower and higher notes in that phrase. Twelve semitones is an octave.</li>
        <li><b>Emphasis</b> scores each syllable by how much louder, higher or longer it is than its neighbors.</li>
        <li><b>Loudness</b> is only compared within the same take, since moving closer to the microphone changes it.</li>
      </ul>
      <h3>How it reads emotion</h3>
      <p>A small model learned from {m.actors} actors who each performed short sentences in six emotions, {m.clips.toLocaleString()} clips in all, from the <a href="https://doi.org/10.1109/TAFFC.2014.2336244">CREMA-D</a> recordings. It only looks at what's different between your two takes, in pitch, loudness, rhythm and tone of voice. That way your natural voice and your microphone mostly cancel out.</p>
      <p>Then it was tested on people it had never heard. Each time it got two clips by one person:</p>
      <div className="scroll"><table><thead><tr><th>Tested on</th><th>Right about which clip had more of an emotion</th><th>Named the exact emotion</th></tr></thead><tbody>
        <tr><td>{m.testActors} other CREMA-D actors</td><td>{pct(m.crema.which)}</td><td>{pct(m.crema.named)}</td></tr>
        <tr><td>EMO-DB, {m.emodb.actors} actors speaking German</td><td>{pct(m.emodb.which)}</td><td>{pct(m.emodb.named)}</td></tr>
        <tr><td>RAVDESS, {m.ravdess.actors} actors in a studio</td><td>{pct(m.ravdess.which)}</td><td>{pct(m.ravdess.named)}</td></tr>
      </tbody></table></div>
      <p>Guessing would get 50% and 17%. People find this hard too: in <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC4313618/">the original study</a>, listeners who only heard a clip named the intended emotion 41% of the time.</p>
      <p>By emotion, it was right about which clip had more: {EMOTIONS.map((e, i) => `${e.toLowerCase()} ${pct(m.crema.per[i]!)}`).join(", ")}. These were all performances. Quiet, everyday speech may read differently.</p>
      <h3>What to be careful about</h3>
      <ul>
        <li>The words are placed by timing and punctuation. It doesn't recognize speech, so a word can land on the wrong side of a cut.</li>
        <li>Pace, pitch and emphasis were measured on generated voices and test tones. Music, echo or other people talking will confuse it.</li>
        <li>It can't tell you which take is better.</li>
      </ul>
      <h3>Privacy</h3>
      <p>Recordings stay in this tab's memory. Nothing is uploaded, and closing the page deletes them.</p>
      <p>The sample takes are one CREMA-D actor, joined from single sentences: first angry, then sad. The model never learned from her voice. CREMA-D is by Cao and others, used under the <a href="https://opendatacommons.org/licenses/odbl/1-0/">Open Database License</a>. <a href="https://github.com/abhichiu-dotcom/second-take">Source code on GitHub</a></p>
      <button className="solid" onClick={() => ref.current?.close()}>Close</button>
    </div></dialog>
  );
}
