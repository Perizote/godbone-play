// Throwaway prototype: five ways to word the flames cards so nobody reads them as hurting your own heroes.
// The cards are the game's own markup and CSS; only the text changes. Not part of the game.
import { SPR, ICON, PALETTE } from '../src/sprites.js';

// The flames icon is drawn here too: the public copy may still serve an older sprites.js without it.
const FLAMES = ['.......kk.......', '..k...kRRk...k..', '.kRk..kook..kRk.', '.kRok.kyyk.koRk.', '..koykkkkkkyok..', '...kkRooooRkk...', 'kk.kRo....oRk.kk', 'kRokRo....oRkoRk', 'kRokRo....oRkoRk', 'kk.kRo....oRk.kk', '...kkRooooRkk...', '..koykkkkkkyok..', '.kRok.kyyk.koRk.', '.kRk..kook..kRk.', '..k...kRRk...k..', '.......kk.......'];
const flamesURL = (() => {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 16;
  const ctx = cv.getContext('2d');
  FLAMES.forEach((row, y) => [...row].forEach((ch, x) => { if (PALETTE[ch]) { ctx.fillStyle = PALETTE[ch]; ctx.fillRect(x, y, 1, 1); } }));
  return cv.toDataURL();
})();

const HAND = "<div class=\"hand \"><button class=\"card rar-c   deal\" style=\"--hc:#e07a2e\" data-a=\"card\" data-i=\"0\" data-drop=\"0\" data-uid=\"900\" data-info=\"card:0\">\n    <i class=\"stars\"></i>\n    <i class=\"own o1\" style=\"--oc:#e07a2e\"></i><img class=\"ownhead o1\" data-spr=\"pyre\" alt=\"\">\n    <div class=\"cn\">Ascua</div>\n    <div class=\"slots n1\"><span class=\"slot t-atk\"><img class=\"icon\" data-ic=\"sym\" alt=\"\"></span></div>\n    <div class=\"ct\">{{0}}</div>\n    \n  </button><button class=\"card rar-c   deal\" style=\"--hc:#e07a2e\" data-a=\"card\" data-i=\"1\" data-drop=\"1\" data-uid=\"901\" data-info=\"card:1\">\n    <i class=\"stars\"></i>\n    <i class=\"own o1\" style=\"--oc:#e07a2e\"></i><img class=\"ownhead o1\" data-spr=\"pyre\" alt=\"\">\n    <div class=\"cn\">Ignici\u00f3n</div>\n    <div class=\"slots n1\"><span class=\"slot t-atk\"><img class=\"icon\" data-ic=\"sym\" alt=\"\"></span></div>\n    <div class=\"ct\">{{1}}</div>\n    \n  </button><button class=\"card rar-c deal fit1\" style=\"--hc:#e07a2e\" data-a=\"card\" data-i=\"2\" data-drop=\"2\" data-uid=\"902\" data-info=\"card:2\">\n    <i class=\"stars\"></i>\n    <i class=\"own o1\" style=\"--oc:#e07a2e\"></i><img class=\"ownhead o1\" data-spr=\"pyre\" alt=\"\">\n    <div class=\"cn\">Chamuscar</div>\n    <div class=\"slots n1\"><span class=\"slot t-atk\"><img class=\"icon\" data-ic=\"sym\" alt=\"\"></span></div>\n    <div class=\"ct\">{{2}}</div>\n    \n  </button><button class=\"card rar-u deal fit1\" style=\"--hc:#e07a2e\" data-a=\"card\" data-i=\"3\" data-drop=\"3\" data-uid=\"903\" data-info=\"card:3\">\n    <i class=\"stars\"></i><i class=\"gem\">\u25c6</i>\n    <i class=\"own o1\" style=\"--oc:#e07a2e\"></i><img class=\"ownhead o1\" data-spr=\"pyre\" alt=\"\">\n    <div class=\"cn\">Detonar</div>\n    <div class=\"slots n1\"><span class=\"slot t-any\"><img class=\"icon\" data-ic=\"sym\" alt=\"\"></span></div>\n    <div class=\"ct\">{{3}}</div>\n    \n  </button><button class=\"card rar-u   deal\" style=\"--hc:#e07a2e\" data-a=\"card\" data-i=\"4\" data-drop=\"4\" data-uid=\"904\" data-info=\"card:4\">\n    <i class=\"stars\"></i><i class=\"gem\">\u25c6</i>\n    <i class=\"own o1\" style=\"--oc:#e07a2e\"></i><img class=\"ownhead o1\" data-spr=\"pyre\" alt=\"\">\n    <div class=\"cn\">Muro de fuego</div>\n    <div class=\"slots n1\"><span class=\"slot t-def\"><img class=\"icon\" data-ic=\"sym\" alt=\"\"></span></div>\n    <div class=\"ct\">{{4}}</div>\n    \n  </button></div>";
const SYM = ['sword', 'sword', 'sword', 'any', 'shield'];

const k = (t, c = 'burn') => `<b class="key k-${c}">${t}</b>`;
const n = (t, c = 'burn') => `<b class="key k-${c}"><b class="n">${t}</b></b>`;
const ic = `<img class="icon kic" src="${flamesURL}" alt="">`;
const us = t => `<span class="sides"><span class="sd us">${t}</span></span>`;
const them = t => `<span class="sides"><span class="sd them">${t}</span></span>`;
const both = (a, b) => `<span class="sides"><span class="sd them">${a}</span><span class="sd us">${b}</span></span>`;

