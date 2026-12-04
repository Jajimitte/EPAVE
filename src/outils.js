// Petits outils partagés : création d'éléments, formats français.

// el('button', { class: 'x', onclick: f }, 'texte', autreNoeud)
export function el(tag, attrs = {}, ...enfants) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2), v);
    else if (k === 'html') n.innerHTML = v;
    else n.setAttribute(k, v === true ? '' : v);
  }
  for (const e of enfants.flat()) {
    if (e === null || e === undefined || e === false) continue;
    n.append(e instanceof Node ? e : document.createTextNode(String(e)));
  }
  return n;
}

export function svg(contenu, attrs = 'viewBox="0 0 24 24"') {
  const t = document.createElement('template');
  t.innerHTML = `<svg ${attrs} aria-hidden="true" focusable="false">${contenu}</svg>`;
  return t.content.firstElementChild;
}

const FORMAT_NOMBRE = new Intl.NumberFormat('fr-FR');
export function nombre(n) {
  return FORMAT_NOMBRE.format(Math.floor(n));
}

// 45 s, 12 min, 3 h 05 min, 2 j 4 h
export function duree(ms) {
  const s = Math.floor(ms / 1000);
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} h ${String(m % 60).padStart(2, '0')} min`;
  return `${Math.floor(h / 24)} j ${h % 24} h`;
}

export function pluriel(n, mot, motPluriel = mot + 's') {
  return `${n} ${n > 1 ? motPluriel : mot}`;
}
