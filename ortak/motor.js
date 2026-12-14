/* =====================================================================
   MÜZİK ATÖLYESİ — ORTAK ÇEKİRDEK · motor.js (Master Template v4)
   Tüm seride aynı kalır. Sayfanın EN SONUNDA, konuya özel <script>'ten ÖNCE yüklenir:
     <script>window.PIANO_CONFIG = {...}; window.TEAMS_CONFIG = {...};</script>
     <script src="../ortak/motor.js"></script>
     <script> ...konuya özel kod... </script>
   Beklenen HTML kimlikleri: #eq #stopAll #fsBtn #pianoFab #steps #teams #pianoSheet #keys
                             #octDown #octUp #octLbl #nameTg #pianoClose #toast
   Konuya özel kod, ders akışını window.LessonFlow = buildSteps([...]) ile kaydeder.
   ===================================================================== */
"use strict";
const $ = (s, r=document) => r.querySelector(s);
const $$ = (s, r=document) => [...r.querySelectorAll(s)];
const el = (tag, cls, html) => { const e=document.createElement(tag); if(cls) e.className=cls; if(html!=null) e.innerHTML=html; return e; };
const sleep = ms => new Promise(r=>setTimeout(r,ms));
const NOTE_TR = ['Do','Do♯','Re','Re♯','Mi','Fa','Fa♯','Sol','Sol♯','La','Si♭','Si'];
const pc = m => ((m%12)+12)%12;
const noteName = m => NOTE_TR[pc(m)];
const ICON_CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12.5 9.5 18 20 6"/></svg>';
const ICON_PLAY = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.5v15l12.5-7.5z"/></svg>';
const ICON_STOP = '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="5.5" y="5.5" width="13" height="13" rx="2.8"/></svg>';
const ICON_STAR = c => `<svg viewBox="0 0 24 24"><path fill="${c}" d="M12 1.5l2.6 7.1 7.4.3-5.8 4.6 2 7.2L12 16.6l-6.2 4.1 2-7.2L2 8.9l7.4-.3z"/></svg>`;
const NOTE_COLOR = {0:'#FF5C72',2:'#FF9A3D',4:'#FFC23D',5:'#21C690',7:'#19B9B0',9:'#33B5FF',11:'#8A6BFF'}; // Do-Si renk kodları
const ICON_WIND = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"><path d="M3 8h10a3 3 0 1 0-3-3M3 12h15a3 3 0 1 1-3 3M3 16h7"/></svg>';
const rnd = n => Math.floor(Math.random()*n);
const pick = a => a[rnd(a.length)];
const shuffle = a => { a=[...a]; for(let i=a.length-1;i>0;i--){ const j=rnd(i+1); [a[i],a[j]]=[a[j],a[i]]; } return a; };
const clamp = (v,a,b) => Math.max(a,Math.min(b,v));
/* Palet değişkenini gerçek renge çevirir: cssColor('var(--rose)') → '#FF5C72' (SVG/inline renkler için) */
const cssVar = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const cssColor = v => { const m=/^var\((--[\w-]+)\)$/.exec(String(v).trim()); return m ? (cssVar(m[1])||v) : v; };

/* ---------- SES MOTORU (Web Audio API) ----------
   Tekil ses kanalı (Audio Lock): her oynatma bir "oturum"dur. Yeni oturum başlarken
   önceki oturum anında susturulur. Piyano tuşları ve geri bildirim sesleri ('ui') oturumdan bağımsızdır. */
