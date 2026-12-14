/*
 * static/icons.js - Friendly, crystal-clear SVG icon set + colorful icon badges.
 * Designed for instant visual recognition by everyday homeowners.
 */
(function (global) {
  'use strict';

  const ICONS = {
    home: '<path d="M3 10.5L12 3l9 7.5" fill="currentColor" fill-opacity=".14"/><path d="M3 10.5L12 3l9 7.5"/><path d="M5.5 9.8V20h13V9.8"/><path d="M9.5 20v-5.5a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1V20" fill="currentColor" fill-opacity=".2"/>',
    homePlus: '<path d="M3 10.5L12 3l9 7.5" fill="currentColor" fill-opacity=".14"/><path d="M3 10.5L12 3l9 7.5"/><path d="M5.5 9.8V20h7"/><path d="M18 13.5v6.5M14.75 16.75h6.5"/>',
    sofa: '<path d="M4 11V8a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v3" fill="currentColor" fill-opacity=".14"/><path d="M2.5 11.5a2 2 0 0 1 2 2v3.5h15v-3.5a2 2 0 1 1 4 0V18a1.5 1.5 0 0 1-1.5 1.5h-19A1.5 1.5 0 0 1 1.5 18v-4.5a2 2 0 0 1 1-2z"/><path d="M5 19.5V21M19 19.5V21"/>',
    bed: '<path d="M3 7v12M21 19v-6a3 3 0 0 0-3-3H3"/><path d="M3 15h18" /><rect x="6" y="10" width="4.5" height="3" rx="1" fill="currentColor" fill-opacity=".25"/>',
    kitchen: '<path d="M4 11h16v6a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3v-6z" fill="currentColor" fill-opacity=".16"/><path d="M3 11h18M9 11V8.5M15 11V8.5M12 7.5c0-1.5 1-2.2 1-3.5M8 7c0-1 .8-1.5.8-2.5M16 7c0-1 .8-1.5.8-2.5"/>',
    door: '<path d="M6 20V4.5A1.5 1.5 0 0 1 7.5 3h9A1.5 1.5 0 0 1 18 4.5V20" fill="currentColor" fill-opacity=".14"/><path d="M3 20h18"/><circle cx="14.5" cy="12" r="1.2" fill="currentColor" stroke="none"/>',
    walk: '<circle cx="13.5" cy="4.5" r="2" fill="currentColor" fill-opacity=".25"/><path d="M10.5 21l2-5.5 3 2.5V21M8 13l2.5-3.5 3 1 2.5 2.5M9.5 15.5L7 20"/>',
    leaf: '<path d="M19.5 4.5C13 4.5 6 7.5 5 16c-.2 1.7.8 3 2.5 3 8.5-1 11.5-8 12-14.5z" fill="currentColor" fill-opacity=".18"/><path d="M5 19l8.5-8.5"/>',
    shield: '<path d="M12 2.8l7.5 3v5.7c0 4.9-3.2 8.9-7.5 9.9-4.3-1-7.5-5-7.5-9.9V5.8L12 2.8z" fill="currentColor" fill-opacity=".15"/><path d="M9 12l2.2 2.2L15.5 10"/>',
    siren: '<path d="M7 18v-5a5 5 0 0 1 10 0v5" fill="currentColor" fill-opacity=".2"/><path d="M5 18h14a1 1 0 0 1 1 1v1H4v-1a1 1 0 0 1 1-1z"/><path d="M12 3v2M4.5 7l1.5 1.5M19.5 7L18 8.5"/>',
    user: '<circle cx="12" cy="8" r="4" fill="currentColor" fill-opacity=".18"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/>',
    userPlus: '<circle cx="9.5" cy="8" r="3.5" fill="currentColor" fill-opacity=".18"/><path d="M3.5 19.5a6 6 0 0 1 12 0"/><path d="M19 8v6M16 11h6"/>',
    lock: '<rect x="5" y="11" width="14" height="9.5" rx="2.5" fill="currentColor" fill-opacity=".16"/><path d="M8 11V7.5a4 4 0 0 1 8 0V11"/>',
    key: '<circle cx="7.5" cy="15.5" r="3.5" fill="currentColor" fill-opacity=".18"/><path d="M10.2 13L19 4.2M16 7.2l2.5 2.5M18.5 4.7l2 2"/>',
    cpu: '<rect x="6" y="6" width="12" height="12" rx="2.5" fill="currentColor" fill-opacity=".15"/><rect x="9.5" y="9.5" width="5" height="5" rx="0.8" fill="currentColor" fill-opacity=".28"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>',
    wifi: '<path d="M2.5 9a14.5 14.5 0 0 1 19 0"/><path d="M5.8 12.6a10 10 0 0 1 12.4 0"/><path d="M9.2 16.2a5 5 0 0 1 5.6 0"/><circle cx="12" cy="19.5" r="1.4" fill="currentColor" stroke="none"/>',
    plug: '<path d="M12 22v-5"/><path d="M9 8V3M15 8V3"/><path d="M7 8h10v4a5 5 0 0 1-10 0V8z" fill="currentColor" fill-opacity=".18"/>',
    power: '<path d="M12 3v8"/><path d="M6.3 6.8a8 8 0 1 0 11.4 0"/>',
    plus: '<circle cx="12" cy="12" r="9" fill="currentColor" fill-opacity=".14"/><path d="M12 8v8M8 12h8"/>',
    trash: '<path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 13h10l1-13" fill="currentColor" fill-opacity=".12"/><path d="M10 11v6M14 11v6"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" fill="currentColor" fill-opacity=".15"/>',
    sliders: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3"/><circle cx="4" cy="12" r="2" fill="currentColor" fill-opacity=".22"/><circle cx="12" cy="10" r="2" fill="currentColor" fill-opacity=".22"/><circle cx="20" cy="14" r="2" fill="currentColor" fill-opacity=".22"/>',
    sun: '<circle cx="12" cy="12" r="4.2" fill="currentColor" fill-opacity=".24"/><path d="M12 2.2v2.2M12 19.6v2.2M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M2.2 12h2.2M19.6 12h2.2M4.9 19.1l1.6-1.6M17.5 6.5l1.6-1.6"/>',
    moon: '<path d="M20.5 14.5A8.5 8.5 0 1 1 9.5 3.5a6.8 6.8 0 0 0 11 11z" fill="currentColor" fill-opacity=".2"/>',
    wind: '<path d="M3 8h11a2.5 2.5 0 1 0-2.5-2.5"/><path d="M3 12h15.5a2.5 2.5 0 1 1-2.5 2.5"/><path d="M3 16h8a2 2 0 1 1-2 2"/>',
    activity: '<path d="M2 12h4l2.5-6.5L13 18.5l2.5-6.5H22"/>',
    thermometer: '<path d="M14 14.8V5a2 2 0 0 0-4 0v9.8a4 4 0 1 0 4 0z" fill="currentColor" fill-opacity=".18"/><circle cx="12" cy="17.5" r="1.6" fill="currentColor" stroke="none"/>',
    droplet: '<path d="M12 2.8s6.5 7 6.5 11.4a6.5 6.5 0 0 1-13 0C5.5 9.8 12 2.8 12 2.8z" fill="currentColor" fill-opacity=".22"/>',
    flame: '<path d="M12 2.5c3.5 3.8 6 7 6 10.5a6 6 0 1 1-12 0c0-2.1 1-4.3 2.5-6 .2 1.8 1.2 2.8 2.2 3-.6-2.5.1-5.2 1.3-7.5z" fill="currentColor" fill-opacity=".24"/>',
    radar: '<circle cx="12" cy="12" r="9" fill="currentColor" fill-opacity=".1"/><circle cx="12" cy="12" r="5"/><path d="M12 12l5.5-5.5"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/>',
    tv: '<rect x="3" y="6" width="18" height="12" rx="2.5" fill="currentColor" fill-opacity=".15"/><path d="M8 21h8M12 18v3M8 3l4 3 4-3"/>',
    terminal: '<rect x="3" y="4" width="18" height="16" rx="2.5" fill="currentColor" fill-opacity=".14"/><path d="M7 9.5l3.2 2.5L7 14.5M12.5 14.5h4.5"/>',
    barChart: '<path d="M3 20h18"/><rect x="5" y="11" width="3.5" height="6" rx="1" fill="currentColor" fill-opacity=".25"/><rect x="10.2" y="5.5" width="3.5" height="11.5" rx="1" fill="currentColor" fill-opacity=".25"/><rect x="15.5" y="8.5" width="3.5" height="8.5" rx="1" fill="currentColor" fill-opacity=".25"/>',
    pieChart: '<path d="M21 12A9 9 0 1 1 12 3v9z" fill="currentColor" fill-opacity=".18"/><path d="M21.2 9A9 9 0 0 0 15 2.8V9z" fill="currentColor" fill-opacity=".35"/>',
    grid: '<rect x="3" y="3" width="7.5" height="7.5" rx="1.8" fill="currentColor" fill-opacity=".22"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.8" fill="currentColor" fill-opacity=".12"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.8" fill="currentColor" fill-opacity=".12"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.8" fill="currentColor" fill-opacity=".3"/>',
    lineChart: '<path d="M3 3v18h18"/><path d="M6.5 15.5l4-4 3 2.5 5.5-6.5"/><circle cx="19" cy="7.5" r="1.5" fill="currentColor" stroke="none"/>',
    sparkles: '<path d="M12 2.8l1.8 4.8L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7-4.7-1.8 4.7-1.9L12 2.8z" fill="currentColor" fill-opacity=".22"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15z"/>',
    bell: '<path d="M18 8a6 6 0 1 0-12 0c0 7-3 8.5-3 8.5h18s-3-1.5-3-8.5" fill="currentColor" fill-opacity=".18"/><path d="M10.3 20a2 2 0 0 0 3.4 0"/>',
    bellOff: '<path d="M8.7 3.7A6 6 0 0 1 18 8c0 3 .7 5.2 1.5 6.6"/><path d="M6 8c0 7-3 8.5-3 8.5h13.5"/><path d="M10.3 20a2 2 0 0 0 3.4 0"/><path d="M3 3l18 18"/>',
    speaker: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor" fill-opacity=".2"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 6a8.5 8.5 0 0 1 0 12"/>',
    copy: '<rect x="9" y="9" width="11" height="11" rx="2" fill="currentColor" fill-opacity=".14"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M7 10l5 5 5-5M12 15V3"/>',
    check: '<circle cx="12" cy="12" r="9" fill="currentColor" fill-opacity=".16"/><path d="M8 12.3l2.8 2.8L16.2 9.5"/>',
    alert: '<path d="M10.3 3.8L2.2 18a1.8 1.8 0 0 0 1.6 2.7h16.4a1.8 1.8 0 0 0 1.6-2.7L13.7 3.8a1.9 1.9 0 0 0-3.4 0z" fill="currentColor" fill-opacity=".18"/><path d="M12 9.5v4.5"/><circle cx="12" cy="17" r="1" fill="currentColor" stroke="none"/>',
    arrowRight: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    arrowLeft: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
    logOut: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5M21 12H9"/>',
    layers: '<polygon points="12 2 2 7 12 12 22 7 12 2" fill="currentColor" fill-opacity=".22"/><path d="M2 12l10 5 10-5"/><path d="M2 17l10 5 10-5"/>',
    palette: '<circle cx="12" cy="12" r="9" fill="currentColor" fill-opacity=".15"/><circle cx="8.5" cy="10" r="1.3" fill="currentColor" stroke="none"/><circle cx="12" cy="8" r="1.3" fill="currentColor" stroke="none"/><circle cx="15.5" cy="10" r="1.3" fill="currentColor" stroke="none"/><path d="M16.5 14.5a2 2 0 0 1-2 2H13a1.5 1.5 0 0 0-1 2.6"/>',
    gauge: '<path d="M4.5 17A8.5 8.5 0 1 1 19.5 17" fill="currentColor" fill-opacity=".12"/><path d="M12 14l4-4"/><circle cx="12" cy="14" r="1.6" fill="currentColor" stroke="none"/>',
    bulb: '<path d="M8.5 14.5C7 13.3 6 11.5 6 9.5a6 6 0 1 1 12 0c0 2-1 3.8-2.5 5-.5.5-.8 1.2-.8 2H9.3c0-.8-.3-1.5-.8-2z" fill="currentColor" fill-opacity=".24"/><path d="M9 18.5h6M10 21h4"/>',
    bulbOff: '<path d="M8.5 14.5C7 13.3 6 11.5 6 9.5a6 6 0 0 1 9.5-4.8M18 9.5c0 2-1 3.8-2.5 5"/><path d="M9 18.5h6M10 21h4M3 3l18 18"/>',
    rainbow: '<path d="M3 18a9 9 0 0 1 18 0"/><path d="M6.5 18a5.5 5.5 0 0 1 11 0"/><path d="M10 18a2 2 0 0 1 4 0"/>',
    refresh: '<path d="M21 12a9 9 0 1 1-2.6-6.4"/><path d="M21 3v6h-6"/>',
    eye: '<path d="M2 12s3.8-6.5 10-6.5S22 12 22 12s-3.8 6.5-10 6.5S2 12 2 12z" fill="currentColor" fill-opacity=".14"/><circle cx="12" cy="12" r="2.8" fill="currentColor" fill-opacity=".3"/>',
    pause: '<rect x="6" y="4" width="4" height="16" rx="1" fill="currentColor" fill-opacity=".22"/><rect x="14" y="4" width="4" height="16" rx="1" fill="currentColor" fill-opacity=".22"/>',
    play: '<polygon points="6 4 20 12 6 20 6 4" fill="currentColor" fill-opacity=".24"/>'
  };

  function iconHtml(name, cls) {
    const body = ICONS[name] || ICONS.cpu;
    return `<svg class="ico ${cls || ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
  }

  function iconBadge(name, tone, size) {
    return `<span class="ibadge tone-${tone || 'blue'} ${size || ''}">${iconHtml(name, size === 'ib-lg' ? 'ico-lg' : 'ico')}</span>`;
  }

  global.UI_ICONS = ICONS;
  global.iconHtml = iconHtml;
  global.iconBadge = iconBadge;
})(window);
