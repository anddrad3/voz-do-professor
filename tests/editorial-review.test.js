import test from 'node:test';
import assert from 'node:assert/strict';
import {draftForReview, simpleLanguage} from '../shared/editorial-review.js';
test('explicação diferente da ementa, título, corpo e trecho oficial',()=>{
  for(const key of ['title','body','excerpt','ementa']){
    assert.equal(simpleLanguage({summary:' Educação integral.',[key]:'EDUCAÇÃO  INTEGRAL'}),'');
  }
  assert.equal(simpleLanguage({summary:'Explicação.',body:'Ato'}),'Explicação.');
});
test('revisão recusa títulos longos, resumos extensos e não tem efeito no registro',()=>{
 const item=Object.freeze({id:'id',sourceUrl:'https://example.org',revision:3});
 assert.throws(()=>draftForReview(item,{shortTitle:'um dois três quatro cinco seis sete oito nove'}));
 assert.throws(()=>draftForReview(item,{summary:'Uma. Duas. Três.'}));
 const draft=draftForReview(item,{summary:'Resumo.',status:'published'});
 assert.equal(draft.status,'Em revisão');
 assert.equal(item.summary,undefined);
});