// Spanish texts. localize() overwrites the English texts in data.js at startup, so the rest of the game reads them as
// usual. Ids, intent labels and anything written to the run log stay in English.
import {
  KEYWORDS, SYMBOLS, HEROES, CARDS, ENEMIES, TRICKS, EVENTS, REGIONS, PRIZES, UNLOCKS, RARITY, X, plus, times, sum, res,
} from './data.js';

const set = (table, texts) => Object.entries(texts).forEach(([id, t]) => Object.assign(table[id], t));

const CARD_ES = {
  sunder: { name: 'Quebrantar', desc: v => `Inflige ${plus(v, 1)}, ignora bloqueo`, help: 'El bloqueo enemigo no absorbe nada.' },
  shelter: {
    name: 'Amparo', desc: v => `Un héroe bloquea ${plus(v, 2)}. Le dura otro turno`,
    help: 'El bloqueo de ese héroe dura también tu siguiente turno en vez de desaparecer.',
  },
  taunt: {
    name: 'Burla', desc: v => `Bloquea ${plus(v, 2)}, provoca, devuelve ${X(v)}`,
    help: 'Los enemigos que iban a atacar a un solo héroe atacan al Celador. Él devuelve el golpe a cada uno que le acierte.',
  },
  canker: { name: 'Cancro', desc: v => `Envenena ${X(v)}, +2 si ya tiene veneno` },
  restore: { name: 'Restaurar', desc: v => `Cura al más débil ${plus(v, 2)}, bloquea ${X(v)}` },
  grace: { name: 'Gracia', desc: v => `Envenena ${X(v)}, cura ${X(v)} al más débil` },
  chokingMist: { name: 'Niebla tóxica', desc: v => `Envenena ${v ? Math.max(1, v[0] - 1) : 'X-1'} a todos, cura 1 a todos` },
  hoarfrost: {
    name: 'Escarcha', desc: v => `Inflige ${X(v)}, enfría ${X(v)}. Con 6 de frío, congela`,
    help: 'Si su frío llega a 6 o más, se congela y pierde su siguiente turno.',
  },
  rimeShell: { name: 'Concha gélida', desc: v => `Un héroe bloquea ${plus(v, 1)}, enfría 1 a todos` },
  shardBurst: {
    name: 'Esquirlas', desc: v => `Inflige ${X(v)}, ×3 si está frío. ${X(v)} al resto`,
    help: 'Triple de daño a un enemigo frío o congelado. Los demás enemigos reciben la cantidad normal.',
  },
  chainBolt: { name: 'Rayo en cadena', desc: v => `Inflige ${plus(v, 2)}, luego ${X(v)} a otro`, help: 'El segundo golpe va a otro enemigo al azar.' },
  wellspring: { name: 'Manantial', desc: v => `Gana ${plus(v, 1)} de maná y un relanzamiento` },
  aegis: { name: 'Escudo arcano', desc: v => `Oráculo bloquea ${plus(v, 2)}, el más débil ${X(v)}` },
  meteorShower: { name: 'Meteoros', desc: () => 'Inflige 8 a todos, 2 de maná por muerte' },
  kindle: { name: 'Prender', desc: v => `Capa de llamas ${plus(v, 3)} a un héroe, 1 al resto` },
  embershield: { name: 'Escudo de brasas', desc: v => `Un héroe bloquea ${plus(v, 3)}, capa de llamas 1 a todos` },
  firestorm: { name: 'Tormenta de fuego', desc: v => `Capa de llamas ${plus(v, 2)} a tus héroes, inflige 2 a todos` },

  strike: { name: 'Golpe', desc: v => `Inflige ${plus(v, 1)}` },
  guard: { name: 'Guardia', desc: v => `Un héroe bloquea ${plus(v, 2)}` },
  provoke: {
    name: 'Provocar', desc: v => `Bloquea ${plus(v, 2)} y provoca`,
    help: 'Todo enemigo que iba a atacar a un solo héroe ataca al Celador.',
  },
  crush: { name: 'Aplastar', desc: (v, m) => `Inflige ${sum(v, m)}${res(m)}` },
  cleave: { name: 'Tajo', desc: v => `Inflige ${X(v)} a todos` },
  shieldWall: { name: 'Muro de escudos', desc: (v, m) => `Todos bloquean ${sum(v, m)}${res(m)}` },
  hammerfall: {
    name: 'Martillazo', desc: (v, m) => `Inflige ${v?.[0] != null ? v[0] * m : 'X'}, Celador bloquea ${v?.[1] != null ? v[1] * m : 'Y'}. Le dura otro turno${res(m)}`,
    help: 'Todo el bloqueo del Celador dura también tu siguiente turno en vez de desaparecer.',
  },

  blight: { name: 'Plaga', desc: v => `Envenena ${X(v)}` },
  mend: { name: 'Sanar', desc: v => `Cura al más débil ${plus(v, 1)}` },
  miasma: { name: 'Miasma', desc: v => `Envenena ${v ? Math.max(1, v[0] - 1) : 'X-1'} a todos` },
  contagion: { name: 'Contagio', desc: v => `Envenena ${X(v)}, duplica su veneno` },
  mercy: { name: 'Piedad', desc: v => `Envenena ${X(v)}, cura 2 al más débil` },
  rotBurst: { name: 'Estallido pútrido', desc: v => `Inflige su veneno + ${X(v)}` },
  pestilence: { name: 'Pestilencia', desc: (v, m) => `Envenena ${sum(v, m)} a todos${res(m)}` },
  sanctuary: { name: 'Santuario', desc: (v, m) => `Cura ${sum(v, m)} a todos${res(m)}` },

  frostbite: { name: 'Congelación', desc: v => `Inflige ${X(v)}, enfría ${X(v)}` },
  iceWard: { name: 'Égida de hielo', desc: v => `Un héroe bloquea ${plus(v, 1)}` },
  shatter: {
    name: 'Quebrar', desc: v => `Inflige ${X(v)}, ×3 si está frío`,
    help: 'Triple de daño a un enemigo frío o congelado. El frío dura hasta tu siguiente turno: prepáralo un turno y quiébralo al siguiente.',
  },
  deepFreeze: {
    name: 'Ultracongelar', desc: (v, m) => (m > 1 ? 'Congela a TODOS (×2)' : 'Congélalo. Resonancia: a todos'),
    help: 'Un enemigo congelado pierde su siguiente turno. Con números iguales, se congelan todos.',
  },
  blizzard: { name: 'Ventisca', desc: v => `Enfría ${X(v)} y daña 1 a todos` },
  icicle: { name: 'Carámbano', desc: v => `Inflige ${times(v, 2)}` },

  bolt: { name: 'Rayo', desc: v => `Inflige ${plus(v, 2)}` },
  channel: { name: 'Canalizar', desc: v => `Gana ${plus(v, 1)} de maná` },
  ward: { name: 'Égida', desc: v => `Un héroe bloquea ${plus(v, 2)}` },
  starfall: { name: 'Lluvia de estrellas', desc: () => 'Inflige 8 a todos' },
  comet: { name: 'Cometa', desc: () => 'Inflige 24' },
  echo: { name: 'Eco', desc: () => 'Repite la última carta con dados que jugaste este turno', help: 'Con los mismos números. Si su objetivo ya no está, elige otro.' },
  siphon: { name: 'Sifón', desc: v => `Inflige ${X(v)}, gana 2 de maná` },
  manaShield: { name: 'Escudo de maná', desc: () => 'Un héroe bloquea 9' },

  vengeance: { name: 'Venganza', desc: v => `Inflige ${X(v)} + bloqueo del Celador` },
  bulwark: { name: 'Baluarte', desc: (v, m) => `Celador bloquea ${sum(v, m, 4)} y provoca${res(m)}` },
  lastRites: { name: 'Extremaunción', desc: v => `Quita su veneno: inflige el doble +${X(v)}` },
  epidemic: { name: 'Epidemia', desc: (v, m) => `Envenena ${sum(v, m)} a todos, cura 3 a todos${res(m)}` },
  coldSnap: { name: 'Ola de frío', desc: v => `Enfría ${X(v)} a todos, ${times(v, 2)} a los ya enfriados` },
  avalanche: {
    name: 'Avalancha', desc: v => `Inflige ${X(v)} a todos. Luego +2, vuelve a la mano`,
    help: 'Tras cada uso inflige 2 más durante el resto del combate, y vuelve a tu mano.',
  },
  foresight: { name: 'Previsión', desc: v => `Gana un relanzamiento y ${v ? Math.max(0, v[0] - 1) : 'X-1'} de maná` },
  overload: { name: 'Sobrecarga', desc: () => 'Inflige 4 a todos, 3 veces' },

  ember: { name: 'Ascua', desc: v => `Capa de llamas ${plus(v, 3)} a un héroe` },
  smolder: { name: 'Rescoldo', desc: v => `Un héroe bloquea ${plus(v, 3)}` },
  flashpoint: { name: 'Ignición', desc: v => `Capa de llamas ${plus(v, 2)} a todos tus héroes` },
  wildfire: {
    name: 'Incendio', desc: v => `Capa de llamas ${X(v)} a un héroe. Los demás la igualan`,
    help: 'Luego cada otro héroe tiene una capa tan fuerte como la suya, salvo que ya la tenga mayor.',
  },
  ashCloud: { name: 'Nube de ceniza', desc: v => `Cada héroe bloquea ${X(v)}` },
  immolate: { name: 'Inmolar', desc: v => `Inflige ${X(v)} a todos, capa de llamas ${X(v)} a tus héroes. Pira recibe 3` },
  scorch: { name: 'Chamuscar', desc: v => `Capa de llamas ${times(v, 2)} a quienes va a atacar`, help: 'Elige un enemigo: cada héroe al que vaya a golpear su ataque gana la capa de llamas. Nada si no va a atacar.' },
  detonate: { name: 'Detonar', desc: v => `Gasta todas las capas de llamas: inflige ${X(v)} + el doble`, help: 'Todos tus héroes pierden su capa de llamas; el enemigo recibe X más el doble de lo gastado.' },
  inferno: { name: 'Infierno', desc: v => `Capa de llamas ${X(v)} a tus héroes y la duplica` },

  brace: { name: 'Afianzarse', desc: v => `Celador bloquea ${times(v, 2)}` },
  shieldBash: { name: 'Golpe de escudo', desc: v => `Celador bloquea ${X(v)} e inflige su bloqueo` },
  challenge: {
    name: 'Desafío', desc: (v, m) => `Atacan al Celador. Devuelve ${sum(v, m)} a cada uno${res(m)}`,
    help: 'Cada enemigo cuyo ataque de este turno golpee al Celador recibe ese daño justo después.',
  },
  absolve: { name: 'Absolver', desc: v => `Un héroe bloquea ${plus(v, 1)} y cura 2` },
  plagueWind: { name: 'Viento de plaga', desc: v => `Envenena ${X(v)}; los demás reciben su veneno` },
  blackDeath: {
    name: 'Peste negra', desc: (v, m) => `Envenena ${sum(v, m)}. Si muere, salta todo su veneno${res(m)}`,
    help: 'Normalmente solo salta al siguiente enemigo un tercio del veneno de un enemigo que muere.',
  },
  frostArmor: { name: 'Armadura gélida', desc: v => `Escarcha bloquea ${plus(v, 2)}, enfría 1 a todos` },
  glaciate: { name: 'Glaciar', desc: v => `Enfría ${times(v, 2)}` },
  permafrost: { name: 'Permafrost', desc: v => `Enfría ${X(v)}. Su frío nunca baja`, help: 'Su frío ya no se reduce a la mitad tras sus turnos, durante el resto del combate.' },
  lastStand: { name: 'Última defensa', desc: (v, m) => `Inflige ${sum(v, m)}, +1 por cada 2 PV que perdió el Celador${res(m)}` },
  miracle: {
    name: 'Milagro', desc: v => `Revive a un caído con ${times(v, 3)} PV, o cura ${X(v)} a todos`,
    help: 'El héroe que se levanta vuelve a tirar sus dados desde tu siguiente turno.',
  },
  frostMirror: { name: 'Espejo de escarcha', desc: v => `Enfría ${X(v)}, Escarcha bloquea el frío de todos` },
  glassStorm: {
    name: 'Vidrio roto', desc: v => `Los fríos reciben 3× su frío + ${X(v)} y lo pierden`,
    help: 'Cada enemigo frío recibe tres veces su frío más X de daño, y su frío baja a 0.',
  },
  recall: { name: 'Recuerdo', desc: () => 'Tu mejor dado usado vuelve', help: 'El dado más alto que ya usaste este turno vuelve a la bandeja, listo para usarse otra vez.' },
  fanFlames: { name: 'Avivar', desc: v => `Cada héroe con capa de llamas gana ${X(v)} más` },
  eternalFlame: { name: 'Llama eterna', desc: (v, m) => `Capa de llamas ${sum(v, m)} a un héroe. Nunca baja${res(m)}`, help: 'La capa de llamas de ese héroe ya no baja 1 tras cada turno enemigo, durante el resto del combate.' },
  firewall: { name: 'Muro de fuego', desc: v => `Pira bloquea ${plus(v, 2)} y gana capa de llamas 3` },
  phoenix: { name: 'Fénix', desc: v => `Si Pira cae, revive con ${times(v, 2)} PV y da capa de llamas ${X(v)} a tus héroes`, help: 'Funciona una vez, durante el resto de este combate.' },
  insight: { name: 'Clarividencia', desc: v => `Gana ${v?.[0] != null ? Math.max(0, v[0] - 1) : 'X-1'} de maná, roba 1 carta` },
  empower: { name: 'Potenciar', desc: () => 'Tu próxima carta con dados cuenta doble' },
  cataclysm: { name: 'Cataclismo', desc: () => 'Gasta el maná: 3 de daño por maná', help: 'También cuenta el 1 de maná que cuesta.' },

  thornShield: { name: 'Escudo de espinas', desc: v => `Celador bloquea ${plus(v, 2)}, envenena ${X(v)} a quien ataque` },
  glacierWall: { name: 'Muro de glaciar', desc: (v, m) => `Celador bloquea ${sum(v, m)}, enfría ${v?.[1] != null ? v[1] * m : 'Y'} a todos${res(m)}` },
  runeBulwark: { name: 'Baluarte rúnico', desc: () => 'Celador bloquea 8 e inflige su bloqueo' },
  furnace: { name: 'Horno', desc: v => `Celador bloquea ${X(v)} y gana capa de llamas igual a su bloqueo` },
  coldRot: {
    name: 'Podredumbre fría',
    desc: v => `Envenena ${X(v)} y enfría ${X(v, 1)}`,
  },
  prophecy: { name: 'Profecía', desc: () => 'Cada enemigo gana la mitad de su veneno' },
  feverDream: {
    name: 'Delirio', desc: v => `Envenena ${X(v)}, capa de llamas ${X(v, 1)} a quienes va a atacar`,
  },
  hailstorm: { name: 'Granizada', desc: v => `Golpea a todos ${X(v)} veces por ${X(v, 1)}, cada golpe enfría 1` },
  steam: { name: 'Vapor', desc: v => `Enfría ${X(v)} a todos y los deshiela`, help: 'Deshielo: el enemigo recibe su frío como daño y lo pierde.' },
  rotPlate: { name: 'Coraza podrida', desc: v => `Envenena ${X(v)}, Celador bloquea su veneno` },
  frozenBastion: { name: 'Bastión helado', desc: v => `Enfría ${X(v)} a todos, atacan al Celador` },
  coldMercy: { name: 'Piedad fría', desc: v => `Enfría ${X(v)}, cura al más débil su frío` },
  bastionLore: { name: 'Saber del bastión', desc: v => `Gana ${X(v)} maná + mitad del bloqueo del Celador` },
  venomScript: { name: 'Escritura venenosa', desc: () => 'Gasta el maná: envenena a todos 1 por maná', help: 'También cuenta el 1 de maná que cuesta.' },
  stasis: { name: 'Estasis', desc: () => 'Congela a todos los enemigos', help: 'Un enemigo congelado pierde su siguiente turno.' },
  bait: { name: 'Cebo', desc: v => `Capa de llamas ${X(v)} al Celador, todos le atacan` },
  plaguefire: { name: 'Fuego de peste', desc: v => `Capa de llamas ${X(v)} + su veneno a quienes va a atacar` },
  thermalShock: { name: 'Choque térmico', desc: v => `Capa de llamas ${X(v)} a quienes va a atacar, ×3 si está frío` },
  spellfire: { name: 'Fuego arcano', desc: () => 'Cada enemigo recibe tanto como la mayor capa de llamas de un héroe', help: 'Las capas no cambian.' },
  pyromancy: { name: 'Piromancia', desc: v => `Capa de llamas ${X(v)} a tus héroes, +1 maná por enemigo` },
};

