// The written music. Everything is notated in C major / A minor; `key` transposes. Lengths are in eighths.
// The "tiptoe" (do . so do) ends most tunes: it is the ants' signature and returns in jingles.
import { chords, line } from './theory.js';
const S = (ch, mel, o = {}) => ({ ch: chords(ch), mel: mel ? line(mel) : null, ...o });
const TIP = 'c5 . g4 c5 .:4';

const title = {
  key: 5, bpm: 98, swing: .54, form: ['in', 'A', 'A2', 'B', 'A2', 'v', 'B', 'A', 'out'],
  sec: {
    in: S('C | F/C | C | G', null), v: S('Am7 | Dm7 | F | Gsus G', '.:4 e5 . c5 . | .:4 f5 . d5 . | .:4 a5 g5 f5 c5 | d5:3 .:5'), out: S('C | F/C | C | Gsus', '. g4 c5 . .:4 | .:8 | . g4 c5 . e5 . .:2 | .:8'),
    A: S('C | F C | C Am | Dm7 G | C | Am7 | Dm7 G | C Gsus',
      `c5 . g4 c5 e5:3 d5 | c5 d5 a4:2 g4:4 | c5 . g4 c5 e5:3 g5 | f5 e5 c5:2 d5:4 |
       e5 . c5 e5 g5:3 a5 | g5 e5 c5:2 a4:4 | f4 . a4 c5 e5:2 d5:2 | c5:2 a4 c5 d5:2 .:2`),
    A2: S('C | F C | C Am | Dm7 G | C | Am7 | Dm7 G | C',
      `c5 . g4 c5 e5:3 d5 | c5 d5 a4:2 g4:4 | c5 . g4 c5 e5:3 g5 | f5 e5 c5:2 d5:4 |
       e5 . c5 e5 g5:3 a5 | g5 e5 c5:2 a4:4 | f4 . a4 c5 e5:2 d5:2 | ${TIP}`),
    B: S('Am | Em7 | G/B | F | F | C | D9 | Gsus G',
      `a4:2 c5 b4 a4:2 e5:2 | d5:3 c5 b4:4 | g4:2 b4 a4 g4:2 d5:2 | c5:3 b4 a4:4 |
       f4:2 a4 c5 f5:2 e5:2 | e5 d5 c5:2 g4:4 | a4 b4 c5:2 d5:2 e5:2 | d5:6 g4:2`, { soft: 1 }),
  },
  orch: [
    { lead: 'marimba', comp: 'uke', cp: 'chick', bass: 'two', perc: .3 }, { lead: 'kalimba', dbl: 'marimba', comp: 'uke', cp: 'strum', bass: 'two', perc: .7, ctr: 'reed' },
    { lead: 'reed', comp: 'pizz', cp: 'roll', bass: 'two', perc: .4, pad: .6 }, { lead: 'marimba', dbl: 'celesta', comp: 'uke', cp: 'strum', bass: 'skip', perc: .9, ctr: 'reed' }],
};

