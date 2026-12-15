import type { Instrument } from "../tab/instruments";

function filter(ctx: AudioContext, type: BiquadFilterType, hz: number, gain = 0) {
  const node = ctx.createBiquadFilter();
  node.type = type;
  node.frequency.value = hz;
  node.gain.value = gain;
  node.Q.value = type === "peaking" ? .8 : -2;
  return node;
}

// A shared, short stereo room. Leave a small gap before the first reflection
// so the dry pick transient remains distinct even during fast passages.
export function createMix(ctx: AudioContext, master: GainNode) {
  const input = ctx.createGain();
  const room = ctx.createConvolver();
  const impulse = ctx.createBuffer(2, Math.floor(ctx.sampleRate * .65), ctx.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = impulse.getChannelData(channel);
    for (let i = Math.floor(ctx.sampleRate * .014); i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-10 * i / ctx.sampleRate);
    }
  }
  room.buffer = impulse;
  const wet = ctx.createGain();
  wet.gain.value = .18;
  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -12;
  compressor.knee.value = 10;
  compressor.ratio.value = 5;
  compressor.attack.value = .003;
  compressor.release.value = .12;
  input.connect(filter(ctx, "highpass", 160)).connect(filter(ctx, "lowpass", 5200))
    .connect(room).connect(wet).connect(compressor);
  input.connect(compressor).connect(master).connect(ctx.destination);
  return input;
}

export function createChannel(ctx: AudioContext, sound: Instrument, output: AudioNode) {
  const input = ctx.createGain();
  const level = ctx.createGain();
  const pan = ctx.createStereoPanner();
  if (sound === "drive") {
    // Sum strings before the amp so a power chord drives it as one signal.
    const amp = ctx.createWaveShaper();
    amp.oversample = "2x";
    amp.curve = Float32Array.from({ length: 4097 }, (_, i) =>
      .125 * Math.tanh(11 * (i / 2048 - 1)));
    input.connect(filter(ctx, "highpass", 85))
      .connect(filter(ctx, "peaking", 950, 3))
      .connect(amp)
      .connect(filter(ctx, "peaking", 240, 2))
      .connect(filter(ctx, "lowpass", 4400))
      .connect(filter(ctx, "lowpass", 5500)).connect(level);
  } else if (sound === "electric") {
    input.connect(filter(ctx, "highpass", 65)).connect(filter(ctx, "lowpass", 6600)).connect(level);
  } else if (sound === "acoustic") {
    input.connect(filter(ctx, "highpass", 55)).connect(filter(ctx, "peaking", 260, -2)).connect(level);
  } else {
    input.connect(level);
  }
  level.connect(pan).connect(output);
  return { sound, input, level, pan };
}
