import express from 'express';
import { resolve } from 'node:path';
const app = express();
app.use('/modules', express.static(resolve('src/modules/visual-effects')));
app.use('/public', express.static(resolve('public')));
app.get('/', (_, res) =>
  res
    .type('html')
    .send(
      `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/modules/cursor-swarm.css"><style>body{font:16px system-ui;margin:30px;background:#eee;color:#111;--bg:#eee;--text:#111;--card:white;--red:#b82c36}#fixture{max-width:600px}.card{background:white;border:1px solid #ddd;padding:20px;border-radius:15px;margin:20px 0}.tag{display:inline-block;background:#b82c36;color:white;padding:4px}button{padding:10px}#results{white-space:pre-wrap;background:#fff;padding:20px;border:1px solid #ddd}img{width:100px;height:100px}</style></head><body><h1>Cursor Swarm · testes locais</h1><button id="run">Executar verificações</button><button id="demo">Demonstrar construção</button><pre id="results">Aguardando execução.</pre><main id="fixture"><article class="card"><h2>Título com palavras e acentos</h2><p>Este texto contém uma <strong>ênfase real</strong> e um <a href="#fixture">link preservado</a>, sem ser reescrito.</p><img src="/public/instagram-profile.jpg" alt="Marca do projeto"><button type="button" id="control">Controle funcional</button><small class="tag">Educação</small></article><article class="card"><h2>Outro título</h2><p>Uma segunda seção serve para conferir a fila, os agentes e a restauração dos estilos.</p><input value="Texto previamente preenchido" aria-label="Campo de teste"></article></main><script type="module" src="/test.js"></script></body></html>`,
    ),
);
app.get('/test.js', (_, res) =>
  res.type('js').send(`import {CursorSwarm} from '/modules/cursor-swarm.js';
const root=document.querySelector('#fixture'),output=document.querySelector('#results');let current;
const wait=n=>new Promise(r=>setTimeout(r,n));const assert=(v,m)=>{if(!v)throw Error(m);output.textContent+='\\n✓ '+m;};
document.querySelector('#demo').onclick=()=>{current?.destroy();current=new CursorSwarm({root,mode:'whole-page',guides:true,speed:.6}).init();};
document.querySelector('#run').onclick=async()=>{output.textContent='Verificando…';const original=root.innerHTML,media=window.matchMedia;try{
 current=new CursorSwarm({root,mode:'whole-page',speed:4,guides:true,sparks:true,copyPaste:1,relocation:1}).init();assert(root.textContent===new DOMParser().parseFromString(original,'text/html').body.textContent,'Conteúdo textual original preservado');assert(document.querySelector('.cs-overlay').getAttribute('aria-hidden')==='true','Overlay ignorado por leitores de tela');assert(getComputedStyle(document.querySelector('.cs-overlay')).pointerEvents==='none','Overlay não intercepta controles');
 current.pause();assert(current.state==='paused','Pausa');current.resume();assert(current.state==='running','Retomada');await wait(1700);current.destroy();assert(root.innerHTML===original,'DOM e estilos restaurados exatamente após destroy');assert(!document.querySelector('.cs-overlay'),'Nenhum overlay residual');
 current=new CursorSwarm({root,mode:'whole-page',speed:.25}).init();document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}));assert(current.state==='stopped','Esc pula imediatamente');assert(root.innerHTML===original,'Esc restaura o HTML original');current.destroy();
 window.matchMedia=q=>q.includes('prefers-reduced-motion')?{matches:true,addEventListener(){},removeEventListener(){}}:media(q);current=new CursorSwarm({root}).init();current.buildAll();assert(!document.querySelector('.cs-overlay')&&root.innerHTML===original,'Movimento reduzido exibe conteúdo pronto');current.destroy();window.matchMedia=media;
 current=new CursorSwarm({root,mode:'whole-page',cursors:12,speed:4}).init();assert(current.agents.length===(innerWidth<=700?2:12),'Limite de cursores adaptado ao viewport');await wait(1600);current.stop({reveal:true});assert(root.innerHTML===original,'Interrupção não altera campos, links ou estilos');current.destroy();
 output.textContent+='\\nRESULTADO: todos os testes passaram.';
 }catch(e){current?.destroy();output.textContent+='\\nFALHA: '+e.message;}finally{window.matchMedia=media;}};`),
);
app.listen(3105, '127.0.0.1', () => console.log('Harness Cursor Swarm: http://127.0.0.1:3105'));
