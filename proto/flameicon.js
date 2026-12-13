// Throwaway prototype: five icons for the flames the Pyre puts on heroes (they burn whoever hits that hero).
// Shown at real size on the fight screen pieces that use it. Not part of the game.
import { SPR, ICON, PALETTE } from '../src/sprites.js';

const OPTIONS = [
  { id: 'a', name: 'A · Llama sola', note: 'Una sola lengua de fuego, sin troncos: es fuego, no una hoguera.', rows: [
    '.......k........',
    '......kRk.......',
    '......kRk.......',
    '.....kRoRk......',
    '.....kRoRk..k...',
    '....kRooRk.kRk..',
    '...kRooyoRkkRk..',
    '..kRooyyooRRok..',
    '..kRoyyyyooRok..',
    '.kRooyyyyyooRk..',
    '.kRoyywwyyyoRk..',
    '.kRoyywwyyyoRk..',
    '.kRooyyyyyooRk..',
    '..kRooyyyooRk...',
    '...kRRoooRRk....',
    '....kkkkkkk.....'] },
  { id: 'b', name: 'B · Escudo en llamas', note: 'Un escudo que arde por arriba: protege al héroe y quema a quien lo golpea.', rows: [
    '..k......k...k..',
    '.kRk....kRk.kRk.',
    '.kok...kRok.kok.',
    'kRyok.kRoyokRyok',
    'koyyokoyyyokoyyk',
    'kkkkkkkkkkkkkkkk',
    'kuuccccccccccuuk',
    'kucwwcccccccccuk',
    'kucwccccccccccuk',
    'kuccccccccccccuk',
    '.kucccccccccuuk.',
    '.kuccccccccccuk.',
    '..kuccccccccuk..',
    '...kuccccccuk...',
    '....kuuccuuk....',
    '.....kkkkkk.....'] },
  { id: 'c', name: 'C · Aura de púas', note: 'Un anillo de fuego con púas hacia fuera: como espinas, pero de fuego.', rows: [
    '.......kk.......',
    '..k...kRRk...k..',
    '.kRk..kook..kRk.',
    '.kRok.kyyk.koRk.',
    '..koykkkkkkyok..',
    '...kkRooooRkk...',
    'kk.kRo....oRk.kk',
    'kRokRo....oRkoRk',
    'kRokRo....oRkoRk',
    'kk.kRo....oRk.kk',
    '...kkRooooRkk...',
    '..koykkkkkkyok..',
    '.kRok.kyyk.koRk.',
    '.kRk..kook..kRk.',
    '..k...kRRk...k..',
    '.......kk.......'] },
  { id: 'd', name: 'D · Llama que devuelve', note: 'Una llama con chispas que salen hacia fuera: el golpe vuelve en fuego.', rows: [
    'y..............y',
    '.y.....k......y.',
    '..y...kRk....y..',
    '......kRk.......',
    '.....kRoRk......',
    '.....kRoRk......',
    '....kRooyRk.....',
    '...kRoyyyoRk....',
    'yy.kRoyyyoRk.yy.',
    '..kRoyywyyoRk...',
    '..kRoyywyyoRk...',
    '..kRooyyyooRk...',
    '...kRooyooRk....',
    '..y.kRRRRRk..y..',
    '.y...kkkkk....y.',
    'y..............y'] },
  { id: 'e', name: 'E · Cúpula de fuego', note: 'Un arco de llamas sobre una silueta: el mismo dibujo que la cúpula del prototipo.', rows: [
    '.....k.k.k......',
    '...k.kRkRk.k....',
    '..kRkkoRoRkRk...',
    '.kRokoyoyokoRk..',
    '.koyoyyoyyoyok..',
    'kRyokkkkkkkkoyRk',
    'koyk........kyok',
    'kRok...kk...koRk',
    'koyk..kggk..kyok',
    'kRok..kggk..koRk',
    'koyk.kggggk.kyok',
    'kRok.kggggk.koRk',
    'kok..kggggk..kok',
    'kk...kggggk...kk',
    '.....kkkkkk.....',
    '................'] },
];

function dataURL(rows) {
  const cv = document.createElement('canvas');
  cv.width = 16; cv.height = rows.length;
  const ctx = cv.getContext('2d');
  rows.forEach((row, y) => [...row.padEnd(16, '.')].slice(0, 16).forEach((ch, x) => {
    if (!PALETTE[ch]) return;
    ctx.fillStyle = PALETTE[ch];
    ctx.fillRect(x, y, 1, 1);
  }));
  return cv.toDataURL();
}

const img = (src, cls = 'icon') => `<img class="${cls}" src="${src}" alt="">`;
const today = { id: 'hoy', name: 'Hoy · Hoguera', note: 'El icono actual, con troncos debajo.', src: ICON.fire };
const all = [today, ...OPTIONS.map(o => ({ ...o, src: dataURL(o.rows) }))];

function hero(id, name, color, block, flames, src) {
  return `<div class="unit hero aflame" style="--hc:${color}">
    <div class="hchips">${block ? `<div class="hblock">${img(ICON.shield)}${block}</div>` : ''}<div class="hflames">${img(src)}${flames}</div></div>
    <div class="feet"><img class="sprite" src="${SPR[id]}" alt=""></div>
    <div class="name">${name}</div></div>`;
}

document.getElementById('app').innerHTML = `<div class="fi">
  <h2>Icono de las llamas</h2>
  <p class="fi-sub">Cada fila enseña el icono en grande, en dos héroes (junto al escudo) y en la ficha.</p>
  ${all.map(o => `<section class="fi-opt">
    <div class="fi-head">${img(o.src, 'fi-big')}<div><h3>${o.name}</h3><p>${o.note}</p></div></div>
    <div class="fi-heroes">${hero('warden', 'Celador', '#7d8fa8', 5, 4, o.src)}${hero('pyre', 'Pira', '#e07a2e', 0, 6, o.src)}</div>
    <div class="fi-row">${img(o.src)}<span><b class="key k-burn">Llamas 6</b>: cada enemigo cuyo ataque golpee a Pira recibe 6 de daño.</span></div>
    <div class="fi-float">-6 ${img(o.src)}</div>
  </section>`).join('')}
</div>`;
