const editor = document.querySelector('[data-schedule-editor]');
const salary = editor.querySelector('input');
const currency = new Intl.NumberFormat('en-US', {style: 'currency', currency: 'USD'});

function updatePay() {
  const annual = salary.valueAsNumber;
  const biweekly = annual / 26;
  const semimonthly = annual / 24;
  const amounts = {annual, biweekly, semimonthly, twoBiweekly: 2 * biweekly, twoSemimonthly: 2 * semimonthly, threeBiweekly: 3 * biweekly};
  for (const cell of document.querySelectorAll('[data-pay]')) {
    cell.textContent = Number.isFinite(annual) && salary.validity.valid ? currency.format(amounts[cell.dataset.pay]) : '—';
  }
}

salary.addEventListener('input', updatePay);
updatePay();
editor.hidden = false;
