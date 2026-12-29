// Vorgefertigte Übungen und Workouts. Alles ist in der App bearbeitbar.
// kind: reps = Wiederholungen, hold = Halten auf Zeit, check = nur abhaken
const EXERCISES = {
  klimm: { name: 'Klimmzüge', kind: 'reps', lo: 5, hi: 10, levels: ['Negativ, 5 s ablassen', 'Normal', 'Mit Rucksack'], lvl: 1, alt: ['Obergriff', 'Untergriff'] },
  liege: { name: 'Liegestütze', kind: 'reps', lo: 8, hi: 15, levels: ['Normal', 'Diamond', 'Archer'], lvl: 0 },
  knie: { name: 'Knieheben hängend', kind: 'reps', lo: 10, hi: 10, levels: ['Knieheben', 'Beinheben', 'Toes to Bar'], lvl: 0 },
  pike: { name: 'Pike-Liegestütze', kind: 'reps', lo: 6, hi: 12, levels: ['Pike', 'Füße auf Sofa', 'Handstand an der Wand'], lvl: 0 },
  dips: { name: 'Dips am Stuhl', kind: 'reps', lo: 8, hi: 15, levels: ['Beine angewinkelt', 'Beine gestreckt', 'Zwischen 2 Stühlen'], lvl: 0 },
  nordic: { name: 'Nordic Hamstrings', kind: 'reps', lo: 5, hi: 8, levels: [], lvl: 0, tip: 'Füße unters Sofa, langsam nach vorne ablassen' },
  copen: { name: 'Copenhagen Plank', kind: 'hold', s: 20, side: 'Seite', levels: [], lvl: 0, tip: 'Oberes Bein am Sofa' },
  einbein: { name: 'Einbeinstand', kind: 'hold', s: 30, side: 'Bein', levels: [], lvl: 0 },
  plank: { name: 'Plank', kind: 'hold', s: 45, levels: [], lvl: 0 },
  seit: { name: 'Seitstütz', kind: 'hold', s: 30, side: 'Seite', levels: [], lvl: 0 },
  sprungk: { name: 'Sprungkniebeugen', kind: 'reps', lo: 6, hi: 6, levels: [], lvl: 0, tip: 'Explosiv hoch, weich landen' },
  bulg: { name: 'Bulgarian Split Squats', kind: 'reps', lo: 8, hi: 8, side: 'Bein', levels: [], lvl: 0, tip: 'Hinterer Fuß aufs Sofa' },
  pistol: { name: 'Pistol Squat auf Stuhl', kind: 'reps', lo: 5, hi: 5, side: 'Bein', levels: [], lvl: 0 },
  hip: { name: 'Hip Thrust einbeinig', kind: 'reps', lo: 10, hi: 10, side: 'Bein', levels: [], lvl: 0, tip: 'Schultern am Sofa' },
  waden: { name: 'Wadenheben einbeinig', kind: 'reps', lo: 12, hi: 12, side: 'Bein', levels: [], lvl: 0, tip: 'Auf der Treppe, ganz runter' },
  nordic6: { name: 'Nordic Hamstrings (Beintag)', kind: 'reps', lo: 6, hi: 6, levels: [], lvl: 0, tip: 'Füße unters Sofa, langsam ablassen' },
  antritt: { name: 'Antritt 15 m', kind: 'check', levels: [], lvl: 0, tip: 'Aus dem Stand, volle Explosion' },
  flieg: { name: 'Fliegender Sprint', kind: 'check', levels: [], lvl: 0, tip: '20 m Anlauf, dann 20 m Vollgas' },
  pendel: { name: 'Pendelsprint 5-10-5', kind: 'check', levels: [], lvl: 0 },
  steig: { name: 'Steigerungslauf 80 m', kind: 'check', levels: [], lvl: 0, tip: 'Langsam anfangen, letzte 20 m fast Vollgas, zurückgehen' },
  mhuef: { name: 'Hüftbeuger dehnen', kind: 'hold', s: 30, side: 'Seite', levels: [], lvl: 0, tip: 'Po anspannen, Becken nach vorne schieben' },
  mhock: { name: 'Tiefe Hocke', kind: 'hold', s: 40, levels: [], lvl: 0, tip: 'Fersen am Boden, Knie nach außen' },
  mkatze: { name: 'Katze-Kuh', kind: 'hold', s: 40, levels: [], lvl: 0, tip: 'Langsam im Atemrhythmus' },
  mkobra: { name: 'Kobra', kind: 'hold', s: 30, levels: [], lvl: 0, tip: 'Hüfte bleibt am Boden' },
  mham: { name: 'Beinrückseite dehnen', kind: 'hold', s: 30, side: 'Bein', levels: [], lvl: 0, tip: 'Sanft, es darf nur leicht ziehen' },
  mquad: { name: 'Oberschenkel vorne dehnen', kind: 'hold', s: 30, side: 'Bein', levels: [], lvl: 0, tip: 'Knie zusammen, Po anspannen' },
  mwade: { name: 'Wade dehnen', kind: 'hold', s: 30, side: 'Bein', levels: [], lvl: 0, tip: 'Hintere Ferse am Boden' },
};
const MOB = ['mhuef', 'mhock', 'mkatze', 'mkobra', 'mham', 'mquad', 'mwade']; // Beweglichkeit: keine Steigerung, kein harter Reiz