const Audio = (() => {
  let ctx, master, revIn, ui, analyser, spec, noiseBuf, waveCache = {}, cur = null;
  const levels = { melody:1, acc:.6, fx:1, click:0, seq:1, breath:.8, tick:.35, metro:1, notes:1, perc:1 };
  function makeImpulse(sec=2.0, decay=3.2){
    const rate=ctx.sampleRate, len=Math.floor(rate*sec), buf=ctx.createBuffer(2,len,rate);
    for(let c=0;c<2;c++){ const d=buf.getChannelData(c); let lp=0;
      for(let i=0;i<len;i++){ const t=i/len; lp += (Math.random()*2-1 - lp)*0.35; d[i]=lp*Math.pow(1-t,decay)*(i<rate*0.012?i/(rate*0.012):1); } }
    return buf;
  }
  function init(){
    if(ctx){ if(ctx.state==='suspended') ctx.resume(); return ctx; }
    ctx = new (window.AudioContext||window.webkitAudioContext)({latencyHint:'interactive'});
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value=-16; comp.knee.value=18; comp.ratio.value=3.2; comp.attack.value=.004; comp.release.value=.22;
    analyser = ctx.createAnalyser(); analyser.fftSize=128; analyser.smoothingTimeConstant=.6; spec=new Uint8Array(analyser.frequencyBinCount);
    master = ctx.createGain(); master.gain.value=.85; master.connect(comp); comp.connect(analyser); analyser.connect(ctx.destination);
    const conv = ctx.createConvolver(); conv.buffer = makeImpulse();
    const revTone = ctx.createBiquadFilter(); revTone.type='lowpass'; revTone.frequency.value=5200;
    const wet = ctx.createGain(); wet.gain.value=.22;
    revIn = ctx.createGain(); revIn.connect(conv); conv.connect(revTone); revTone.connect(wet); wet.connect(master);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate*2, ctx.sampleRate);
    const nd=noiseBuf.getChannelData(0); for(let i=0;i<nd.length;i++) nd[i]=Math.random()*2-1;
    ui = ctx.createGain(); ui.connect(master); const us=ctx.createGain(); us.gain.value=.9; ui.connect(us); us.connect(revIn);
    return ctx;
  }
  function mkBus(dest, level){ const g=ctx.createGain(); g.gain.value=level; g.connect(dest); return g; }
  function begin(onStop){
    init(); stopAll();
    const out=ctx.createGain(); out.connect(master);
    const send=ctx.createGain(); send.gain.value=.9; out.connect(send); send.connect(revIn);
    cur = { out, send, buses:{}, nodes:[], timers:new Set(), rafs:new Set(), onStop };
    Bus.emit('transport', true);
    return cur;
  }
  /* MERKEZİ DURDURMA */
  function stopAll(){
    if(!cur) return;
    const s=cur; cur=null;
    const t=ctx.currentTime;
    s.out.gain.cancelScheduledValues(t); s.out.gain.setValueAtTime(s.out.gain.value,t); s.out.gain.linearRampToValueAtTime(0,t+.012);
    s.nodes.forEach(n=>{ try{ n.stop(t+.015); }catch(e){} });
    s.timers.forEach(id=>clearTimeout(id)); s.rafs.forEach(id=>cancelAnimationFrame(id));
    setTimeout(()=>{ try{ s.out.disconnect(); s.send.disconnect(); }catch(e){} Object.values(s.buses).forEach(b=>{ try{b.disconnect();}catch(e){} }); }, 40);
    s.onStop && s.onStop();
    Bus.emit('transport', false);
  }
  function later(fn, ms){ if(!cur) return null; const s=cur; const id=setTimeout(()=>{ s.timers.delete(id); fn(); }, ms); s.timers.add(id); return id; }
  function frame(fn){ if(!cur) return null; const s=cur; const id=requestAnimationFrame(ts=>{ s.rafs.delete(id); fn(ts); }); s.rafs.add(id); return id; }
  const wait = ms => new Promise(res=>later(res, ms));
  function track(busName, ...nodes){ if(cur && busName!=='ui') cur.nodes.push(...nodes); }
  function bus(name){
    init();
    if(name==='ui' || !cur) return ui;
    return cur.buses[name] || (cur.buses[name] = mkBus(cur.out, levels[name] ?? 1));
  }
  function setLevel(name, v){ levels[name]=v; if(cur && cur.buses[name]) cur.buses[name].gain.setTargetAtTime(v, ctx.currentTime, .05); }
  function pianoWave(m){
    const key = Math.max(2, Math.min(9, Math.round(m/12)));
    if(waveCache[key]) return waveCache[key];
    const N=24, re=new Float32Array(N+1), im=new Float32Array(N+1), bright=1+(key-5)*.12;
    for(let n=1;n<=N;n++) im[n] = Math.abs(Math.sin(Math.PI*n/7.3)) * Math.pow(n,-(1.05*bright)) * (n===1?1:.9);
    return waveCache[key] = ctx.createPeriodicWave(re, im);
  }
  const hz = m => 440*Math.pow(2,(m-69)/12);
  function piano(m, when, dur=null, vel=.8, busName='ui'){
    init();
    const t = when ?? ctx.currentTime, f = hz(m), out = bus(busName);
    const g = ctx.createGain(); g.gain.value=0;
    const lp = ctx.createBiquadFilter(); lp.type='lowpass'; lp.Q.value=.6;
    const o1=ctx.createOscillator(), o2=ctx.createOscillator(), o3=ctx.createOscillator();
    const w=pianoWave(m); o1.setPeriodicWave(w); o2.setPeriodicWave(w);
    o1.frequency.value=f; o2.frequency.value=f; o2.detune.value=3.2; o1.detune.value=-1.4;
    o3.type='sine'; o3.frequency.value=f; const g3=ctx.createGain(); g3.gain.value=.35;
    o1.connect(lp); o2.connect(lp); o3.connect(g3); g3.connect(lp); lp.connect(g); g.connect(out);
    const peak = .23*vel*(m<48?1.15:1);
    const sustainLen = Math.max(.8, 4.2*Math.pow(2,-(m-48)/18));
    lp.frequency.setValueAtTime(Math.min(18000, f*(5+vel*9)), t);
    lp.frequency.setTargetAtTime(Math.min(9000, f*2.4+200), t+.005, sustainLen*.25);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t+.005);
    g.gain.setTargetAtTime(peak*.42, t+.01, .09); g.gain.setTargetAtTime(.0001, t+.25, sustainLen);
    const nz=ctx.createBufferSource(); nz.buffer=noiseBuf;
    const bp=ctx.createBiquadFilter(); bp.type='bandpass'; bp.frequency.value=Math.min(5200, Math.max(900, f*4)); bp.Q.value=1.2;
    const ng=ctx.createGain(); ng.gain.setValueAtTime(.05*vel, t); ng.gain.exponentialRampToValueAtTime(.0001, t+.035);
    nz.connect(bp); bp.connect(ng); ng.connect(out); nz.start(t, Math.random()); nz.stop(t+.05);
    [o1,o2,o3].forEach(o=>o.start(t)); track(busName,o1,o2,o3,nz);
    if(dur!=null){ g.gain.setTargetAtTime(0, t+dur, .07); [o1,o2,o3].forEach(o=>o.stop(t+dur+.6)); return {release(){}}; }
    let done=false;
    return { release(){ if(done) return; done=true; const r=ctx.currentTime;
      try{ g.gain.cancelAndHoldAtTime(r); }catch(e){ g.gain.cancelScheduledValues(r); }
      g.gain.setTargetAtTime(0, r, .07); [o1,o2,o3].forEach(o=>o.stop(r+.6)); } };
  }
  /* Flüt tınısı: temel ses + yumuşak üst kısmi sesler, gecikmeli vibrato ve nefes sesi */
  function flute(m, when, dur=.6, vel=.8, busName='ui'){
    init(); const t=when??ctx.currentTime, f=hz(m), out=bus(busName), len=Math.max(.12,dur);
    const g=ctx.createGain(), lp=ctx.createBiquadFilter(); lp.type='lowpass'; lp.frequency.value=Math.min(9000,f*6); lp.Q.value=.4;
    const o1=ctx.createOscillator(), o2=ctx.createOscillator(), o3=ctx.createOscillator(), g2=ctx.createGain(), g3=ctx.createGain();
    o1.type='sine'; o2.type='sine'; o3.type='triangle'; o1.frequency.value=f; o2.frequency.value=f*2; o3.frequency.value=f; g2.gain.value=.16; g3.gain.value=.14;
    const lfo=ctx.createOscillator(), lg=ctx.createGain(), lg2=ctx.createGain(); lfo.frequency.value=5.2;
    lg.gain.setValueAtTime(0,t); lg.gain.linearRampToValueAtTime(f*.0055,t+Math.min(.35,len*.6)); lg2.gain.setValueAtTime(0,t); lg2.gain.linearRampToValueAtTime(f*.011,t+Math.min(.35,len*.6));
    lfo.connect(lg); lg.connect(o1.frequency); lfo.connect(lg2); lg2.connect(o2.frequency);
    o1.connect(lp); o2.connect(g2); g2.connect(lp); o3.connect(g3); g3.connect(lp); lp.connect(g); g.connect(out);
    const pk=.2*vel;
    g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(pk,t+.045); g.gain.linearRampToValueAtTime(pk*.86,t+.16);
    g.gain.setValueAtTime(pk*.86,t+Math.max(.17,len-.03)); g.gain.linearRampToValueAtTime(0,t+len+.07);
    const nz=ctx.createBufferSource(); nz.buffer=noiseBuf; nz.loop=true;
    const bp=ctx.createBiquadFilter(); bp.type='bandpass'; bp.frequency.value=Math.min(7000,f*2.2); bp.Q.value=.9;
    const ng=ctx.createGain(); ng.gain.setValueAtTime(0,t); ng.gain.linearRampToValueAtTime(.05*vel,t+.02); ng.gain.linearRampToValueAtTime(.012*vel,t+.1); ng.gain.setValueAtTime(.012*vel,t+len); ng.gain.linearRampToValueAtTime(0,t+len+.06);
    nz.connect(bp); bp.connect(ng); ng.connect(out);
    const end=t+len+.12; [o1,o2,o3,lfo].forEach(o=>{ o.start(t); o.stop(end); }); nz.start(t,Math.random()); nz.stop(end);
    track(busName,o1,o2,o3,lfo,nz);
    return { release(){} };
  }
  /* Nefes alma sesi (kısa "hhh") */
  function breath(when, len=.35, busName='breath'){
    init(); const t=when??ctx.currentTime;
    const n=ctx.createBufferSource(); n.buffer=noiseBuf;
    const bp=ctx.createBiquadFilter(); bp.type='bandpass'; bp.frequency.setValueAtTime(900,t); bp.frequency.linearRampToValueAtTime(1600,t+len); bp.Q.value=.8;
    const g=ctx.createGain(); g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(.11,t+len*.6); g.gain.linearRampToValueAtTime(0,t+len);
    n.connect(bp); bp.connect(g); g.connect(bus(busName)); n.start(t,Math.random()); n.stop(t+len+.05); track(busName,n);
  }
  /* İnsan sesi (vokal) tınısı: üçgen + yumuşak testere kaynak → "Aaa"/"Ooo" formant süzgeçleri
     → düşük geçiren süzgeç; gecikmeli hafif vibrato ve ince nefes sesi.
     o.male: erkek sesi ("Ooo", daha koyu formantlar) · o.child: çocuk sesi (daha parlak) */
  function voice(m, when, dur=.8, vel=.8, o={}, busName='ui'){
    init(); const t=when??ctx.currentTime, f=hz(m), out=bus(busName), len=Math.max(.15,dur);
    const male=!!o.male, child=!!o.child, sc=child?1.16:male?.92:1.04;
    const FM=(o.vowel||(male?'o':'a'))==='o' ? [[470,1,5],[830,.5,6],[2800,.15,8]] : [[790,1,5],[1180,.55,6],[2900,.17,8]];
    const o1=ctx.createOscillator(), o2=ctx.createOscillator();
    o1.type='sawtooth'; o2.type='triangle'; o1.frequency.value=f; o2.frequency.value=f; o1.detune.value=-3; o2.detune.value=3;
    const g1=ctx.createGain(), g2=ctx.createGain(); g1.gain.value=.3; g2.gain.value=.8;
    const src=ctx.createGain(); o1.connect(g1); g1.connect(src); o2.connect(g2); g2.connect(src);
    const lfo=ctx.createOscillator(), lg=ctx.createGain(); lfo.frequency.value=o.rate||(child?6:male?4.9:5.5);
    const vd=Math.min(.28,len*.35);
    lg.gain.setValueAtTime(0,t); lg.gain.setValueAtTime(0,t+vd); lg.gain.linearRampToValueAtTime(f*(child?.008:.011),t+vd+.35);
    lfo.connect(lg); lg.connect(o1.frequency); lg.connect(o2.frequency);
    const sum=ctx.createGain();
    FM.forEach(([fr,a,q])=>{ const bp=ctx.createBiquadFilter(); bp.type='bandpass'; bp.frequency.value=fr*sc; bp.Q.value=q;
      const gg=ctx.createGain(); gg.gain.value=a*2.3; src.connect(bp); bp.connect(gg); gg.connect(sum); });
    const body=ctx.createBiquadFilter(); body.type='lowpass'; body.frequency.value=Math.min(2600,f*2.6); body.Q.value=.5;
    const bg=ctx.createGain(); bg.gain.value=.55; src.connect(body); body.connect(bg); bg.connect(sum);
    const lp=ctx.createBiquadFilter(); lp.type='lowpass'; lp.frequency.value=child?5200:4200; lp.Q.value=.3;
    const g=ctx.createGain(); sum.connect(lp); lp.connect(g); g.connect(out);
    const pk=.19*vel*(m<50?1.3:1), at=Math.min(.09,len*.3);
    g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(pk,t+at);
    g.gain.setValueAtTime(pk,t+Math.max(at+.01,len-.06)); g.gain.linearRampToValueAtTime(0,t+len+.12);
    const nz=ctx.createBufferSource(); nz.buffer=noiseBuf; nz.loop=true;
    const nb=ctx.createBiquadFilter(); nb.type='bandpass'; nb.frequency.value=2600*sc; nb.Q.value=.8;
    const ng=ctx.createGain(); ng.gain.setValueAtTime(0,t); ng.gain.linearRampToValueAtTime(.012*vel,t+at); ng.gain.setValueAtTime(.012*vel,t+len); ng.gain.linearRampToValueAtTime(0,t+len+.1);
    nz.connect(nb); nb.connect(ng); ng.connect(out);
    const end=t+len+.2; [o1,o2,lfo].forEach(x=>{ x.start(t); x.stop(end); }); nz.start(t,Math.random()); nz.stop(end);
    track(busName,o1,o2,lfo,nz);
    return { release(){} };
  }
  function bell(m, t, len=.9, lvl=.12, busName='ui'){
    init(); t=t??ctx.currentTime; const f=hz(m), out=bus(busName);
    [[1,1],[2.76,.35],[5.4,.12]].forEach(([r,a])=>{ const o=ctx.createOscillator(), g=ctx.createGain(); o.type='sine'; o.frequency.value=f*r;
      g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(lvl*a,t+.004); g.gain.exponentialRampToValueAtTime(.0001,t+len*(r>2?.4:1));
      o.connect(g); g.connect(out); o.start(t); o.stop(t+len+.05); track(busName,o); });
  }
  function click(when, accent=false, busName='seq'){
    init(); const t=when??ctx.currentTime;
    const o=ctx.createOscillator(), g=ctx.createGain(); o.type='sine'; o.frequency.value=accent?1760:1180;
    g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(accent?.5:.3,t+.002); g.gain.exponentialRampToValueAtTime(.0001,t+.06);
    o.connect(g); g.connect(bus(busName)); o.start(t); o.stop(t+.08); track(busName,o);
  }
  function hiss(when, len, lvl=.1, busName='seq'){
    init(); const t=when??ctx.currentTime;
    const n=ctx.createBufferSource(); n.buffer=noiseBuf; n.loop=true;
    const hp=ctx.createBiquadFilter(); hp.type='highpass'; hp.frequency.value=4200;
    const g=ctx.createGain(); g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(lvl,t+.25); g.gain.linearRampToValueAtTime(lvl*.7,t+len-.6); g.gain.linearRampToValueAtTime(0,t+len);
    n.connect(hp); hp.connect(g); g.connect(bus(busName)); n.start(t); n.stop(t+len+.05); track(busName,n);
  }
  function pad(midis, when, len, lvl=.07, busName='seq'){
    init(); const t=when??ctx.currentTime;
    midis.forEach(m=>{ const o=ctx.createOscillator(), o2=ctx.createOscillator(), lp=ctx.createBiquadFilter(), g=ctx.createGain();
      o.type='triangle'; o2.type='sine'; o.frequency.value=hz(m); o2.frequency.value=hz(m); o2.detune.value=7; lp.type='lowpass'; lp.frequency.value=1400;
      g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(lvl,t+Math.min(.25,len*.3)); g.gain.setValueAtTime(lvl,t+len*.7); g.gain.linearRampToValueAtTime(0,t+len);
      o.connect(lp); o2.connect(lp); lp.connect(g); g.connect(bus(busName)); o.start(t); o2.start(t); o.stop(t+len+.05); o2.stop(t+len+.05); track(busName,o,o2); });
  }
  /* Yavaşça yükselen/alçalan dolgu (nefes çarkı) */
  function swell(midis, when, len, lvl=.06, shape='up', busName='seq'){
    init(); const t=when??ctx.currentTime;
    midis.forEach(m=>{ const o=ctx.createOscillator(), g=ctx.createGain(); o.type='sine'; o.frequency.value=hz(m);
      if(shape==='up'){ g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(lvl,t+len*.92); g.gain.linearRampToValueAtTime(0,t+len); }
      else if(shape==='down'){ g.gain.setValueAtTime(lvl,t); g.gain.linearRampToValueAtTime(0,t+len); }
      else { g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(lvl,t+.3); g.gain.setValueAtTime(lvl,t+len-.3); g.gain.linearRampToValueAtTime(0,t+len); }
      o.connect(g); g.connect(bus(busName)); o.start(t); o.stop(t+len+.05); track(busName,o); });
  }
  function success(){
    init(); const t=ctx.currentTime+.01;
    [[72,0],[76,.08],[79,.16],[84,.26]].forEach(([m,d])=>piano(m,t+d,.45,.6,'ui'));
    bell(91,t+.26,.9,.07); bell(96,t+.36,.8,.05);
  }
  function fanfare(){
    init(); const t=ctx.currentTime+.01;
    [[67,0,.18],[72,.18,.18],[76,.36,.18],[79,.54,.7]].forEach(([m,d,l])=>{ piano(m,t+d,l,.7,'ui'); piano(m-12,t+d,l,.4,'ui'); });
    [55,60,64].forEach(m=>piano(m,t+.54,.9,.45,'ui'));
    bell(91,t+.6,1.1,.06); bell(98,t+.75,1,.04);
  }
  function oops(){
    init(); const t=ctx.currentTime+.01;
    [[76,0],[71,.13]].forEach(([m,d])=>{ const o=ctx.createOscillator(), g=ctx.createGain();
      o.type='triangle'; o.frequency.setValueAtTime(hz(m)*1.04,t+d); o.frequency.exponentialRampToValueAtTime(hz(m)*.94,t+d+.18);
      g.gain.setValueAtTime(0,t+d); g.gain.linearRampToValueAtTime(.16,t+d+.01); g.gain.exponentialRampToValueAtTime(.0001,t+d+.26);
      o.connect(g); g.connect(ui); o.start(t+d); o.stop(t+d+.3); });
  }
  /* Rüzgâr / hışırtı efekti */
  function whoosh(when, len=.55, lvl=.16, busName='fx'){
    init(); const t=when??ctx.currentTime;
    const n=ctx.createBufferSource(); n.buffer=noiseBuf;
    const bp=ctx.createBiquadFilter(); bp.type='bandpass'; bp.Q.value=.9;
    bp.frequency.setValueAtTime(500,t); bp.frequency.exponentialRampToValueAtTime(2400,t+len*.55); bp.frequency.exponentialRampToValueAtTime(900,t+len);
    const g=ctx.createGain(); g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(lvl,t+len*.4); g.gain.linearRampToValueAtTime(0,t+len);
    n.connect(bp); bp.connect(g); g.connect(bus(busName)); n.start(t, Math.random()); n.stop(t+len+.05); track(busName,n);
  }
  /* Ritim vuruşu: tahta blok + gövde (metronom / perküsyon) */
  function wood(when, accent=false, busName='metro'){
    init(); const t=when??ctx.currentTime, out=bus(busName);
    const o=ctx.createOscillator(), g=ctx.createGain(); o.type='triangle'; const f=accent?1320:960;
    o.frequency.setValueAtTime(f*1.25,t); o.frequency.exponentialRampToValueAtTime(f,t+.012);
    g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(accent?.42:.3,t+.002); g.gain.exponentialRampToValueAtTime(.0001,t+.09);
    o.connect(g); g.connect(out); o.start(t); o.stop(t+.12);
    const b=ctx.createOscillator(), bg=ctx.createGain(); b.type='sine'; b.frequency.setValueAtTime(accent?190:150,t); b.frequency.exponentialRampToValueAtTime(70,t+.1);
    bg.gain.setValueAtTime(accent?.5:.34,t); bg.gain.exponentialRampToValueAtTime(.0001,t+.12); b.connect(bg); bg.connect(out); b.start(t); b.stop(t+.14);
    const n=ctx.createBufferSource(); n.buffer=noiseBuf; const bp=ctx.createBiquadFilter(); bp.type='bandpass'; bp.frequency.value=accent?3400:2600; bp.Q.value=2.5;
    const ng=ctx.createGain(); ng.gain.setValueAtTime(accent?.35:.22,t); ng.gain.exponentialRampToValueAtTime(.0001,t+.03);
    n.connect(bp); bp.connect(ng); ng.connect(out); n.start(t,Math.random()); n.stop(t+.05);
    track(busName,o,b,n);
  }
  /* Marimba tınısı: temel + 4. ve 10. kısmi + tokmak sesi */
  function marimba(m, when, dur=.5, vel=.9, busName='notes'){
    init(); const t=when??ctx.currentTime, f=hz(m), out=bus(busName);
    const dec=Math.max(.2, Math.min(.65, 1.1*Math.pow(2,-(m-60)/14)));
    [[1,1,dec],[3.93,.3,dec*.35],[9.2,.08,dec*.12]].forEach(([r,a,d])=>{ const o=ctx.createOscillator(), g=ctx.createGain(); o.type='sine'; o.frequency.value=f*r;
      g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(.34*vel*a,t+.003); g.gain.setTargetAtTime(0,t+.004,d/3);
      o.connect(g); g.connect(out); o.start(t); o.stop(t+d*2.6+.1); track(busName,o); });
    const n=ctx.createBufferSource(); n.buffer=noiseBuf; const lp=ctx.createBiquadFilter(); lp.type='lowpass'; lp.frequency.value=2200;
    const ng=ctx.createGain(); ng.gain.setValueAtTime(.12*vel,t); ng.gain.exponentialRampToValueAtTime(.0001,t+.018);
    n.connect(lp); lp.connect(ng); ng.connect(out); n.start(t,Math.random()); n.stop(t+.03); track(busName,n);
  }
  /* Alkış */
  function clap(when, busName='notes'){
    init(); const t=when??ctx.currentTime, out=bus(busName);
    const n=ctx.createBufferSource(); n.buffer=noiseBuf; const bp=ctx.createBiquadFilter(); bp.type='bandpass'; bp.frequency.value=1250; bp.Q.value=.9;
    const g=ctx.createGain(); g.gain.setValueAtTime(0,t);
    [0,.011,.022].forEach(d=>{ g.gain.setValueAtTime(.55,t+d); g.gain.exponentialRampToValueAtTime(.06,t+d+.009); });
    g.gain.setValueAtTime(.5,t+.033); g.gain.exponentialRampToValueAtTime(.0001,t+.2);
    n.connect(bp); bp.connect(g); g.connect(out); n.start(t,Math.random()); n.stop(t+.22); track(busName,n);
  }
  /* Ksilofon tınısı: tahta çubuğun kısmi sesleri + yumuşak tokmak vuruşu */
  function xylo(m, when, dur=.6, vel=.8, busName='ui'){
    init(); const t=when??ctx.currentTime, f=hz(m), out=bus(busName);
    const len=Math.max(.55, Math.min(1.7, (dur||.6)+.55));
    [[1,1,len],[3.93,.3,len*.33],[9.4,.1,len*.13]].forEach(([r,a,l])=>{
      const o=ctx.createOscillator(), g=ctx.createGain(); o.type='sine'; o.frequency.value=f*r;
      const pk=.3*vel*a; g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(pk,t+.003); g.gain.exponentialRampToValueAtTime(.0001,t+l);
      o.connect(g); g.connect(out); o.start(t); o.stop(t+l+.05); track(busName,o); });
    const nz=ctx.createBufferSource(); nz.buffer=noiseBuf;
    const bp=ctx.createBiquadFilter(); bp.type='bandpass'; bp.frequency.value=Math.min(6000,f*5); bp.Q.value=2;
    const ng=ctx.createGain(); ng.gain.setValueAtTime(.07*vel,t); ng.gain.exponentialRampToValueAtTime(.0001,t+.025);
    nz.connect(bp); bp.connect(ng); ng.connect(out); nz.start(t,Math.random()); nz.stop(t+.04); track(busName,nz);
    return { release(){} };
  }
  /* ---------- Beden perküsyonu sesleri (sentez) ----------
     clap: keskin, parlak alkış · pat: orta tonlu tokmak (dize) · stomp: derin bas (ayak) · snap: kısa, tiz tık (şıklatma) */
  function nzHit(t, busName, {type='bandpass', f=1000, q=1, lvl=.5, att=.001, dec=.05}={}){
    const n=ctx.createBufferSource(); n.buffer=noiseBuf;
    const fl=ctx.createBiquadFilter(); fl.type=type; fl.frequency.value=f; fl.Q.value=q;
    const g=ctx.createGain(); g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(lvl,t+att); g.gain.exponentialRampToValueAtTime(.0001,t+att+dec);
    n.connect(fl); fl.connect(g); g.connect(bus(busName)); n.start(t, Math.random()*1.5); n.stop(t+att+dec+.05); track(busName,n);
  }
  function toneHit(t, busName, {type='sine', f=200, f2=null, fdec=.05, lvl=.5, att=.002, dec=.2}={}){
    const o=ctx.createOscillator(), g=ctx.createGain(); o.type=type; o.frequency.setValueAtTime(f,t); if(f2) o.frequency.exponentialRampToValueAtTime(f2,t+fdec);
    g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(lvl,t+att); g.gain.exponentialRampToValueAtTime(.0001,t+att+dec);
    o.connect(g); g.connect(bus(busName)); o.start(t); o.stop(t+att+dec+.05); track(busName,o);
  }
  function perc(kind, when, vel=1, busName='ui'){
    init(); const t=(when ?? ctx.currentTime)+.002, v=vel;
    if(kind==='clap'){
      [0,.009,.018].forEach(d=>nzHit(t+d,busName,{f:1300,q:1.2,lvl:.55*v,dec:.009}));
      nzHit(t+.027,busName,{f:1150,q:.9,lvl:.62*v,dec:.14});
      nzHit(t+.027,busName,{type:'highpass',f:3800,lvl:.2*v,dec:.06});
    } else if(kind==='pat'){
      toneHit(t,busName,{f:240,f2:125,fdec:.07,lvl:.8*v,dec:.14});
      toneHit(t,busName,{type:'triangle',f:430,f2:250,fdec:.03,lvl:.2*v,dec:.05});
      nzHit(t,busName,{type:'lowpass',f:1600,lvl:.4*v,dec:.045});
    } else if(kind==='stomp'){
      toneHit(t,busName,{f:135,f2:42,fdec:.14,lvl:1*v,att:.003,dec:.4});
      toneHit(t,busName,{type:'triangle',f:280,f2:60,fdec:.03,lvl:.28*v,dec:.06});
      nzHit(t,busName,{type:'lowpass',f:420,lvl:.45*v,dec:.1});
      nzHit(t,busName,{f:2600,q:1,lvl:.1*v,dec:.012});
    } else if(kind==='snap'){
      nzHit(t,busName,{f:3600,q:4.5,lvl:.95*v,att:.0008,dec:.028});
      nzHit(t,busName,{type:'highpass',f:6500,lvl:.28*v,att:.0005,dec:.012});
      toneHit(t,busName,{f:2150,f2:1750,fdec:.02,lvl:.16*v,att:.001,dec:.025});
    }
  }
  /* ---------- Çalgı kütüphanesi ----------
     Dersler arasında paylaşılan ek tınılar. Yeni bir ders bunları doğrudan çağırır: Audio.ney(m, when, dur, vel, bus)
     Yeni tını eklemek için: Audio.define('ad', kit => (…parametreler) => { … })  (kit: ctx, bus, track, hz, noise, levels) */
  /* [6-sinif · Belirli Gün ve Haftalarla İlgili Eserler] drum → Audio.davul */
  function davul(when, vel=.9, busName='ui'){
    init(); const t=when??ctx.currentTime, out=bus(busName);
    const o=ctx.createOscillator(), g=ctx.createGain(); o.type='sine'; o.frequency.setValueAtTime(150,t); o.frequency.exponentialRampToValueAtTime(48,t+.18);
    g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(.8*vel,t+.004); g.gain.exponentialRampToValueAtTime(.0001,t+.45);
    o.connect(g); g.connect(out); o.start(t); o.stop(t+.5);
    const n=ctx.createBufferSource(); n.buffer=noiseBuf; const lp=ctx.createBiquadFilter(); lp.type='lowpass'; lp.frequency.value=1800;
    const ng=ctx.createGain(); ng.gain.setValueAtTime(.22*vel,t); ng.gain.exponentialRampToValueAtTime(.0001,t+.07);
    n.connect(lp); lp.connect(ng); ng.connect(out); n.start(t,Math.random()); n.stop(t+.1); track(busName,o,n);
  }
  /* [6-sinif · Belirli Gün ve Haftalarla İlgili Eserler] clap → Audio.alkis */
  function alkis(when, vel=.9, busName='ui'){
    init(); const t=when??ctx.currentTime, out=bus(busName);
    const n=ctx.createBufferSource(); n.buffer=noiseBuf; const bp=ctx.createBiquadFilter(); bp.type='bandpass'; bp.frequency.value=1250; bp.Q.value=.9;
    const g=ctx.createGain(); g.gain.setValueAtTime(0,t);
    [0,.011,.022].forEach(d=>{ g.gain.setValueAtTime(.5*vel,t+d); g.gain.exponentialRampToValueAtTime(.05*vel,t+d+.009); });
    g.gain.setValueAtTime(.42*vel,t+.031); g.gain.exponentialRampToValueAtTime(.0001,t+.22);
    n.connect(bp); bp.connect(g); g.connect(out); n.start(t,Math.random()); n.stop(t+.25); track(busName,n);
  }
  /* [6-sinif · Türk Müziği Türleri] pluck → Audio.pluck */
  function pluck(m, when, dur=.5, vel=.8, busName='ui', o={}){
    init(); const t=when??ctx.currentTime, f=hz(m), out=bus(busName);
    const bright=o.bright??10, dec=o.decay??.8, len=Math.max(.08,dur), end=t+len+dec*.5;
    const g=ctx.createGain(), lp=ctx.createBiquadFilter(); lp.type='lowpass'; lp.Q.value=o.q??1.6;
    const o1=ctx.createOscillator(), o2=ctx.createOscillator(), g2=ctx.createGain();
    o1.type=o.wave||'sawtooth'; o2.type=o.wave2||'triangle'; o1.frequency.value=f; o2.frequency.value=o.oct?f*2:f; o2.detune.value=o.oct?3:5; g2.gain.value=o.oct?.3:.45;
    lp.frequency.setValueAtTime(Math.min(16000,f*bright),t); lp.frequency.exponentialRampToValueAtTime(Math.max(180,f*1.4),t+dec*.6);
    const pk=.2*vel;
    g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(pk,t+.003); g.gain.exponentialRampToValueAtTime(pk*.35,t+Math.min(.12,len)); g.gain.exponentialRampToValueAtTime(.0001,end);
    o1.connect(lp); o2.connect(g2); g2.connect(lp); lp.connect(g); g.connect(out);
    const nz=ctx.createBufferSource(); nz.buffer=noiseBuf; const bp=ctx.createBiquadFilter(); bp.type='bandpass'; bp.frequency.value=Math.min(6000,f*3); bp.Q.value=1.5;
    const ng=ctx.createGain(); ng.gain.setValueAtTime(.06*vel*(bright/10),t); ng.gain.exponentialRampToValueAtTime(.0001,t+.025);
    nz.connect(bp); bp.connect(ng); ng.connect(out);
    o1.start(t); o2.start(t); o1.stop(end+.05); o2.stop(end+.05); nz.start(t,Math.random()); nz.stop(t+.04);
    track(busName,o1,o2,nz);
  }
  /* [6-sinif · Türk Müziği Türleri] ney → Audio.neyNefes */
  function neyNefes(m, when, dur=.8, vel=.8, busName='ui'){
    init(); const t=when??ctx.currentTime, f=hz(m), out=bus(busName), len=Math.max(.15,dur);
    const g=ctx.createGain(), lp=ctx.createBiquadFilter(); lp.type='lowpass'; lp.frequency.value=Math.min(7000,f*3.5); lp.Q.value=.3;
    const o1=ctx.createOscillator(), o2=ctx.createOscillator(), o3=ctx.createOscillator(), g2=ctx.createGain(), g3=ctx.createGain();
    o1.type='sine'; o2.type='sine'; o3.type='triangle'; g2.gain.value=.12; g3.gain.value=.08;
    [[o1,1],[o2,2],[o3,1]].forEach(([o,r])=>{ o.frequency.setValueAtTime(f*r*.965,t); o.frequency.linearRampToValueAtTime(f*r,t+Math.min(.16,len*.4)); });
    const lfo=ctx.createOscillator(), lg=ctx.createGain(); lfo.frequency.value=4.6;
    lg.gain.setValueAtTime(0,t); lg.gain.linearRampToValueAtTime(f*.007,t+Math.min(.6,len*.7));
    lfo.connect(lg); lg.connect(o1.frequency); lg.connect(o3.frequency);
    o1.connect(lp); o2.connect(g2); g2.connect(lp); o3.connect(g3); g3.connect(lp); lp.connect(g); g.connect(out);
    const pk=.19*vel; g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(pk,t+.14); g.gain.setValueAtTime(pk,t+Math.max(.15,len-.12)); g.gain.linearRampToValueAtTime(0,t+len+.12);
    const nz=ctx.createBufferSource(); nz.buffer=noiseBuf; nz.loop=true; const bp=ctx.createBiquadFilter(); bp.type='bandpass'; bp.frequency.value=Math.min(6000,f*1.6); bp.Q.value=.6;
    const ng=ctx.createGain(); ng.gain.setValueAtTime(0,t); ng.gain.linearRampToValueAtTime(.09*vel,t+.06); ng.gain.linearRampToValueAtTime(.045*vel,t+.25); ng.gain.setValueAtTime(.045*vel,t+Math.max(.26,len)); ng.gain.linearRampToValueAtTime(0,t+Math.max(.26,len)+.14);
    nz.connect(bp); bp.connect(ng); ng.connect(out);
    const end=t+Math.max(.26,len)+.2; [o1,o2,o3,lfo].forEach(o=>{ o.start(t); o.stop(end); }); nz.start(t,Math.random()); nz.stop(end);
    track(busName,o1,o2,o3,lfo,nz);
  }
  /* [6-sinif · Türk Müziği Türleri] reed → Audio.reed */
  function reed(m, when, dur=.4, vel=.8, busName='ui'){
    init(); const t=when??ctx.currentTime, f=hz(m), out=bus(busName), len=Math.max(.08,dur);
    const g=ctx.createGain(), lp=ctx.createBiquadFilter(), hp=ctx.createBiquadFilter(), pkf=ctx.createBiquadFilter();
    lp.type='lowpass'; lp.frequency.value=Math.min(9000,f*7); hp.type='highpass'; hp.frequency.value=380; pkf.type='peaking'; pkf.frequency.value=1500; pkf.Q.value=1.2; pkf.gain.value=9;
    const o1=ctx.createOscillator(), o2=ctx.createOscillator(), g2=ctx.createGain(); o1.type='sawtooth'; o2.type='square'; o1.frequency.value=f; o2.frequency.value=f; o2.detune.value=9; g2.gain.value=.5;
    const lfo=ctx.createOscillator(), lg=ctx.createGain(); lfo.frequency.value=6.2; lg.gain.value=f*.004; lfo.connect(lg); lg.connect(o1.frequency); lg.connect(o2.frequency);
    o1.connect(lp); o2.connect(g2); g2.connect(lp); lp.connect(hp); hp.connect(pkf); pkf.connect(g); g.connect(out);
    const pk=.11*vel; g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(pk,t+.025); g.gain.setValueAtTime(pk,t+Math.max(.03,len-.03)); g.gain.linearRampToValueAtTime(0,t+len+.05);
    const end=t+len+.08; [o1,o2,lfo].forEach(o=>{ o.start(t); o.stop(end); }); track(busName,o1,o2,lfo);
  }
  /* [6-sinif · Türk Müziği Türleri] brass → Audio.brass */
  function brass(m, when, dur=.4, vel=.8, busName='ui'){
    init(); const t=when??ctx.currentTime, f=hz(m), out=bus(busName), len=Math.max(.14,dur);
    const g=ctx.createGain(), lp=ctx.createBiquadFilter(); lp.type='lowpass'; lp.Q.value=1.1;
    const o1=ctx.createOscillator(), o2=ctx.createOscillator(); o1.type='sawtooth'; o2.type='sawtooth'; o1.frequency.value=f; o2.frequency.value=f; o2.detune.value=-7; o1.detune.value=4;
    lp.frequency.setValueAtTime(f*1.2,t); lp.frequency.linearRampToValueAtTime(Math.min(9000,f*(4+vel*3)),t+.05); lp.frequency.linearRampToValueAtTime(Math.min(8000,f*3.2),t+.2);
    o1.connect(lp); o2.connect(lp); lp.connect(g); g.connect(out);
    const pk=.1*vel; g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(pk,t+.03); g.gain.linearRampToValueAtTime(pk*.8,t+.12); g.gain.setValueAtTime(pk*.8,t+len-.02); g.gain.linearRampToValueAtTime(0,t+len+.06);
    const end=t+len+.1; [o1,o2].forEach(o=>{ o.start(t); o.stop(end); }); track(busName,o1,o2);
  }
  /* [6-sinif · Türk Müziği Türleri] drum → Audio.vurmali */
  function vurmali(kind, when, vel=.8, busName='seq'){
    init(); const t=when??ctx.currentTime, out=bus(busName);
    const tone=(f0,f1,dt,lvl,dec,type='sine')=>{ const o=ctx.createOscillator(), g=ctx.createGain(); o.type=type; o.frequency.setValueAtTime(f0,t); o.frequency.exponentialRampToValueAtTime(f1,t+dt);
      g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(lvl*vel,t+.003); g.gain.exponentialRampToValueAtTime(.0001,t+dec); o.connect(g); g.connect(out); o.start(t); o.stop(t+dec+.05); track(busName,o); };
    const nse=(type,f,q,lvl,dec)=>{ const n=ctx.createBufferSource(); n.buffer=noiseBuf; const fl=ctx.createBiquadFilter(); fl.type=type; fl.frequency.value=f; fl.Q.value=q; const g=ctx.createGain();
      g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(lvl*vel,t+.002); g.gain.exponentialRampToValueAtTime(.0001,t+dec); n.connect(fl); fl.connect(g); g.connect(out); n.start(t,Math.random()); n.stop(t+dec+.05); track(busName,n); };
    switch(kind){
      case 'dum':    tone(125,52,.22,.85,.5); nse('lowpass',500,.7,.25,.12); break;
      case 'tek':    tone(340,210,.06,.35,.12,'triangle'); nse('bandpass',1900,1.1,.32,.11); break;
      case 'kos':    tone(78,33,.55,1,1.3); nse('lowpass',260,.6,.35,.35); break;
      case 'zil':    nse('highpass',5200,.5,.28,1.5); nse('bandpass',8200,2,.18,.9); tone(3100,3050,.5,.03,.8,'square'); tone(4470,4400,.5,.025,.7,'square'); break;
      case 'nakk':   tone(620,420,.05,.22,.09,'triangle'); nse('bandpass',3000,1.2,.16,.06); break;
      case 'snare':  tone(200,170,.05,.2,.1,'triangle'); nse('bandpass',2400,.7,.38,.17); break;
      case 'bass':   tone(95,48,.2,.85,.4); break;
      case 'kasik':  nse('bandpass',3800,4,.5,.035); tone(2500,2200,.02,.07,.03); break;
      case 'bendir': tone(98,58,.3,.6,.55); nse('lowpass',800,.6,.14,.3); break;
      case 'def':    tone(380,240,.05,.25,.1,'triangle'); nse('bandpass',2200,1,.22,.1); nse('highpass',7000,.5,.14,.22); break;
    }
  }
  /* [7-sinif · Tekrar İşaretleri ve 7-8lik Aksak Ölçü] drum → Audio.darbuka */
  function darbuka(kind, when, vel=1, busName='perc'){
    init(); const t=when??ctx.currentTime, out=bus(busName);
    if(kind==='dum'){
      const o=ctx.createOscillator(), g=ctx.createGain(); o.type='sine';
      o.frequency.setValueAtTime(165,t); o.frequency.exponentialRampToValueAtTime(62,t+.16);
      g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(.85*vel,t+.004); g.gain.exponentialRampToValueAtTime(.0001,t+.42);
      o.connect(g); g.connect(out); o.start(t); o.stop(t+.46);
      const n=ctx.createBufferSource(); n.buffer=noiseBuf; const lp=ctx.createBiquadFilter(); lp.type='lowpass'; lp.frequency.value=1100;
      const ng=ctx.createGain(); ng.gain.setValueAtTime(.3*vel,t); ng.gain.exponentialRampToValueAtTime(.0001,t+.07);
      n.connect(lp); lp.connect(ng); ng.connect(out); n.start(t,Math.random()); n.stop(t+.09); track(busName,o,n);
    } else if(kind==='tek'){
      const n=ctx.createBufferSource(); n.buffer=noiseBuf; const bp=ctx.createBiquadFilter(); bp.type='bandpass'; bp.frequency.value=3400; bp.Q.value=1.4;
      const ng=ctx.createGain(); ng.gain.setValueAtTime(.9*vel,t); ng.gain.exponentialRampToValueAtTime(.0001,t+.06);
      const o=ctx.createOscillator(), g=ctx.createGain(); o.type='triangle'; o.frequency.setValueAtTime(780,t); o.frequency.exponentialRampToValueAtTime(540,t+.05);
      g.gain.setValueAtTime(.24*vel,t); g.gain.exponentialRampToValueAtTime(.0001,t+.07);
      n.connect(bp); bp.connect(ng); ng.connect(out); o.connect(g); g.connect(out);
      n.start(t,Math.random()); n.stop(t+.08); o.start(t); o.stop(t+.09); track(busName,o,n);
    } else {
      const n=ctx.createBufferSource(); n.buffer=noiseBuf; const bp=ctx.createBiquadFilter(); bp.type='bandpass'; bp.frequency.value=1500; bp.Q.value=.9;
      const g=ctx.createGain();
      [0,.011,.022].forEach(d=>{ g.gain.setValueAtTime(.8*vel,t+d); g.gain.exponentialRampToValueAtTime(.08*vel,t+d+.009); });
      g.gain.setValueAtTime(.7*vel,t+.033); g.gain.exponentialRampToValueAtTime(.0001,t+.2);
      n.connect(bp); bp.connect(g); g.connect(out); n.start(t,Math.random()); n.stop(t+.22); track(busName,n);
    }
  }
  /* [7-sinif · Makamları Kulaktan Ayırt Etme] ney → Audio.ney */
  function ney(m, when, dur=.6, vel=.8, busName='ui'){
    init(); const t=when??ctx.currentTime, f=hz(m), out=bus(busName), len=Math.max(.15,dur);
    const g=ctx.createGain(), lp=ctx.createBiquadFilter(); lp.type='lowpass'; lp.frequency.value=Math.min(5200,f*4); lp.Q.value=.3;
    const lfo=ctx.createOscillator(); lfo.frequency.value=4.6; const vd=Math.min(.45,len*.55), oscs=[];
    [[1,1,'sine'],[2,.2,'sine'],[3,.07,'sine'],[1,.16,'triangle']].forEach(([r,a,type])=>{
      const o=ctx.createOscillator(), og=ctx.createGain(), lg=ctx.createGain(); o.type=type;
      o.frequency.setValueAtTime(f*r*.982,t); o.frequency.exponentialRampToValueAtTime(f*r,t+.11);
      lg.gain.setValueAtTime(0,t); lg.gain.setValueAtTime(0,t+vd*.5); lg.gain.linearRampToValueAtTime(f*r*.0065,t+vd+.05);
      lfo.connect(lg); lg.connect(o.frequency); og.gain.value=a; o.connect(og); og.connect(lp); oscs.push(o); });
    lp.connect(g); g.connect(out);
    const pk=.2*vel;
    g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(pk*.75,t+.06); g.gain.linearRampToValueAtTime(pk,t+.2);
    g.gain.setValueAtTime(pk,t+Math.max(.21,len-.06)); g.gain.linearRampToValueAtTime(0,t+len+.1);
    const nz=ctx.createBufferSource(); nz.buffer=noiseBuf; nz.loop=true;
    const bp=ctx.createBiquadFilter(); bp.type='bandpass'; bp.frequency.value=Math.min(6000,f*1.6); bp.Q.value=.7;
    const ng=ctx.createGain(); ng.gain.setValueAtTime(0,t); ng.gain.linearRampToValueAtTime(.09*vel,t+.03); ng.gain.linearRampToValueAtTime(.032*vel,t+.18);
    ng.gain.setValueAtTime(.032*vel,t+len); ng.gain.linearRampToValueAtTime(0,t+len+.08);
    nz.connect(bp); bp.connect(ng); ng.connect(out);
    const end=t+len+.15; oscs.forEach(o=>{ o.start(t); o.stop(end); }); lfo.start(t); lfo.stop(end); nz.start(t,Math.random()); nz.stop(end);
    track(busName,...oscs,lfo,nz);
    return { release(){} };
  }
  /* [7-sinif · Makamları Kulaktan Ayırt Etme] ud → Audio.ud */
  function ud(m, when, dur=.5, vel=.8, busName='ui'){
    init(); const t=when??ctx.currentTime, f=hz(m), out=bus(busName);
    const decay=Math.max(.35,1.6*Math.pow(2,-(m-57)/24)), end=t+Math.min(dur+.35,decay*2.2)+.05;
    const g=ctx.createGain(), lp=ctx.createBiquadFilter(); lp.type='lowpass'; lp.Q.value=2;
    lp.frequency.setValueAtTime(Math.min(10000,f*10),t); lp.frequency.exponentialRampToValueAtTime(Math.max(380,f*1.8),t+.3);
    const body=ctx.createBiquadFilter(); body.type='peaking'; body.frequency.value=260; body.Q.value=1.1; body.gain.value=5;
    const o1=ctx.createOscillator(), o2=ctx.createOscillator(), o3=ctx.createOscillator(), mx=ctx.createGain(), g3=ctx.createGain();
    o1.type='sawtooth'; o2.type='sawtooth'; o3.type='triangle'; o1.frequency.value=f; o2.frequency.value=f; o3.frequency.value=f; o1.detune.value=-3; o2.detune.value=6;
    mx.gain.value=.45; g3.gain.value=.6;
    o1.connect(mx); o2.connect(mx); mx.connect(lp); o3.connect(g3); g3.connect(lp); lp.connect(body); body.connect(g); g.connect(out);
    const pk=.22*vel;
    g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(pk,t+.003); g.gain.setTargetAtTime(pk*.4,t+.005,.08); g.gain.setTargetAtTime(.0001,t+.12,decay*.5);
    g.gain.setTargetAtTime(0,t+Math.max(.2,dur)+.03,.05);
    const nz=ctx.createBufferSource(); nz.buffer=noiseBuf; const bp=ctx.createBiquadFilter(); bp.type='bandpass'; bp.frequency.value=Math.min(6000,f*5); bp.Q.value=1.5;
    const ng=ctx.createGain(); ng.gain.setValueAtTime(.07*vel,t); ng.gain.exponentialRampToValueAtTime(.0001,t+.03);
    nz.connect(bp); bp.connect(ng); ng.connect(out); nz.start(t,Math.random()); nz.stop(t+.04);
    [o1,o2,o3].forEach(o=>{ o.start(t); o.stop(end); }); track(busName,o1,o2,o3,nz);
    return { release(){} };
  }
  function spectrum(){ if(!ctx || !analyser) return null; analyser.getByteFrequencyData(spec); return spec; }
  return { init, begin, end:stopAll, stopAll, later, frame, wait, setLevel, piano, flute, voice, breath, bell, click, hiss, pad, swell, whoosh, wood, marimba, clap, xylo, perc, success, fanfare, oops, spectrum,
    davul, alkis, pluck, neyNefes, reed, brass, vurmali, darbuka, ney, ud,
    bus, track, hz,
    define(name, factory){ this[name]=factory(this.kit()); return this[name]; },
    kit(){ init(); return { ctx, bus, track, hz, noise:noiseBuf, levels }; },
    get ctx(){ return init(); }, get noise(){ init(); return noiseBuf; },
    get active(){ return !!cur; }, get now(){ return init().currentTime; } };
})();
['pointerdown','keydown'].forEach(ev=>window.addEventListener(ev,()=>Audio.init(),{once:true,capture:true}));
/* Tüm uygulamanın tek durdurma noktası */
function stopAllAudio(){ Audio.stopAll(); if(window.Metro) Metro.stop(); }
function updStop(on=Audio.active){ const b=$('#stopAll'); b && b.classList.toggle('show', !!on || !!(window.Metro && Metro.on)); }

