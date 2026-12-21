const search = document.querySelector('[data-state-search]');
const input = search.querySelector('input');
const groups = document.querySelectorAll('[data-state-group]');

const codes = new Set(Array.from(document.querySelectorAll('[data-state-code]'), state => state.dataset.stateCode.toLowerCase()));

function filterStates() {
  const query = input.value.trim().toLowerCase();
  let count = 0;
  for (const group of groups) {
    let matches = 0;
    for (const state of group.querySelectorAll('[data-state-code]')) {
      const matched = codes.has(query) ? state.dataset.stateCode.toLowerCase() === query :
        state.firstElementChild.textContent.toLowerCase().includes(query) || state.dataset.places?.toLowerCase().includes(query);
      state.hidden = !matched;
      if (matched) matches++;
    }
    group.hidden = matches === 0;
    count += matches;
  }
  search.querySelector('[role="status"]').textContent = !query ? '' : count === 0
    ? 'No match. Search for your work state to enter a local rate or amount.'
    : count + (count === 1 ? ' state found.' : ' states found.');
}

input.addEventListener('input', filterStates);
filterStates();
search.hidden = false;
