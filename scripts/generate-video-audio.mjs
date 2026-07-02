import fs from 'node:fs';
import path from 'node:path';

const sampleRate = 44100;
const duration = 30;
const samples = sampleRate * duration;
const channels = 2;
const data = new Int16Array(samples * channels);
const bpm = 112;
const beat = 60 / bpm;

const midi = (note) => 440 * (2 ** ((note - 69) / 12));
const smooth = (t, attack, release, length) => {
  const a = Math.min(1, Math.max(0, t / attack));
  const r = Math.min(1, Math.max(0, (length - t) / release));
  return a * r;
};

const addTone = ({start, length, note, gain, pan = 0, type = 'sine'}) => {
  const startSample = Math.floor(start * sampleRate);
  const endSample = Math.min(samples, Math.floor((start + length) * sampleRate));
  const frequency = midi(note);
  for (let i = startSample; i < endSample; i++) {
    const t = (i - startSample) / sampleRate;
    const phase = Math.PI * 2 * frequency * t;
    const wave = type === 'triangle'
      ? (2 / Math.PI) * Math.asin(Math.sin(phase))
      : type === 'soft-square'
        ? Math.tanh(Math.sin(phase) * 2.4)
        : Math.sin(phase);
    const env = smooth(t, 0.025, Math.min(0.45, length * 0.55), length);
    const value = wave * env * gain;
    data[i * 2] += value * (1 - pan) * 32767;
    data[i * 2 + 1] += value * (1 + pan) * 32767;
  }
};

const addKick = (start, gain = 0.3) => {
  const length = 0.32;
  const startSample = Math.floor(start * sampleRate);
  const endSample = Math.min(samples, Math.floor((start + length) * sampleRate));
  for (let i = startSample; i < endSample; i++) {
    const t = (i - startSample) / sampleRate;
    const frequency = 48 + 90 * Math.exp(-t * 20);
    const value = Math.sin(Math.PI * 2 * frequency * t) * Math.exp(-t * 12) * gain;
    data[i * 2] += value * 32767;
    data[i * 2 + 1] += value * 32767;
  }
};

const addHat = (start, gain = 0.055, pan = 0) => {
  const length = 0.055;
  const startSample = Math.floor(start * sampleRate);
  const endSample = Math.min(samples, Math.floor((start + length) * sampleRate));
  let seed = Math.floor(start * 1000) + 17;
  for (let i = startSample; i < endSample; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const noise = (seed / 0xffffffff) * 2 - 1;
    const t = (i - startSample) / sampleRate;
    const value = noise * Math.exp(-t * 58) * gain;
    data[i * 2] += value * (1 - pan) * 32767;
    data[i * 2 + 1] += value * (1 + pan) * 32767;
  }
};

const chords = [
  [50, 57, 61, 64],
  [46, 53, 57, 62],
  [43, 50, 55, 59],
  [48, 55, 59, 64],
];

for (let bar = 0; bar < 14; bar++) {
  const barStart = bar * beat * 4;
  const chord = chords[bar % chords.length];
  chord.forEach((note, index) => addTone({
    start: barStart,
    length: beat * 4.1,
    note,
    gain: index === 0 ? 0.045 : 0.032,
    pan: (index - 1.5) * 0.14,
    type: 'triangle',
  }));

  for (let step = 0; step < 8; step++) {
    const start = barStart + step * beat / 2;
    const note = chord[(step + bar) % chord.length] + 12;
    addTone({start, length: beat * 0.38, note, gain: 0.052, pan: step % 2 ? 0.24 : -0.24});
    addHat(start, step % 2 ? 0.045 : 0.06, step % 2 ? 0.18 : -0.18);
  }
  [0, 2].forEach((step) => addKick(barStart + step * beat, 0.24));
}

for (let i = 0; i < data.length; i++) {
  const t = Math.floor(i / channels) / sampleRate;
  const fadeIn = Math.min(1, t / 1.1);
  const fadeOut = Math.min(1, (duration - t) / 2.2);
  const mastered = Math.tanh((data[i] / 32767) * 1.15) * fadeIn * fadeOut;
  data[i] = Math.max(-32768, Math.min(32767, Math.round(mastered * 32767)));
}

const writeWav = (filename, pcm, rate, channelCount) => {
  const byteLength = pcm.length * 2;
  const buffer = Buffer.alloc(44 + byteLength);
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + byteLength, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(channelCount, 22);
  buffer.writeUInt32LE(rate, 24);
  buffer.writeUInt32LE(rate * channelCount * 2, 28);
  buffer.writeUInt16LE(channelCount * 2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(byteLength, 40);
  for (let i = 0; i < pcm.length; i++) buffer.writeInt16LE(pcm[i], 44 + i * 2);
  fs.writeFileSync(filename, buffer);
};

const monoEffect = (seconds, render) => {
  const count = Math.floor(seconds * sampleRate);
  const pcm = new Int16Array(count);
  for (let i = 0; i < count; i++) pcm[i] = Math.round(Math.max(-1, Math.min(1, render(i / sampleRate))) * 32767);
  return pcm;
};

const click = monoEffect(0.11, (t) => {
  const transient = Math.sin(Math.PI * 2 * 920 * t) * Math.exp(-t * 42);
  const body = Math.sin(Math.PI * 2 * 210 * t) * Math.exp(-t * 34);
  return transient * 0.38 + body * 0.18;
});

const success = monoEffect(0.72, (t) => {
  const notes = [76, 80, 83];
  return notes.reduce((sum, note, index) => {
    const local = t - index * 0.11;
    if (local < 0) return sum;
    return sum + Math.sin(Math.PI * 2 * midi(note) * local) * Math.exp(-local * 4.8) * 0.18;
  }, 0);
});

const outDir = path.resolve('public', 'audio');
fs.mkdirSync(outDir, {recursive: true});
writeWav(path.join(outDir, 'orbit-music.wav'), data, sampleRate, channels);
writeWav(path.join(outDir, 'ui-click.wav'), click, sampleRate, 1);
writeWav(path.join(outDir, 'success.wav'), success, sampleRate, 1);
console.log(`Generated Orbit video audio in ${outDir}`);
