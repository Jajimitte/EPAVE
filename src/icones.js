// Icônes dessinées en SVG (trait). Chaque entrée est le contenu d'un <svg viewBox="0 0 24 24">.

const T = 'fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"';

export const ICONES = {
  // Ressources
  ferraille: `<g ${T}><path d="M4 15l5-9 4 3 5-3 2 8-6 5-7-1z"/><path d="M9 6l1 6 5 1"/></g>`,
  carburant: `<g ${T}><rect x="6" y="5" width="12" height="15" rx="2"/><path d="M9 5V3h6v2"/><path d="M12 9c-2 3-2.5 4-2.5 5a2.5 2.5 0 005 0c0-1-.5-2-2.5-5z"/></g>`,
  echantillons: `<g ${T}><path d="M9 3h6M10 3v6l-5 9a2 2 0 002 3h10a2 2 0 002-3l-5-9V3"/><path d="M7.5 15h9"/></g>`,
  donnees: `<g ${T}><rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 9h3M8 12h8M8 15h5"/><circle cx="16" cy="9" r="1"/></g>`,
  noyaux: `<g ${T}><path d="M12 3l7 4v10l-7 4-7-4V7z"/><circle cx="12" cy="12" r="3"/></g>`,

  // Distorsion : chevrons et traits de vitesse.
  distorsion: `<g ${T}><path d="M11 6l6 6-6 6"/><path d="M16 6l6 6-6 6" opacity=".55"/><path d="M2 9h6M3 12h5M2 15h6"/></g>`,

  // Modules
  atelier: `<g ${T}><path d="M14.5 6.5a4 4 0 00-5.3 5.3L4 17l3 3 5.2-5.2a4 4 0 005.3-5.3l-2.5 2.5-2.3-.7-.7-2.3z"/></g>`,
  labo: `<g ${T}><path d="M9 3h6M10 3v5l-5 10a2 2 0 002 3h10a2 2 0 002-3l-5-10V3"/><path d="M7 15h10"/><circle cx="11" cy="18" r=".6"/><circle cx="14" cy="17" r=".6"/></g>`,
  cartographie: `<g ${T}><circle cx="12" cy="12" r="8"/><path d="M12 4v2M12 18v2M4 12h2M18 12h2"/><path d="M14.5 9.5l-1.5 4-3.5 1 1.5-4z"/></g>`,
  archives: `<g ${T}><rect x="4" y="4" width="16" height="5" rx="1"/><rect x="5" y="9" width="14" height="11" rx="1"/><path d="M10 13h4"/></g>`,
  marche: `<g ${T}><path d="M12 4v16M6 20h12"/><path d="M5 8h14"/><path d="M5 8l-2.5 6h5zM19 8l-2.5 6h5z"/></g>`,
  infirmerie: `<g ${T}><rect x="4" y="4" width="16" height="16" rx="3"/><path d="M12 8v8M8 12h8"/></g>`,
  baie: `<g ${T}><path d="M4 14l8-9 8 9"/><path d="M8 14v5h8v-5"/><path d="M12 9v6"/></g>`,

  // Interface
  partir: `<g ${T}><path d="M5 19l4-4M12 4c4 0 8 4 8 8l-6 6-8-8z"/><circle cx="14" cy="10" r="1.5"/><path d="M6 14l-2 2 4 4 2-2"/></g>`,
  options: `<g ${T}><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></g>`,
  menu: `<g ${T}><path d="M4 7h16M4 12h16M4 17h16"/></g>`,
  retour: `<g ${T}><path d="M10 6l-6 6 6 6M4 12h16"/></g>`,
};

// Le vaisseau amarré, dessiné plus grand (viewBox 0 0 120 56).
export const VAISSEAU_AMARRE = `
  <defs>
    <linearGradient id="coque" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#5a524a"/><stop offset=".5" stop-color="#3a342e"/><stop offset="1" stop-color="#1c1916"/>
    </linearGradient>
  </defs>
  <path d="M2 28h10M2 18v20" stroke="#6b6158" stroke-width="3" fill="none"/>
  <path d="M12 22h8l6-8h44l28 10 14 4-14 4-28 10H26l-6-8h-8z" fill="url(#coque)" stroke="#8a7f73" stroke-width="1.2"/>
  <path d="M26 14l-4 14 4 14M70 14v28" stroke="#2c2723" stroke-width="1.4" fill="none"/>
  <path d="M84 21l14 4" stroke="#c8642c" stroke-width="1.6"/>
  <rect x="34" y="23" width="6" height="3" fill="#ffd99a" opacity=".9"/>
  <rect x="44" y="23" width="6" height="3" fill="#ffd99a" opacity=".55"/>
  <rect x="54" y="23" width="6" height="3" fill="#ffd99a" opacity=".8"/>
  <path d="M98 28h12" stroke="#ffd99a" stroke-width="1.5" opacity=".7"/>
`;
