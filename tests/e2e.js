// Prueba de punta a punta en Chromium: Inicio → robot automático → análisis → Historial → Robot.
// Las llamadas a ESPN pasan por curl (el navegador de pruebas no usa el proxy). Uso: node tests/e2e.js [AAAA-MM-DD] [liga]
const {chromium}=require('playwright'); const {execFile}=require('child_process'); const path=require('path');
// Por defecto, el próximo sábado (el robot solo analiza partidos que faltan por jugarse)
const nextSat=()=>{ const d=new Date(); d.setDate(d.getDate()+((6-d.getDay()+7)%7||7)); return d.toISOString().slice(0,10); };
const DAY=process.argv[2]||nextSat(), LG=process.argv[3]||'eng.1';
const viaCurl=r=>execFile('curl',['--silent','--show-error','--compressed','--max-time','30',r.request().url()],{maxBuffer:256e6},
  (e,out)=>e?r.fulfill({status:500,body:''}):r.fulfill({status:200,headers:{'access-control-allow-origin':'*','content-type':'application/json'},body:out}));
(async()=>{ const b=await chromium.launch(); const pg=await b.newPage({viewport:{width:400,height:860}}); const errs=[];
  await pg.route(/espn\.com/,viaCurl);
  await pg.route(/telegram\.org|googleapis|gstatic/,r=>r.fulfill({status:200,body:''}));
  pg.on('pageerror',e=>errs.push(e.message)); pg.on('console',m=>{ if(m.type()==='error') errs.push(m.text()); });
  const step=async(name,fn)=>{ try{ await fn(); console.log('OK   ',name); }catch(e){ console.log('FALLA',name,'·',e.message.split('\n')[0]); errs.push(name); } };
  await pg.goto('file://'+path.join(__dirname,'..','index.html'));
  await step('abre en Inicio',async()=>{ if(await pg.evaluate(()=>document.body.dataset.tab)!=='hoy') throw new Error('no abrió en Inicio'); });
  await step('carga partidos de la liga',async()=>{ await pg.selectOption('#autoLeague',LG); await pg.fill('#autoDate',DAY); await pg.dispatchEvent('#autoDate','change');
    await pg.waitForFunction(()=>document.querySelectorAll('#autoList .am').length>0,null,{timeout:150000}); });
  await step('robot analiza y recomienda',async()=>{ await pg.click('#btnAutoRun'); await pg.waitForFunction(()=>/Listo|No quedan/.test(document.getElementById('autoMsg').textContent),null,{timeout:300000});
    if(!/Listo/.test(await pg.textContent('#autoMsg'))) throw new Error(await pg.textContent('#autoMsg')); });
  await step('abre un análisis desde una recomendación',async()=>{ const sm=await pg.$('#autoRecs details.rgc > summary'); if(!sm) throw new Error('sin recomendaciones'); await sm.click(); const bt=await pg.$('#autoRecs details.rgc[open] button[data-aid]'); await bt.click();
    await pg.waitForFunction(()=>document.body.dataset.tab==='robot',null,{timeout:120000}); });
  await step('el análisis conserva cuotas y datos extra de ESPN',async()=>{ const z=await pg.evaluate(()=>({ou:!!current.m.ou,odds:!!current.m.odds,ev:!!current.m.ev,extra:current.m.home.cardsA!=null}));
    if(!z.ev||!z.extra) throw new Error(JSON.stringify(z)); if(!z.ou) console.log('      (este partido no trae línea de más/menos)'); });
  for(const v of ['analisis','lineas','partido']) await step('vista '+v,async()=>{ await pg.click(`#subNav [data-go="${v}"]`); if(await pg.evaluate(()=>document.body.dataset.tab)!==v) throw new Error('no cambió'); });
  await step('no duplica el pronóstico ya guardado',async()=>{ await pg.click('#subNav [data-go="robot"]'); if(!(await pg.isDisabled('#btnSave'))) throw new Error('el botón Guardar sigue activo'); });
  await step('Historial',async()=>{ await pg.click('[data-nav="historial"]'); if(!(await pg.$$('#history .hx')).length) throw new Error('vacío'); });
  await step('Robot',async()=>{ await pg.click('[data-nav="robot"]'); await pg.click('#subNav [data-go="rvm"]'); });
  await step('informe completo sin errores',async()=>{ const t=await pg.evaluate(()=>buildReport()); for(const k of ['INFORME DEL ROBOT','Total de equipos','8b. Aciertos']) if(t.indexOf(k)<0) throw new Error('falta '+k); });
  await step('pronóstico guardado sin cuotas se rehace cuando ESPN las publica',async()=>{
    const r=await pg.evaluate(async()=>{ const ev=autoDay.find(x=>x.state==='pre'&&x.odds); if(!ev) return {skip:1};
      const m=await buildInputs(ev); delete m.odds; delete m.ou; const res=robotCompute(m); state.history=state.history.filter(z=>!(z.inputs.ev&&z.inputs.ev.id===ev.id)); saveAutoPrediction(m,res);
      const x=state.history[0], before=x.robot.p1, nm=x.picks.every(pk=>pk.nm); const n=await refreshOdds();
      return {n,odds:!!x.inputs.odds,late:x.oddsLate,changed:x.robot.p1!==before,nm,nm2:x.picks.some(pk=>pk.nm)}; });
    if(r.skip) return; if(!(r.n>=1&&r.odds&&r.late&&r.nm&&!r.nm2)) throw new Error(JSON.stringify(r)); });
  // Partido terminado reciente (el robot revisa resultados de los últimos 30 días)
  const fin=await pg.evaluate(async()=>{ for(let k=1;k<=6;k++){ for(const lg of ['eng.1','esp.1','ita.1','ger.1','fra.1','bra.1','eng.2']){ try{ const L=await dayMatches(shiftDay(-k),lg); const e=L.find(x=>x.done&&!x.et); if(e) return {id:e.id,lg:e.lg,t:e.t,h:e.home.name,a:e.away.name,sh:e.home.score,sa:e.away.score}; }catch(_){} } } return null; });
  await step('registro automático de resultados (partido ya jugado)',async()=>{ if(!fin) throw new Error('no encontré un partido terminado reciente');
    const r=await pg.evaluate(async f=>{ const ev=(await dayMatches(localDate(new Date(f.t)),f.lg)).find(x=>x.id===f.id);
      const m=await buildInputs(ev); saveAutoPrediction(m,robotCompute(m)); while(settling) await new Promise(z=>setTimeout(z,200)); await autoSettle(); const x=state.history.find(z=>z.inputs.ev&&z.inputs.ev.id===f.id); return x&&x.actual; },fin);
    if(!r||r.h!==fin.sh||r.a!==fin.sa) throw new Error(JSON.stringify(r)+' esperado '+fin.sh+'-'+fin.sa); });
  await step('pronósticos antiguos sin vínculo: se buscan en ESPN y se registran solos; solo avisa lo que ESPN no tiene',async()=>{
    const r=await pg.evaluate(async f=>{ const base=state.history.find(z=>z.inputs.ev&&z.inputs.ev.id===f.id);
      const mk=(id,h,a,ko)=>{ const inp=JSON.parse(JSON.stringify(base.inputs)); delete inp.ev; delete inp.home.eid; delete inp.away.eid; inp.home.name=h; inp.away.name=a; inp.kickoff=ko; return {id,ts:Date.now(),date:ko.slice(0,10),inputs:inp,picks:base.picks,actual:null}; };
      const ko=localIso(Date.parse(f.t));
      state.history.unshift(mk('viejo1',f.h.toUpperCase(),f.a.toUpperCase(),ko), mk('inventado','Equipo Inventado','Otro Inventado',ko));
      while(settling) await new Promise(z=>setTimeout(z,200)); await autoSettle(); const v=state.history.find(z=>z.id==='viejo1'), w=state.history.find(z=>z.id==='inventado');
      return {viejo:v.actual, inv:!!w.noEspn, bar:document.getElementById('dueBar').hidden?'':document.getElementById('dueBar').textContent, n:state.history.filter(needsManual).length}; },fin);
    if(!r.viejo||r.viejo.h!==fin.sh||r.viejo.a!==fin.sa) throw new Error('el antiguo no se registró: '+JSON.stringify(r));
    if(!r.inv||r.n!==1||!/no está en ESPN/.test(r.bar)) throw new Error('aviso incorrecto: '+JSON.stringify(r)); });
  await pg.screenshot({path:path.join(__dirname,'.cache','e2e.png')});
  console.log(errs.length?'Errores: '+errs.join(' | '):'Sin errores en la página'); await b.close(); process.exit(errs.length?1:0); })();
