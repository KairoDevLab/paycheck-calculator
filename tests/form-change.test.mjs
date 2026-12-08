import assert from 'node:assert/strict';
import test from 'node:test';
import { bindFormChanges } from '../dist/form-change.mjs';

test('touch selection dismisses before repaint and keyboard selection retains focus', () => {
  const listeners = new Map();
  const calls = [];
  const editor = {
    addEventListener: (name, listener) => listeners.set(name, listener),
    querySelector: () => ({focus: () => calls.push('focus replacement')}),
  };
  const control = {
    tagName:'SELECT', type:'select-one', dataset:{path:'frequency'}, value:'monthly',
    blur: () => calls.push('blur original'),
  };
  const change = () => listeners.get('change')({target:control});
  const view = {matchMedia: () => ({matches:true})};
  editor.ownerDocument = {defaultView:view};
  bindFormChanges(editor, (path,value) => calls.push([path,value]));

  change();
  assert.deepEqual(calls.splice(0), ['blur original',['frequency','monthly']]);
  listeners.get('keydown')({key:'ArrowDown'});
  change();
  assert.deepEqual(calls.splice(0), [['frequency','monthly'],'focus replacement']);
  listeners.get('pointerdown')({pointerType:'touch'});
  change();
  assert.deepEqual(calls, ['blur original',['frequency','monthly']]);
});
