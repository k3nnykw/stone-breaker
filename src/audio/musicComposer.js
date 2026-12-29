/**
 * Stone Breaker — AAA Multi-Layer Adaptive Soundtrack Composer (100% Procedural Web Audio).
 *
 * Studio Mastering & Synthesis Architecture (Pass 4 /rr-Hardened):
 * - Single source of truth: LIVE_MASTER_GAIN, LIVE_MUSIC_DRY, LIVE_MUSIC_WET, buildCavernImpulseBuffer(),
 *   buildSharedNoiseBuffer(1.0s), and createMusicAudioGraph() shared verbatim by live SoundEngine & OfflineAudioContext WAV audits.
 * - Click-free envelope init (`g.gain.value = 0.0001; g.gain.setValueAtTime(0.0001, 0)`) on every voice.
 * - Clean spectral balance: 42 Hz sub-rumble HPF on dry bus + 175 Hz HPF on reverb wet send (zero sub-bass mud!),
 *   bright silk-hall reverb tail, presence/air clarity across Koto, Shakuhachi, Bells & Taiko bachi transient.
 * - Safari/WebKit-safe replaceable `sessionGain` crossfade on scene change/stop (zero double-.stop() InvalidStateError!).
 * - Full 128-step (16-bar 4/4 A-A'-B-C) composed orchestral chamber suites with per-scene bus voicing & intensity gating.
 */

