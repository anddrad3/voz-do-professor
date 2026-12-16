import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readLegacyVault, vaultSnapshot, canReadSnapshot } from '../src/modules/vault-snapshot.js';

test('preserva publicações salvas, sem restaurar relatos, pesquisas ou itens removidos', () => {
  const savedRecords = ['school', 'content', 'opportunity', 'story', 'survey', 'content'].map(
    (kind, n) => ({ kind, id: String(n), title: 'Item ' + n }),
  );
  const data = {
    favorites: ['0', '1', '2', '3', '4'],
    savedRecords,
    chats: [{ text: 'Consulta' }],
    profile: { city: 'Franca' },
  };
  const copy = readLegacyVault(JSON.stringify(data));
  assert.deepEqual(copy.savedRecords, savedRecords.slice(0, 3));
  assert.deepEqual(copy.favorites, data.favorites);
  assert.deepEqual(vaultSnapshot(copy), copy);
  const snapshot = vaultSnapshot(data);
  data.savedRecords[0].title = 'Outra versão';
  assert.deepEqual(copy, snapshot);
});

test('bloqueia migração com perdas ou registros inválidos antes da gravação', () => {
  for (const input of [
    { favorites: new Array(101).fill('id') },
    { chats: [null] },
    { savedRecords: [{}] },
    { savedRecords: new Array(101).fill({ id: 'id', kind: 'school' }) },
    { readAlerts: [null] },
    { chats: new Array(21).fill({ text: 't' }) },
    { favorites: [false] },
  ])
    assert.throws(() => readLegacyVault(JSON.stringify({ favorites: [], ...input })), /preservada/);
});

test('respeita controles separados para concursos, vagas e conteúdo privado', () => {
  const enabled = (key) => key === 'opportunity';
  assert.ok(canReadSnapshot({ kind: 'opportunity', type: 'Vaga' }, enabled));
  for (const type of ['Processo simplificado', 'Concurso público'])
    assert.equal(canReadSnapshot({ kind: 'opportunity', type }, enabled), false);
  for (const kind of ['story', 'survey', 'unknown'])
    assert.equal(
      canReadSnapshot({ kind }, () => true),
      false,
    );
});
