// Throwaway prototype: five ways to show that the reward screen is ONE choice among cards, Heal and Evolve.
// The screen markup is a copy of the real game's reward screen (rewardpick-base.js). Not part of the game.
import { BASE } from './rewardpick-base.js';

const VARIANTS = [
  { id: 'a', name: 'A · Cinco cartas', note: 'Curar y Evolucionar tienen forma de carta, en el mismo grupo que las otras tres.' },
  { id: 'b', name: 'B · «o bien»', note: 'Igual que hoy, con un separador «o bien» entre las cartas y las otras dos opciones.' },
  { id: 'c', name: 'C · Elegir y coger', note: 'Tocar marca una opción y apaga las demás; un botón confirma.' },
  { id: 'd', name: 'D · Lista', note: 'Las cinco opciones en una lista, una por fila, como un menú.' },
  { id: 'e', name: 'E · Una fila', note: 'Las cinco como cartas pequeñas en una sola fila; mantén pulsado para leer.' },
];
let cur = localStorage.getItem('rewardpick-v') || 'a';
let picked = null;

const app = document.getElementById('app');

function optCard(btn, small) {
  const k = btn.dataset.id;
  const icon = btn.querySelector('.icon').outerHTML;
  const name = btn.querySelector('b').textContent;
  const text = btn.querySelector('small').textContent;
  return `<button class="card big opt-card${small ? ' mini' : ''}" data-id="${k}" style="--hc:${k === 'mend' ? '#e06c8a' : '#f2c14e'}">
    <span class="cn">${name}</span><div class="opt-art">${icon}</div><div class="ct">${text}</div></button>`;
}

function build() {
  const box = document.createElement('div');
  box.innerHTML = BASE;
  const sc = box.firstElementChild;
  sc.classList.add('rp', 'rp-' + cur);
  const p = sc.querySelector(':scope > p');
  const rewards = sc.querySelector('.rewards');
  const alts = sc.querySelector('.reward-alts');
  const altBtns = [...alts.querySelectorAll('.alt')];
  const skip = sc.querySelector('.btn.small');
  if (cur === 'a') {
    p.textContent = 'Elige una de las cinco.';
    altBtns.forEach(b => rewards.insertAdjacentHTML('beforeend', optCard(b)));
    alts.remove();
  } else if (cur === 'b') {
    p.textContent = 'Elige solo una.';
    alts.insertAdjacentHTML('beforebegin', '<div class="or"><span>o bien</span></div>');
  } else if (cur === 'c') {
    p.textContent = 'Elige una recompensa.';
    skip.insertAdjacentHTML('beforebegin', '<button class="btn primary take" disabled>Elige una</button>');
  } else if (cur === 'd') {
    p.textContent = 'Elige una.';
    const cards = [...rewards.querySelectorAll('.card')];
    const row = (id, art, name, text, hc) => `<button class="opt-row" data-id="${id}" style="--hc:${hc}"><span class="dot"></span><span class="art">${art}</span><span class="txt"><b>${name}</b><small>${text}</small></span></button>`;
    const html = cards.map(c => row(c.dataset.id, [...c.querySelectorAll('.slot')].map(x => x.outerHTML).join(''), c.querySelector('.cn').textContent, c.querySelector('.ct').innerHTML.replace(/<div/g, '<span').replace(/<\/div>/g, '</span> ').replace(/<span class="sd us">/g, '<span class="sd us"> · '), c.style.getPropertyValue('--hc')))
      .concat(altBtns.map(b => row(b.dataset.id, b.querySelector('.icon').outerHTML, b.querySelector('b').textContent, b.querySelector('small').textContent, b.dataset.id === 'mend' ? '#e06c8a' : '#f2c14e')));
    rewards.outerHTML = `<div class="opt-list">${html.join('')}</div>`;
    alts.remove();
  } else if (cur === 'e') {
    p.textContent = 'Elige una (mantén pulsado para leer).';
    altBtns.forEach(b => rewards.insertAdjacentHTML('beforeend', optCard(b, true)));
    rewards.classList.add('one-row');
    alts.remove();
  }
  return sc;
}

function render() {
  const v = VARIANTS.find(x => x.id === cur);
  app.innerHTML = `<div class="rp-tabs">${VARIANTS.map(x => `<button class="${x.id === cur ? 'on' : ''}" data-v="${x.id}">${x.name}</button>`).join('')}</div>
    <p class="rp-note">${v.note}</p>`;
  const sc = build();
  app.append(sc);
  picked = null;
  const tabs = app.querySelector('.rp-tabs .on');
  tabs?.scrollIntoView({ inline: 'center', block: 'nearest' });
}

app.addEventListener('click', e => {
  const t = e.target.closest('[data-v]');
  if (t) { cur = t.dataset.v; localStorage.setItem('rewardpick-v', cur); render(); return; }
  const take = e.target.closest('.take');
  if (take) { flash(`Coges: ${take.dataset.name}`); return; }
  const o = e.target.closest('[data-id]');
  if (!o) return;
  const name = o.querySelector('.cn, b')?.textContent || 'nada';
  if (cur === 'c' && o.dataset.id) {
    picked = o.dataset.id;
    app.querySelectorAll('.screen [data-id]').forEach(x => x.classList.toggle('picked', x === o));
    app.querySelector('.screen').classList.add('has-pick');
    const tk = app.querySelector('.take');
    tk.disabled = false; tk.textContent = `Coger ${name}`; tk.dataset.name = name;
    return;
  }
  if (cur === 'd' && o.dataset.id) {
    app.querySelectorAll('.opt-row').forEach(x => x.classList.toggle('picked', x === o));
  }
  flash(o.dataset.id ? `Has elegido: ${name}` : 'Te saltas la recompensa');
});

function flash(msg) {
  const f = document.createElement('div');
  f.className = 'rp-flash'; f.textContent = msg;
  document.body.append(f);
  setTimeout(() => f.remove(), 1400);
}

render();