function m2f(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export const LIVE_MASTER_GAIN = 0.78;
export const LIVE_MUSIC_DRY = 0.68;
export const LIVE_MUSIC_WET = 0.78;

export const SCENE_ROOT_FREQS = {
  title:    [m2f(74), m2f(81)], // D5, A5 (D Dorian)
  moss:     [m2f(74), m2f(81)], // D5, A5 (D Dorian)
  crystal:  [m2f(78), m2f(85)], // F#5, C#6 (F# Minor)
  obsidian: [m2f(76), m2f(83)], // E5, B5 (E Phrygian Dominant)
  shrine:   [m2f(72), m2f(79)], // C5, G5 (A Minor / C Major)
  victory:  [m2f(74), m2f(81)], // D5, A5 (D Major)
};

// Full 128-step (16 bars of 4/4 at eighth-note resolution = 8 steps/bar, 1 chord every 2 bars = 16 steps)
// Each theme features distinct A, A', B (lyrical flute/arpeggio contrast), and C (climax/cadence) sections,
// plus tailored per-scene timbral voicing!
export const THEMES = {
  title: {
    bpm: 78,
    bellTimbre: 'temple',
    baseIntensity: 0.42,
    voicing: { stringCutoff: 1180, kotoSweepHi: 5200, kotoSweepLo: 980, fluteAir: 0.22, percWet: 0.28 },
    chords: [
      [50, 53, 57, 62], // Bars 1-2: Dm
      [48, 52, 55, 60], // Bars 3-4: Cmaj
      [46, 50, 53, 58], // Bars 5-6: Bbmaj
      [45, 52, 57, 61], // Bars 7-8: A7
      [50, 53, 57, 62], // Bars 9-10: Dm7
      [53, 57, 60, 69], // Bars 11-12: Fmaj
      [55, 58, 62, 65], // Bars 13-14: Gm7
      [45, 52, 57, 61], // Bars 15-16: A7 -> resolves cleanly to Dm
    ],
    koto: [
      // Section A (Steps 0-31, Bars 1-4): Iconic Sanctuary Theme
      [62,1], null, 65, 69,   67, null, 65, 64,    [62,1], null, 60, 62,   64, null, null, null,
      [60,1], null, 64, 67,   72, null, 71, 67,    [64,1], null, 67, 64,   60, null, 55, null,
      // Section A' (Steps 32-63, Bars 5-8): Lyrical ascent over Bb -> A7 (consonant C#4/E4/A4)
      [62,1], null, 65, 69,   70, null, 69, 65,    [62,1], 65, 70, null,   69, null, 65, null,
      [64,1], null, 67, 69,   [73,1], null, 69, 64, [69,1], null, 67, 64,  61, null, 57, null,
      // Section B (Steps 64-95, Bars 9-12): Harp-like koto arpeggio weaving under Shakuhachi lead
      50, 57, 62, 65,   69, 65, 62, 57,    50, 57, 62, 69,   74, 69, 65, 62,
      53, 60, 64, 69,   72, 69, 64, 60,    53, 60, 64, 72,   76, 72, 69, 64,
      // Section C (Steps 96-127, Bars 13-16): Majestic cadence over Gm7 -> A7
      [74,1], null, 70, 69,   67, null, 65, 62,    [70,1], null, 69, 67,   65, null, 62, null,
      [69,1], null, 67, 64,   61, null, 64, 69,    [73,1], null, 69, 64,   [64,1], null, null, null,
    ],
    flute: [
      // Section A: subtle echoing answer in Bar 4
      null, null, null, null, null, null, null, null,  null, null, null, null, null, null, null, null,
      null, null, null, null, null, null, null, null,  76, null, null, 74,     72, null, null, null,
      // Section A': brief crest over Bb -> A7
      null, null, null, null, 74, null, 77, null,      74, null, null, null,   null, null, null, null,
      null, null, null, null, 76, null, 73, null,      69, null, null, null,   null, null, null, null,
      // Section B (Steps 64-95): Soaring expressive Shakuhachi lead!
      74, null, null, 72,     74, null, 77, null,      76, null, null, 74,     72, null, null, null,
      76, null, null, 77,     81, null, 79, null,      76, null, null, 72,     76, null, null, null,
      // Section C (Steps 96-127): Climax & tender cadence
      79, null, 77, 74,       70, null, 74, null,      77, null, 74, 70,       67, null, null, null,
      76, null, null, 74,     73, null, 76, null,      73, null, null, null,   null, null, null, null,
    ],
    bells: [0, 32, 64, 96, 112],
    taikoSteps: [0, 16, 32, 48, 64, 72, 80, 96, 104, 112, 120],
  },

  moss: {
    bpm: 86,
    bellTimbre: 'temple',
    baseIntensity: 0.50,
    voicing: { stringCutoff: 1280, kotoSweepHi: 5500, kotoSweepLo: 1020, fluteAir: 0.25, percWet: 0.30 },
    chords: [
      [50, 53, 57, 62], // Dm
      [55, 59, 62, 67], // G (bright Dorian IV!)
      [53, 57, 60, 69], // Fmaj
      [48, 52, 55, 62], // Cadd9
      [50, 53, 57, 65], // Dm7
      [55, 59, 62, 67], // G6
      [52, 55, 59, 64], // Em
      [45, 52, 57, 62], // Asus4
    ],
    koto: [
      // Section A (0-31): Courtyard stone-stream ostinato
      [62,1], 69, 64, 65,   69, null, 64, 62,    [62,1], null, 69, 74,   72, null, 69, null,
      [67,1], 62, 67, 69,   71, null, 69, 67,    [71,1], null, 74, 71,   67, null, 62, null,
      // Section A' (32-63): Fmaj -> Cadd9
      [65,1], 60, 64, 69,   72, null, 69, 64,    [69,1], null, 72, 76,   72, null, 69, null,
      [64,1], 62, 60, 55,   62, null, 64, 67,    [64,1], null, 62, 60,   55, null, null, null,
      // Section B (64-95): Rolling Dorian arpeggio bed under bamboo flute
      50, 57, 62, 65,   69, 65, 62, 57,    50, 62, 65, 69,   74, 69, 65, 62,
      55, 62, 67, 71,   74, 71, 67, 62,    55, 62, 67, 71,   74, 71, 67, 62,
      // Section C (96-127): Consonant Em7 (E-G-B-D) -> Asus4 (A-D-E) Dorian cadence
      [76,1], 74, 71, 67,   71, null, 74, 76,    [71,1], 67, 64, 62,   64, null, 67, 71,
      [69,1], 67, 64, 62,   64, null, 67, 69,    [62,1], null, 57, null, 62, null, null, null,
    ],
    flute: [
      null, null, null, null, null, null, null, null,  74, null, 76, null,   74, null, 71, null,
      null, null, null, null, 74, null, 71, null,      67, null, null, null, null, null, null, null,
      null, null, null, null, null, null, null, null,  72, null, 74, 76,     79, null, null, null,
      76, null, 74, 72,       74, null, null, null,    null, null, null, null, null, null, null, null,
      // Section B (64-95): Expressive bamboo flute melody
      74, null, 76, 77,       81, null, 77, 74,        76, null, 74, 72,     69, null, null, null,
      71, null, 74, 76,       79, null, 76, 74,        71, null, 74, null,   71, null, null, null,
      // Section C (96-127)
      76, null, 74, 71,       74, null, 76, null,      79, null, 76, 74,     71, null, null, null,
      74, null, 72, 69,       74, null, 76, null,      74, null, null, null, null, null, null, null,
    ],
    bells: [0, 32, 64, 96],
    taikoSteps: [0, 6, 12, 16, 22, 28, 32, 38, 44, 48, 54, 60, 64, 70, 76, 80, 86, 92, 96, 102, 108, 112, 118, 124],
  },

  crystal: {
    bpm: 94,
    bellTimbre: 'crystal',
    baseIntensity: 0.58,
    voicing: { stringCutoff: 1620, kotoSweepHi: 6800, kotoSweepLo: 1380, fluteAir: 0.28, percWet: 0.36 },
    chords: [
      [54, 57, 61, 66], // F#m
      [50, 54, 57, 62], // Dmaj
      [47, 50, 54, 59], // Bm
      [49, 52, 56, 61], // C#m
      [54, 57, 61, 66], // F#m
      [57, 61, 64, 69], // Amaj
      [50, 54, 57, 64], // Dadd9
      [49, 52, 56, 61], // C#m
    ],
    koto: [
      // Section A (0-31): Shimmering F#m -> Dmaj crystal cascades
      [66,1], 73, 69, 76,   73, null, 69, 61,    [78,1], null, 76, 73,   69, null, 66, null,
      [62,1], 69, 66, 73,   78, null, 73, 66,    [74,1], null, 73, 69,   66, null, 62, null,
      // Section A' (32-63): Bm -> C#m
      [59,1], 66, 62, 69,   74, null, 69, 62,    [71,1], null, 74, 73,   69, null, 66, null,
      [61,1], 68, 64, 71,   73, null, 68, 64,    [73,1], null, 71, 68,   64, null, 61, null,
      // Section B (64-95): Ethereal polyrhythmic cavern shimmer (F#m -> Amaj)
      66, 73, 76, 78,   76, 73, 69, 66,    73, 76, 78, 85,   80, 76, 73, 66,
      69, 76, 80, 81,   81, 76, 73, 69,    76, 80, 81, 85,   81, 80, 76, 69,
      // Section C (96-127): Radiant crystal echo (Dadd9 -> C#m)
      [78,1], null, 80, 81,  78, null, 76, 73,   [74,1], null, 76, 78,   74, null, 69, null,
      [73,1], 71, 68, 64,    68, null, 71, 73,   [73,1], null, 68, null, 66, null, null, null,
    ],
    flute: [
      null, null, null, null, 78, null, 76, null,  73, null, null, null, null, null, null, null,
      null, null, null, null, 81, null, 78, 76,    74, null, 73, null,   null, null, null, null,
      null, null, null, null, 74, null, 76, 78,    74, null, 71, null,   null, null, null, null,
      76, null, 73, 71,       68, null, 71, null,  73, null, null, null, null, null, null, null,
      // Section B (64-95)
      78, null, 80, 81,       85, null, 81, 80,    78, null, 76, 73,     76, null, null, null,
      81, null, 80, 76,       81, null, 85, null,  83, null, 81, 80,     76, null, null, null,
      // Section C (96-127)
      78, null, 76, 74,       73, null, 76, null,  78, null, 81, 78,     74, null, null, null,
      76, null, 73, 71,       73, null, 76, null,  73, null, null, null, null, null, null, null,
    ],
    bells: [0, 16, 32, 48, 64, 80, 96, 112],
    taikoSteps: [0, 6, 12, 16, 22, 28, 32, 38, 44, 48, 54, 60, 64, 70, 76, 80, 86, 92, 96, 102, 108, 112, 118, 124],
  },

  obsidian: {
    bpm: 112,
    bellTimbre: 'temple',
    baseIntensity: 0.72,
    voicing: { stringCutoff: 1750, kotoSweepHi: 6400, kotoSweepLo: 1150, fluteAir: 0.24, percWet: 0.38 },
    chords: [
      [40, 44, 47, 56], // E Phrygian Dominant I
      [41, 45, 48, 57], // Fmaj bII (towering boss dread!)
      [43, 47, 50, 59], // G bIII
      [41, 45, 48, 57], // Fmaj -> snaps back to E
      [40, 44, 47, 56], // E
      [45, 48, 52, 57], // Am iv
      [41, 45, 48, 57], // Fmaj
      [40, 44, 47, 56], // E Phrygian resolution
    ],
    koto: [
      // Section A (0-31): Commanding heroic phrases with dramatic breathing rests (NEVER relentless!)
      [64,1], null, null, 65, [68,1], null, 65, 64,  59, null, 64, null,   null, null, null, null,
      [65,1], null, null, 67, [69,1], null, 67, 65,  64, null, 60, null,   null, null, null, null,
      // Section A' (32-63): Escalating battle riff over G -> Fmaj
      [67,1], null, 65, 64,   62, null, 67, 71,      [71,1], null, 67, 62, null, null, 59, null,
      [69,1], null, 67, 65,   64, null, 65, 67,      [69,1], null, 65, 64, 60, null, null, null,
      // Section B (64-95): Menacing low cello/koto battle ostinato under soaring flute duel
      52, null, 52, 53,   56, null, 52, null,    52, null, 53, 56,   59, null, 56, 53,
      57, null, 57, 59,   60, null, 57, null,    57, null, 60, 64,   60, null, 59, 57,
      // Section C (96-127): Twin-Eye Sovereign Final Climax!
      [77,1], null, 72, 72,   [77,1], null, 81, 77,  [76,1], null, 72, 69, null, null, 65, null,
      [76,1], null, 80, 77,   [76,1], null, 71, 68,  [76,1], 80, 83, null, [76,1], null, null, null,
    ],
    flute: [
      null, null, null, null, null, null, null, null,  76, null, 77, 76,     71, null, null, null,
      null, null, null, null, 77, null, 81, null,      77, null, 76, null,   null, null, null, null,
      79, null, null, 77,     74, null, 79, null,      74, null, null, null, null, null, null, null,
      77, null, 76, 72,       77, null, 81, null,      76, null, null, null, null, null, null, null,
      // Section B (64-95): Fierce Phrygian Dominant Shakuhachi duel!
      76, null, 77, 80,       83, null, 80, 77,        76, null, 74, 71,     76, null, null, null,
      81, null, 80, 76,       81, null, 84, null,      81, null, 79, 76,     77, null, null, null,
      // Section C (96-127)
      81, null, 77, 76,       81, null, 84, null,      81, null, 77, 72,     77, null, null, null,
      80, null, 83, null,     88, null, 83, 80,        76, null, null, null, null, null, null, null,
    ],
    bells: [0, 32, 64, 96, 112],
    // Epic cinematic war-drum cadence (BOOM - - ta - BOOM - ka | BOOM - ta - BOOM - -)
    taikoSteps: [
      0, 3, 6, 8, 12, 14,   16, 19, 22, 24, 28, 30,
      32, 35, 38, 40, 44, 46, 48, 51, 54, 56, 60, 62,
      64, 67, 70, 72, 76, 78, 80, 83, 86, 88, 92, 94,
      96, 99, 102, 104, 108, 110, 112, 115, 118, 120, 124, 126,
    ],
  },

  shrine: {
    bpm: 72,
    bellTimbre: 'temple',
    baseIntensity: 0.44,
    voicing: { stringCutoff: 1120, kotoSweepHi: 4800, kotoSweepLo: 940, fluteAir: 0.24, percWet: 0.24 },
    chords: [
      [45, 52, 57, 60], // Am9
      [53, 60, 64, 69], // Fmaj7
      [48, 55, 60, 64], // Cmaj7
      [55, 59, 62, 64], // G6
      [45, 48, 52, 59], // Amadd9
      [50, 57, 62, 65], // Dm7
      [53, 60, 64, 69], // Fmaj7
      [52, 59, 64, 67], // Em7
    ],
    koto: [
      // Section A (0-31): Warm intimate sanctuary ballad
      [64,1], null, 67, null,  69, null, 67, 64,    [60,1], null, 64, null,  67, null, null, null,
      [69,1], null, 72, null,  76, null, 72, 69,    [64,1], null, 69, null,  64, null, null, null,
      // Section A' (32-63)
      [72,1], null, 71, 69,    67, null, 64, null,  [60,1], null, 64, 67,    64, null, null, null,
      [67,1], null, 69, 71,    74, null, 71, 67,    [64,1], null, 62, null,  59, null, null, null,
      // Section B (64-95): Tender harp-like koto arpeggios
      57, 64, 67, 71,   76, 69, 67, 64,    57, 64, 69, 72,   76, 72, 69, 64,
      50, 57, 62, 65,   69, 65, 62, 57,    50, 57, 65, 69,   74, 69, 65, 62,
      // Section C (96-127): Peaceful resolution
      [72,1], null, 74, 76,  72, null, 69, null,   [69,1], null, 64, null,  60, null, null, null,
      [67,1], null, 64, 62,  59, null, 64, null,   [64,1], null, 57, null,  null, null, null, null,
    ],
    flute: [
      null, null, null, null, null, null, null, null,  72, null, 71, null,   69, null, null, null,
      null, null, null, null, 76, null, 72, null,      69, null, null, null, null, null, null, null,
      null, null, null, null, null, null, null, null,  72, null, 74, null,   76, null, null, null,
      74, null, 71, null,     67, null, null, null,    null, null, null, null, null, null, null, null,
      // Section B (64-95)
      76, null, null, 74,     72, null, 69, null,      71, null, null, 69,   67, null, null, null,
      74, null, 72, 69,       65, null, 69, null,      74, null, null, null, null, null, null, null,
      // Section C (96-127)
      76, null, 74, 72,       69, null, 72, null,      76, null, 72, null,   69, null, null, null,
      71, null, 67, null,     64, null, null, null,    null, null, null, null, null, null, null, null,
    ],
    bells: [0, 32, 64, 96],
    taikoSteps: [],
  },

  victory: {
    bpm: 98,
    bellTimbre: 'crystal',
    baseIntensity: 0.65,
    voicing: { stringCutoff: 1680, kotoSweepHi: 6800, kotoSweepLo: 1320, fluteAir: 0.25, percWet: 0.34 },
    chords: [
      [50, 54, 57, 62], // Dmaj
      [49, 52, 57, 61], // A/C#
      [47, 50, 54, 59], // Bm
      [55, 59, 62, 71], // Gmaj
      [50, 54, 57, 64], // Dadd9
      [55, 59, 62, 67], // Gmaj
      [45, 52, 57, 61], // A7
      [50, 54, 57, 62], // Dmaj
    ],
    koto: [
      // Section A (0-31): Radiant ascent
      [62,1], 66, 69, 74,   76, null, 73, 69,    [74,1], null, 78, 81,   78, null, 74, null,
      [73,1], 74, 76, 81,   78, null, 76, 73,    [76,1], null, 81, 76,   73, null, 69, null,
      // Section A' (32-63)
      [71,1], 74, 78, 81,   78, null, 74, 71,    [74,1], null, 78, 74,   71, null, 66, null,
      [67,1], 71, 74, 78,   79, null, 74, 74,    [76,1], null, 74, 71,   67, null, null, null,
      // Section B (64-95): Shimmering triumph arpeggios
      62, 69, 74, 78,   81, 78, 74, 69,    62, 66, 69, 76,   81, 76, 74, 69,
      67, 71, 74, 79,   83, 78, 74, 71,    67, 71, 74, 79,   83, 74, 74, 71,
      // Section C (96-127): Grand cadence
      [81,1], null, 79, 76,  73, null, 76, 81,   [85,1], null, 81, 76,   73, null, 69, null,
      [74,1], 78, 81, 86,    86, null, 81, 78,   [86,1], null, 81, null, [74,1], null, null, null,
    ],
    flute: [
      74, null, 76, 78,  81, null, 78, null,   74, null, 78, 81,  86, null, null, null,
      85, null, 81, 76,  81, null, 85, null,   81, null, null, null, null, null, null, null,
      83, null, 81, 78,  74, null, 78, null,   83, null, 81, 78,  74, null, null, null,
      79, null, 78, 74,  76, null, 79, null,   78, null, null, null, null, null, null, null,
      // Section B (64-95)
      86, null, 85, 81,  78, null, 81, null,   86, null, 81, 78,  76, null, null, null,
      83, null, 81, 79,  78, null, 83, null,   86, null, 83, 79,  78, null, null, null,
      // Section C (96-127)
      85, null, 81, 76,  81, null, 85, null,   88, null, 85, 81,  76, null, null, null,
      86, null, 81, 78,  86, null, null, null, null, null, null, null, null, null, null, null,
    ],
    bells: [0, 32, 64, 96, 112],
    taikoSteps: [0, 8, 16, 24, 32, 40, 48, 56, 64, 72, 80, 88, 96, 104, 112, 120],
  },
};

/**
 * Shared luminous 1.25s stereo temple-hall impulse response (band-limited, airy highs, zero sub-mud or spikes).
 */
export function buildCavernImpulseBuffer(ctx, durationSec = 1.25) {
  const sr = ctx.sampleRate || 44100;
  const len = Math.floor(sr * durationSec);
  const ir = ctx.createBuffer(2, len, sr);
  let seed = 0x51a7e91;
  const nextRand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return (seed / 0xffffffff) * 2 - 1;
  };
  for (let ch = 0; ch < 2; ch++) {
    const data = ir.getChannelData(ch);
    let lp = 0;
    let hp = 0;
    let prev = 0;
    for (let i = 0; i < len; i++) {
      const u = i / len;
      const env = Math.pow(1 - u, 2.45);
      const er1 = Math.exp(-Math.pow((i - sr * (0.019 + ch * 0.005)) / 7.0, 2)) * 0.14;
      const er2 = Math.exp(-Math.pow((i - sr * (0.041 + ch * 0.007)) / 9.0, 2)) * 0.10;
      const raw = nextRand() * env * 0.36 + er1 + er2;
      // Gentle high-frequency sparkle preserved (lp coeff 0.38) + DC/sub-bass cleared in IR
      lp = lp * 0.38 + raw * 0.62;
      hp = 0.985 * (hp + lp - prev);
      prev = lp;
      data[i] = hp;
    }
  }
  return ir;
}

