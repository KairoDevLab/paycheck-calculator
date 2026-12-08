const first = '2025-01-01';
const last = '2026-12-31';
const pad = n => String(n).padStart(2, '0');
const iso = d => d.getFullYear() + '-' + pad(d.getMonth()+1) + '-' + pad(d.getDate());
const fromISO = value => new Date(value + 'T12:00:00');
const clamp = value => value < first ? first : value > last ? last : value;
const monthName = new Intl.DateTimeFormat('en-US', {month:'long'});
const dateName = new Intl.DateTimeFormat('en-US', {dateStyle:'full'});
const monthTitle = new Intl.DateTimeFormat('en-US', {month:'long',year:'numeric'});

export function readPayDate(text) {
  const us = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text.trim());
  const value = us ? us[3] + '-' + pad(us[1]) + '-' + pad(us[2]) : text.trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && clamp(value) === value &&
    iso(fromISO(value)) === value ? value : '';
}

function displayDate(value) {
  return readPayDate(value) ? value.slice(5,7) + '/' + value.slice(8) + '/' + value.slice(0,4) : '';
}

export function payDateField(value) {
  return '<div class="field"><label for="pay-date-entry">Pay date</label><div class="date-control">'+
    '<input id="pay-date-entry" type="text" required placeholder="MM/DD/YYYY" autocomplete="off" value="'+displayDate(value)+'">'+
    '<button type="button" class="calendar-trigger" aria-label="Choose pay date" aria-haspopup="dialog" aria-controls="pay-calendar">'+
    '<svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18"/></svg></button></div></div>';
}

