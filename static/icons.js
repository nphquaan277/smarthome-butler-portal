/*
 * icons.js - Crisp inline SVG icon library for the Pastel-Blue Smart Home Portal.
 */
(function (global) {
  'use strict';

  const ICONS = {
    home: '<path d="M3 10.5L12 3l9 7.5"/><path d="M5.5 9.5V20h13V9.5"/><path d="M9.5 20v-5.5h5V20"/>',
    homePlus: '<path d="M3 10.5L12 3l9 7.5"/><path d="M5.5 9.5V20h7.5"/><path d="M18 14v6M15 17h6"/>',
    shield: '<path d="M12 3l7.5 3v5.5c0 4.8-3.2 8.8-7.5 9.8-4.3-1-7.5-5-7.5-9.8V6L12 3z"/><path d="M9 12l2 2 4-4"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/>',
    userPlus: '<circle cx="9.5" cy="8" r="3.5"/><path d="M3.5 19.5a6 6 0 0 1 12 0"/><path d="M19 8v6M16 11h6"/>',
    lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V7.5a4 4 0 0 1 8 0V11"/>',
    key: '<circle cx="7.5" cy="15.5" r="3.5"/><path d="M10.2 13L19 4.2M16 7.2l2.5 2.5M18.5 4.7l2 2"/>',
    cpu: '<rect x="6" y="6" width="12" height="12" rx="2"/><rect x="9.5" y="9.5" width="5" height="5" rx="0.5"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>',
    wifi: '<path d="M2.5 9a14.5 14.5 0 0 1 19 0"/><path d="M5.8 12.6a10 10 0 0 1 12.4 0"/><path d="M9.2 16.2a5 5 0 0 1 5.6 0"/><circle cx="12" cy="19.5" r="1.2" fill="currentColor" stroke="none"/>',
    plug: '<path d="M12 22v-5"/><path d="M9 8V3M15 8V3"/><path d="M7 8h10v4a5 5 0 0 1-10 0V8z"/>',
    power: '<path d="M12 3v8"/><path d="M6.3 6.8a8 8 0 1 0 11.4 0"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    trash: '<path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 13h10l1-13"/><path d="M10 11v6M14 11v6"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>',
    sliders: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M2 14h4M10 8h4M18 16h4"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon: '<path d="M20.5 14.5A8.5 8.5 0 1 1 9.5 3.5a6.8 6.8 0 0 0 11 11z"/>',
    wind: '<path d="M3 8h11a2.5 2.5 0 1 0-2.5-2.5"/><path d="M3 12h15.5a2.5 2.5 0 1 1-2.5 2.5"/><path d="M3 16h8a2 2 0 1 1-2 2"/>',
    activity: '<path d="M2 12h4l2.5-6.5L13 18.5l2.5-6.5H22"/>',
    thermometer: '<path d="M14 14.8V5a2 2 0 0 0-4 0v9.8a4 4 0 1 0 4 0z"/><circle cx="12" cy="17.5" r="1.5" fill="currentColor" stroke="none"/>',
    droplet: '<path d="M12 2.8s6.5 7 6.5 11.4a6.5 6.5 0 0 1-13 0C5.5 9.8 12 2.8 12 2.8z"/>',
    flame: '<path d="M12 2.5c3.5 3.8 6 7 6 10.5a6 6 0 1 1-12 0c0-2.1 1-4.3 2.5-6 .2 1.8 1.2 2.8 2.2 3-.6-2.5.1-5.2 1.3-7.5z"/>',
    radar: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><path d="M12 12l5.5-5.5"/><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/>',
    tv: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M8 21h8M12 18v3M8 3l4 3 4-3"/>',
    terminal: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9l3.5 3L7 15M12.5 15h4.5"/>',
    barChart: '<path d="M3 20h18"/><rect x="5" y="11" width="3.5" height="6" rx="0.8"/><rect x="10.2" y="6" width="3.5" height="11" rx="0.8"/><rect x="15.5" y="9" width="3.5" height="8" rx="0.8"/>',
    pieChart: '<path d="M21 12A9 9 0 1 1 12 3v9z"/><path d="M21.2 9A9 9 0 0 0 15 2.8V9z"/>',
    grid: '<rect x="3" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.5"/>',
    lineChart: '<path d="M3 3v18h18"/><path d="M7 15l4-4 3 2.5 5-6"/>',
    sparkles: '<path d="M12 3l1.6 4.4L18 9l-4.4 1.6L12 15l-1.6-4.4L6 9l4.4-1.6L12 3z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15z"/>',
    bell: '<path d="M18 8a6 6 0 1 0-12 0c0 7-3 8.5-3 8.5h18s-3-1.5-3-8.5"/><path d="M10.3 20a2 2 0 0 0 3.4 0"/>',
    bellOff: '<path d="M8.7 3.7A6 6 0 0 1 18 8c0 3 .7 5.2 1.5 6.6"/><path d="M6 8c0 7-3 8.5-3 8.5h13.5"/><path d="M10.3 20a2 2 0 0 0 3.4 0"/><path d="M3 3l18 18"/>',
    speaker: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 6a8.5 8.5 0 0 1 0 12"/>',
    door: '<path d="M5 20V4h10v16"/><path d="M3 20h18"/><circle cx="12.5" cy="12" r="1" fill="currentColor" stroke="none"/><path d="M15 7l4 1v12"/>',
    copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M7 10l5 5 5-5M12 15V3"/>',
    check: '<path d="M5 12.5l4.5 4.5L19.5 7"/>',
    alert: '<path d="M10.3 3.8L2.2 18a1.8 1.8 0 0 0 1.6 2.7h16.4a1.8 1.8 0 0 0 1.6-2.7L13.7 3.8a1.9 1.9 0 0 0-3.4 0z"/><path d="M12 9.5v4.5"/><circle cx="12" cy="17" r="0.9" fill="currentColor" stroke="none"/>',
    arrowRight: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    arrowLeft: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
    logOut: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5M21 12H9"/>',
    layers: '<polygon points="12 2 2 7 12 12 22 7 12 2"/><path d="M2 12l10 5 10-5"/><path d="M2 17l10 5 10-5"/>',
    palette: '<circle cx="12" cy="12" r="9"/><circle cx="8.5" cy="10" r="1.2" fill="currentColor" stroke="none"/><circle cx="12" cy="8" r="1.2" fill="currentColor" stroke="none"/><circle cx="15.5" cy="10" r="1.2" fill="currentColor" stroke="none"/><path d="M16.5 14.5a2 2 0 0 1-2 2H13a1.5 1.5 0 0 0-1 2.6"/>',
    gauge: '<path d="M12 14l4-4"/><path d="M4.5 17A8.5 8.5 0 1 1 19.5 17"/><circle cx="12" cy="14" r="1.5" fill="currentColor" stroke="none"/>',
    bulb: '<path d="M9 18h6M10 21h4"/><path d="M8.5 14.5C7 13.3 6 11.5 6 9.5a6 6 0 1 1 12 0c0 2-1 3.8-2.5 5-.5.5-.8 1.2-.8 2H9.3c0-.8-.3-1.5-.8-2z"/>',
    refresh: '<path d="M21 12a9 9 0 1 1-2.6-6.4"/><path d="M21 3v6h-6"/>',
    eye: '<path d="M2 12s3.8-6.5 10-6.5S22 12 22 12s-3.8 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="2.8"/>',
    pause: '<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>',
    play: '<polygon points="6 4 20 12 6 20 6 4"/>'
  };

  function iconHtml(name, cls) {
    const body = ICONS[name] || ICONS.cpu;
    return `<svg class="ico ${cls || ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
  }

  global.UI_ICONS = ICONS;
  global.iconHtml = iconHtml;
})(window);