/**
 * Shared 1.0s band-limited warm pink-noise AudioBuffer (Paul Kellet filter, zero harsh single-sample clicks).
 */
export function buildSharedNoiseBuffer(ctx, durationSec = 1.0) {
  const sr = ctx.sampleRate || 44100;
  const len = Math.floor(sr * durationSec);
  const buf = ctx.createBuffer(1, len, sr);
  const data = buf.getChannelData(0);
  let seed = 0x9e3779b9;
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < len; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const white = (seed / 0xffffffff) * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.96900 * b2 + white * 0.1538520;
    b3 = 0.86650 * b3 + white * 0.3104856;
    b4 = 0.55000 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.0168980;
    const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.15;
    b6 = white * 0.115926;
    data[i] = Math.max(-0.92, Math.min(0.92, pink));
  }
  return buf;
}

/**
 * Shared audio graph factory connecting dual-gated { musicDryGain, musicWetGain } with
 * studio spectral hygiene (42 Hz dry HPF + 175 Hz reverb-send HPF preventing muddy low-end wash!).
 * Used identically by live SoundEngine AND OfflineAudioContext WAV audits.
 */
export function createMusicAudioGraph(ctx, destNode, reverbNode, opts = {}) {
  const dryLevel = opts.dryGain ?? LIVE_MUSIC_DRY;
  const wetLevel = opts.wetGain ?? LIVE_MUSIC_WET;

  const dryHpf = ctx.createBiquadFilter();
  dryHpf.type = 'highpass';
  dryHpf.frequency.value = 42;
  dryHpf.Q.value = 0.707;

  const musicDryGain = ctx.createGain();
  musicDryGain.gain.value = dryLevel;
  musicDryGain.connect(dryHpf);
  dryHpf.connect(destNode);

  const wetHpf = ctx.createBiquadFilter();
  wetHpf.type = 'highpass';
  wetHpf.frequency.value = 175;
  wetHpf.Q.value = 0.707;

  const musicWetGain = ctx.createGain();
  musicWetGain.gain.value = wetLevel;
  musicWetGain.connect(wetHpf);
  if (reverbNode) {
    wetHpf.connect(reverbNode);
  } else {
    wetHpf.connect(destNode);
  }

  return { musicDryGain, musicWetGain, dryHpf, wetHpf };
}

