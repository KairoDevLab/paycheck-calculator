export function bindFormChanges(editor, update) {
  let pointerType = editor.ownerDocument.defaultView.matchMedia('(pointer: coarse)').matches ? 'touch' : '';
  editor.addEventListener('pointerdown', event => { pointerType = event.pointerType; });
  editor.addEventListener('keydown', () => { pointerType = ''; });

  editor.addEventListener('change', event => {
    const control = event.target;
    const path = control.dataset.path;
    if (!path || control.type === 'number' || control.type === 'text') return;

    const value = control.type === 'checkbox' ? control.checked : control.value;
    const touchPicker = control.tagName === 'SELECT' && (pointerType === 'touch' || pointerType === 'pen');
    // Refocusing the replacement select can reopen the native mobile picker.
    if (touchPicker) control.blur();
    update(path, value, control);
    if (!touchPicker) editor.querySelector('[data-path="'+path+'"]')?.focus({preventScroll:true});
  });
}
