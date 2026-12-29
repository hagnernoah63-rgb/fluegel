// Übungs-Anleitungen mit gezeichneter, bewegter Figur (funktioniert offline).
// Pose: h = Hüfte, a = Oberkörper-Winkel (0 = aufrecht, 90 = nach rechts), R/L = Hände, r/l = Füße [x, y, Fußwinkel], e/k = Beugerichtung Ellbogen/Knie
const FIG = { torso: 46, arm: 22, leg: 30, G: 160 };
const pol = (p, a, len) => [p[0] + len * Math.sin(a * Math.PI / 180), p[1] - len * Math.cos(a * Math.PI / 180)];
function joint(p, q, len, side) { // Ellbogen / Knie aus Anfang und Ende berechnen
  let dx = q[0] - p[0], dy = q[1] - p[1], d = Math.hypot(dx, dy) || .01; const m = Math.min(d, len * 2 - .02), ux = dx / d, uy = dy / d, h = Math.sqrt(len * len - m * m / 4);
  return [[p[0] + ux * m / 2 - uy * h * side, p[1] + uy * m / 2 + ux * h * side], [p[0] + ux * m, p[1] + uy * m]];
}
const mix = (a, b, t) => Array.isArray(a) ? a.map((v, i) => v + ((b[i] ?? v) - v) * t) : a + (b - a) * t;
function figure(id, t) {
  const g = GUIDE[id], A = g.a, B = { ...A, ...g.b }, P = {};
  for (const k in A) P[k] = mix(A[k], B[k], t);
  const S0 = pol(P.h, P.a, FIG.torso), hd = pol(S0, P.hd ?? P.a, 17), f = p => p.map(v => v.toFixed(1)).join(' ');
  const limb = (from, to, len, side, c, foot) => { const [m, e] = joint(from, to, len, side), toe = foot ? pol(e, 90 + (to[2] || 0), 9) : null; return `<path class="${c}" d="M${f(from)}L${f(m)}L${f(e)}${toe ? 'L' + f(toe) : ''}"/>`; };
  const e = g.e ?? 1, k = g.k ?? -1;
  return `${PROPS(g.p || [])}<g class="fg">${limb(S0, P.L, FIG.arm, g.eL ?? e, 'far')}${limb(P.h, P.l, FIG.leg, g.kL ?? k, 'far', 1)}<path class="tor" d="M${f(P.h)}L${f(S0)}"/><circle cx="${hd[0].toFixed(1)}" cy="${hd[1].toFixed(1)}" r="9.5"/>${limb(P.h, P.r, FIG.leg, k, 'near', 1)}${limb(S0, P.R, FIG.arm, e, 'near')}</g>`;
}
const PROPS = l => l.map(p => ({
  floor: '<path class="pl" d="M8 164H232"/>',
  bar: '<path class="pl" d="M60 -4H180M72 -4V20M168 -4V20"/><path class="br" d="M72 20H168"/>',
  chairL: '<path class="pl" d="M56 84V163M56 128H98V163"/>',
  sofaL: '<path class="pf" d="M4 124Q4 118 10 118H64Q70 118 70 124V146H4Z"/><path class="pl" d="M12 146V162M62 146V148"/>',
  sofaLow: '<path class="pf" d="M4 128Q4 122 10 122H76Q82 122 82 128V148H4Z"/><path class="pl" d="M12 148V162"/>',
  sofaR: '<path class="pf" d="M162 130Q162 124 168 124H236V152H162Z"/><path class="pl" d="M170 152V162M228 152V162"/>',
  step: '<path class="pf" d="M112 150H200V164H112Z"/>',
  wall: '<path class="pl" d="M150 10V150"/>',
  cones: '<path class="pb" d="M22 162l6-15 6 15zM206 162l6-15 6 15z"/>',
  speed: '<path class="ps" d="M18 70H52M8 96H44M20 122H50"/>',
}[p])).join('');
const runner = (lean, extra = {}) => ({ p: ['floor', 'speed'], a: { h: [112, 98], a: lean, R: [112, 88], L: [160, 74], r: [146, 124, 0], l: [72, 138, 50] }, b: { R: [160, 74], L: [112, 88], r: [72, 138, 50], l: [146, 124, 0] }, e: -1, fast: 1, ...extra });