export class MusicComposer {
  constructor(ctx, musicDryGain, musicWetGain, noiseBuffer) {
    this.ctx = ctx;
    this.musicDryGain = musicDryGain;
    this.musicWetGain = musicWetGain;
    this.noiseBuffer = noiseBuffer;

    this.currentScene = 'title';
    this.intensity = 0.45;
    this._timer = null;
    this._nextStepTime = 0;
    this._stepIdx = 0;
    this._disposed = false;
    this._liveEnvs = new Set();

    this._buildLayerBuses();
    this._applySceneVoicing('title', 0);
  }

  _initEnvGain(t0, stopT = null) {
    const g = this.ctx.createGain();
    // Critical click-free init: never leave default 1.0 before t0!
    g.gain.value = 0.0001;
    g.gain.setValueAtTime(0.0001, 0);
    g.gain.setValueAtTime(0.0001, t0);
    if (stopT !== null) {
      const now = this.ctx.currentTime;
      if (this._liveEnvs.size > 48) {
        for (const item of this._liveEnvs) {
          if (item.stopT < now) this._liveEnvs.delete(item);
        }
      }
      this._liveEnvs.add({ g, stopT });
    }
    return g;
  }

  _makePan(panValue) {
    if (typeof this.ctx.createStereoPanner === 'function') {
      const p = this.ctx.createStereoPanner();
      p.pan.value = panValue;
      return p;
    }
    const g = this.ctx.createGain();
    g.gain.value = 1.0;
    return g;
  }

  _routeLayer(node, dryAmt, wetAmt, panValue = 0) {
    const panner = this._makePan(panValue);
    node.connect(panner);

    const d = this.ctx.createGain();
    d.gain.value = dryAmt;
    panner.connect(d);
    d.connect(this.sessionDryOut);

    const w = this.ctx.createGain();
    w.gain.value = wetAmt;
    panner.connect(w);
    w.connect(this.sessionWetOut);
    return { dry: d, wet: w };
  }