const spring = {
  key: 2, bpm: 104, swing: .53, form: ['in', 'A', 'A2', 'B', 'r', 'C', 'A2', 'r2', 'B', 'D', 'C', 'r', 'A', 'A2', 'D', 'r2'],
  sec: {
    in: S('C | C | F | G', null), r: S('F | C/E | Dm7 | C', '. .:7 | .:2 g5 e5 .:4 | .:8 | .:4 e5 . g5 .', { rest: 1 }), r2: S('Am7 | F | C | C', '.:8 | .:4 c5 . a4 . | .:8 | .:2 e5 . d5 c5 .:2', { rest: 1 }),
    A: S('C | C | F | C | Dm7 | G | C Am | Dm7 G',
      `e5 g5 . e5 d5 c5:3 | . g4 c5 d5 e5:4 | f5 a5 . f5 e5 c5:3 | . c5 d5 e5 g4:4 |
       a4 c5 . d5 f5:3 e5 | d5 b4 . g4 d5:4 | e5 d5 c5 e5 a4:4 | c5:2 a4:2 b4:2 .:2`),
    A2: S('C | C | F | C | Dm7 | G | C G | C',
      `e5 g5 . e5 d5 c5:3 | . g4 c5 d5 e5:4 | f5 a5 . f5 e5 c5:3 | . c5 d5 e5 g4:4 |
       a4 c5 . d5 f5:3 e5 | d5 b4 . g4 d5:4 | e5 d5 c5 e5 d5 b4 g4 . | ${TIP}`),
    B: S('F | G | Em7 | Am | F | G | C | C',
      `a4:3 b4 c5:2 e5:2 | d5:4 b4:2 g4:2 | g4:3 a4 b4:2 d5:2 | c5:6 .:2 |
       a4:3 b4 c5:2 f5:2 | e5:2 d5:2 b4:2 d5:2 | c5:2 e5:2 g5:4 | g5 e5 d5 c5 .:4`, { soft: 1 }),
    C: S('Am | D7 | G | C | F | Em7 | Dm7 | G',
      `a4 . c5 . e5 d5 c5 a4 | a4 . c5 . d5 c5 a4 f#4 | g4 . b4 . d5 b4 a4 g4 | e5:2 . g4 c5 .:3 |
       f5 . a5 . f5 e5 d5 c5 | e5 . g5 . e5 d5 b4 g4 | f4 a4 c5 d5 f5 e5 d5 c5 | b4:2 d5:2 g4:2 .:2`),
    D: S('F | C/E | Dm7 | C | F | C/E | D7 | Gsus G',    // a slow answer to A, long notes over moving harmony
      `c5:4 a4:2 c5:2 | g4:6 .:2 | f4:2 a4:2 d5:2 c5:2 | e5:4 .:4 | c5:4 a4:2 f5:2 | e5:4 c5:2 g4:2 | f#4:2 a4:2 c5:2 e5:2 | d5:4 b4:2 .:2`, { soft: 1 }),
  },
  orch: [
    { lead: 'marimba', comp: 'uke', cp: 'chick', bass: 'two', perc: .35 }, { lead: 'kalimba', comp: 'pizz', cp: 'roll', bass: 'two', perc: .5, pad: .4 },
    { lead: 'reed', comp: 'uke', cp: 'roll', bass: 'long', perc: .25, pad: .6 }, { lead: 'pizz', dbl: 'kalimba', comp: 'uke', cp: 'strum', bass: 'skip', perc: .7 },
    { lead: 'marimba', dbl: 'reed', comp: 'uke', cp: 'strum', bass: 'two', perc: .8 }],
};

const summer = {
  key: -2, bpm: 92, swing: .57, form: ['in', 'A', 'A2', 'C', 'r', 'B', 'A2', 'r2', 'C', 'D', 'B', 'r', 'A', 'A2', 'C', 'r2'],
  sec: {
    in: S('Cmaj7 | Fmaj7 | Cmaj7 | G7', null), r: S('Fmaj7 | Em7 | Dm7 | Cmaj7', '.:8 | .:3 b4 d5 .:3 | .:8 | .:2 g4 . e5:2 .:2', { rest: 1 }), r2: S('Cmaj7 | Fmaj7 | Am7 | Gsus', '.:8 | .:2 a4 c5 . e5 .:2 | .:8 | .:4 d5:2 .:2', { rest: 1 }),
    A: S('Cmaj7 | Cmaj7 | Fmaj7 | Fmaj7 | Dm7 | G7 | Em7 A7 | Dm7 G7',
      `g4:3 e5:3 d5:2 | c5:2 b4:2 g4:4 | a4:3 f5:3 e5:2 | c5:2 a4:2 c5:4 |
       f5:3 a5 g5:2 f5:2 | e5:2 d5:2 b4:4 | d5:2 b4 g4 c#5:2 e5:2 | f5:2 e5 d5 b4:2 .:2`),
    A2: S('Cmaj7 | Cmaj7 | Fmaj7 | Fmaj7 | Dm7 | G7 | Dm7 G7 | C6',
      `g4:3 e5:3 d5:2 | c5:2 b4:2 g4:4 | a4:3 f5:3 e5:2 | c5:2 a4:2 c5:4 |
       f5:3 a5 g5:2 f5:2 | e5:2 d5:2 b4:4 | f5:2 d5 a4 b4:2 d5:2 | ${TIP}`),
    B: S('Am7 | D9 | Fmaj7 | Em7 | Am7 | D9 | Fmaj7 | Gsus G7',
      `e5:4 c5:2 a4:2 | e5:3 d5 c5:2 a4:2 | a4:2 c5:2 e5:3 f5 | d5:2 b4:2 g4:4 |
       a4 b4 c5:2 e5:2 g5:2 | f#5:3 e5 d5:2 c5:2 | a4:2 c5:2 f5:2 e5:2 | d5:6 .:2`, { soft: 1 }),
    C: S('C | Bb6 | F | C | C | Bb6 | F | C',
      `c5 e5 g5 a5 . g5 e5 . | d5 f5 g5 bb5 . g5 f5 . | c5 f5 a5 . g5 f5 e5 d5 | c5:3 e5 .:4 |
       e5 g5 a5 g5 . e5 c5 . | d5 . bb4 d5 f5:2 d5:2 | c5 a4 c5 d5 f5 e5 d5 c5 | e5:2 . g4 c5 .:3`),
    D: S('Fmaj7 | G6 | Em7 | Am7 | Fmaj7 | Em7 | Dm7 | G7',
      `. a4 c5 e5 .:4 | . g4 b4 d5 .:4 | . e5 d5 b4 g4:4 | c5:4 .:4 | . a4 c5 f5 e5:4 | . g4 b4 e5 d5:4 | . f4 a4 d5 c5:2 a4:2 | b4:3 .:5`),
  },
  orch: [
    { lead: 'marimba', comp: 'uke', cp: 'bossa', bass: 'bossa', perc: .5 }, { lead: 'reed', comp: 'uke', cp: 'roll', bass: 'long', perc: .4, pad: .7 },
    { lead: 'kalimba', dbl: 'marimba', comp: 'uke', cp: 'strum', bass: 'bossa', perc: .9 }, { lead: 'marimba', comp: 'pizz', cp: 'bossa', bass: 'bossa', perc: .6, ctr: 'reed' },
    { lead: 'pizz', comp: 'uke', cp: 'roll', bass: 'two', perc: .4, pad: .4 }],
};