// Enemy move names, shown on screen. The log keeps the English label.
export const MOVES = {
  Bite: 'Mordisco', Spit: 'Escupitajo', Gnaw: 'Roer', Nibble: 'Mordisquear', Bless: 'Bendición', Retch: 'Arcada', Bile: 'Bilis',
  Slash: 'Tajo', Brace: 'Guardia', Cleave: 'Barrido', Maul: 'Zarpazo', Lunge: 'Embestida', Howl: 'Aullido', Hymn: 'Himno',
  Scream: 'Alarido', Drink: 'Beber', Lash: 'Latigazo', Brood: 'Cría', Devour: 'Devorar', Writhe: 'Retorcerse',
};

export function localize() {
  set(KEYWORDS, {
    v: { name: 'Tóxico', help: 'Al usar esta cara, también envenena 2 a un enemigo.' },
    g: { name: 'Guardia', help: 'Al usar esta cara, su héroe gana 3 de bloqueo.' },
    e: { name: 'Eco', help: 'Tras usar esta cara, el dado vuelve a la bandeja una vez por turno.' },
    h: { name: 'Pesado', help: 'Cuenta 2 más, pero una vez tirado no se puede relanzar ese turno.' },
    l: { name: 'Suerte', help: 'Sacar esta cara da +1 relanzamiento (una vez por turno).' },
    s: { name: 'Afilado', help: 'El daño de una carta que use esta cara ignora el bloqueo.' },
  });
  set(SYMBOLS, {
    atk: { name: 'Ataque', help: 'Encaja en huecos de ⚔.' },
    def: { name: 'Defensa', help: 'Encaja en huecos de escudo.' },
    psn: { name: 'Veneno', help: 'Encaja en huecos de veneno.' },
    frost: { name: 'Hielo', help: 'Encaja en huecos de hielo.' },
    arc: { name: 'Arcano', help: 'Encaja en huecos arcanos. Si no lo usas al final del turno, se convierte en 2 de maná.' },
    wild: { name: 'Comodín', help: 'Encaja en cualquier hueco.' },
    blank: { name: 'Vacía', help: 'No hace nada. Grábala en algo mejor junto a un fuego.' },
    any: { name: 'Cualquiera', help: 'Admite cualquier dado que no esté vacío.' },
  });
  const heroes = {
    warden: { name: 'Celador', role: 'El tanque. Golpes fuertes y escudos, y puede atraer los ataques enemigos hacia él.' },
    saint: { name: 'Santo', role: 'Veneno que hiere cada turno y se contagia cuando muere su víctima. Cura un poco al grupo.' },
    rime: { name: 'Escarcha', role: 'Enfría a los enemigos para que peguen más flojo y luego los rompe con triple daño.' },
    oracle: { name: 'Oráculo', role: 'Hechizos: acumula maná para lanzar grandes hechizos que ignoran armaduras.' },
    pyre: { name: 'Pira', role: 'Cubre a tus héroes con una capa de llamas: el enemigo que les golpee se quema.' },
  };
  HEROES.forEach(h => Object.assign(h, heroes[h.id]));
  set(CARDS, CARD_ES);
  set(ENEMIES, {
    tick: { name: 'Garrapata de médula' }, gnawling: { name: 'Roedor' }, grub: { name: 'Larva de hueso' }, priest: { name: 'Sacerdote de bilis' },
    knight: { name: 'Caballero costal' }, hound: { name: 'Sabueso del osario' }, cantor: { name: 'Cantor hueco' },
    heartworm: { name: 'El Gusano del Corazón' },
  });
  set(TRICKS, {
    thief: { name: 'Ladrón', help: 'Se lleva tu dado más alto al empezar tu turno. Hazle 6 de daño este turno y lo suelta.' },
    seal: { name: 'Sello', help: 'Bloquea todos los huecos de un símbolo durante tu turno. Ves cuál antes de tirar.' },
    offering: { name: 'Ofrenda', help: 'Sus ataques muestran un hueco. Toca al enemigo y luego dados que sumen 4 (cualquier símbolo) para reducir ese ataque a la mitad. Toca otra vez al enemigo para recuperar los dados de un hueco sin completar.' },
    plate: { name: 'Coraza de hueso', help: 'Los golpes de 3 o menos no hacen nada. El veneno, la capa de llamas, los hechizos de maná y los golpes a un enemigo congelado sí funcionan.' },
  });
  const choices = (id, labels) => EVENTS[id].choices.forEach((c, i) => { c.label = labels[i]; });
  set(EVENTS, {
    shrine: { title: 'Un santuario menor', text: 'Aquí murió un dios pequeño. Su altar sigue tibio, y aún quiere ser adorado.' },
    carver: { title: 'La tallista de hueso', text: 'Una peregrina encorvada está sentada sobre un montón de virutas. «Sangre por hueso», dice, tendiendo un cuchillo.' },
    corpse: { title: 'El cadáver de un peregrino', text: 'Otro grupo pasó por aquí antes que vosotros. Su mochila aún podría guardar algo. Algo podría seguir comiendo.' },
    marrow: { title: 'Médula que susurra', text: 'Las paredes de médula se ofrecen a remodelar un recuerdo, si las alimentas.' },
    embers: { title: 'Brasas cubiertas', text: 'Alguien mantuvo vivo un fuego aquí abajo y nunca volvió a por él.' },
    lantern: { title: 'Un farol mortecino', text: 'Un peregrino muerto aún sostiene un farol. La llama es pequeña, pero no se ha apagado.' },
  });
  choices('shrine', ['Rezar. Cada héroe pierde 5 PV. Eliges una carta rara.', 'Marcharse']);
  choices('carver', ['Tu héroe más sano paga 8 PV. Ella talla una palabra clave en una de sus caras.', 'Marcharse']);
  choices('corpse', ['Registrar la mochila', 'Marcharse']);
  choices('marrow', ['Tu héroe más sano paga 6 PV. Evoluciona una carta.', 'Marcharse']);
  choices('embers', ['Descansar. Cada héroe se cura un 35%, los caídos se levantan.', 'Usar el calor para grabar una cara de dado.']);
  choices('lantern', ['Cogerlo (+1 antorcha)', 'Beber el aceite. Cada héroe se cura 6.']);
  set(REGIONS, {
    ribcage: { name: 'El Costillar', short: 'Costillar', rule: 'Armadura de hueso: en cada combate, enemigos y héroes empiezan con 5 de bloqueo.' },
    lungs: { name: 'Los Pulmones', short: 'Pulmones', rule: 'Aire enrarecido: +1 relanzamiento cada turno, pero tienes una carta menos en la mano.' },
    gut: { name: 'Las Entrañas', short: 'Entrañas', rule: 'Bilis: los enemigos tienen un 25% más de PV, pero cada héroe se cura 2 tras cada combate.' },
    eye: { name: 'El Ojo', short: 'Ojo', rule: 'Mirada: los enemigos golpean 1 más fuerte, pero todos tus dados valen 1 más.' },
  });
  set(PRIZES, {
    card: { name: 'Carta', sub: 'Carta nueva', help: 'Gana el combate y añade una de tres cartas a tu mazo.' },
    heal: { name: 'Sanar', sub: 'Cura a todos', help: 'Gana el combate y cada héroe se cura un 35%. Los caídos se levantan.' },
    engrave: { name: 'Grabar', sub: 'Cambia un dado', help: 'Gana el combate y cambia una cara de un dado.' },
    quiet: { name: 'Calma', sub: 'Sin combate', help: 'Sin combate: aquí espera algo extraño. Entrar cuesta una antorcha.' },
    guardian: { name: 'Guardián', help: 'El guardián de esta región. Da una carta mejor (al menos una rara) o curación.' },
    boss: { name: 'El Corazón', help: 'El corazón del dios, y lo que vive en él.' },
  });
  const unlocks = {
    pyre: ['Pira', 'Un héroe nuevo que cubre a tus héroes con una capa de llamas: quien les golpee se quema.'],
    torch: ['Portador de antorchas', 'Empieza cada partida con 1 antorcha extra.'],
    hp1: ['Huesos gruesos', 'Los héroes empiezan las partidas con +3 de PV máximos.'],
    steady: ['Pulso firme', '+1 relanzamiento en el primer turno de cada combate.'],
  };
  UNLOCKS.forEach(u => { [u.name, u.desc] = unlocks[u.id]; });
  Object.assign(RARITY, { c: 'Común', u: 'Infrecuente', r: 'Rara', e: 'Evolucionada' });
}
