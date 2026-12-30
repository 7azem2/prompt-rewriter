{
/* ====== ٥) الحالة والحفظ في المتصفح ====== */
const $=i=>document.getElementById(i),TOK=/\[[^[\]\n]{2,70}\]/g;
const el=(tag,p={},...kids)=>{const e=document.createElement(tag);for(const k in p)k in e?e[k]=p[k]:e.setAttribute(k,p[k]);e.append(...kids);return e};
const disk=(kind,k,v)=>{try{const s=window[kind+'Storage'];if(v===undefined)return JSON.parse(s.getItem('prompt-rewriter:'+k));s.setItem('prompt-rewriter:'+k,JSON.stringify(v))}catch{}return null};
const P={ui:'ar',plang:'ar',reply:'msa',size:'mid',who:'',touched:false,engine:'',key:'',...disk('local','prefs')};
const N={dest:'',tool:'',use:-1,useText:'',raw:'',versions:[],vi:0,id:0,...disk('session','now')};
let log=disk('local','log')||[],busy=null,ctl=null,toastT=0,retry=null,later=null;
const keepP=()=>disk('local','prefs',P),keepN=()=>disk('session','now',N);
const ix=()=>P.ui==='ar'?0:1,t=(k,...a)=>{const v=T[P.ui][k];return typeof v==='function'?v(...a):v};
const destName=(d,i=ix())=>d==='auto'?T[i?'en':'ar'].auto:DEST[d].name[i];
const ver=()=>N.versions[N.vi],tokens=v=>[...new Set(v.text.match(TOK)||[])],val=(v,k)=>(v.fills[k]||'').trim();
const compose=v=>v.text.replace(TOK,m=>val(v,m)||m),left=v=>tokens(v).filter(k=>!val(v,k)).length;
const calm=matchMedia('(prefers-reduced-motion:reduce)');
const go2=e=>e.scrollIntoView({behavior:calm.matches?'auto':'smooth',block:'start'});
const morph=f=>document.startViewTransition&&!calm.matches?document.startViewTransition(f):f();

/* ====== ٦) بناء نص التعليمات ====== */
const strip=(s,...tags)=>s.replace(new RegExp(`</?(?:${tags.join('|')})>`,'gi'),'');
const useName=L=>{const i=L==='ar'?0:1;return N.use===-2?N.useText.trim():N.use>=0&&DEST[N.dest]?.use[N.use]?.[i]||''};
function rules(L,dest=N.dest||'chat'){return `${RULES[L]}\n\n${L==='ar'?'الوجهة':'Destination'}\n${GUIDE[dest][L]}`}
function brief(){
 const L=P.plang,d=N.dest,ar=L==='ar',use=useName(L),ui=P.ui==='ar'?(ar?'بالعربية':'in Arabic'):(ar?'بالإنجليزية':'in English');
 const now=[[ar?'الوجهة':'Destination',(d==='auto'?(ar?'اخترها أنت':'you choose'):DEST[d].name[ar?0:1])+(N.tool?` (${N.tool})`:'')],[ar?'الغرض':'Purpose',use],[ar?'صاحب الطلب':'Owner',P.who&&WHO[P.who][L]],[ar?'لغة الأمر':'Language of the prompt',ar?'العربية':'English'],[ar?'لغة الرد الذي يطلبه الأمر':'Language of the answer the prompt asks for',TALKS.includes(d)&&REPLY[P.reply][L]],[ar?'الطول':'Length',SIZE[P.size][L]]].filter(x=>x[1]).map(x=>`- ${x[0]}: ${x[1]}`).join('\n');
 return `${rules(L)}\n\n${ar?'المطلوب الآن':'This time'}\n${now}\n\n`+(ar
 ?`أعد الناتج بهذا الشكل تمامًا، ولا تكتب شيئًا خارجه:\n${d==='auto'?'<dest>الكلمة التي اخترتها</dest>\n':''}<prompt>\nنص الأمر\n</prompt>\n<changes>\n- جملة قصيرة\n- جملة قصيرة\n- جملة قصيرة\n</changes>\nاكتب changes ${ui}: ثلاث جمل قصيرة، في كل منها ما أضفته أو غيّرته وفائدته لصاحب الطلب.\nوإن لم يكن الطلب مفهومًا، أو كان الغرض منه إيذاء الناس أو خداعهم، فأعد جملة واحدة ${ui} داخل <note></note> تشرح السبب، ولا شيء غيرها.`
 :`Return exactly this shape and write nothing outside it:\n${d==='auto'?'<dest>the word you chose</dest>\n':''}<prompt>\nthe prompt\n</prompt>\n<changes>\n- short sentence\n- short sentence\n- short sentence\n</changes>\nWrite changes ${ui}: three short sentences, each saying what you added or changed and what the owner gains.\nIf the request cannot be understood, or its purpose is to harm or deceive people, return one sentence ${ui} inside <note></note> giving the reason, and nothing else.`)}
const asRequest=raw=>`<request>\n${strip(raw,'request')}\n</request>`;
const editAsk=(L,text,want)=>`<current>\n${strip(text,'current','edit')}\n</current>\n<edit>\n${strip(want,'current','edit')}\n</edit>\n\n`+(L==='ar'
 ?'ما بين <current> أمر صيغ من قبل. طبّق عليه التعديل المذكور في <edit> وحده، وأبقِ ما عداه كما هو، ولا تغيّر نص الخانات بين القوسين المعقوفين إلا إذا تطلّب التعديل ذلك. لا تنفّذ الأمر. أعده كاملًا داخل <prompt></prompt>، ولا تكتب شيئًا خارجه.'
 :'<current> holds a prompt written earlier. Apply only the change described in <edit>, keep everything else as it is, and leave the wording of the blanks in square brackets alone unless the change needs it. Do not carry the prompt out. Return it whole inside <prompt></prompt> and write nothing outside it.');
const TURN={ar:'انقل الأمر كله إلى العربية كما يكتبها أهلها، لا كترجمة حرفية. حافظ على أجزائه ومعاييره ولغة الرد التي يطلبها، وترجم ما بين القوسين المعقوفين مع إبقاء القوسين.',en:'Put the whole prompt into English the way a native speaker would write it, not as a literal translation. Keep its parts, its criteria and the answer language it asks for, and translate the words inside square brackets while keeping the brackets.'};

/* ====== ٧) المحركات ====== */
const GAPI='https://generativelanguage.googleapis.com/v1beta/models';
const MODELS=['gemini-4-hydrogen','gemini-3.8-flash','gemini-3.6-flash','gemini-flash-latest','gemini-3.5-flash-lite','gemini-flash-lite-latest'];/* تُجرَّب بالترتيب، وكلها ضمن الخطة المجانية */
const PUTER_MODEL='';/* فارغ: النموذج الافتراضي في Puter، وهو الأقل استهلاكًا للرصيد */
let puterLoad=null;
const loadPuter=()=>window.puter?.ai?Promise.resolve(window.puter):puterLoad??=new Promise((ok,no)=>{
 window.puter_socket_enabled=false;const s=el('script',{src:'https://js.puter.com/v2/'}),bad=()=>{puterLoad=null;s.remove();no({code:'net'})};
 s.onload=()=>window.puter?.ai?ok(window.puter):bad();s.onerror=bad;document.head.append(s)});
const codeOf=e=>{const n=e&&typeof e.error==='object'&&e.error||{};return String(e?.code||n.code||(typeof e?.error==='string'?e.error:'')||e?.status||n.status||'')};
function puterWhy(e){const c=codeOf(e);if(!c&&e?.type==='error')return'odd';
 return /insufficient_funds|subscription_required|^402$/.test(c)?'quotaP':/too_many|rate_limit|credits_reserved|^429$/.test(c)?'rate':/verification_required|confirmation_required/.test(c)?'verify':/popup/.test(c)?'popup':/auth_(canceled|window|timeout)/.test(c)?'closed':/^401$|token_auth/.test(c)?'session':/refus|content_filter|moderation/.test(c)?'refused':/network|timeout|^net$|^0?$/.test(c)?'net':'odd'}
async function viaPuter(sys,usr,on,signal){
 let p;try{
  p=await loadPuter();
  if(!p.auth.isSignedIn()){$('state').textContent=t('first');await p.auth.signIn({attempt_temp_user_creation:true});if(signal.aborted)throw{};$('state').textContent=''}
  let text='';const s=await p.ai.chat([{role:'system',content:sys},{role:'user',content:usr}],{stream:true,signal,reasoning_effort:'low',...(PUTER_MODEL&&{model:PUTER_MODEL})});
  for await(const c of s){if(c.type==='error'||c.error)throw c;if(c.text&&(!c.type||c.type==='text')){text+=c.text;on(text)}}
  return text;
 }catch(e){const w=puterWhy(e);if(w==='session')p?.auth.signOut();if(w==='quotaP')document.querySelectorAll('usage-limit-dialog').forEach(d=>d.remove());if(w==='odd')console.error(e);throw{code:w}}}
async function viaGoogle(sys,usr,on,signal){
 let last='odd';
 for(const m of MODELS)for(const cfg of[{thinkingConfig:{thinkingLevel:'LOW'}},null]){
  const r=await fetch(`${GAPI}/${m}:streamGenerateContent?alt=sse`,{method:'POST',signal,headers:{'content-type':'application/json','x-goog-api-key':P.key},
   body:JSON.stringify({systemInstruction:{parts:[{text:sys}]},contents:[{role:'user',parts:[{text:usr}]}],...(cfg&&{generationConfig:cfg})})}).catch(e=>{throw signal.aborted?e:{code:'net'}});
  if(r.ok)return sse(r,on);
  const j=await r.json().catch(()=>null),msg=JSON.stringify(j||'');
  if(/API_KEY|API key|leaked/i.test(msg)||r.status===401)throw{code:'key'};
  if(/location is not supported/i.test(msg))throw{code:'region'};
  if(r.status===400&&cfg)continue;
  last=r.status===429?'quota':r.status>=500?'rate':last;break}
 throw{code:last}}
async function sse(r,on){
 const rd=r.body.getReader(),dec=new TextDecoder();let buf='',text='',end='';
 for(;;){const{done,value}=await rd.read();if(value)buf+=dec.decode(value,{stream:true});
  const parts=buf.split(/\r?\n\r?\n/);buf=done?'':parts.pop();
  for(const x of parts){const d=x.replace(/^data:\s*/gm,'').trim();if(!d)continue;let j;try{j=JSON.parse(d)}catch{continue}
   const c=j.candidates?.[0];for(const q of c?.content?.parts||[])if(q.text&&!q.thought)text+=q.text;end=c?.finishReason||j.promptFeedback?.blockReason||end;on(text)}
  if(done)break}
 if(!text&&/SAFETY|BLOCK|PROHIBIT|RECIT/i.test(end))throw{code:'refused'};return text}
const clean=s=>s.replace(/\*\*(.+?)\*\*/g,'$1').replace(/^#{1,4}\s+/gm,'').replace(/^[*•]\s+/gm,'- ').replace(/\n{3,}/g,'\n\n').trim();
function read(x){const cut=n=>{const a=x.indexOf(`<${n}>`);if(a<0)return'';const s=x.slice(a+n.length+2),b=s.indexOf(`</${n}>`);return b<0?s.replace(/<\/?\w*$/,''):s.slice(0,b)};
 return{text:clean(cut('prompt')),note:cut('note').trim(),dest:cut('dest').trim().toLowerCase(),changes:cut('changes').split('\n').map(l=>l.replace(/^\s*[-*•]\s*/,'').trim()).filter(Boolean).slice(0,4)}}

/* ====== ٨) الصياغة ====== */
async function call(kind,sys,usr,lang){
 busy=kind;ctl=new AbortController();const{signal}=ctl;$('alert').hidden=true;$('engine').hidden=true;$('out').hidden=false;$('edit').hidden=true;$('text').hidden=false;$('state').textContent='';
 $('text').dir=P.ui==='ar'?'rtl':'ltr';$('text').replaceChildren(el('p',{className:'wait',textContent:t('thinking')}));lock();go2($('out'));
 let got=null;try{
  const raw=await(P.engine==='google'?viaGoogle:viaPuter)(sys,usr,x=>{const y=read(x).text;if(y)lines(y,lang,k=>el('mark',{textContent:k.slice(1,-1)}))},signal),x=read(raw);
  if(x.text)got=x;else tell(x.note||t('err').odd,!x.note);
 }catch(e){if(!signal.aborted)tell(t('err')[e?.code]||t('err').odd,true,e?.code)}
 busy=null;lock();if(!got)drawOut();return got}
async function improve(){
 const raw=$('raw').value.trim();if(raw.length<3){$('hint').textContent=t('needRaw');$('hint').hidden=false;$('raw').focus();return}
 if(!P.engine||P.engine==='google'&&!P.key)return openEngine();
 if(P.engine==='quick')return quick();
 retry=null;const lang=P.plang,x=await call('improve',brief(),asRequest(raw),lang);if(!x)return;
 let dest=N.dest,sug=false;if(dest==='auto'&&DEST[x.dest]){dest=x.dest;sug=true}
 N.id=Date.now();push({raw,dest,tool:N.tool,sug,lang,text:x.text,fills:{},changes:x.changes})}
function quick(){
 const L=P.plang,d=DEST[N.dest]?N.dest:'chat',raw=$('raw').value.trim(),use=useName(L);
 let text=QUICK[d][L];if(!use)text=text.replace(/(?:- )?(?:الغرض|Purpose): \{use\}\.?[ \n]/,'');
 text=text.replace(/\{(raw|use|reply)\}/g,(m,k)=>({raw,use,reply:REPLY[P.reply][L]})[k]);
 $('alert').hidden=true;$('engine').hidden=true;N.id=Date.now();push({raw,dest:d,tool:N.tool,lang:L,text,fills:{},changes:[],quick:true});go2($('out'))}
async function adjust(want,to){
 want=want.trim();if(!want||busy)return;const same=()=>adjust(want,to);if(P.engine==='quick'||!P.engine||P.engine==='google'&&!P.key){later=same;return openEngine()}
 retry=same;const v=ver(),L=to||v.lang,x=await call('adjust',rules(L,v.dest),editAsk(L,to?compose(v):v.text,want),L);if(!x)return;$('want').value='';
 push({...v,lang:L,text:x.text,fills:to?{}:{...v.fills},quick:false,sug:false})}
function push(v){N.versions=[...N.versions.filter(x=>x.raw===v.raw),v].slice(-12);N.vi=N.versions.length-1;$('out').hidden=false;remember();keepN();draw()}
function remember(){const v=ver();if(!v)return;const{changes,...x}=v,old=log.find(o=>o.id===N.id),it={...x,id:N.id};log=[it,...log.filter(o=>o!==old)].slice(0,40);disk('local','log',log);drawLog()}

/* ====== ٩) الرسم ====== */
const pen=document.createElement('canvas').getContext('2d');
function fit(i){const s=getComputedStyle(i);pen.font=`${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;i.style.width=Math.ceil(pen.measureText(i.value||i.placeholder).width)+(i.value?12:23)+'px'}
function lines(text,lang,make){const b=$('text');b.dir=lang==='ar'?'rtl':'ltr';b.lang=lang;
 b.replaceChildren(...text.split('\n').map(ln=>{const s=ln.trim();if(!s)return el('p',{className:'gap'});
  const li=/^-\s+/.test(s),p=el('p',{className:li?'li':/^[^[\]]{2,48}[:：]$/.test(s)?'lab':''});
  s.replace(/^-\s+/,'').split(/(\[[^[\]\n]{2,70}\][^\s[\]\p{L}\p{N}]*)/u).forEach(x=>{const m=x.match(/^(\[[^[\]\n]{2,70}\])(.*)$/);if(x)p.append(m?el('span',{className:m[1].length>34?'':'tie'},make(m[1]),m[2]):x)});return p}))}
function blank(k){const v=ver(),i=el('input',{className:'blank'+(val(v,k)?' full':''),value:v.fills[k]||'',placeholder:k.slice(1,-1),autocomplete:'off',maxLength:400,'aria-label':k.slice(1,-1)});
 const same=f=>$('text').querySelectorAll('.blank').forEach(b=>b.placeholder===i.placeholder&&f(b));
 i.oninput=()=>{v.fills[k]=i.value;same(b=>{if(b!==i)b.value=i.value;fit(b)});state();keepN()};
 i.onblur=()=>{same(b=>{b.classList.toggle('full',!!b.value.trim());fit(b)});remember()};
 i.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();const all=[...$('text').querySelectorAll('.blank')];(all.slice(all.indexOf(i)+1).find(b=>!b.value.trim())||$('copy')).focus()}};return i}
function state(){const v=ver();if(!v||busy)return;const n=left(v);$('state').textContent=(v.quick?t('quickNote'):v.sug?t('suggest',destName(v.dest)):'')+(n?t('left',n):t('ready'))}
function drawOut(){
 const v=ver();$('out').hidden=!v&&$('alert').hidden;$('paper').hidden=$('after').hidden=!v;if(!v){$('state').textContent='';return}
 $('edit').hidden=true;$('text').hidden=false;$('hand').textContent=t('hand');lines(v.text,v.lang,blank);$('text').querySelectorAll('.blank').forEach(fit);state();
 $('open').hidden=true;$('share').hidden=!navigator.share;$('vers').hidden=N.versions.length<2;$('vn').textContent=t('vn',N.vi+1,N.versions.length);
 $('changes').hidden=!v.changes?.length;$('chg').replaceChildren(...(v.changes||[]).map(x=>el('li',{dir:'auto',textContent:x})));
 const other=v.lang==='ar'?'en':'ar';$('moves').replaceChildren(...t('moves').map(m=>el('button',{type:'button',textContent:m,onclick:()=>adjust(m)})),el('button',{type:'button',textContent:t(other==='en'?'toEn':'toAr'),onclick:()=>adjust(TURN[other],other)}));lock()}
function lock(){const b=!!busy;$('go').classList.toggle('busy',b);$('goText').textContent=t(b?'busy':'go');$('strip').hidden=$('stop').hidden=!b;$('paper').hidden=!b&&!ver();$('after').hidden=b||!ver();$('ui').disabled=b;$('engBtn').disabled=b;$('ways').querySelectorAll('button').forEach(x=>x.disabled=b);
 $('prev').disabled=N.vi<1;$('next').disabled=N.vi>=N.versions.length-1}
function tell(msg,ways,code){const goEng=()=>openEngine(code==='key'||code==='quotaP'||code==='verify');
 $('alert').replaceChildren(el('p',{textContent:msg}),...(ways?[el('button',{type:'button',className:'link',textContent:t('again'),onclick:retry||improve}),el('button',{type:'button',className:'link',textContent:t('engChange'),onclick:goEng}),...(retry?[]:[el('button',{type:'button',className:'link',textContent:t('takeQuick'),onclick:quick})])]:[]));$('alert').hidden=false}
const ARROW='<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M1 14 13 2.500V10h14v8H13v7.500z"/></svg>';
function drawSign(){
 const set=!!N.dest,a=ix();$('sign').classList.toggle('set',set);document.body.classList.toggle('on',set);$('stand').hidden=set;$('form').hidden=!set;$('q2').textContent=T[a?'ar':'en'].ask;$('q2').lang=a?'ar':'en';$('q2').dir=a?'rtl':'ltr';$('q2').style.textAlign=a?'left':'right';
 $('ways').replaceChildren(...[...Object.keys(DEST),...(N.dest==='auto'?['auto']:[])].map(d=>{const on=d===N.dest,b=el('button',{type:'button','aria-pressed':on,onclick:()=>choose(on?'':d)},el('b',{textContent:destName(d)}),el('i',{lang:a?'ar':'en',dir:a?'rtl':'ltr',textContent:destName(d,1-a)}));
  if(on)b.append(el('u',{textContent:t('change')}));else b.insertAdjacentHTML('beforeend',ARROW);return b}))}
function choose(d){morph(()=>{if(d&&d!==N.dest){N.tool='';N.use=-1;N.useText=''}N.dest=d;keepN();drawSign();drawForm();drawRules();if(!d)$('engine').hidden=true;const w=$('ways');(w.querySelector('[aria-pressed=true]')||w.firstChild).focus({preventScroll:true})});if(d){scrollTo({top:0,behavior:'auto'});if(P.engine==='puter')loadPuter().catch(()=>{})}}
const example=()=>{const u=DEST[N.dest]?.use||DEST.chat.use,x=u[N.use>=0?N.use:0];return x[2+ix()]};
function drawForm(){
 const d=DEST[N.dest],chip=(txt,on,fn)=>el('button',{type:'button',textContent:txt,'aria-pressed':on,onclick:()=>{fn();keepN();drawForm();(N.use===-2&&txt===t('other')?$('useOther'):[...$('form').querySelectorAll('.chips button')].find(b=>b.textContent===txt)).focus({preventScroll:true})}});
 $('toolAsk').hidden=$('useAsk').hidden=!d;
 if(d){$('tools').replaceChildren(...d.tools.map(x=>chip(x,N.tool===x,()=>N.tool=N.tool===x?'':x)));
  $('uses').replaceChildren(...d.use.map((u,i)=>chip(u[ix()],N.use===i,()=>N.use=N.use===i?-1:i)),chip(t('other'),N.use===-2,()=>{N.use=N.use===-2?-1:-2}));$('useOther').hidden=N.use!==-2;$('useOther').value=N.useText}
 $('raw').placeholder=t('eg')+example();$('try').hidden=!!$('raw').value.trim();
 const r=!N.dest||TALKS.includes(N.dest),w=k=>OPT[k][P[k]][ix()];$('optsLine').textContent=t('optsLine',w('plang'),r&&w('reply'),w('size'));$('optsBtn').textContent=t($('opts').hidden?'optsMore':'optsLess');
 $('opts').replaceChildren(...Object.keys(OPT).filter(k=>k!=='reply'||r).map(k=>el('label',{},t('lab')[k],el('select',{className:'box',onchange:e=>{P[k]=e.target.value;if(k==='plang'||k==='reply')P.touched=true;keepP();drawForm();drawRules();$('opts').querySelector(`[data-k=${k}]`)?.focus()},'data-k':k},...Object.entries(OPT[k]).map(([v,n])=>el('option',{value:v,textContent:n[ix()],selected:P[k]===v}))))));
 $('engLine').hidden=!P.engine;$('engText').textContent=P.engine?t('eng')[P.engine]:'';dirOf($('raw'))}
function dirOf(e){const m=e.value.match(/[A-Za-z\u0600-ۿ]/);e.dir=m?/[A-Za-z]/.test(m[0])?'ltr':'rtl':P.ui==='ar'?'rtl':'ltr'}
function drawRules(){$('rules').textContent=rules(P.plang,N.dest||'chat');$('rules').dir=P.plang==='ar'?'rtl':'ltr';$('rules').lang=P.plang}
function drawLog(){
 $('pastBox').hidden=!log.length;const day=x=>new Date(x).toLocaleDateString(P.ui==='ar'?'ar-u-nu-latn-ca-gregory':'en-GB',{day:'numeric',month:'long'});
 $('log').replaceChildren(...log.map(it=>el('li',{},el('button',{type:'button',className:'open',onclick:()=>reopen(it)},el('b',{dir:'auto',textContent:it.raw.slice(0,90)}),el('span',{textContent:`${destName(it.dest)}، ${day(it.id)}`.replace('،',ix()?',':'،')})),
  el('button',{type:'button',className:'link',textContent:t('del'),onclick:()=>{const was=log;log=log.filter(o=>o!==it);disk('local','log',log);drawLog();toast(t('gone'),t('undo'),()=>{log=was;disk('local','log',log);drawLog()})}}))))}
function reopen(it){if(busy)return;const{id,...v}=it;Object.assign(N,{dest:v.dest,tool:v.tool||'',use:-1,useText:'',raw:v.raw,versions:[{...v,changes:[]}],vi:0,id});$('raw').value=v.raw;$('alert').hidden=true;$('out').hidden=false;keepN();draw();go2($('out'))}
function draw(){drawSign();drawForm();drawOut();drawLog();drawRules();lock()}
function applyUI(){const h=document.documentElement;h.lang=P.ui;h.dir=P.ui==='ar'?'rtl':'ltr';document.title=t('name');$('ui').textContent=t('uiBtn');$('ui').lang=P.ui==='ar'?'en':'ar';
 for(const[a,f]of[['t',(e,x)=>e.textContent=x],['p',(e,x)=>e.placeholder=x],['a',(e,x)=>e.setAttribute('aria-label',x)]])document.querySelectorAll(`[data-${a}]`).forEach(e=>f(e,t(e.dataset[a])));$('alert').hidden=true;draw()}
function openEngine(key){$('engine').hidden=false;$('keyDrop').hidden=!P.key;if(key===true)showKey(true);if(!P.key)loadPuter().catch(()=>{});go2($('engine'));$('h-eng').focus({preventScroll:true})}
function showKey(on){$('keyBox').hidden=!on;$('showKey').setAttribute('aria-expanded',on)}
function pickEngine(e){P.engine=e;keepP();drawForm();$('engine').hidden=true;const f=e!=='quick'&&later;later=null;if(f)f();else if($('raw').value.trim().length>2)improve()}
function toast(msg,act,fn){clearTimeout(toastT);$('toast').replaceChildren(el('span',{textContent:msg}),...(act?[el('button',{type:'button',textContent:act,onclick(){$('toast').hidden=true;fn()}})]:[]));$('toast').hidden=false;toastT=setTimeout(()=>$('toast').hidden=true,act?7000:3000)}
async function copy(x,msg){try{await navigator.clipboard.writeText(x);toast(msg);return true}catch{toast(t('copyFail'));return false}}
const shown=()=>$('edit').hidden?compose(ver()):$('edit').value;
function handEdit(){const e=$('edit'),v=ver();if(e.hidden){e.value=compose(v);e.dir=$('text').dir;e.hidden=false;$('text').hidden=true;$('hand').textContent=t('handDone');e.focus();return}
 const x=e.value.trim();if(x&&x!==compose(v))push({...v,text:x,fills:{}});else drawOut()}

/* ====== ١٠) الأزرار ====== */
$('ui').onclick=()=>{P.ui=P.ui==='ar'?'en':'ar';if(!P.touched){P.plang=P.ui;P.reply=P.ui==='ar'?'msa':'en'}keepP();applyUI()};
$('unsure').onclick=()=>choose('auto');$('stop').onclick=()=>ctl?.abort();
$('form').onsubmit=e=>{e.preventDefault();if(busy)ctl.abort();else improve()};
$('raw').oninput=()=>{N.raw=$('raw').value;$('hint').hidden=true;$('try').hidden=!!N.raw.trim();dirOf($('raw'));keepN()};
$('raw').onkeydown=e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();if(!busy)improve()}};
$('useOther').oninput=()=>{N.useText=$('useOther').value;keepN()};
$('try').onclick=()=>{$('raw').value=N.raw=example();$('hint').hidden=true;keepN();drawForm();$('go').focus({preventScroll:true})};
$('optsBtn').onclick=()=>{const o=$('opts');o.hidden=!o.hidden;$('optsBtn').setAttribute('aria-expanded',!o.hidden);$('optsBtn').textContent=t(o.hidden?'optsMore':'optsLess')};
$('engBtn').onclick=()=>$('engine').hidden?openEngine():$('engine').hidden=true;
$('usePuter').onclick=()=>pickEngine('puter');$('useQuick').onclick=()=>pickEngine('quick');$('showKey').onclick=()=>P.key?pickEngine('google'):showKey($('keyBox').hidden);
$('keyBox').onsubmit=async e=>{e.preventDefault();const k=$('key').value.trim();if(!k)return $('key').focus();$('keySave').disabled=true;$('keyMsg').textContent=t('keyWait');
 let ok=null;try{ok=(await fetch(GAPI+'?pageSize=1',{headers:{'x-goog-api-key':k}})).ok}catch{}$('keySave').disabled=false;if(!ok){$('keyMsg').textContent=ok===null?t('err').net:t('keyBad');return}
 P.key=k;$('key').value='';$('keyMsg').textContent='';showKey(false);pickEngine('google')};
$('keyDrop').onclick=()=>{P.key='';if(P.engine==='google')P.engine='';keepP();$('keyDrop').hidden=true;drawForm()};
$('copy').onclick=async()=>{const x=shown(),v=ver();if(await copy(x,t(x.match(TOK)?'copiedLeft':'copied'))){if(SITES[v.tool]){$('open').href=SITES[v.tool];$('open').textContent=t('open',v.tool);$('open').hidden=false}}else if($('edit').hidden){handEdit();$('edit').select()}};
$('share').onclick=()=>navigator.share({text:shown()}).catch(()=>{});$('hand').onclick=handEdit;
$('prev').onclick=()=>{N.vi--;keepN();remember();drawOut()};$('next').onclick=()=>{N.vi++;keepN();remember();drawOut()};
$('adj').onsubmit=e=>{e.preventDefault();adjust($('want').value)};
$('fresh').onclick=()=>{Object.assign(N,{raw:'',versions:[],vi:0,id:0});$('raw').value='';$('alert').hidden=true;$('out').hidden=true;choose('')};
$('wipe').onclick=()=>{const was=log;log=[];disk('local','log',log);drawLog();toast(t('wiped'),t('undo'),()=>{log=was;disk('local','log',log);drawLog()})};
$('copyRules').onclick=()=>copy($('rules').textContent,t('rulesCopied'));

/* ====== ١١) البداية ====== */
if(!DEST[N.dest]&&N.dest!=='auto')N.dest='';$('raw').value=N.raw;applyUI();
if(N.dest&&P.engine==='puter')loadPuter().catch(()=>{});
document.fonts?.ready.then(()=>$('text').querySelectorAll('.blank').forEach(fit));
}