// Blöcke: sets (mehrere Übungen = Supersatz), circuit, int (Intervalle), time (Zeit), include (Teil eines anderen Workouts)
// plan: welche Zahl aus "14.01. → 4/3" in der Termin-Beschreibung die Satzzahl setzt
const WORKOUTS = {
  A: { name: 'Oberkörper + Prävention', icon: 'dumbbell', blocks: [
    { t: 'sets', ex: ['klimm'], sets: 4, rest: 90 },
    { t: 'sets', ex: ['liege', 'knie'], sets: 4, rest: 90 },
    { t: 'sets', ex: ['pike', 'dips'], sets: 4, rest: 90 },
    { t: 'circuit', ex: ['nordic', 'copen', 'einbein', 'plank', 'seit'], sets: 3, rest: 60, prev: true },
  ] },
  B: { name: 'Beine explosiv + Oberkörper', icon: 'rocket', blocks: [
    ...['sprungk', 'bulg', 'pistol', 'hip', 'waden', 'nordic6'].map(e => ({ t: 'sets', ex: [e], sets: 3, rest: 90 })),
    { t: 'include', w: 'A' },
  ] },
  C: { name: 'Sprintblöcke + Nordics', icon: 'zap', blocks: [
    { t: 'time', name: 'Einlaufen', s: 900 },
    { t: 'int', name: 'Sprintblöcke', sets: 2, rounds: 6, work: 7, rest: 20, wl: 'Sprint 40 m', rl: 'Zurücktraben', setRest: 240, srl: 'Locker laufen', plan: 0 },
    { t: 'sets', ex: ['nordic'], sets: 3, rest: 90 },
  ] },
  D: { name: 'Flügel-Intervalle', icon: 'repeat', blocks: [
    { t: 'time', name: 'Einlaufen', s: 600 },
    { t: 'int', name: 'Flügel-Intervalle', sets: 2, rounds: 8, work: 10, rest: 20, wl: 'Lauf 60 m', rl: 'Zurücktraben', setRest: 180, srl: 'Satzpause', plan: 0 },
    { t: 'int', name: '15/15-Intervalle', sets: 1, rounds: 10, work: 15, rest: 15, wl: 'Schnell', rl: 'Locker', setRest: 0, srl: 'Satzpause', opt: true },
    { t: 'include', w: 'A' },
  ] },
  E: { name: 'Speed + Ball', icon: 'goal', blocks: [
    { t: 'time', name: 'Aufwärmen + Lauf-ABC', s: 900 },
    { t: 'sets', ex: ['antritt'], sets: 6, rest: 120, plan: 0 },
    { t: 'sets', ex: ['flieg'], sets: 4, rest: 120, plan: 1 },
    { t: 'sets', ex: ['pendel'], sets: 6, rest: 120 },
    { t: 'time', name: 'Ball', s: 900 },
  ] },
  F: { name: 'Fahrtspiel', icon: 'route', blocks: [
    { t: 'time', name: 'Einlaufen', s: 600 },
    { t: 'int', name: 'Fahrtspiel', sets: 1, rounds: 8, work: 30, rest: 90, wl: 'Zügig', rl: 'Locker', setRest: 0, srl: 'Satzpause' },
    { t: 'time', name: 'Auslaufen', s: 300 },
  ] },
  G: { name: 'Lockerer Lauf + Steigerungen', icon: 'footprints', blocks: [
    { t: 'time', name: 'Lockerer Lauf', s: 2400, run: true },
    { t: 'sets', ex: ['steig'], sets: 6, rest: 45 },
  ] },
  H: { name: 'Auslaufen + Prävention', icon: 'shield-check', blocks: [
    { t: 'time', name: 'Auslaufen', s: 1200, run: true },
    { t: 'circuit', ex: ['nordic', 'copen', 'einbein', 'plank', 'seit'], sets: 3, rest: 60 },
  ] },
  I: { name: 'Erholungslauf', icon: 'footprints', blocks: [{ t: 'time', name: 'Erholungslauf', s: 1500, run: true }] },
  J: { name: 'Mobility', icon: 'heart-pulse', blocks: [{ t: 'circuit', ex: ['mkatze', 'mkobra', 'mhuef', 'mhock', 'mham', 'mquad', 'mwade'], sets: 1, rest: 0 }] },
};

// Erste passende Regel gewinnt. to: Workout-Buchstabe, TEST oder VEREIN
const RULES = [
  ['Mobility', 'J'],
  ['Erholungslauf', 'I'],
  ['Auslaufen + Prävention', 'H'],
  ['Calisthenics Oberkörper + Prävention', 'A'], ['Calisthenics: Beine explosiv + Oberkörper', 'B'],
  ['Sprintblöcke', 'C'], ['Flügel-Intervalle', 'D'], ['Speed + Ball', 'E'], ['Fahrtspiel', 'F'],
  ['Lockerer Lauf', 'G'], ['Langer lockerer Lauf', 'G'],
  ['Krafttraining (Pflicht)', 'VEREIN'], ['Testspiel', 'VEREIN'], ['Rückrundenauftakt', 'VEREIN'],
  ['Test', 'TEST'], ['Training', 'VEREIN'],
].map(([q, to]) => ({ q, to }));

const START_LOG = [{
  id: 'start-2026-12-28', date: new Date(2026, 11, 28, 17, 30).getTime(), dur: 0, wid: 'A', name: 'Oberkörper + Prävention', partial: true,
  items: [{ ex: 'klimm', name: 'Klimmzüge', kind: 'reps', lvl: 1, vals: [7, 5], n: 4, hi: 10 }],
}];