/* ---------- Olay yolu ---------- */
const Bus = (()=>{ const h={}; return { on(n,f){(h[n]=h[n]||[]).push(f);}, emit(n,...a){(h[n]||[]).forEach(f=>f(...a));} }; })();
Bus.on('transport', on=>updStop(on));
$('#stopAll').onclick=()=>stopAllAudio();

/* ---------- Canlı ekolayzır (ses çıkışına bağlı) ---------- */
(function equalizer(){
  const bars=$$('#eq i'), bins=[2,4,7,11,16]; let t=0;
  (function loop(){
    const d=Audio.spectrum(); t+=.06;
    bars.forEach((b,i)=>{ let v = d ? d[bins[i]]/255 : 0; v = v>.02 ? .14+v*.86 : .12+.05*Math.sin(t+i); b.style.height=Math.min(100,v*100)+'%'; });
    requestAnimationFrame(loop);
  })();
})();

/* ---------- Çal/Durdur düğmesi yardımcısı ----------
   start(done): oynatmayı Audio.begin(...) ile başlatır; bitince/durunca done() çağrılır.
   labelEl: etiketin yazılacağı iç öğe (varsayılan: düğmenin kendisi). */
function soundButton(btn, label, start, {labelEl=btn, stopLabel='Durdur'}={}){
  const set = on => { btn.classList.toggle('is-playing',on); labelEl.innerHTML=(on?ICON_STOP+stopLabel:ICON_PLAY+label); };
  set(false);
  btn.onclick = () => { if(btn.classList.contains('is-playing')){ Audio.stopAll(); return; } set(true); start(()=>set(false)); };
  return { set };
}

