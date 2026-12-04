// Aviso diario por Telegram: el robot analiza los partidos del día y envía sus recomendaciones al chat del bot.
// Lo ejecuta GitHub Actions cada mañana (.github/workflows/aviso-diario.yml). Usa el mismo motor que la app (index.html).
// Variables: TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID (secretos del repositorio), TZ=America/Santiago.
// Sin token o sin chat solo imprime el mensaje (modo prueba). USE_CURL=1 descarga con curl (para probar detrás de un proxy).
const fs=require('fs'), path=require('path'), {execFile}=require('child_process');
const SRC=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const slice=(a,b)=>{ const i=SRC.indexOf(a), j=SRC.indexOf(b,i); if(i<0||j<0) throw new Error('marcador no encontrado: '+a); return SRC.slice(i,j); };
const APP_URL=process.env.APP_URL||'https://jonathancapa63-crypto.github.io/analista/';
const MAX_PARTIDOS=Number(process.env.MAX_PARTIDOS||12);

function curlJSON(url){ return new Promise((res,rej)=>execFile('curl',['--silent','--show-error','--compressed','--max-time','30',url],{maxBuffer:256e6},(e,out)=>{ if(e) return rej(e); try{ res(JSON.parse(out)); }catch(err){ rej(err); } })); }
async function fetchJSON(url){ for(let i=0;i<3;i++){ try{ const r=await fetch(url); if(!r.ok) throw new Error('HTTP '+r.status); return await r.json(); }catch(e){ if(i===2) throw e; await new Promise(z=>setTimeout(z,1500*(i+1))); } } }
const cache=new Map(), getter=process.env.USE_CURL?curlJSON:fetchJSON;
const getJSON=url=>{ if(!cache.has(url)){ const p=getter(url); cache.set(url,p); p.catch(()=>cache.delete(url)); } return cache.get(url); };

const code=`${slice('/*ENGINE*/','/*END*/')}
const localDate=d=>{ const z=d||new Date(); return z.getFullYear()+'-'+String(z.getMonth()+1).padStart(2,'0')+'-'+String(z.getDate()).padStart(2,'0'); };
let state={theta:Object.assign({},THETA0),cal:{},prof:{},comp:{},history:[]};
${slice('function robotCompute(m){','function analyze(m){')}
${slice("const ESPN='https://site.api.espn.com","/* ---------- Registro automático de resultados").replace(/function getJSON\(url,ttl\)\{[\s\S]*?return pr; \}/,'function getJSON(url){ return __get(url); }')}
return {dayMatches,buildInputs,robotCompute,pool,confOf,PICKNAMES,localDate};`;
const R=new Function('__get',code)(getJSON);

const esc=s=>String(s).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
const hhmm=iso=>{ const d=new Date(iso); return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0'); };
const pct=p=>Math.round(p*100)+'%', fair=p=>(1/p).toFixed(2);
function pickText(pk,hn,an){
  if(pk.st==='htr') return 'Resultado al descanso: '+(pk.r.length>1?{'1X':hn+' o empate','X2':an+' o empate','12':'no termina empatado'}[pk.r]:{'1':'gana '+hn,'X':'empate','2':'gana '+an}[pk.r]);
  return R.PICKNAMES[pk.st]+': '+(pk.o?'más de ':'menos de ')+pk.l.toFixed(1)+(pk.s==='home'?' ('+hn+')':pk.s==='away'?' ('+an+')':''); }

async function main(){
  const ds=R.localDate(), now=Date.now();
  const dia=new Date(ds+'T12:00').toLocaleDateString('es-CL',{weekday:'long',day:'numeric',month:'long'});
  const all=await R.dayMatches(ds);
  // Solo partidos que faltan por jugarse y con cuotas: son las ligas con mejor cobertura de datos, donde el robot es más preciso
  const evs=all.filter(m=>m.state==='pre'&&Date.parse(m.t)>now&&m.odds);
  console.log(`Partidos del día: ${all.length} · por jugarse con cuotas: ${evs.length}`);
  const items=[];
  await R.pool(evs,4,async ev=>{ try{ const m=await R.buildInputs(ev), res=R.robotCompute(m);
      const ps=res.picks.filter(pk=>R.confOf(pk.p)).sort((u,v)=>v.p-u.p).slice(0,3);
      if(ps.length) items.push({ev,hn:m.home.name,an:m.away.name,ps}); }catch(e){ console.log('  sin datos:',ev.home.name,'vs',ev.away.name,'·',e.message); } });
  items.sort((u,v)=>v.ps[0].p-u.ps[0].p);
  const top=items.slice(0,MAX_PARTIDOS).sort((u,v)=>Date.parse(u.ev.t)-Date.parse(v.ev.t));
  const head=`⚽ <b>Recomendaciones del robot · ${esc(dia)}</b>\nAnalizó ${evs.length} partidos con cuotas. ${top.length?`Estos son los ${top.length} con jugadas más seguras`:'Hoy no encontró jugadas con confianza alta o media'}.\n🟢 confianza alta (70%+) · 🟡 media (60–69%)\n`;
  const blocks=top.map(({ev,hn,an,ps})=>`\n<b>${esc(hn)} vs ${esc(an)}</b> · ${hhmm(ev.t)} · ${esc(ev.lname)}\n`+ps.map(pk=>`${pk.p>=0.7?'🟢':'🟡'} ${esc(pickText(pk,hn,an))} — ${pct(pk.p)} · cuota justa ${fair(pk.p)}`).join('\n'));
  const foot='\n\nApuesta solo si tu casa paga más que la cuota justa. Abre la app para ver el análisis completo y guardar los pronósticos.';
  // Telegram admite 4096 caracteres por mensaje: se divide si hace falta
  const msgs=[]; let cur=head; for(const b of blocks){ if((cur+b).length>3800){ msgs.push(cur); cur=''; } cur+=b; } msgs.push(cur+foot);
  const token=process.env.TELEGRAM_BOT_TOKEN, chat=process.env.TELEGRAM_CHAT_ID;
  if(!token||!chat){ console.log('\n(modo prueba: falta TELEGRAM_BOT_TOKEN o TELEGRAM_CHAT_ID)\n'); msgs.forEach(m=>console.log(m.replace(/<\/?b>/g,'')+'\n---')); return; }
  for(let i=0;i<msgs.length;i++){
    const body={chat_id:chat,text:msgs[i],parse_mode:'HTML',disable_web_page_preview:true};
    if(i===msgs.length-1) body.reply_markup={inline_keyboard:[[{text:'Abrir analista',web_app:{url:APP_URL}}]]};
    const r=await fetch(`https://api.telegram.org/bot${token}/sendMessage`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
    const j=await r.json(); if(!j.ok) throw new Error('Telegram rechazó el mensaje: '+(j.description||r.status)); }
  console.log(`Enviado: ${msgs.length} mensaje(s), ${top.length} partidos.`);
}
main().catch(e=>{ console.error('Error:',e.message); process.exit(1); });