const autumn = {
  key: -5, bpm: 86, swing: .56, minor: 1, form: ['in', 'A', 'B', 'A', 'r', 'C', 'C', 'r2', 'B', 'D', 'A', 'r', 'C', 'B', 'A', 'r2'],
  sec: {
    in: S('Am | F | Am | Em7', null), r: S('Am7 | Fmaj7 | C | Em7', '.:8 | .:2 e5 . c5 .:3 | .:8 | .:4 b4 . g4 .', { rest: 1 }), r2: S('F | G | Am | Am', '.:8 | .:4 d5 . b4 . | .:2 c5:2 a4:2 .:2 | .:8', { rest: 1 }),
    A: S('Am | G | F | Em | Am | Dm | F G | Am',
      `e5:3 d5 c5:2 a4:2 | b4:3 c5 d5:4 | c5:3 b4 a4:2 f4:2 | g4:6 .:2 |
       a4 b4 c5:2 e5:2 a5:2 | f5:3 e5 d5:4 | c5:2 a4:2 b4:2 g4:2 | a4 . e4 a4 .:4`),
    B: S('C | G/B | Am | Em | F | C/E | Dm7 | E7',
      `g4 c5 e5:2 d5 c5:3 | d5:2 b4:2 g4:4 | c5 e5 a5:2 g5 e5:3 | g5:2 e5 d5 b4:4 |
       a4 c5 f5:2 e5 c5:3 | e5:2 c5:2 g4:4 | f4 a4 d5:2 c5:2 a4:2 | b4:4 g#4:2 .:2`, { soft: 1 }),
    C: S('Am | D | Am | G | Am | D | F G | Am',
      `a4 . a4 c5 e5 d5 c5 a4 | d5 . a4 d5 f#5:2 e5 d5 | e5 . c5 e5 a5 g5 e5 c5 | d5:2 b4 a4 g4:2 .:2 |
       a4 . a4 c5 e5 d5 c5 a4 | f#4 a4 d5 e5 f#5:2 d5:2 | c5 a4 f4 a4 b4 g4 b4 d5 | a4 . e4 a4 .:4`),
    D: S('F | C | Dm7 | Am | F | C/E | Dm7 | E7',
      `a4:2 c5:2 f5:4 | e5:4 c5:2 g4:2 | a4:2 d5:2 f5:3 e5 | e5:2 c5:2 a4:4 | a4:2 c5:2 a5:3 g5 | g5:2 e5:2 c5:4 | d5:2 f5:2 e5:2 d5:2 | b4:3 .:5`, { soft: 1 }),
  },
  orch: [
    { lead: 'reed', comp: 'uke', cp: 'roll', bass: 'long', perc: .2, pad: .6 }, { lead: 'marimba', comp: 'uke', cp: 'roll', bass: 'two', perc: .4, ctr: 'reed' },
    { lead: 'pizz', dbl: 'marimba', comp: 'uke', cp: 'chick', bass: 'skip', perc: .7 }, { lead: 'kalimba', comp: 'pizz', cp: 'roll', bass: 'two', perc: .35, pad: .7 }],
};