/* ---------- Geri bildirim ---------- */
let toastT;
function toast(msg, kind='info', ms=1300){
  const t=$('#toast'); t.textContent=msg; t.className='toast show '+kind;
  clearTimeout(toastT); toastT=setTimeout(()=>t.className='toast '+kind, ms);
}
function sparkle(target, n=12){
  const r = target.getBoundingClientRect(), cx=r.left+r.width/2, cy=r.top+r.height/2;
  const cols=[cssVar('--gold')||'#F59E0B', cssVar('--spark-a')||'#FDE68A', '#FFFFFF', cssVar('--spark-b')||'#FFC2CC'];
  for(let i=0;i<n;i++){
    const s=el('div','spark',ICON_STAR(cols[i%cols.length])); const a=(Math.PI*2*i)/n + Math.random()*.4, d=60+Math.random()*70;
    s.style.left=cx+'px'; s.style.top=cy+'px'; s.style.setProperty('--dx',Math.cos(a)*d+'px'); s.style.setProperty('--dy',Math.sin(a)*d+'px');
    s.style.animationDelay=(Math.random()*.08)+'s'; const sz=16+Math.random()*16; s.style.width=s.style.height=sz+'px';
    document.body.appendChild(s); setTimeout(()=>s.remove(),1100);
  }
}
function shake(node){ node.classList.remove('shake'); void node.offsetWidth; node.classList.add('shake'); setTimeout(()=>node.classList.remove('shake'),500); }
function correct(node, msg='Doğru!'){ Audio.success(); sparkle(node); toast(msg,'ok'); }
function wrong(node, msg='Bir daha deneyelim!'){ Audio.oops(); shake(node); toast(msg,'no',1500); }

