import test from 'node:test';
import assert from 'node:assert/strict';
import {otherCourse, schoolName, pointGroups} from '../src/modules/school-format.js';
test('Nomes sem alteração cadastral e distinção aproximada dos cursos',()=>{
  assert.equal(schoolName('EMEF MARIA DE JESUS II'),'EMEF Maria de Jesus II');
  assert.ok(otherCourse('ACADEMIA DE BALÉ'));
  assert.ok(otherCourse('AUTOESCOLA CENTRO'));
  assert.ok(!otherCourse('COLÉGIO JARDIM'));
});
test('Grupo se desfaz ao ampliar, endereços coincidentes continuam navegáveis',()=>{
  const rows=[1,2,3].map(id=>({lat:1,lng:id===3?2:1,id}));
  const project=([x,y])=>({x,y});
  const far=pointGroups(rows,8,project);
  assert.deepEqual([...far.values()].map(g=>g.ids),[[1,2,3]]);
  assert.ok([...far.values()][0].cluster);
  assert.deepEqual([...pointGroups(rows,15,project).values()].map(g=>g.ids),[[1,2],[3]]);
});