  _buildLayerBuses() {
    const ctx = this.ctx;
    this.sessionDryOut = ctx.createGain();
    this.sessionDryOut.gain.value = 1.0;
    this.sessionDryOut.connect(this.musicDryGain);

    this.sessionWetOut = ctx.createGain();
    this.sessionWetOut.gain.value = 1.0;
    this.sessionWetOut.connect(this.musicWetGain);

    // 1. Stereo Bowed Cello & Erhu String Choir with warm wooden body formant & presence clarity
    this.stringBusL = ctx.createGain();
    this.stringBusR = ctx.createGain();
    this.stringLpfL = ctx.createBiquadFilter();
    this.stringLpfR = ctx.createBiquadFilter();
    this.stringBodyL = ctx.createBiquadFilter();
    this.stringBodyR = ctx.createBiquadFilter();
    for (const [bus, body, lpf, pan] of [
      [this.stringBusL, this.stringBodyL, this.stringLpfL, -0.36],
      [this.stringBusR, this.stringBodyR, this.stringLpfR,  0.36],
    ]) {
      body.type = 'peaking';
      body.frequency.value = 1280;
      body.Q.value = 1.1;
      body.gain.value = 2.8;
      lpf.type = 'lowpass';
      lpf.frequency.value = 1350;
      lpf.Q.value = 0.8;
      bus.connect(body);
      body.connect(lpf);
      this._routeLayer(lpf, 0.44, 0.56, pan);
    }

    // Slow organic bow-swell LFO breathing across string filters
    this._lfo = ctx.createOscillator();
    this._lfo.type = 'sine';
    this._lfo.frequency.value = 0.14;
    this._lfoGain = ctx.createGain();
    this._lfoGain.gain.value = 260;
    this._lfo.connect(this._lfoGain);
    this._lfoGain.connect(this.stringLpfL.frequency);
    this._lfoGain.connect(this.stringLpfR.frequency);
    this._lfo.start();

    // 2. Plucked Koto / Guzheng stereo paulownia wood-body channels (warm bridge resonance + airy silk shimmer!)
    this.kotoBusL = ctx.createGain();
    this.kotoBusR = ctx.createGain();
    for (const [bus, freq, pan] of [[this.kotoBusL, 740, -0.22], [this.kotoBusR, 1380, 0.24]]) {
      const body = ctx.createBiquadFilter();
      body.type = 'peaking';
      body.frequency.value = freq;
      body.Q.value = 1.05;
      body.gain.value = 3.0;
      const air = ctx.createBiquadFilter();
      air.type = 'highshelf';
      air.frequency.value = 3400;
      air.gain.value = 2.6;
      bus.connect(body);
      body.connect(air);
      this._routeLayer(air, 0.64, 0.36, pan);
    }

    // 3. Breathy Shakuhachi Bamboo Flute (present airy brilliance!)
    this.fluteBus = ctx.createGain();
    this.flutePresence = ctx.createBiquadFilter();
    this.flutePresence.type = 'peaking';
    this.flutePresence.frequency.value = 2400;
    this.flutePresence.Q.value = 1.0;
    this.flutePresence.gain.value = 3.5;
    this.fluteBus.connect(this.flutePresence);
    this._routeLayer(this.flutePresence, 0.42, 0.58, 0.22);

    // 4. Shimmering Temple Bell / Crystal Celesta (wide hall shimmer + high sparkle!)
    this.bellBus = ctx.createGain();
    this.bellAir = ctx.createBiquadFilter();
    this.bellAir.type = 'highshelf';
    this.bellAir.frequency.value = 2800;
    this.bellAir.gain.value = 4.0;
    this.bellBus.connect(this.bellAir);
    this._routeLayer(this.bellAir, 0.26, 0.74, -0.34);

    // 5. Cinema O-Daiko & Hyoshigi Percussion (punchy chest + crisp bachi crack + cavern reverb!)
    this.percBus = ctx.createGain();
    this.percCrack = ctx.createBiquadFilter();
    this.percCrack.type = 'peaking';
    this.percCrack.frequency.value = 2200;
    this.percCrack.Q.value = 1.1;
    this.percCrack.gain.value = 4.5;
    this.percBus.connect(this.percCrack);
    this.percSends = this._routeLayer(this.percCrack, 0.72, 0.32, 0.0);
  }

  _applySceneVoicing(sceneKey, atTime = this.ctx.currentTime) {
    const theme = THEMES[sceneKey] || THEMES.title;
    const v = theme.voicing;
    if (!v || !this.stringLpfL) return;
    const t = Math.max(0, atTime);
    if (t === 0) {
      this.stringLpfL.frequency.value = v.stringCutoff;
      this.stringLpfR.frequency.value = v.stringCutoff;
      if (this.percSends) this.percSends.wet.gain.value = v.percWet;
    } else {
      this.stringLpfL.frequency.setTargetAtTime(v.stringCutoff, t, 0.15);
      this.stringLpfR.frequency.setTargetAtTime(v.stringCutoff, t, 0.15);
      if (this.percSends) this.percSends.wet.gain.setTargetAtTime(v.percWet, t, 0.15);
    }
  }

  _smoothFade(param, target, now, dur, linear = false) {
    if (typeof param.cancelAndHoldAtTime === 'function') {
      param.cancelAndHoldAtTime(now);
    } else {
      const cur = Math.max(0.0001, param.value);
      param.cancelScheduledValues(now);
      param.setValueAtTime(cur, now);
    }
    if (linear) {
      param.linearRampToValueAtTime(target, now + dur);
    } else {
      param.exponentialRampToValueAtTime(Math.max(0.0001, target), now + dur);
    }
  }

  /**
   * Safari/WebKit-safe smooth voice fade-out (never calls .stop() twice on any AudioScheduledSourceNode!).
   * Uses cancelAndHoldAtTime (with pre-cancel value anchor fallback) to eliminate mid-ramp step clicks!
   * When muteSession=true (used by stop()), also mutes sessionDryOut/sessionWetOut until next start().
   */
  fadeAndResetSession(muteSession = false) {
    if (!this.ctx || !this.sessionDryOut) return;
    const now = this.ctx.currentTime;
    for (const item of this._liveEnvs) {
      if (item.stopT >= now) {
        try {
          this._smoothFade(item.g.gain, 0.0001, now, 0.065, false);
        } catch {}
      }
    }
    this._liveEnvs.clear();
    if (muteSession) {
      for (const g of [this.sessionDryOut, this.sessionWetOut]) {
        try {
          this._smoothFade(g.gain, 0.0001, now, 0.075, false);
        } catch {}
      }
    }
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    this.stop();
    try { this._lfo.stop(); } catch {}
    for (const n of [this._lfo, this._lfoGain, this.sessionDryOut, this.sessionWetOut]) {
      try { n.disconnect(); } catch {}
    }
  }

  setScene(scene) {
    const key = THEMES[scene] ? scene : 'title';
    if (this.currentScene === key) return;
    this.currentScene = key;
    this._stepIdx = 0;
    this.fadeAndResetSession(false);
    this._applySceneVoicing(key, this.ctx ? this.ctx.currentTime : 0);
    if (this.ctx) {
      // Prior voices fade within 65ms; schedule Step 0 immediately at +85ms (guaranteed future t0!)
      this._nextStepTime = this.ctx.currentTime + 0.085;
      if (this._timer) this._tick();
    }
  }