/* ---------- Ders akışı ---------- */
const STEP_ICONS = {
  ear:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9a6 6 0 1 1 12 0c0 3.5-3 4.5-3.5 7.5A3.5 3.5 0 0 1 8 17"/><path d="M9.5 9a2.5 2.5 0 0 1 5 0c0 1.6-1.5 2-1.5 3.5"/></svg>',
  lab:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 3h6M10 3v6L4.5 18.5A1.7 1.7 0 0 0 6 21h12a1.7 1.7 0 0 0 1.5-2.5L14 9V3"/><path d="M7.5 15h9"/></svg>',
  pen:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21l3.8-1L19 7.8a2.1 2.1 0 0 0-3-3L3.9 17z"/><path d="M14.5 6.3l3 3"/></svg>',
  game:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3M12 14v3M8 21h8l-1-4H9z"/></svg>',
  done:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.5l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 16.5l-5.4 2.9 1-6.1L3.2 9l6.1-.9z"/></svg>',
  warm:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3c3 4 5 6 5 10a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5 0 2 1 3 2 3 0-3-1-5 1-8.5z"/></svg>',
  look:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m20 20-4.5-4.5"/></svg>',
  sing:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="2.5" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7"/></svg>',
  make:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20l1-4L16 5l3 3L8 19z"/><path d="M14 7l3 3"/></svg>',
  rhythm:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M8 21h8l-2.6-17h-2.8z"/><path d="M12 15l5-8"/></svg>',
  map:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4 3 6.5v13L9 17l6 2.5 6-2.5v-13L15 6.5z"/><path d="M9 4v13M15 6.5v13"/></svg>',
  move:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="4" r="2.2"/><path d="M12 7.5v7M12 9.5 6.5 6.5M12 9.5l5.5-3M12 14.5l-4 6.5M12 14.5l4 6.5"/></svg>',
  mic:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="2.5" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7"/></svg>',
  staff:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 6h20M2 10h20M2 14h20M2 18h20"/><ellipse cx="15" cy="16" rx="2.6" ry="2" fill="currentColor"/><path d="M17.6 16V4"/></svg>',
  drum:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="12" cy="10" rx="8" ry="3"/><path d="M4 10v6.5c0 1.7 3.6 3 8 3s8-1.3 8-3V10"/><path d="M6 2.5l5 6M18 2.5l-5 6"/></svg>',
  bolt:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2 4 14h7l-1 8 9-12h-7z"/></svg>'
};
function buildSteps(list, onChange){
  const nav=$('#steps');
  list.forEach((s,i)=>{
    const b=el('button','step s-'+s.color,`<span class="n">${STEP_ICONS[s.icon]}</span><span class="tx"><span class="l">${s.label}</span><span class="m">${s.hint}</span></span>`);
    b.onclick=()=>go(i); nav.appendChild(b);
  });
  let cur=-1;
  function go(i){
    if(i===cur) return;
    $$('.step',nav).forEach((b,j)=>b.classList.toggle('on',j===i));
    $$('.scene').forEach(s=>s.classList.toggle('on', +s.dataset.scene===i));
    Audio.stopAll();
    const prev=cur; cur=i; onChange && onChange(i, prev);
  }
  return { go, get cur(){return cur;}, count:list.length };
}
const isFullscreen = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
function toggleFullscreen(){
  const d=document, r=d.documentElement;
  if(isFullscreen()){ (d.exitFullscreen||d.webkitExitFullscreen).call(d); return; }
  try{
    const p=(r.requestFullscreen||r.webkitRequestFullscreen).call(r);
    const lock=()=>{ try{ const q=screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape'); q && q.catch && q.catch(()=>{}); }catch(e){} };
    if(p && p.then) p.then(lock).catch(()=>{}); else lock();
  }catch(e){}
}
$('#fsBtn').onclick=toggleFullscreen;
document.addEventListener('contextmenu', e=>e.preventDefault());

/* ---------- Takım skor tablosu ---------- */
const MASCOTS = {
  nota:c=>`<svg viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M9 17.5V5.5l10-2.5v12"/><path d="M9 9l10-2.5"/><ellipse cx="6.3" cy="17.6" rx="2.8" ry="2.2" fill="${c}"/><ellipse cx="16.3" cy="15.1" rx="2.8" ry="2.2" fill="${c}"/></svg>`,
  gitar:c=>`<svg viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M13.5 10.5 20 4M18 2.5l3.5 3.5"/><path d="M11 9.2c-1.8-.9-4.6-.3-5.8 1.8-.9 1.6.1 2.6-1 4.1-1.3 1.7-.8 3.9.9 5s3.8.9 4.9-.6c1.2-1.6 2.4-.4 4-1.4 2-1.2 2.6-4 1.6-5.8" fill="${c}" fill-opacity=".25"/><circle cx="9.6" cy="14.4" r="1.6" fill="${c}"/></svg>`,
  trompet:c=>`<svg viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 11.5h3.5v3H2.5z"/><path d="M6 12.2h9M6 13.8h9"/><path d="M15 9.5c2.5 1 4.5.5 6.5-1.5v9c-2-2-4-2.5-6.5-1.5z" fill="${c}" fill-opacity=".25"/><path d="M8.5 12V8.5M11 12V8.5M13.5 12V8.5"/><path d="M7.5 15v2.5h7V15"/></svg>`,
  davul:c=>`<svg viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="12" cy="10" rx="8" ry="3" fill="${c}" fill-opacity=".25"/><path d="M4 10v6.5c0 1.7 3.6 3 8 3s8-1.3 8-3V10"/><path d="M4.5 12.5l3.5 6.4M19.5 12.5 16 18.9M12 13v6.5"/><path d="M6 2.5l5 6M18 2.5l-5 6"/></svg>`,
  saz:c=>`<svg viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 11 21 3"/><path d="M19.5 1.8l2.7 2.7"/><path d="M11.5 8.5c-3-1.5-7.2.5-8.3 4.2-1.2 4 1.8 8.4 5.8 8.1 3.6-.3 5.9-3.8 5.2-7.4-.3-1.8-1.2-3.6-2.7-4.9z" fill="${c}" fill-opacity=".25"/><circle cx="8.6" cy="15.2" r="1.7" fill="${c}"/></svg>`,
};
/* Takımlar sayfaya göre ayarlanabilir: window.TEAMS_CONFIG = { teams:[{nm,no?,ic,t,td,hex?}], count }
   hex verilmezse maskot rengi td (koyu ton) palet değişkeninden okunur. */
const Teams = (()=>{
  const C = window.TEAMS_CONFIG || {};
  const DEF = C.teams || [
    {nm:'Efeler',  no:'1. Takım', ic:'davul', t:'var(--rose)', td:'var(--rose-d)'},
    {nm:'Ozanlar', no:'2. Takım', ic:'saz',   t:'var(--plum)', td:'var(--plum-d)'},
  ];
  const hexOf = d => cssColor(d.hex || d.td);
  let n=clamp(C.count || 2, 1, DEF.length), scores=DEF.map(()=>0), turn=0; const root=$('#teams');
  function render(){
    if(!root) return;
    root.innerHTML=''; root.style.gridTemplateColumns=`repeat(${n},minmax(0,1fr))`;
    for(let i=0;i<n;i++){
      const d=DEF[i];
      const t=el('div','team'+(i===turn?' turn':'')+(d.cls?' '+d.cls:''),
        `<div class="mascot">${MASCOTS[d.ic](hexOf(d))}</div><div><span class="tag">Sıra Sizde</span><div class="nm">${d.no?`<small>${d.no}</small>`:''}${d.nm}</div></div><div class="sc">${scores[i]}</div><div class="adj"><button data-a="1">+</button><button data-a="-1">−</button></div>`);
      t.style.setProperty('--t',d.t); t.style.setProperty('--td',d.td);
      t.querySelectorAll('.adj button').forEach(b=>b.onclick=e=>{ e.stopPropagation(); add(i,+b.dataset.a); });
      t.onclick=()=>{ turn=i; render(); Bus.emit('turn'); };
      root.appendChild(t);
    }
  }
  function add(i,v){ scores[i]=Math.max(0,scores[i]+v); render(); if(v>0){ const node=root.children[i]; node.classList.add('pop'); sparkle(node.querySelector('.sc'),8); } }
  return {
    render, add, get turn(){return turn;}, get n(){return n;},
    color:i=>hexOf(DEF[i]), name:i=>DEF[i].nm,
    award(v=1){ add(turn,v); }, next(){ turn=(turn+1)%n; render(); Bus.emit('turn'); },
    setCount(c){ n=clamp(c,1,DEF.length); if(turn>=n) turn=0; render(); Bus.emit('turn'); },
  };
})();

/* ---------- Sabit piyano ---------- */
const Piano = (()=>{
  /* window.PIANO_CONFIG = { start, span | octaves, colors? }  colors:true → Do-Si renk kodlu tuşlar (ya da {pc:renk} nesnesi) */
  const cfg = window.PIANO_CONFIG || { start:60, octaves:2 };
  const KEY_COLOR = cfg.colors===true ? NOTE_COLOR : (cfg.colors||null);
  if(cfg.sharps) NOTE_TR[10]='La♯';   /* sharps:true → siyah tuş "La♯" (varsayılan "Si♭") */
  const span = cfg.span ?? cfg.octaves*12;
  let base=cfg.start, showNames=true, open=false;
  const keysEl=$('#keys'), sheet=$('#pianoSheet'), fab=$('#pianoFab');
  const active=new Map();
  const isBlack = m => [1,3,6,8,10].includes(pc(m));
  function build(){
    keysEl.innerHTML='';
    const end = base + span;
    const whites=[]; for(let m=base;m<=end;m++) if(!isBlack(m)) whites.push(m);
    const ww = 100/whites.length;
    keysEl.classList.toggle('colored', !!KEY_COLOR);
    whites.forEach(m=>{ const k=el('div','wkey',`${KEY_COLOR?'<span class="dot"></span>':''}<span class="nm">${noteName(m)}</span><span class="oc">${Math.floor(m/12)-1}</span>`);
      k.dataset.m=m; if(KEY_COLOR && KEY_COLOR[pc(m)]) k.style.setProperty('--kc',KEY_COLOR[pc(m)]); keysEl.appendChild(k); });
    for(let m=base;m<=end;m++) if(isBlack(m)){
      const idx = whites.indexOf(m-1);
      const k=el('div','bkey',`<span class="nm">${noteName(m)}</span>`); k.dataset.m=m;
      k.style.left=`calc(${(idx+1)*ww}% - ${ww*0.29}%)`; k.style.width=`${ww*0.58}%`;
      keysEl.appendChild(k);
    }
    $('#octLbl').textContent = `${noteName(base)}${Math.floor(base/12)-1} – ${noteName(end)}${Math.floor(end/12)-1}`;
  }
  const keyAt=(x,y)=>{ const e=document.elementFromPoint(x,y); const k=e && e.closest('.wkey,.bkey'); return k && keysEl.contains(k) ? k : null; };
  function press(id,k){ const m=+k.dataset.m; k.classList.add('down'); active.set(id,{m,k,v:Audio.piano(m,null,null,.85,'ui')}); }
  function lift(id){ const a=active.get(id); if(!a) return; a.v.release(); a.k.classList.remove('down'); active.delete(id); }
  keysEl.addEventListener('pointerdown',e=>{ e.preventDefault(); Audio.init(); const k=keyAt(e.clientX,e.clientY); if(k) press(e.pointerId,k); keysEl.setPointerCapture(e.pointerId); });
  ['pointerup','pointercancel','lostpointercapture'].forEach(ev=>keysEl.addEventListener(ev,e=>lift(e.pointerId)));
  function toggle(v){ open = v ?? !open; if(!open) [...active.keys()].forEach(lift); sheet.classList.toggle('open',open); fab.classList.toggle('open',open); }
  fab.onclick=()=>toggle(); $('#pianoClose').onclick=()=>toggle(false);
  $('#octDown').onclick=()=>{ if(base>36){ base-=12; build(); } };
  $('#octUp').onclick=()=>{ if(base<72){ base+=12; build(); } };
  $('#nameTg').onclick=e=>{ showNames=!showNames; e.currentTarget.classList.toggle('on',showNames); keysEl.classList.toggle('hide-names',!showNames); };
  Bus.on('note', m=>{ $$('.lit',keysEl).forEach(k=>k.classList.remove('lit')); if(m!=null){ const k=keysEl.querySelector(`[data-m="${m}"]`); k && k.classList.add('lit'); } });
  Bus.on('transport', on=>{ if(!on) $$('.lit',keysEl).forEach(k=>k.classList.remove('lit')); });
  build();
  return { toggle, setBase(m){ base=m; build(); }, get isOpen(){ return open; } };
})();

/* ---------- Metronom (isteğe bağlı modül) ----------
   Sayfada #mPlay, #lights, #bpmV, #bpmDn, #bpmUp, #meterSeg varsa etkinleşir: 60–140 BPM, 2/4 · 3/4 · 4/4,
   görsel vuruş ışıkları. M tuşu aç/kapa; Durdur düğmesi ve Esc metronomu da durdurur. */
let metroOn=false;
const Metro = !document.getElementById('mPlay') ? null : (()=>{
  let bpm=90, beats=4, next=0, beat=0, timer=null; const lights=$('#lights');
  function drawLights(){ lights.innerHTML=''; for(let i=0;i<beats;i++) lights.appendChild(el('i',i===0?'acc':'')); }
  function clickAt(t,acc){ const c=Audio.init(), o=c.createOscillator(), g=c.createGain(); o.type='sine'; o.frequency.value=acc?1760:1180;
    g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(acc?.42:.26,t+.002); g.gain.exponentialRampToValueAtTime(.0001,t+.07);
    o.connect(g); g.connect(Audio.bus('ui')); o.start(t); o.stop(t+.09); }
  function sched(){ const c=Audio.init();
    while(next<c.currentTime+.12){ const b=beat, t=next; clickAt(t,b===0);
      setTimeout(()=>{ if(!metroOn) return; $$('i',lights).forEach((x,i)=>x.classList.toggle('on',i===b)); }, Math.max(0,(t-c.currentTime)*1000));
      next+=60/bpm; beat=(beat+1)%beats; }
    timer=setTimeout(sched,25); }
  function ui(){ const b=$('#mPlay'); b.classList.toggle('is-playing',metroOn); b.innerHTML=metroOn?ICON_STOP:ICON_PLAY; updStop(); }
  function start(){ if(metroOn) return; const c=Audio.init(); metroOn=true; next=c.currentTime+.08; beat=0; sched(); ui(); }
  function stop(){ if(!metroOn) return; metroOn=false; clearTimeout(timer); $$('i',lights).forEach(x=>x.classList.remove('on')); ui(); }
  function setBpm(v){ bpm=clamp(v,60,140); $('#bpmV b').textContent=bpm; }
  $('#mPlay').onclick=()=>metroOn?stop():start();
  $('#bpmDn').onclick=()=>setBpm(bpm-5); $('#bpmUp').onclick=()=>setBpm(bpm+5);
  $$('#meterSeg button').forEach(b=>b.onclick=()=>{ $$('#meterSeg button').forEach(x=>x.classList.toggle('on',x===b)); beats=+b.dataset.b; beat=0; drawLights(); });
  drawLights(); setBpm(90); ui();
  return { start, stop, toggle(){ metroOn?stop():start(); }, get on(){ return metroOn; }, get bpm(){ return bpm; } };
})();
window.Metro = Metro;

/* ---------- Klavye kısayolları (öğretmen) ----------
   Boşluk: aktif sesi durdurur; ses yoksa sahnenin ana sesini başlatır (data-primary).
   ← / → : aşamalar arası geçiş.  P: piyano  F: tam ekran  Esc: sesi durdur / piyanoyu kapat. */
window.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.altKey||e.metaKey) return;
  const k=e.key;
  if(k==='p'||k==='P'){ Piano.toggle(); return; }
  if((k==='m'||k==='M') && window.Metro){ Metro.toggle(); return; }
  if(k==='f'||k==='F'){ $('#fsBtn').click(); return; }
  if(k==='Escape'){ if(Audio.active||metroOn) stopAllAudio(); else if(Piano.isOpen) Piano.toggle(false); return; }
  if(e.code==='Space'||k==='ArrowRight'||k==='ArrowLeft'){
    e.preventDefault();
    if(Piano.isOpen || e.repeat) return;
    const F=window.LessonFlow; if(!F) return;
    if(e.code==='Space'){
      if(Audio.active){ Audio.stopAll(); return; }
      const pb=$('.scene.on [data-primary]:not([hidden])'); pb && pb.offsetParent && pb.click();
    }
    if(k==='ArrowRight') F.go(Math.min(F.count-1,F.cur+1));
    if(k==='ArrowLeft')  F.go(Math.max(0,F.cur-1));
  }
});
window.addEventListener('keyup',e=>{ if(e.code==='Space') e.preventDefault(); });