export function installPayCalendar(editor, onChange) {
  const dialog = document.getElementById('pay-calendar');
  const heading = dialog.querySelector('[data-calendar="months"]');
  const grid = dialog.querySelector('.calendar-grid');
  let cursor, selected, months;

  function moveDate(days) {
    const next = fromISO(cursor);
    next.setDate(next.getDate() + days);
    cursor = clamp(iso(next));
  }

  function moveMonth(offset) {
    const date = fromISO(cursor);
    const next = new Date(date.getFullYear(), date.getMonth()+offset, 1, 12);
    const monthEnd = new Date(next.getFullYear(), next.getMonth()+1, 0).getDate();
    next.setDate(Math.min(monthEnd,date.getDate()));
    cursor = clamp(iso(next));
  }

  function draw(focusDay = false) {
    const date = fromISO(cursor);
    const year = date.getFullYear(), month = date.getMonth();
    heading.textContent = months ? String(year) : monthTitle.format(date);
    heading.setAttribute('aria-label', months ? 'Show days in '+monthTitle.format(date) : 'Choose month, '+heading.textContent);
    dialog.querySelector('.calendar-week').hidden = months;
    grid.classList.toggle('month-grid', months);
    dialog.querySelector('[data-calendar="previous"]').disabled = months ? year === 2025 : cursor.slice(0,7) === first.slice(0,7);
    dialog.querySelector('[data-calendar="next"]').disabled = months ? year === 2026 : cursor.slice(0,7) === last.slice(0,7);
    for (const [action,dir] of [['previous','Previous'],['next','Next']]) {
      dialog.querySelector('[data-calendar="'+action+'"]').setAttribute('aria-label',dir+(months?' year':' month'));
    }
    grid.replaceChildren();
    const start = new Date(year,month,1,12).getDay();
    const count = months ? 12 : new Date(year,month+1,0).getDate();
    for (let i=0;i<count;i++) {
      const day = months ? new Date(year,i,1,12) : new Date(year,month,i+1,12);
      const value = iso(day);
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.day = value;
      button.textContent = months ? monthName.format(day).slice(0,3) : String(i+1);
      button.setAttribute('aria-label',months ? monthTitle.format(day) : dateName.format(day));
      const chosen = months ? selected.slice(0,7) === value.slice(0,7) : selected === value;
      button.setAttribute('aria-pressed', String(chosen));
      if (!months && value === iso(new Date())) button.setAttribute('aria-current','date');
      if (!months && i===0) button.style.gridColumnStart = start+1;
      button.tabIndex = months || value===cursor ? 0 : -1;
      grid.append(button);
    }
    if (focusDay) grid.querySelector(months?'[data-day="'+cursor.slice(0,7)+'-01"]':'[data-day="'+cursor+'"]').focus({preventScroll:true});
  }

  function position() {
    const trigger = editor.querySelector('.date-control');
    if (!trigger || !dialog.open) return;
    const box = trigger.getBoundingClientRect();
    const space = 8;
    const left = Math.max(space,Math.min(box.right-dialog.offsetWidth,window.innerWidth-dialog.offsetWidth-space));
    const above = box.bottom+space+dialog.offsetHeight > window.innerHeight-space;
    const top = above ? Math.max(space,box.top-dialog.offsetHeight-space) : box.bottom+space;
    dialog.style.left = left+'px';
    dialog.style.top = Math.min(top,window.innerHeight-dialog.offsetHeight-space)+'px';
  }

  function open() {
    selected = readPayDate(editor.querySelector('#pay-date-entry').value);
    cursor = selected || clamp(iso(new Date()));
    months = false;
    dialog.querySelector('[data-calendar="today"]').disabled = !readPayDate(iso(new Date()));
    draw();
    dialog.showModal();
    position();
    grid.querySelector('[tabindex="0"]').focus({preventScroll:true});
  }

  function commit(value) {
    const input = editor.querySelector('#pay-date-entry');
    input.value = displayDate(value);
    input.dispatchEvent(new Event('input', {bubbles:true}));
    dialog.close();
  }

  editor.addEventListener('input', event => {
    const input = event.target;
    if (input.id !== 'pay-date-entry') return;
    const value = readPayDate(input.value);
    input.setCustomValidity(value ? '' : 'Enter a date in 2025 or 2026 as MM/DD/YYYY.');
    onChange(value);
  });
  editor.addEventListener('focusout', event => {
    const input=event.target;
    if (input.id === 'pay-date-entry' && readPayDate(input.value)) input.value=displayDate(readPayDate(input.value));
  });
  editor.addEventListener('click', event => {
    if (event.target.closest('.calendar-trigger')) open();
  });
  editor.addEventListener('keydown', event => {
    if (event.target.id==='pay-date-entry' && event.key==='ArrowDown') { event.preventDefault(); open(); }
  });
  dialog.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) {
      const box = dialog.getBoundingClientRect();
      if (event.target===dialog && (event.clientX<box.left || event.clientX>box.right || event.clientY<box.top || event.clientY>box.bottom)) dialog.close();
      return;
    }
    const action = button.dataset.calendar;
    if (action==='clear' || action==='today') return commit(action==='clear'?'':iso(new Date()));
    if (action==='close') return dialog.close();
    if (button.dataset.day && !months) return commit(button.dataset.day);
    if (button.dataset.day) { cursor=button.dataset.day; months=false; }
    else if (action==='months') months=!months;
    else moveMonth((action==='previous'?-1:1)*(months?12:1));
    draw(Boolean(button.dataset.day));
    position();
  });
  grid.addEventListener('keydown', event => {
    if (months) return;
    const offsets = {ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7};
    if (Object.hasOwn(offsets,event.key)) moveDate(offsets[event.key]);
    else if (event.key==='Home' || event.key==='End') moveDate((event.key==='Home'?0:6)-fromISO(cursor).getDay());
    else if (event.key==='PageUp' || event.key==='PageDown') moveMonth((event.key==='PageUp'?-1:1)*(event.shiftKey?12:1));
    else return;
    event.preventDefault(); draw(true); position();
  });
  dialog.addEventListener('close', () => editor.querySelector('.calendar-trigger')?.focus({preventScroll:true}));
  window.addEventListener('resize', position);
}