  setIntensity(val) {
    this.intensity = Math.max(0, Math.min(1, Number(val) || 0));
  }

  _tick() {
    if (!this.ctx || this.ctx.state !== 'running' || this._disposed) return;
    const now = this.ctx.currentTime;
    // Never schedule any voice with t0 <= now (eliminates past-t0 clipped attacks & step clicks!)
    if (this._nextStepTime < now + 0.015) {
      this._nextStepTime = now + 0.025;
    }
    const theme = THEMES[this.currentScene] || THEMES.title;
    const stepDur = 60 / theme.bpm / 2;
    const lookahead = now + 0.30;
    while (this._nextStepTime < lookahead) {
      this._scheduleStep(this.currentScene, this._stepIdx, this._nextStepTime, this.intensity);
      this._nextStepTime += stepDur;
      this._stepIdx = (this._stepIdx + 1) % 128;
    }
  }

  start() {
    if (this._timer || this._disposed) return;
    const nowStart = this.ctx.currentTime;
    for (const g of [this.sessionDryOut, this.sessionWetOut]) {
      try {
        this._smoothFade(g.gain, 1.0, nowStart, 0.06, true);
      } catch {}
    }
    this._nextStepTime = Math.max(this._nextStepTime, nowStart + 0.06);
    this._tick();
    this._timer = setInterval(() => this._tick(), 140);
  }

  stop() {
    if (this._timer) {
      clearInterval(this._timer);
      this._timer = null;
    }
    // Snap to start of current 2-bar chord phrase & clear stale stinger tail timestamp!
    this._stepIdx = this._stepIdx & ~15;
    this._nextStepTime = 0;
    this.fadeAndResetSession(true);
  }

  /**
   * Synchronous deterministic scheduling for OfflineAudioContext WAV audits.
   * Uses the exact same 128-step _scheduleStep() engine & per-scene voicing as live playback.
   */
  scheduleOfflineRange(scene, startSec, endSec, intensity = null) {
    const key = THEMES[scene] ? scene : 'title';
    const theme = THEMES[key];
    this._applySceneVoicing(key, 0);
    const stepDur = 60 / theme.bpm / 2;
    const effIntensity = intensity === null ? theme.baseIntensity : Math.max(0, Math.min(1, intensity));
    let t = startSec;
    let step = 0;
    let scheduledSteps = 0;
    while (t < endSec - 0.05) {
      this._scheduleStep(key, step, t, effIntensity);
      t += stepDur;
      step = (step + 1) % 128;
      scheduledSteps++;
    }
    return { scene: key, bpm: theme.bpm, scheduledSteps, durationSec: endSec - startSec };
  }

  /**
   * Key-locked harmonic musical stingers that advance _nextStepTime so they never collide with Step 0!
   */
  playStinger(type, t0 = this.ctx.currentTime + 0.03) {
    const theme = THEMES[this.currentScene] || THEMES.title;
    if (type === 'victory') {
      this.fadeAndResetSession(false);
      this._stepIdx = 0;
      const startAt = Math.max(t0, this.ctx.currentTime + 0.075);
      const notes = [62, 66, 69, 74, 78, 81];
      notes.forEach((n, idx) => {
        this._playKotoNote(m2f(n), startAt + idx * 0.085, 1.5, 0.38, idx === notes.length - 1, idx % 2 === 0, theme.voicing);
      });
      this._playBellNote(m2f(74), startAt + 0.42, 2.5, 0.28, 'crystal');
      this._nextStepTime = Math.max(this._nextStepTime, startAt + 1.15);
    } else if (type === 'boss_intro') {
      // Fade any active map/combat chords cleanly over 65ms so the boss intro never clashes polychordally!
      this.fadeAndResetSession(false);
      this._stepIdx = 0;
      const startAt = Math.max(t0, this.ctx.currentTime + 0.075);
      // Key-locked to active Act's tonic chord (works harmonically in Act 1 Moss, Act 2 Crystal & Act 3 Obsidian!)
      const rootChord = theme.chords[0];
      const bassRoot = rootChord[0] - 12;
      this._playTaiko(startAt, 0.62, 0.84);
      this._playTaiko(startAt + 0.28, 0.68, 0.76);
      this._playBellNote(m2f(rootChord[0] + 12), startAt + 0.04, 2.4, 0.30, theme.bellTimbre);
      this._playStringChord([bassRoot, ...rootChord].map(m2f), startAt + 0.08, 2.4, 0.38);
      this._nextStepTime = Math.max(this._nextStepTime, startAt + 1.35);
    }
  }

  _scheduleStep(sceneKey, stepIdx, t0, intensity) {
    const theme = THEMES[sceneKey] || THEMES.title;
    const stepDur = 60 / theme.bpm / 2;
    const step = stepIdx % 128;
    const v = theme.voicing;

    // 1. Overlapping Stereo Bowed Cello & Erhu String Choir (1 chord every 2 bars = 16 steps, smooth crossfade!)
    if (step % 16 === 0) {
      const chordIdx = (step >> 4) % theme.chords.length;
      const chordMidis = theme.chords[chordIdx];
      // Add warm cello bass an octave below root (trimmed below 80 Hz via harmonic balance)
      const chordFreqs = [m2f(chordMidis[0] - 12), ...chordMidis.map(m2f)];
      const chordDur = stepDur * 17.2; // Overlapping smooth release (zero 2-bar volume pumping!)
      const padVel = 0.32 + 0.12 * intensity;
      this._playStringChord(chordFreqs, t0, chordDur, padVel);
    }

    // 2. Authentic Plucked Koto / Guzheng (per-voice dynamic lowpass pluck sweep!)
    const kEntry = theme.koto[step];
    if (kEntry !== null && kEntry !== undefined) {
      const midi = Array.isArray(kEntry) ? kEntry[0] : kEntry;
      const accent = Array.isArray(kEntry) && Boolean(kEntry[1]);
      const beatAccent = (step % 8 === 0) ? 1.12 : ((step % 4 === 0) ? 1.0 : ((step % 2 === 0) ? 0.90 : 0.80));
      const vel = (accent ? 0.56 : 0.42) * beatAccent * (0.88 + 0.22 * intensity);
      const dur = stepDur * (accent ? 4.2 : 2.8);
      this._playKotoNote(m2f(midi), t0, dur, vel, accent, midi < 69, v);
    }

    // 3. Expressive Breathy Shakuhachi Bamboo Flute (capped at 2-bar chord boundary -> zero cross-chord bleed!)
    const fMidi = theme.flute[step];
    if (fMidi !== null && fMidi !== undefined) {
      let span = 1;
      const maxSpan = Math.min(6, 16 - (step % 16));
      while (span < maxSpan && theme.flute[(step + span) % 128] === null) span++;
      const fDur = stepDur * (span * 0.94);
      const fVel = 0.36 + 0.10 * intensity;
      this._playFluteNote(m2f(fMidi), t0, fDur, fVel, v.fluteAir);
    }

    // 4. Shimmering Temple Bell / Crystal Celesta on structural bar downbeats
    if (theme.bells.includes(step)) {
      const chordIdx = (step >> 4) % theme.chords.length;
      const rootMidi = theme.chords[chordIdx][0] + 12;
      const bVel = theme.bellTimbre === 'crystal' ? 0.30 : 0.32;
      this._playBellNote(m2f(rootMidi), t0, 2.7, bVel, theme.bellTimbre);
    }

    // 5. Cinema O-Daiko & Hyoshigi Percussion (strictly honors intensity on ALL scenes including obsidian!)
    if (theme.taikoSteps.includes(step)) {
      const isBarDownbeat = (step % 16 === 0);
      const isStrong = (step % 8 === 0);
      const isOffBeat = (step % 4 === 2);
      if (intensity >= 0.46 || (isStrong && intensity >= 0.30)) {
        // Brooding pulse on low-intensity Act 3 Map/Draft; thunderous war drums on Boss (intensity >= 0.85)!
        const velScale = Math.min(1.15, Math.max(0.32, (intensity - 0.12) * 1.22));
        const vel = (isBarDownbeat ? 0.66 : (isStrong ? 0.52 : 0.34)) * velScale;
        const pitchMul = isBarDownbeat ? 0.86 : (isStrong ? 1.0 : 1.18);
        this._playTaiko(t0, vel, pitchMul);
      }
      if (isOffBeat && intensity >= 0.64) {
        this._playWoodblock(t0, 0.22 * intensity);
      }
    }
  }