const GUIDE = {
  klimm: { p: ['bar'], a: { h: [118, 111], a: 0, R: [120, 21], L: [120, 21], r: [110, 169, 40], l: [106, 167, 40] }, b: { h: [106, 79], a: 8, R: [120, 21], L: [120, 21], r: [92, 134, 40], l: [88, 131, 40] }, e: 1,
    lbl: ['Aushängen', 'Kinn über die Stange'], m: 'Rücken, Bizeps, Griff',
    s: ['Schulterbreit greifen und lang aushängen.', 'Schultern nach unten ziehen, dann die Ellbogen Richtung Hüfte ziehen.', 'Kinn über die Stange, langsam wieder ganz runter.'], x: ['Mit Schwung hochreißen', 'Unten nicht ganz strecken'],
    lv: ['Mit einem Stuhl hochsteigen, dann 5 Sekunden lang langsam ablassen.', 'Aus dem Hang sauber hochziehen und kontrolliert ablassen.', 'Wie normal, mit leichtem Rucksack. Klein anfangen, etwa 2 bis 5 kg.'] },
  liege: { p: ['floor'], a: { h: [106, 134], a: 70, R: [150, 160], L: [150, 160], r: [48, 153, 60], l: [48, 153, 60] }, b: { h: [107.5, 147], a: 85, R: [150, 160], L: [150, 160] }, e: 1,
    lbl: ['Arme gestreckt', 'Brust knapp über dem Boden'], m: 'Brust, Trizeps, Schultern, Bauch',
    s: ['Hände etwas breiter als die Schultern, Körper wie ein Brett.', 'Bauch und Po anspannen, Brust bis knapp über den Boden senken.', 'Ellbogen schräg nach hinten, dann kräftig hochdrücken.'], x: ['Hüfte hängt durch', 'Ellbogen stehen ganz seitlich ab'],
    lv: ['Klassisch, Hände etwas breiter als die Schultern.', 'Hände unter der Brust zusammen, Daumen und Zeigefinger bilden einen Diamanten.', 'Hände sehr breit. Gewicht auf einen Arm verlagern, der andere bleibt gestreckt. Seiten abwechseln.'] },
  knie: { p: ['bar'], a: { h: [118, 111], a: 0, R: [120, 21], L: [120, 21], r: [116, 170, 40], l: [114, 170, 40] }, b: { h: [122, 109], a: -6, R: [120, 21], L: [120, 21], r: [146, 128, 20], l: [143, 130, 20] },
    lbl: ['Ruhig hängen', 'Knie zur Brust'], m: 'Unterer Bauch, Hüftbeuger, Griff',
    s: ['Aushängen, Schultern aktiv nach unten ziehen.', 'Knie Richtung Brust ziehen und das Becken einrollen.', 'Langsam ablassen, ohne zu schwingen.'], x: ['Schwung aus den Beinen holen', 'Beine einfach fallen lassen'],
    lv: ['Knie gebeugt zur Brust heben.', 'Beine fast gestreckt bis mindestens auf Hüfthöhe heben.', 'Gestreckte Füße bis an die Stange führen.'] },
  pike: { p: ['floor'], a: { h: [108, 102], a: 130, R: [172, 160], L: [172, 160], r: [80, 153, 60], l: [80, 153, 60] }, b: { h: [114, 105], a: 141, R: [172, 160], L: [172, 160] }, e: -1,
    lbl: ['Hüfte hoch, Arme lang', 'Kopf Richtung Boden'], m: 'Schultern, Trizeps',
    s: ['Aus dem Liegestütz mit den Füßen vorlaufen, Hüfte weit nach oben.', 'Kopf schräg vor die Hände Richtung Boden senken.', 'Hochdrücken, die Hüfte bleibt oben.'], x: ['Hüfte sinkt ab, dann wird es ein normaler Liegestütz', 'Ellbogen gehen weit nach außen'],
    lv: ['Füße am Boden, Hüfte hoch.', 'Füße aufs Sofa: mehr Gewicht liegt auf den Schultern.', 'Handstand mit Bauch oder Rücken zur Wand. Erst sicher stehen, dann kleine Bewegungen.'] },
  dips: { p: ['floor', 'chairL'], a: { h: [107, 124], a: -5, R: [95, 124], L: [95, 124], r: [152, 157], l: [152, 157] }, b: { h: [109, 147], a: -5, R: [95, 124], L: [95, 124], r: [152, 157], l: [152, 157] }, e: 1,
    lbl: ['Arme gestreckt', 'Ellbogen etwa 90°'], m: 'Trizeps, Schultern, Brust',
    s: ['Stuhl an die Wand stellen. Hände an die Kante, Hüfte dicht davor.', 'Ellbogen nach hinten beugen, bis etwa 90 Grad.', 'Hochdrücken, bis die Arme gestreckt sind.'], x: ['Zu tief gehen, das belastet die Schultern', 'Hüfte wandert weit vom Stuhl weg'],
    lv: ['Knie gebeugt, Füße flach am Boden.', 'Beine lang nach vorne, Fersen am Boden.', 'Zwischen zwei gleich hohen, stabilen Stühlen. Sie dürfen nicht rutschen.'] },
  nordic: { p: ['floor', 'sofaL'], a: { h: [100, 128], a: 2, R: [116, 104], L: [118, 104], r: [70, 157, 90], l: [70, 157, 90] }, b: { h: [122, 138], a: 50, R: [172, 128], L: [174, 128], r: [70, 157, 90], l: [70, 157, 90] }, e: -1,
    lbl: ['Aufrecht knien', 'Langsam nach vorne'], m: 'Hinterer Oberschenkel',
    s: ['Auf etwas Weichem knien, Füße fest unters Sofa klemmen.', 'Von Knie bis Kopf gerade bleiben und so langsam wie möglich nach vorne ablassen.', 'Mit den Händen auffangen und zurück nach oben abdrücken.'], x: ['In der Hüfte abknicken', 'Einfach fallen lassen'], w: 'Schützt den hinteren Oberschenkel beim Sprinten. Muskelkater ist am Anfang normal, stechender Schmerz nicht.' },
  copen: { p: ['floor', 'sofaR'], a: { h: [116, 130], a: -99, R: [90, 159], L: [76, 96], r: [175, 119, -90], l: [170, 152, -80] }, b: { h: [116, 128], a: -101, R: [90, 159], L: [76, 94], r: [175, 119, -90], l: [174, 129, -90] }, k: 1, kL: 1, e: 1,
    lbl: ['Oberes Bein aufs Sofa', 'Unteres Bein dazu'], m: 'Innenseite Oberschenkel (Adduktoren), seitlicher Bauch',
    s: ['Seitlich hinlegen, Unterarm unter der Schulter, oberes Bein aufs Sofa.', 'Hüfte anheben, bis der Körper gerade ist.', 'Unteres Bein frei halten oder von unten ans Sofa drücken.'], x: ['Hüfte hängt durch', 'Schulter sackt zum Ohr'], w: 'Zu schwer? Leg das Knie statt des Fußes aufs Sofa. Schützt vor Leistenproblemen.' },
  einbein: { p: ['floor'], a: { h: [118, 101], a: 0, R: [154, 72], L: [82, 72], r: [120, 158], l: [134, 128, 20] }, b: { h: [120, 101], a: 4, R: [158, 62], L: [84, 82], r: [120, 158], l: [138, 124, 20] }, e: 1, eL: -1,
    lbl: ['Ein Bein anheben', 'Ruhig ausbalancieren'], m: 'Sprunggelenk, Fuß, Hüfte',
    s: ['Auf ein Bein stellen, Knie leicht gebeugt.', 'Blick auf einen festen Punkt.', 'Zu leicht? Augen schließen oder auf ein Kissen stellen.'], x: ['Standknie durchgestreckt', 'Hüfte kippt zur Seite'] },
  plank: { p: ['floor'], a: { h: [104, 146], a: 80, R: [172, 159], L: [172, 159], r: [44, 153, 60], l: [44, 153, 60] }, b: { h: [104, 144.5], a: 81 }, e: 1,
    lbl: ['Unterarme aufstützen', 'Gerade halten'], m: 'Bauch, unterer Rücken, Po',
    s: ['Ellbogen unter die Schultern, Unterarme flach.', 'Bauch und Po fest anspannen, Körper wie ein Brett.', 'Ruhig weiteratmen.'], x: ['Hüfte hängt durch', 'Po zu weit oben', 'Luft anhalten'] },
  seit: { p: ['floor'], a: { h: [116, 154], a: -69, R: [92, 159], L: [78, 98], r: [176, 157, -90], l: [176, 154, -90] }, b: { h: [117, 145], a: -79, R: [92, 159], L: [76, 94] }, k: 1, e: 1,
    lbl: ['Seitlich aufstützen', 'Hüfte hoch und halten'], m: 'Seitlicher Bauch, Hüfte',
    s: ['Ellbogen unter die Schulter, Beine übereinander.', 'Hüfte anheben, bis der Körper eine Linie bildet.', 'Halten und atmen, dann Seite wechseln.'], x: ['Hüfte sinkt ab', 'Oberkörper kippt nach vorne'] },
  sprungk: { p: ['floor'], a: { h: [100, 128], a: 36, R: [102, 120], L: [98, 118], r: [112, 157], l: [116, 157] }, b: { h: [114, 80], a: 3, R: [142, 0], L: [138, -2], r: [112, 137, 45], l: [116, 137, 45] }, e: -1,
    lbl: ['Tief gehen', 'Explosiv hoch'], m: 'Oberschenkel, Po, Waden, Explosivität',
    s: ['Füße schulterbreit, zügig in die Kniebeuge.', 'Mit Armschwung so hoch wie möglich springen.', 'Weich über den Vorfuß landen und kurz stabil stehen.'], x: ['Knie fallen nach innen', 'Laut und steif landen'], w: 'Qualität vor Tempo: Jeder Sprung zählt.' },
  bulg: { p: ['floor', 'sofaL'], a: { h: [108, 102], a: 6, R: [116, 104], L: [112, 104], r: [128, 157], l: [66, 115, 90] }, b: { h: [104, 127], a: 16, R: [120, 116], L: [116, 116], r: [128, 157], l: [66, 115, 90] }, e: 1,
    lbl: ['Aufrecht stehen', 'Gerade nach unten'], m: 'Oberschenkel, Po, Gleichgewicht',
    s: ['Einen großen Schritt vors Sofa, hinteren Fuß oben ablegen.', 'Senkrecht absenken, bis der vordere Oberschenkel fast waagerecht ist.', 'Über die ganze vordere Fußsohle hochdrücken.'], x: ['Vorderes Knie kippt nach innen', 'Zu dicht am Sofa stehen'] },
  pistol: { p: ['floor', 'chairL'], a: { h: [112, 101], a: 3, R: [154, 66], L: [156, 68], r: [116, 158], l: [142, 150, -20] }, b: { h: [86, 121], a: 32, R: [150, 92], L: [152, 94], r: [116, 158], l: [142, 130, -30] }, e: 1,
    lbl: ['Auf einem Bein', 'Langsam hinsetzen'], m: 'Oberschenkel, Po, Gleichgewicht',
    s: ['Vor den Stuhl stellen, ein Bein nach vorne anheben.', 'Arme nach vorne und langsam auf den Stuhl setzen.', 'Ohne Schwung mit einem Bein wieder aufstehen.'], x: ['Auf den Stuhl plumpsen', 'Knie kippt nach innen'], w: 'Zu schwer? Leg ein Kissen auf den Stuhl, dann ist der Weg kürzer.' },
  hip: { p: ['floor', 'sofaLow'], a: { h: [116, 148], a: -58, hd: -50, R: [104, 118], L: [100, 116], r: [152, 157], l: [170, 126, -40] }, b: { h: [124, 121], a: -90, hd: -80, R: [112, 110], L: [110, 108], r: [152, 157], l: [182, 110, -60] }, k: -1, e: 1,
    lbl: ['Hüfte unten', 'Hüfte ganz strecken'], m: 'Po, hinterer Oberschenkel',
    s: ['Schulterblätter an die Sofakante, ein Fuß am Boden, das andere Bein in die Luft.', 'Über die Ferse drücken, bis Oberschenkel und Rücken eine Linie bilden.', 'Oben 1 Sekunde den Po anspannen, langsam ablassen.'], x: ['Ins Hohlkreuz gehen', 'Hüfte kippt zu einer Seite'] },
  waden: { p: ['step', 'wall'], a: { h: [104, 92], a: 2, R: [146, 62], L: [146, 60], r: [107, 151, -14], l: [88, 128, 60] }, b: { h: [108, 78], a: 2, R: [146, 50], L: [146, 48], r: [110, 137, 48], l: [92, 114, 60] }, e: 1,
    lbl: ['Ferse tief', 'Auf die Zehenspitze'], m: 'Waden, Achillessehne',
    s: ['Mit dem Vorfuß auf die Stufe, die Ferse steht frei. Hand ans Geländer.', 'Ferse langsam unter die Stufe absenken.', 'Ganz auf die Zehenspitze hochdrücken, oben kurz halten.'], x: ['Zu schnell wippen', 'Nur den halben Weg gehen'] },
  antritt: runner(42, { a: { h: [104, 100], a: 42, R: [100, 104], L: [164, 100], r: [138, 128, 0], l: [58, 136, 50] }, b: { R: [164, 100], L: [100, 104], r: [58, 136, 50], l: [138, 128, 0] }, lbl: ['Flacher Oberkörper', 'Kräftig abdrücken'], m: 'Beschleunigung, erster Schritt', s: ['Schrittstellung, Gewicht auf dem vorderen Bein, Oberkörper nach vorne.', 'Die ersten Schritte kurz, flach und mit vollem Druck nach hinten.', 'Erst nach und nach aufrichten.'], x: ['Sofort aufrecht laufen', 'Zu lange erste Schritte'], w: 'Nie kalt sprinten. Zieht es hinten im Oberschenkel, sofort aufhören.' }),
  flieg: runner(10, { lbl: ['Knie hoch', 'Locker bleiben'], m: 'Höchstgeschwindigkeit', s: ['20 m locker steigern, bis du fast voll läufst.', 'Dann 20 m Vollgas: aufrecht, Knie hoch, Arme aktiv.', 'Locker auslaufen, nicht abrupt bremsen.'], x: ['Verkrampfte Schultern', 'Schon im Anlauf alles geben'], w: 'Nie kalt sprinten. Zieht es hinten im Oberschenkel, sofort aufhören.' }),
  pendel: runner(24, { p: ['floor', 'cones'], lbl: ['Antritt', 'Wende und zurück'], m: 'Richtungswechsel, Bremsen, Antritt', s: ['Drei Markierungen im Abstand von 5 m, Start in der Mitte.', '5 m zur Seite, 10 m zurück zur anderen Seite, 5 m zur Mitte.', 'Vor der Wende tief gehen und mit dem äußeren Fuß abdrücken.'], x: ['Zu aufrecht in die Wende', 'In einem Bogen statt auf der Stelle wenden'] }),
  steig: runner(8, { lbl: ['Locker beginnen', 'Gleichmäßig steigern'], m: 'Lauftechnik, Tempogefühl', s: ['80 m laufen und das Tempo gleichmäßig steigern.', 'Die letzten 20 m sind fast Vollgas, aber locker.', 'Zurückgehen, das ist die Pause.'], x: ['Zu schnell starten', 'Verkrampfen am Ende'] }),
  lauf: runner(5, { lbl: ['Kurze Schritte', 'Locker abrollen'], m: 'Grundlagenausdauer', s: ['So langsam laufen, dass du dich noch unterhalten kannst.', 'Kurze, leichte Schritte, Schultern locker.', 'Beim Einlaufen zum Schluss etwas zügiger werden.'], x: ['Zu schnell: Der Lauf soll sich leicht anfühlen'] }),
  intervall: runner(14, { lbl: ['Zügig', 'Danach locker traben'], m: 'Schnelligkeitsausdauer, Erholung zwischen Sprints', s: ['Vorher gut einlaufen.', 'In der Arbeitsphase das vorgegebene Tempo laufen, auch in der letzten Runde.', 'In der Pause weitertraben, nicht stehen bleiben.'], x: ['Die ersten Runden zu schnell angehen', 'In der Pause stehen bleiben'], w: 'Zieht es hinten im Oberschenkel, sofort aufhören.' }),
};
Object.assign(GUIDE, {
  mhuef: { p: ['floor'], a: { h: [104, 128], a: 4, R: [128, 108], L: [130, 110], r: [138, 158], l: [70, 157, 90] }, b: { h: [115, 133], a: -6 }, e: 1,
    lbl: ['Halb knien', 'Hüfte nach vorne'], m: 'Hüftbeuger, wichtig für lange Schritte', s: ['Ein Knie auf etwas Weichem, der andere Fuß steht vorne.', 'Po anspannen und das Becken gerade nach vorne schieben.', 'Oberkörper aufrecht lassen und ruhig atmen.'], x: ['Ins Hohlkreuz fallen', 'Vorderes Knie kippt nach innen'] },
  mhock: { p: ['floor'], a: { h: [94, 134], a: 34, R: [134, 116], L: [132, 118], r: [112, 158], l: [116, 158] }, b: { h: [95, 143], a: 20, R: [130, 122], L: [128, 124] }, e: 1,
    lbl: ['Tief gehen', 'Brust aufrichten'], m: 'Hüfte, Sprunggelenk, Leiste', s: ['Füße etwas breiter als die Schultern, Zehen leicht nach außen.', 'So tief hocken, wie die Fersen am Boden bleiben.', 'Mit den Ellbogen die Knie sanft nach außen drücken.'], x: ['Fersen heben ab', 'Rücken ganz rund'], w: 'Zu schwer? Leg ein Buch unter die Fersen oder halte dich am Türrahmen fest.' },
  mkatze: { p: ['floor'], a: { h: [88, 130], a: 72, hd: 35, R: [134, 159], L: [130, 159], r: [58, 158, 90], l: [58, 158, 90] }, b: { h: [90, 129], a: 66, hd: 135 }, e: 1,
    lbl: ['Rücken durchhängen, Blick vor', 'Rücken rund, Kinn zur Brust'], m: 'Wirbelsäule, Rücken', s: ['Hände unter die Schultern, Knie unter die Hüfte.', 'Beim Einatmen Rücken durchhängen lassen und nach vorne schauen.', 'Beim Ausatmen den Rücken rund machen, Kinn zur Brust.'], x: ['Zu schnell bewegen', 'Arme beugen'] },
  mkobra: { p: ['floor'], a: { h: [104, 157], a: 86, R: [146, 160], L: [142, 160], r: [45, 158, 90], l: [45, 158, 90] }, b: { h: [104, 157], a: 48, hd: 30, R: [146, 160], L: [142, 160] }, e: -1,
    lbl: ['Flach hinlegen', 'Brust anheben'], m: 'Bauch, Hüfte vorne, unterer Rücken', s: ['Auf den Bauch legen, Hände neben die Brust.', 'Brust langsam anheben, die Hüfte bleibt am Boden.', 'Schultern weg von den Ohren, ruhig atmen.'], x: ['Mit Gewalt hochdrücken', 'Schultern hochziehen'], w: 'Zwickt es im unteren Rücken, geh nur auf die Unterarme.' },
  mham: { p: ['floor', 'sofaR'], a: { h: [110, 101], a: 0, R: [124, 94], L: [122, 96], r: [167, 119, -65], l: [108, 158] }, b: { h: [109, 101], a: 42, R: [164, 102], L: [160, 104] }, e: 1,
    lbl: ['Ferse aufs Sofa', 'Gerade vorbeugen'], m: 'Hinterer Oberschenkel', s: ['Eine Ferse aufs Sofa legen, das Bein ist fast gestreckt.', 'Mit geradem Rücken aus der Hüfte nach vorne beugen.', 'Nur bis zu einem leichten Ziehen, dann halten.'], x: ['Rücken rund machen', 'Wippen'], w: 'Nach einer Zerrung oder bei stechendem Schmerz nicht dehnen.' },
  mquad: { p: ['floor', 'wall'], a: { h: [116, 101], a: 0, R: [100, 96], L: [148, 72], r: [92, 132, 100], l: [118, 158] }, b: { h: [118, 101], a: 0, R: [101, 95], L: [148, 72], r: [101, 97, 150] }, e: -1, eL: 1,
    lbl: ['Fuß greifen', 'Ferse zum Po'], m: 'Vorderer Oberschenkel', s: ['Mit einer Hand an der Wand abstützen, mit der anderen den Fuß greifen.', 'Ferse Richtung Po ziehen, die Knie bleiben nebeneinander.', 'Po anspannen und aufrecht stehen.'], x: ['Knie wandert nach vorne oder außen', 'Ins Hohlkreuz fallen'] },
  mwade: { p: ['floor', 'wall'], a: { h: [94, 106], a: 14, R: [148, 66], L: [148, 70], r: [112, 158], l: [64, 157] }, b: { h: [102, 112], a: 20, R: [148, 72], L: [148, 76] }, e: 1,
    lbl: ['An die Wand stellen', 'Nach vorne lehnen'], m: 'Waden, Achillessehne', s: ['Hände an die Wand, ein Bein weit nach hinten.', 'Hintere Ferse fest in den Boden drücken, Knie gestreckt.', 'Hüfte nach vorne schieben, bis es in der Wade zieht.'], x: ['Hintere Ferse hebt ab', 'Fuß dreht nach außen'] },
});
GUIDE.nordic6 = GUIDE.nordic;
const guideOf = id => GUIDE[id] ? id : null;
const stepGuide = st => st.t === 'set' ? st.ex : st.t === 'int' ? 'intervall' : /lauf/i.test(st.name) ? 'lauf' : null;
const LOW = ['liege', 'pike', 'copen', 'plank', 'seit', 'hip', 'mkatze', 'mkobra'];
const svgFig = (id, t, attr = '') => `<svg class="fig" viewBox="${LOW.includes(id) ? '0 74 240 102' : GUIDE[id].p[0] === 'bar' ? '0 -8 240 188' : '0 -14 240 188'}" ${attr}>${figure(id, t)}</svg>`;