// Short, sparse phrases. They borrow the key and tempo of the season, so night simply settles over the day's music.
const night = {
  form: ['a', 'b', 'c', 'a', 'd'], sec: {
    a: S('Cmaj7 | Fmaj7 | Am7 | G6', '.:2 g5:2 e5:2 b4:2 | c5:6 .:2 | .:2 e5:2 c5:2 g4:2 | b4:4 d5:4'),
    b: S('Fmaj7 | Em7 | Dm7 | C', '.:2 a5:2 e5:2 c5:2 | g5:5 .:3 | .:2 f5:2 c5:2 a4:2 | e5:4 g4:4'),
    c: S('Am7 | Fmaj7 | Dm7 | Em7', '.:2 e5:2 g5:2 c5:2 | a4:5 .:3 | .:2 f5:2 d5:2 c5:2 | b4:4 .:4'),
    d: S('Cmaj7 | Am7 | Fmaj7 | Gsus', 'e5:4 .:4 | .:4 c5:4 | a4:6 .:2 | .:4 d5:4'),
  },
  orch: [{ lead: 'celesta', comp: 'kalimba', cp: 'drift', bass: 'long', perc: 0, pad: .5 }, { lead: 'celesta', comp: 'uke', cp: 'drift', bass: 'long', perc: 0, pad: .7 }, { lead: 'glass', comp: 'kalimba', cp: 'drift', bass: 'long', perc: 0, pad: .3 }],
};

const storm = {
  bpm: 132, minor: 1, form: ['A', 'B', 'A', 'C'], sec: {
    A: S('Am | Am/G | F | E7 | Am | Dm | Bm7b5 | E7', 'a4:4 c5:2 b4:2 | a4:4 e4:4 | f4:2 a4:2 d5:2 c5:2 | b4:4 g#4:4 | a4:2 c5:2 e5:4 | f5:3 e5 d5:4 | d5:2 b4:2 f4:2 a4:2 | g#4:6 .:2'),
    B: S('Am | F | Dm | E7 | Am | F | Dm E7 | Am', '.:8 | .:8 | .:8 | .:4 e5:2 d5:2 | c5:4 a4:4 | c5:4 f5:2 e5:2 | d5:2 a4:2 b4:2 g#4:2 | a4:6 .:2'),
    C: S('F | G | Em | Am | F | G | E7 | E7', 'c5:4 a4:4 | d5:4 b4:4 | e5:4 b4:2 g4:2 | c5:6 .:2 | f5:4 c5:2 a4:2 | g5:4 d5:2 b4:2 | g#5:4 e5:4 | d5:2 b4:2 g#4:2 .:2'),
  },
  orch: [{ lead: 'reed', comp: 'pizz', cp: 'run', bass: 'pulse', perc: 1, pad: 1, drum: 'storm' }, { lead: 'strings', comp: 'marimba', cp: 'run', bass: 'pulse', perc: 1, pad: .8, drum: 'storm' }],
};
const sneak = {    // a spider about: tiptoeing low plucks with holes in them
  minor: 1, form: ['A', 'A', 'B'], sec: {
    A: S('Am | E7 | F | E7', 'a4 . c5 . e5 . eb5 . | d5 . b4 . g#4 . e4 . | f4 . a4 . c5 . b4 . | e5 . d5 . b4 g#4 .:2'),
    B: S('Dm | Am | Bb | E7', 'd5 . . f5 a4 . .:2 | c5 . . e5 a4 . .:2 | bb4 . d5 . f5 . d5 . | e5 . g#4 . .:4'),
  },
  orch: [{ lead: 'pizz', oct: -12, comp: 'none', cp: 'chick', bass: 'creep', perc: 0, pad: 1, drum: 'heart' }, { lead: 'pizz', oct: -12, dbl: 'reed', comp: 'none', cp: 'chick', bass: 'creep', perc: 0, pad: 1, drum: 'heart' }],
};
const raid = {
  minor: 1, bpm: 120, form: ['v', 'A', 'B', 'A'], sec: {
    v: S('Am | Am | F | E7', null),
    A: S('Am | C | Dm | E7', 'a4:3 a4 c5:2 a4:2 | g4:3 g4 c5:2 e5:2 | f5:3 e5 d5:2 a4:2 | b4:4 e5:4'),
    B: S('Am | F | Dm E7 | Am', 'a5:3 g5 e5:2 c5:2 | c5:3 d5 c5:2 a4:2 | d5:2 f5:2 e5:2 g#4:2 | a4 . e4 a4 .:4'),
  },
  orch: [{ lead: 'reed', dbl: 'pizz', comp: 'strings', cp: 'chug', bass: 'pulse', perc: .8, drum: 'march' }, { lead: 'strings', dbl: 'marimba', comp: 'strings', cp: 'chug', bass: 'pulse', perc: .8, drum: 'march' }],
};