/* ---------- Tam ekran / yatay görünüm uyarısı ---------- */
const ICON_PHONE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="6.5" y="2.5" width="11" height="19" rx="2.6"/><path d="M10.5 18.5h3"/><path d="M3.2 8a8 8 0 0 0 0 8M20.8 16a8 8 0 0 0 0-8"/></svg>';
(function fullscreenHint(){
  const fsBtn=$('#fsBtn'); if(!fsBtn) return;
  fsBtn.innerHTML=ICON_PHONE; fsBtn.title='Tam ekran ve yatay görünüm (F)'; fsBtn.setAttribute('aria-label','Tam ekran ve yatay görünüm');
  let dismissed=false; try{ dismissed=sessionStorage.getItem('fsHintClosed')==='1'; }catch(e){}

  const overlay=document.createElement('div');
  overlay.id='yatay-uyari';
  overlay.setAttribute('role','dialog');
  overlay.innerHTML=`
    <div class="yatay-kart">
      <div class="telefon-ikon-kutu">${ICON_PHONE}</div>
      <h3 class="yatay-baslik">Tam Ekran Moduna Geçmeniz Gerekiyor</h3>
      <p class="yatay-aciklama">Etkinliği en iyi şekilde kullanmak için aşağıdaki düğmeye veya sağ üstteki <strong>telefon işaretine</strong> tıklayın.</p>
      <div class="yatay-aksiyonlar">
        <button type="button" class="yatay-btn-ana" id="yatayTamEkranBtn">${ICON_PHONE} Tam Ekrana Geç</button>
        <button type="button" class="yatay-btn-kapat" id="yatayKapatBtn">Şimdilik devam et</button>
      </div>
    </div>`;
  document.body.appendChild(overlay);

  const portrait=()=>window.matchMedia && matchMedia('(orientation:portrait)').matches;
  const sync=()=>{
    const isMobileOrTablet = window.innerWidth <= 1024 || portrait();
    const need = isMobileOrTablet && (!isFullscreen() || portrait());
    const show = need && !dismissed;
    overlay.classList.toggle('show', show);
    fsBtn.classList.toggle('fs-call', show);
  };

  $('#yatayTamEkranBtn').onclick=()=>toggleFullscreen();
  $('#yatayKapatBtn').onclick=()=>{ dismissed=true; try{ sessionStorage.setItem('fsHintClosed','1'); }catch(e){} sync(); };
  ['fullscreenchange','webkitfullscreenchange'].forEach(ev=>document.addEventListener(ev,sync));
  window.addEventListener('resize',sync);
  setTimeout(sync, 400);
})();