function guideSheet(id, back) {
  const x = S.ex[id], g = GUIDE[id], name = x?.name || (id === 'lauf' ? 'Lockeres Laufen' : 'Intervalle'), li = a => a.map(s => `<li>${esc(s)}</li>`).join('');
  const video = `<a class="soft wide" href="https://www.youtube.com/results?search_query=${encodeURIComponent(name + ' Übung richtige Ausführung')}" target="_blank" rel="noopener">${icon('play')}Videos auf YouTube suchen</a>`;
  const head = `${shHead(name)}`;
  const foot = back ? `<button class="soft wide" data-a="exList" data-w="${esc(back)}">${icon('chevron-left')}Alle Übungen</button>` : '';
  if (!g) return `${head}<p class="hint">Zu deiner eigenen Übung gibt es noch keine Zeichnung.</p>${video}${foot}`;
  return `${head}<div class="stage" role="img" aria-label="${esc(name)}: ${esc(g.lbl.join(', dann '))}">${svgFig(id, 0, `id="fig" data-g="${id}"`)}</div>
  <div class="pair"><figure>${svgFig(id, 0, 'aria-hidden="true"')}<figcaption>${esc(g.lbl[0])}</figcaption></figure><figure>${svgFig(id, 1, 'aria-hidden="true"')}<figcaption>${esc(g.lbl[1])}</figcaption></figure></div>
  <h3>So geht’s</h3><ol class="how">${li(g.s)}</ol>
  <h3>Vermeide</h3><ul class="how bad">${g.x.map(s => `<li>${icon('x')}${esc(s)}</li>`).join('')}</ul>
  ${g.lv && x?.levels.length ? `<h3>Stufen</h3><ul class="lvs">${x.levels.map((l, i) => `<li class="${i === x.lvl ? 'c' : ''}"><b>${esc(l)}${i === x.lvl ? ' (deine Stufe)' : ''}</b>${g.lv[i] ? esc(g.lv[i]) : ''}</li>`).join('')}</ul>` : ''}
  <p class="mus"><b>Trainiert:</b> ${esc(g.m)}</p>${g.w ? `<p class="mus">${esc(g.w)}</p>` : ''}${video}${foot}`;
}
// Alle Übungen eines Workouts zum Nachschauen
function exListSheet(wid) {
  const steps = buildSteps(wid), ids = [...new Set(steps.map(stepGuide).filter(Boolean))], goal = id => S.ex[id] && goalFor(id, steps.filter(s => s.ex === id).length);
  return `${shHead(S.workouts[wid].name)}<p class="hint">Tippe auf eine Übung für Bilder und Erklärung.</p><div class="exl">${ids.map(id => `<button data-a="guide" data-x="${esc(id)}" data-back="${esc(wid)}">${GUIDE[id] ? svgFig(id, 1, 'aria-hidden="true"') : `<span class="fig">${icon('dumbbell')}</span>`}<b>${esc(S.ex[id]?.name || (id === 'lauf' ? 'Lockeres Laufen' : 'Intervalle'))}${goal(id) ? `<small>Ziel: ${goal(id).vals.join('/')}${S.ex[id].kind === 'hold' ? ' s' : ''}</small>` : ''}</b>${icon('chevron-right')}</button>`).join('')}</div>`;
}
(function anim(now) {
  const el = document.getElementById('fig');
  if (el && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const g = GUIDE[el.dataset.g], T = g.fast ? 700 : 3200, p = (now % T) / T;
    const tri = g.fast ? (1 - Math.cos(p * 2 * Math.PI)) / 2 : p < .1 ? 0 : p < .45 ? (p - .1) / .35 : p < .6 ? 1 : p < .95 ? 1 - (p - .6) / .35 : 0;
    el.innerHTML = figure(el.dataset.g, g.fast ? tri : tri * tri * (3 - 2 * tri));
  }
  requestAnimationFrame(anim);
})(performance.now());