  // --- Instrument 1: Overlapping Stereo Bowed Cello & Erhu Choir (Warm 2nd-Harmonic Bass, No Sub-Mud!) ---
  _playStringChord(freqs, t0, dur, vel) {
    const ctx = this.ctx;
    const atk = Math.min(0.68, dur * 0.22);
    const rel = Math.min(1.10, dur * 0.28);
    const stopT = t0 + dur + 0.06;

    // freqs[0] = Cello bass (gentle sub fundamental + warm 2nd harmonic audible on iPad speakers!)
    const bassF = freqs[0];
    for (const [mult, type, weight] of [[1.0, 'triangle', 0.18], [2.0, 'sawtooth', 0.16]]) {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(bassF * mult, t0);
      const g = this._initEnvGain(t0, stopT);
      const pk = vel * weight;
      g.gain.linearRampToValueAtTime(pk, t0 + atk);
      g.gain.linearRampToValueAtTime(pk * 0.88, Math.max(t0 + atk + 0.02, t0 + dur - rel));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g);
      g.connect(this.stringBusL);
      g.connect(this.stringBusR);
      osc.start(t0);
      osc.stop(stopT);
    }

    // Full 4-voice chord tones (2 detuned stereo voices each; preserves chord-defining 3rd & 7th!)
    const upper = freqs.slice(1);
    const perUpper = (vel * 0.66) / Math.max(1, upper.length * 2);
    for (let i = 0; i < upper.length; i++) {
      const f = upper[i];
      for (const [detune, bus] of [[-5.5, this.stringBusL], [5.5, this.stringBusR]]) {
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f, t0);
        osc.detune.setValueAtTime(detune, t0);

        const g = this._initEnvGain(t0, stopT);
        const pk = i === upper.length - 1 ? perUpper * 1.15 : perUpper * 0.90;
        g.gain.linearRampToValueAtTime(pk, t0 + atk);
        g.gain.linearRampToValueAtTime(pk * 0.88, Math.max(t0 + atk + 0.02, t0 + dur - rel));
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

        osc.connect(g);
        g.connect(bus);
        osc.start(t0);
        osc.stop(stopT);
      }
    }
  }

  // --- Instrument 2: Authentic Silk-String Plucked Koto / Guzheng (Warm Paulownia Body + Crisp Ivory Pluck!) ---
  _playKotoNote(freq, t0, dur, vel, accent = false, panLeft = true, voicing = null) {
    const ctx = this.ctx;
    const stopT = t0 + dur + 0.05;
    const targetBus = panLeft ? this.kotoBusL : this.kotoBusR;
    const hiHz = voicing?.kotoSweepHi ?? 5200;
    const loHz = Math.max(freq * 1.35, voicing?.kotoSweepLo ?? 920);

    // Per-voice dynamic lowpass filter: crisp ivory-tsume attack decaying swiftly into warm hollow silk sustain!
    const filt = ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.Q.value = accent ? 1.55 : 1.15;
    filt.frequency.setValueAtTime(Math.min(8200, Math.max(freq * 4.2, hiHz)), t0);
    filt.frequency.exponentialRampToValueAtTime(loHz, t0 + (accent ? 0.18 : 0.13));

    const env = this._initEnvGain(t0, stopT);
    env.gain.linearRampToValueAtTime(vel, t0 + 0.0028); // Crisp 2.8ms ivory-tsume pluck attack!
    env.gain.exponentialRampToValueAtTime(vel * 0.26, t0 + Math.min(0.24, dur * 0.34));
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    filt.connect(env);
    env.connect(targetBus);

    // Balanced silk-string pair: warm hollow triangle fundamental (0.82) + subtle bright sawtooth overtones (0.38)
    for (const [type, detune, mix] of [['triangle', 2.5, 0.82], ['sawtooth', -2.5, 0.38]]) {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.detune.setValueAtTime(detune, t0);
      if (accent) {
        // Authentic Japanese koto oshide micro pitch-bend settling into true pitch
        osc.frequency.setValueAtTime(freq * 1.015, t0);
        osc.frequency.exponentialRampToValueAtTime(freq, t0 + 0.13);
      } else {
        osc.frequency.setValueAtTime(freq * 1.003, t0);
        osc.frequency.exponentialRampToValueAtTime(freq, t0 + 0.045);
      }
      const oscG = ctx.createGain();
      oscG.gain.value = mix;
      osc.connect(oscG);
      oscG.connect(filt);
      osc.start(t0);
      osc.stop(stopT);
    }

    // Crisp woody ivory-plectrum transient click (filtered pink noise, clamped offset, click-free init)
    if (this.noiseBuffer) {
      const sliceDur = 0.024;
      const maxOff = Math.max(0, this.noiseBuffer.duration - sliceDur - 0.02);
      const off = maxOff > 0 ? ((t0 * 1.37) % maxOff) : 0;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const g = this._initEnvGain(t0, t0 + sliceDur);
      g.gain.linearRampToValueAtTime(vel * 0.28, t0 + 0.0025);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.018);
      src.connect(g);
      g.connect(filt);
      src.start(t0, off, sliceDur);
    }
  }

  // --- Instrument 3: Expressive Breathy Shakuhachi Bamboo Flute (Synced Glide+Vibrato + Pitch-Tracked Air Jet!) ---
  _playFluteNote(freq, t0, dur, vel, airAmt = 0.24) {
    const ctx = this.ctx;
    const stopT = t0 + dur + 0.06;
    const atk = Math.min(0.19, dur * 0.30);
    const rel = Math.min(0.34, dur * 0.35);

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * 0.985, t0);
    osc.frequency.exponentialRampToValueAtTime(freq, t0 + 0.10);

    // 2nd harmonic receives IDENTICAL meri glide & 2x vibrato depth (zero detached beating!)
    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 2 * 0.985, t0);
    osc2.frequency.exponentialRampToValueAtTime(freq * 2, t0 + 0.10);

    const vib = ctx.createOscillator();
    vib.type = 'sine';
    vib.frequency.setValueAtTime(5.2, t0);

    const vibG1 = this._initEnvGain(t0);
    vibG1.gain.linearRampToValueAtTime(freq * 0.0085, t0 + Math.min(0.32, dur * 0.55));
    const vibG2 = this._initEnvGain(t0);
    vibG2.gain.linearRampToValueAtTime(freq * 2 * 0.0085, t0 + Math.min(0.32, dur * 0.55));
    vib.connect(vibG1);
    vib.connect(vibG2);
    vibG1.connect(osc.frequency);
    vibG2.connect(osc2.frequency);

    const g = this._initEnvGain(t0, stopT);
    g.gain.linearRampToValueAtTime(vel, t0 + atk);
    g.gain.linearRampToValueAtTime(vel * 0.85, Math.max(t0 + atk + 0.02, t0 + dur - rel));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    const g2 = ctx.createGain();
    g2.gain.value = 0.18;

    osc.connect(g);
    osc2.connect(g2);
    g2.connect(g);
    g.connect(this.fluteBus);

    osc.start(t0);
    osc2.start(t0);
    vib.start(t0);
    osc.stop(stopT);
    osc2.stop(stopT);
    vib.stop(stopT);

    // Pitch-tracked bandpass bamboo air-jet sustained softly through the phrase!
    if (this.noiseBuffer) {
      const sliceDur = Math.min(dur, this.noiseBuffer.duration - 0.05);
      const maxOff = Math.max(0, this.noiseBuffer.duration - sliceDur - 0.02);
      const off = maxOff > 0 ? ((t0 * 0.83) % maxOff) : 0;
      const bSrc = ctx.createBufferSource();
      bSrc.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = Math.min(4800, Math.max(1400, freq * 2.4));
      bp.Q.value = 2.4;
      const bg = this._initEnvGain(t0, t0 + sliceDur);
      bg.gain.linearRampToValueAtTime(vel * airAmt * 1.4, t0 + Math.min(0.055, atk));
      bg.gain.linearRampToValueAtTime(vel * airAmt * 0.55, Math.max(t0 + 0.08, t0 + sliceDur * 0.65));
      bg.gain.exponentialRampToValueAtTime(0.0001, t0 + sliceDur);
      bSrc.connect(bp);
      bp.connect(bg);
      bg.connect(this.fluteBus);
      bSrc.start(t0, off, sliceDur);
    }
  }

  // --- Instrument 4: Luminous Temple Bell / Crystal Celesta ---
  _playBellNote(freq, t0, dur, vel, timbre = 'temple') {
    const ctx = this.ctx;
    const stopT = t0 + dur + 0.05;
    const ratios = timbre === 'crystal' ? [1.0, 2.0, 3.98, 6.02] : [1.0, 2.756, 5.404];
    const amps   = timbre === 'crystal' ? [0.85, 0.36, 0.18, 0.08] : [0.90, 0.38, 0.16];

    for (let i = 0; i < ratios.length; i++) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq * ratios[i], t0);
      const g = this._initEnvGain(t0, stopT);
      g.gain.linearRampToValueAtTime(vel * amps[i], t0 + 0.0045);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur / (1 + i * 0.58));
      osc.connect(g);
      g.connect(this.bellBus);
      osc.start(t0);
      osc.stop(stopT);
    }
  }

  // --- Instrument 5a: Epic Cinema O-Daiko War Drum (Punchy Chest + Shell + Crisp Bachi Crack!) ---
  _playTaiko(t0, vel, pitchMul = 1.0) {
    const ctx = this.ctx;
    // Controlled chest thump (65-115 Hz punchy on iPad speakers without sub-50Hz mud!)
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(124 * pitchMul, t0);
    sub.frequency.exponentialRampToValueAtTime(54 * pitchMul, t0 + 0.14);
    const sg = this._initEnvGain(t0, t0 + 0.39);
    sg.gain.linearRampToValueAtTime(vel * 0.72, t0 + 0.005);
    sg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.36);
    sub.connect(sg);
    sg.connect(this.percBus);
    sub.start(t0);
    sub.stop(t0 + 0.39);

    // Resonant wooden drum-shell midrange body (audible authority!)
    const shell = ctx.createOscillator();
    shell.type = 'triangle';
    shell.frequency.setValueAtTime(215 * pitchMul, t0);
    shell.frequency.exponentialRampToValueAtTime(98 * pitchMul, t0 + 0.10);
    const shg = this._initEnvGain(t0, t0 + 0.20);
    shg.gain.linearRampToValueAtTime(vel * 0.42, t0 + 0.004);
    shg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.17);
    shell.connect(shg);
    shg.connect(this.percBus);
    shell.start(t0);
    shell.stop(t0 + 0.20);

    // Crisp bachi-on-leather stick crack (bandpass 1.9 kHz, clamped offset, click-free init!)
    if (this.noiseBuffer) {
      const sliceDur = 0.048;
      const maxOff = Math.max(0, this.noiseBuffer.duration - sliceDur - 0.02);
      const off = maxOff > 0 ? ((t0 * 0.53) % maxOff) : 0;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1850 * pitchMul;
      bp.Q.value = 1.2;
      const ng = this._initEnvGain(t0, t0 + sliceDur);
      ng.gain.linearRampToValueAtTime(vel * 0.65, t0 + 0.003);
      ng.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.042);
      src.connect(bp);
      bp.connect(ng);
      ng.connect(this.percBus);
      src.start(t0, off, sliceDur);
    }
  }

  // --- Instrument 5b: Crisp Hyoshigi Temple Clapper ---
  _playWoodblock(t0, vel) {
    const ctx = this.ctx;
    for (const [hz, a] of [[1820, 1.0], [2780, 0.48]]) {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(hz, t0);
      const g = this._initEnvGain(t0, t0 + 0.055);
      g.gain.linearRampToValueAtTime(vel * a, t0 + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.048);
      osc.connect(g);
      g.connect(this.percBus);
      osc.start(t0);
      osc.stop(t0 + 0.055);
    }
  }
}
