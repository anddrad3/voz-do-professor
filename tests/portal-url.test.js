import { test } from 'node:test';
import assert from 'node:assert/strict';
import { portalBase } from '../shared/portal-url.js';

test('links públicos funcionam na raiz e na instalação original', () => {
  assert.equal(portalBase(), 'https://amerindia.alwaysdata.net/voz-do-professor/');
  const origin = 'https://vozdoprofessor.com.br';
  for (const path of ['', '/', undefined]) assert.equal(portalBase(origin, path), origin + '/');
  assert.equal(portalBase(origin, '/teste/'), origin + '/teste/');
  assert.throws(() => portalBase(origin, '//example.org'));
  assert.throws(() => portalBase(origin + '/login?x=1', '/'));
  assert.throws(() => portalBase('file:///'));
});