const flight = {     // the title theme opened out into a waltz
  key: -3, bpm: 146, beats: 6, form: ['in', 'A', 'B', 'A2', 'C', 'B', 'A2'], sec: {
    in: S('C | F/C | C | Gsus', null),
    A: S('C | C | F | C | C | Am | Dm7 | G | C | C | Am7 | F | Dm7 | G | C | Gsus',
      `c5:3 g4 c5:2 | e5:4 d5:2 | c5:2 d5:2 a4:2 | g4:6 | c5:3 g4 c5:2 | e5:4 g5:2 | f5:2 e5:2 c5:2 | d5:6 |
       e5:3 c5 e5:2 | g5:4 a5:2 | g5:2 e5:2 c5:2 | a4:6 | f4:3 a4 c5:2 | e5:4 d5:2 | c5:6 | d5:4 g4:2`),
    A2: S('C | C | F | C | C | Am | Dm7 | G | C | C | Am7 | F | Dm7 | G | C | C',
      `c5:3 g4 c5:2 | e5:4 d5:2 | c5:2 d5:2 a4:2 | g4:6 | c5:3 g4 c5:2 | e5:4 g5:2 | f5:2 e5:2 c5:2 | d5:6 |
       e5:3 c5 e5:2 | g5:4 a5:2 | g5:2 e5:2 c5:2 | a4:6 | f4:3 a4 c5:2 | e5:4 d5:2 | c5:6 | . g4 c5 . .:2`),
    B: S('F | G | Em | Am | F | G | C | C7 | F | F#dim | C/G | A7 | Dm7 | G7 | C | C',
      `c5:2 f5:2 a5:2 | b5:4 a5:2 | g5:6 | e5:4 c5:2 | a5:2 g5:2 f5:2 | d5:2 g5:2 b5:2 | c6:6 | bb5:4 g5:2 |
       a5:3 g5 f5:2 | a5:2 c6:2 eb6:2 | e6:4 d6:2 | c#6:4 a5:2 | d6:2 a5:2 f5:2 | b5:4 d5:2 | c5:6 | .:6`),
    C: S('Am | Em | F | C | Dm7 | Am | D7 | G',
      `a4:4 c5:2 | b4:4 g4:2 | a4:4 f5:2 | e5:6 | d5:4 f5:2 | e5:4 c5:2 | f#5:4 a5:2 | g5:6`, { soft: 1 }),
  },
  orch: [
    { lead: 'reed', comp: 'uke', cp: 'waltz', bass: 'waltz', perc: .4, pad: .6 }, { lead: 'strings', dbl: 'celesta', comp: 'pizz', cp: 'waltz', bass: 'waltz', perc: .8, pad: .8, ctr: 'reed' },
    { lead: 'kalimba', dbl: 'reed', comp: 'uke', cp: 'warp', bass: 'waltz', perc: .7, pad: .8 }],
};

const result = {    // winter: a music box winding down in the snow
  key: 5, bpm: 74, form: ['in', 'A', 'B', 'A', 'r'], sec: {
    in: S('C | F/C', null), r: S('F | C | F | C', '.:8 | .:4 g5 . e5 . | .:8 | .:8', { rest: 1 }), A: title.sec.A2, B: title.sec.B,
  },
  orch: [{ lead: 'box', comp: 'box', cp: 'drift', bass: 'none', perc: 0, pad: .3 }, { lead: 'box', dbl: 'celesta', comp: 'uke', cp: 'drift', bass: 'long', perc: 0, pad: .6 }],
};
const lament = {
  key: 5, bpm: 66, minor: 1, form: ['A', 'r'], sec: {
    r: S('Am | F', null, { rest: 1 }),
    A: S('Am | F Am | Am C | Dm E7 | C | F Am | Dm E7 | Am',
      `a4 . e4 a4 c5:3 b4 | a4 b4 c5:2 a4:4 | a4 . e4 a4 c5:3 e5 | d5 c5 a4:2 b4:4 | c5 . g4 c5 e5:3 d5 | c5 b4 a4:2 e4:4 | d4 . f4 a4 c5:2 b4:2 | a4:6 .:2`),
  },
  orch: [{ lead: 'box', comp: 'box', cp: 'drift', bass: 'none', perc: 0, pad: .5 }],
};
export const PIECES = { title, spring, summer, autumn, night, storm, sneak, raid, flight, result, lament };
export const SEASONS = ['spring', 'summer', 'autumn'];
