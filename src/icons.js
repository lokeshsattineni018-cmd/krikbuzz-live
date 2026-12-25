const I={
 bell:'<path d="M18.7 10a6.7 6.7 0 0 0-13.4 0c0 5.4-2.3 5.6-2.3 7a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1c0-1.4-2.3-1.6-2.3-7Z M10 21a3 3 0 0 0 4 0M12 2v1"/>',
 live:'<circle cx="12" cy="12" r="2.6" fill="currentColor" stroke="none"/><path d="M7.8 7.7a6 6 0 0 0 0 8.6m8.4-8.6a6 6 0 0 1 0 8.6M5 4.8a10 10 0 0 0 0 14.4M19 4.8a10 10 0 0 1 0 14.4"/>',
 score:'<rect x="3.3" y="4" rx="3" width="17.4" height="16.6"/><path d="M3.5 9.6h17M9 10v10M12.8 13.4h4.4M12.8 16.9h4.4"/>',
 target:'<path d="M20.65 10a9 9 0 1 1-6.6-6.7M16.9 11.5a5 5 0 1 1-4.3-4.44M12 12l5.6-5.6M17 7l.35-3.1L20 1.4l.2 2.45 2.5.18L20 6.7Z"/>',
 cup:'<path d="M6 3h12v5c0 4.8-2.5 8-6 8s-6-3.2-6-8ZM6 5H2c0 4.3 1.6 6.4 5 7m11-7h4c0 4.3-1.6 6.4-5 7m-5 4v5m-4 0h8"/>',
 chat:'<path d="M21 11.8a9 9 0 0 1-9.4 8.8c-1.6 0-2.9-.4-4.3-1L2.8 21l1.5-4.4A8.2 8.2 0 0 1 3 12a9 9 0 0 1 18-.2Z M7.8 12h.1m4.1 0h.1m4.1 0h.1"/>',
 ask:'<path stroke-width="2.35" d="M3 10v4m4.5-8v12M12 2.5v19M16.5 7v10M21 10v4"/>',
 right:'<path d="M9 6l6 6-6 6"/>',down:'<path d="M6 9l6 6 6-6"/>',
 up:'<path d="M6 15l6-6 6 6"/>',
 check:'<path stroke-width="2.6" d="m4 13 5 5L20 6"/>',
 arrow:'<path d="M3.8 12h16M13 5l7 7-7 7"/>',
 bat:'<path d="M15.5 5.3l3.4 3.4-12.7 13a1 1 0 0 1-1.6 0l-2.5-2.5a1 1 0 0 1 .2-1.6L15.5 5.3z" fill="currentColor"/><path stroke-width="2.75" d="M17 7l5-5"/>',
 ball:'<circle cx="12" cy="12" r="9"/><path d="M3.2 13.3c3-3.9 6.1-6.7 10.1-10.1m-7 16.3c3.4-5.3 7.4-9.3 13.2-13.2M10 20.7c3.7-4 6.7-7.4 10.7-10.7"/>',
 mic:'<rect x="8.5" y="2" width="7" height="13" rx="3.5"/><path d="M5 11.5a7 7 0 0 0 14 0M12 19v3M9 22h6"/>',
 send:'<path d="m21 3-7 18-3.4-7.6L3 10Z M10.6 13.4 21 3"/>',
 sync:'<path d="M4 9a8.5 8.5 0 0 1 14-3l2.4 3m.2-5v5h-5M20 15a8.5 8.5 0 0 1-14 3l-2.4-3M3.4 20v-5h5"/>',
 pin:'<path d="m3 21 6-6m-5-5 10 10c-.3-2.5.3-4.8 1.5-6.3l3.8-3.8 1.7.2L14 3l.1 1.7-3.8 3.8C8.9 9.6 6.3 10.5 4 10Z"/>',
 shield:'<path d="m12 2 8 3v6c0 5-3 8.4-8 11-5-2.6-8-6-8-11V5z M8.5 11.7l2.4 2.3 4.8-5"/>',
 lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2"/>',
 info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.3"/>',
 dots:'<path stroke-width="3" d="M5 12h.05M12 12h.05M19 12h.05"/>',
 plus:'<path d="M5 12h14M12 5v14"/>',
 time:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
 reply:'<path d="M3 10h10a7 7 0 0 1 7 7v2M9 4l-6 6 6 6"/>'
}
I.x='<path d="m6 6 12 12M6 18 18 6"/>'
I.play='<path d="M7.5 4.3 20 12 7.5 19.7Z" fill="currentColor" stroke-width="1"/>'
I.pause='<path d="M8 5v14M16 5v14" stroke-width="3.5"/>'
I.restart='<path d="M4 5v6h6M5 11a8 8 0 1 1 1 5"/>'
const icon=k=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[k]}</svg>`