const OPTIONS = [
  { name: 'Hoy · «Llamas»', note: 'Como está ahora. «Llamas a un héroe» puede leerse como prenderle fuego.', cards: [
    us(`${k('Llamas')} ${n('X+3')} a un héroe`),
    us(`${k('Llamas')} ${n('X+2')} a todos tus héroes`),
    us(`${k('Llamas')} ${n('2X')} a los héroes que va a atacar`),
    them(`Gasta todas las ${k('llamas', 'dmg')}: ${k('inflige', 'dmg')} ${n('X', 'dmg')} + ${n('el doble', 'dmg')}`),
    us(`Pira ${k('bloquea', 'blk')} ${n('X+2', 'blk')} y gana ${k('llamas')} ${n('3')}`)] },
  { name: 'A · Lo que hacen', note: 'La frase dice la consecuencia: el héroe arde y quien le golpea se quema.', cards: [
    us(`Un héroe ${k('arde')} ${n('X+3')}: quien le golpee se quema`),
    us(`Tus héroes ${k('arden')} ${n('X+2')}: quien les golpee se quema`),
    us(`Los héroes que va a atacar ${k('arden')} ${n('2X')}`),
    them(`Apaga a tus héroes: ${k('inflige', 'dmg')} ${n('X', 'dmg')} + el doble de su fuego`),
    us(`Pira ${k('bloquea', 'blk')} ${n('X+2', 'blk')} y ${k('arde')} ${n('3')}`)] },
  { name: 'B · «Púas de fuego»', note: 'Otro nombre: las púas se entienden como defensa que hiere al que ataca, y encaja con el icono.', cards: [
    us(`${k('Púas de fuego')} ${n('X+3')} a un héroe`),
    us(`${k('Púas de fuego')} ${n('X+2')} a tus héroes`),
    us(`${k('Púas de fuego')} ${n('2X')} a los héroes que va a atacar`),
    them(`Gasta todas las ${k('púas', 'dmg')}: ${k('inflige', 'dmg')} ${n('X', 'dmg')} + ${n('el doble', 'dmg')}`),
    us(`Pira ${k('bloquea', 'blk')} ${n('X+2', 'blk')} y gana ${n('3')} ${k('púas')}`)] },
  { name: 'C · Icono como el escudo', note: 'Se escribe igual que el bloqueo («gana»), con el icono que luego ves sobre el héroe.', cards: [
    us(`Un héroe gana ${ic}${n('X+3')}`),
    us(`Tus héroes ganan ${ic}${n('X+2')}`),
    us(`Los héroes que va a atacar ganan ${ic}${n('2X')}`),
    them(`Gasta todo tu ${ic}: ${k('inflige', 'dmg')} ${n('X', 'dmg')} + ${n('el doble', 'dmg')}`),
    us(`Pira ${k('bloquea', 'blk')} ${n('X+2', 'blk')} y gana ${ic}${n('3')}`)] },
  { name: 'D · Desde el enemigo', note: 'Sin palabra nueva: dice el daño que recibe quien ataca, como un golpe más.', cards: [
    both(`Quien golpee a un héroe recibe ${n('X+3', 'dmg')}`, ''),
    both(`Quien golpee a tus héroes recibe ${n('X+2', 'dmg')}`, ''),
    both(`Si ataca, ${k('recibe', 'dmg')} ${n('2X', 'dmg')} por cada golpe`, ''),
    them(`Gasta todo el fuego: ${k('inflige', 'dmg')} ${n('X', 'dmg')} + ${n('el doble', 'dmg')}`),
    both(`Quien golpee a Pira recibe ${n('3', 'dmg')}`, `Pira ${k('bloquea', 'blk')} ${n('X+2', 'blk')}`)] },
  { name: 'E · Escudo de llamas', note: 'Se nombra como un escudo: protege, y su número es lo que quema.', cards: [
    us(`${k('Escudo de llamas')} ${n('X+3')} a un héroe`),
    us(`${k('Escudo de llamas')} ${n('X+2')} a tus héroes`),
    us(`${k('Escudo de llamas')} ${n('2X')} a los héroes que va a atacar`),
    them(`Gasta los ${k('escudos de llamas', 'dmg')}: ${k('inflige', 'dmg')} ${n('X', 'dmg')} + ${n('el doble', 'dmg')}`),
    us(`Pira ${k('bloquea', 'blk')} ${n('X+2', 'blk')} y gana ${k('escudo de llamas')} ${n('3')}`)] },
];

const hand = texts => {
  let i = 0;
  let html = HAND.replace(/\{\{(\d)\}\}/g, (_, j) => texts[+j]).replace(/data-ic="sym"/g, () => `src="${ICON[SYM[i++]]}"`);
  return html.replace(/data-spr="pyre"/g, `src="${SPR.pyre}"`);
};

document.getElementById('app').innerHTML = `<div class="ft">
  <h2>Texto de las cartas de llamas</h2>
  <p class="ft-sub">Cinco cartas de la Pira tal como salen en la mano. Solo cambia el texto.</p>
  ${OPTIONS.map(o => `<section class="ft-opt"><h3>${o.name}</h3><p>${o.note}</p><div class="hand-wrap">${hand(o.cards)}</div></section>`).join('')}
</div>`;

// Same as the game's fitCards: long texts step down in size until they fit.
document.querySelectorAll('.card').forEach(c => {
  const n = c.querySelector('.cn');
  if (n && n.scrollWidth > c.clientWidth - 4) n.classList.add('tight');
  for (const cls of ['fit1', 'fit2', 'fit3']) {
    if (c.scrollHeight <= c.clientHeight + 1) return;
    c.classList.add(cls);
  }
});
