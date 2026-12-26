// ui.js — all DOM HUD/panels: survival bars, compass, minimap/world-map,
// inventory, crafting, building, journal, settings, dialogue & cinematics.
import { ITEMS, RECIPES, BUILDINGS, WEAPON_ORDER } from './items.js';
import { QUESTS, CHAPTER_TITLES } from './story.js';
import { groundHeight, riverDist, REGIONS, noise2 } from './terrain.js';

const $ = id => document.getElementById(id);
function smooth(a,b,x){ const t=Math.max(0,Math.min(1,(x-a)/(b-a))); return t*t*(3-2*t); }

export class UI {
  constructor(G, cb){
    this.G=G; this.cb=cb;
    this.els = { hud:$('hud'), toast:$('toast'), banner:$('event-banner') };
    this._toastTimer=null; this._bannerTimer=null;
    this.dlg={active:false,lines:[],idx:0,onDone:null};
    this.cine={active:false,lines:[],idx:0,onDone:null};
    this.terrainCanvas=null;
    this.buildTerrainCanvas();
    this.bindStatic();
  }
  bindStatic(){
    const click=(id,fn)=>{ const e=$(id); if(e) e.addEventListener('click',fn); };
    click('btn-inventory',()=>this.openPanel('inventory'));
    click('btn-craft',()=>this.openPanel('craft'));
    click('btn-build',()=>this.openPanel('build'));
    click('btn-map',()=>this.openPanel('map'));
    click('btn-journal',()=>this.openPanel('journal'));
    click('btn-sound',()=>this.cb.onToggleSound && this.cb.onToggleSound());
    click('btn-pause',()=>this.cb.onPause && this.cb.onPause());
    click('modal-close',()=>this.closePanel());
    click('dialogue',()=>this.advanceDialogue());
    $('dialogue').addEventListener('touchstart',e=>{ e.preventDefault(); this.advanceDialogue(); },{passive:false});
    $('cinematic').addEventListener('click',()=>this.advanceCinematic());
    click('btn-resume',()=>this.cb.onResume&&this.cb.onResume());
    click('btn-save',()=>this.cb.onSave&&this.cb.onSave(true));
    click('btn-quit',()=>this.cb.onQuit&&this.cb.onQuit());
    click('btn-respawn',()=>this.cb.onRespawn&&this.cb.onRespawn());
    click('btn-death-menu',()=>this.cb.onQuit&&this.cb.onQuit());
    click('btn-free-roam',()=>{ $('ending-screen').classList.add('hidden'); this.cb.onFreeRoam&&this.cb.onFreeRoam(); });
  }
  // ---------- terrain canvas for minimap/world map ----------
  buildTerrainCanvas(){
    const S=200, cv=document.createElement('canvas'); cv.width=cv.height=S;
    const ctx=cv.getContext('2d'); const img=ctx.createImageData(S,S);
    const cSand=[226,200,143], cWet=[185,154,104], cGrass=[116,168,78], cForest=[63,97,40],
          cRock=[138,133,122], cSnow=[205,200,186], cWater=[28,96,140], cRiver=[74,164,214], cDark=[36,52,30];
    const mix=(a,b,t)=>[a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t, a[2]+(b[2]-a[2])*t];
    for(let py=0;py<S;py++) for(let px=0;px<S;px++){
      const x=(px/S-0.5)*420, z=(py/S-0.5)*420, h=groundHeight(x,z);
      let c;
      if(h<0.2) c=cWater;
      else if(h<1.4) c=mix(cWet,cSand,smooth(-0.2,1.4,h));
      else if(h<4.4) c=mix(cSand,cGrass,smooth(2.4,4.4,h));
      else c=mix(cGrass,cForest,0.4+noise2(x*0.4,z*0.4)*0.3);
      const darkW=Math.exp(-((x+95)**2+(z+45)**2)/(2*44**2));
      c=mix(c,cDark,darkW*0.7);
      if(h>19) c=mix(c,cRock,smooth(19,27,h));
      if(h>30) c=mix(c,cSnow,smooth(30,37,h)*0.8);
      if(riverDist(x,z)<3.2&&h>-1) c=cRiver;
      const i=(py*S+px)*4; img.data[i]=c[0]; img.data[i+1]=c[1]; img.data[i+2]=c[2]; img.data[i+3]=255;
    }
    ctx.putImageData(img,0,0); this.terrainCanvas=cv;
  }
  worldToMap(x,z,size){ return [ (x/420+0.5)*size, (z/420+0.5)*size ]; }
  drawMinimap(G){
    const cv=$('minimap'); if(!cv) return; const ctx=cv.getContext('2d');
    const S=cv.width; const now=performance.now()/1000;
    ctx.clearRect(0,0,S,S);
    if(G.zone==='underground'){
      ctx.fillStyle='#10161c'; ctx.fillRect(0,0,S,S);
      ctx.strokeStyle='rgba(80,220,255,.7)'; ctx.lineWidth=2;
      ctx.beginPath(); ctx.arc(S/2,S/2,S*0.44,0,7); ctx.stroke();
      ctx.fillStyle='#ff7ab0'; ctx.beginPath(); ctx.arc(S/2,S*0.18,7,0,7); ctx.fill();
      ctx.fillStyle='#ffd166'; ctx.font='bold 13px sans-serif'; ctx.textAlign='center';
      ctx.fillText('♥ HEART',S/2,S*0.30);
      // live hostile dots underground
      if(G.mapEntities) for(const e of G.mapEntities){
        if(!e.under) continue;
        const dx=(e.x-G.playerPos.x), dz=(e.z-G.playerPos.z); const sc=S/120;
        if(Math.abs(dx*sc)>S/2||Math.abs(dz*sc)>S/2) continue;
        ctx.fillStyle=e.hostile?'#ff5544':'rgba(255,255,255,.85)';
        ctx.beginPath(); ctx.arc(S/2+dx*sc,S/2+dz*sc,3,0,7); ctx.fill();
      }
      this.drawPlayerArrow(ctx,S/2,S/2,G.yaw,7,'#fff');
      return;
    }
    ctx.save(); ctx.beginPath(); ctx.arc(S/2,S/2,S/2,0,7); ctx.clip();
    const view=210, scale=S/view;
    const srcS=this.terrainCanvas.width;
    const sx=(G.playerPos.x/420+0.5)*srcS - (view/2/420)*srcS;
    const sy=(G.playerPos.z/420+0.5)*srcS - (view/2/420)*srcS;
    const sw=(view/420)*srcS;
    ctx.drawImage(this.terrainCanvas, sx,sy,sw,sw, 0,0,S,S);
    // fog of war: unexplored 12m cells dim in real time
    if(G.explored){
      const cell=12, cs=cell*scale;
      const cx0=Math.floor((G.playerPos.x-view/2)/cell), cx1=Math.floor((G.playerPos.x+view/2)/cell);
      const cz0=Math.floor((G.playerPos.z-view/2)/cell), cz1=Math.floor((G.playerPos.z+view/2)/cell);
      ctx.fillStyle='rgba(5,12,22,.62)';
      const pcx=Math.floor(G.playerPos.x/cell), pcz=Math.floor(G.playerPos.z/cell);
      for(let cx=cx0;cx<=cx1;cx++) for(let cz=cz0;cz<=cz1;cz++){
        if(G.explored.has(cx+','+cz)) continue;
        if(Math.max(Math.abs(cx-pcx),Math.abs(cz-pcz))<=2) continue; // always see your surroundings
        const px=S/2+(cx*cell+cell/2-G.playerPos.x)*scale, py=S/2+(cz*cell+cell/2-G.playerPos.z)*scale;
        ctx.fillRect(px-cs/2,py-cs/2,cs+1,cs+1);
      }
    }
    if(G.isNight){ ctx.fillStyle='rgba(6,10,44,.25)'; ctx.fillRect(0,0,S,S); }
    // heading cone (live)
    const ang=Math.atan2(G.forward.z,G.forward.x);
    ctx.fillStyle='rgba(255,255,255,.13)';
    ctx.beginPath(); ctx.moveTo(S/2,S/2);
    ctx.arc(S/2,S/2,S*0.36,ang-0.42,ang+0.42); ctx.closePath(); ctx.fill();
    // live creature markers
    if(G.mapEntities) for(const e of G.mapEntities){
      if(e.under) continue;
      const dx=(e.x-G.playerPos.x)*scale, dy=(e.z-G.playerPos.z)*scale;
      if(Math.abs(dx)>S/2||Math.abs(dy)>S/2) continue;
      ctx.fillStyle=e.hostile?'#ff5544':'rgba(255,255,255,.85)';
      ctx.beginPath(); ctx.arc(S/2+dx,S/2+dy,e.hostile?3:2.2,0,7); ctx.fill();
    }
    // objective (pulsing)
    if(G.objectivePos){
      const dx=(G.objectivePos.x-G.playerPos.x)*scale, dy=(G.objectivePos.z-G.playerPos.z)*scale;
      const cl=(v)=>Math.max(14,Math.min(S-14,v));
      const r=7+Math.sin(now*4)*1.6;
      ctx.fillStyle='#ffd23f'; ctx.strokeStyle='#7a4d00'; ctx.lineWidth=2;
      ctx.beginPath(); ctx.arc(cl(S/2+dx),cl(S/2+dy),r,0,7); ctx.fill(); ctx.stroke();
      ctx.fillStyle='#5a3c00'; ctx.font='bold 9px sans-serif'; ctx.textAlign='center'; ctx.fillText('!',cl(S/2+dx),cl(S/2+dy)+3);
    }
    if(G.markers) for(const m of G.markers){
      const dx=(m.x-G.playerPos.x)*scale, dy=(m.z-G.playerPos.z)*scale;
      if(Math.abs(dx)>S/2||Math.abs(dy)>S/2) continue;
      const rr=(m.r||4)+(m.color==='#ff9540'?Math.sin(now*7+m.x)*0.8:0);
      ctx.fillStyle=m.color; ctx.beginPath(); ctx.arc(S/2+dx,S/2+dy,rr,0,7); ctx.fill();
    }
    this.drawPlayerArrow(ctx,S/2,S/2,G.yaw,8,'#ffffff');
    ctx.restore();
    ctx.strokeStyle='rgba(255,255,255,.25)'; ctx.beginPath(); ctx.arc(S/2,S/2,S/2-1,0,7); ctx.stroke();
    ctx.fillStyle='#fff'; ctx.font='bold 13px sans-serif'; ctx.textAlign='center';
    ctx.fillText('N',S/2,16);
    ctx.font='bold 10px sans-serif';
    ctx.fillText(`${Math.round(G.playerPos.x)}, ${Math.round(G.playerPos.z)}`,S/2,S-7);
  }
  drawPlayerArrow(ctx,x,y,yaw,r,color){
    // yaw: our forward vector is (sin(yaw), 0, -cos(yaw))? see main. Arrow angle on north-up map:
    const a=Math.atan2(Math.sin(yaw), -Math.cos(yaw) *-1)*-1; // computed in drawCompass consistently below
    ctx.save(); ctx.translate(x,y); ctx.rotate(-yaw+Math.PI);
    // NOTE: main passes G.yaw such that facing north (-Z) = 0; arrow drawn pointing up at yaw 0.
    ctx.fillStyle=color; ctx.strokeStyle='#000'; ctx.lineWidth=1.5;
    ctx.beginPath(); ctx.moveTo(0,-r-3); ctx.lineTo(r*0.75,r); ctx.lineTo(0,r*0.35); ctx.lineTo(-r*0.75,r); ctx.closePath();
    ctx.fill(); ctx.stroke(); ctx.restore();
  }
  drawCompass(G){
    const cv=$('compass'); if(!cv) return; const ctx=cv.getContext('2d');
    const W=cv.width,H=cv.height; ctx.clearRect(0,0,W,H);
    const heading=((Math.atan2(G.forward.x,-G.forward.z)*180/Math.PI)+360)%360; // 0=N(-Z), 90=E(+X)
    ctx.font='bold 13px sans-serif'; ctx.textAlign='center';
    const pxPerDeg=1.15;
    const labels={0:'N',45:'NE',90:'E',135:'SE',180:'S',225:'SW',270:'W',315:'NW'};
    for(let d=-90;d<=90;d+=15){
      const abs=((heading+d)%360+360)%360;
      const x=W/2+d*pxPerDeg;
      ctx.fillStyle='#fff'; ctx.fillRect(x,H-12,1.5,7);
      if(labels[abs]!==undefined){ ctx.fillStyle= abs===0?'#ff6b5c': abs===180?'#8ad4ff':'#fff'; ctx.font='bold 13px sans-serif'; ctx.fillText(labels[abs],x,15); }
    }
    // objective marker
    if(G.objectivePos&&G.zone!=='underground'){
      const dx=G.objectivePos.x-G.playerPos.x, dz=G.objectivePos.z-G.playerPos.z;
      let bearing=((Math.atan2(dx,-dz)*180/Math.PI)+360)%360;
      let diff=bearing-heading; while(diff>180)diff-=360; while(diff<-180)diff+=360;
      if(Math.abs(diff)<80){ const x=W/2+diff*pxPerDeg;
        ctx.fillStyle='#ffd23f'; ctx.beginPath(); ctx.moveTo(x,18); ctx.lineTo(x-6,28); ctx.lineTo(x+6,28); ctx.closePath(); ctx.fill(); }
    }
    ctx.fillStyle='#ffb347'; ctx.beginPath(); ctx.moveTo(W/2-6,4); ctx.lineTo(W/2+6,4); ctx.lineTo(W/2,12); ctx.closePath(); ctx.fill();
  }
  drawWorldMap(cv,G){
    const ctx=cv.getContext('2d'); const S=cv.width; const now=performance.now()/1000;
    ctx.drawImage(this.terrainCanvas,0,0,S,S);
    if(G.isNight){ ctx.fillStyle='rgba(6,10,44,.22)'; ctx.fillRect(0,0,S,S); }
    // fog of war over unexplored cells (live)
    if(G.explored){
      const cell=12, cs=S*cell/420;
      ctx.fillStyle='rgba(5,12,22,.55)';
      const pcx=Math.floor(G.playerPos.x/cell), pcz=Math.floor(G.playerPos.z/cell);
      for(let cx=-18;cx<=17;cx++) for(let cz=-18;cz<=17;cz++){
        if(G.explored.has(cx+','+cz)) continue;
        if(Math.max(Math.abs(cx-pcx),Math.abs(cz-pcz))<=1) continue;
        const x=((cx*cell)/420+0.5)*S, y=((cz*cell)/420+0.5)*S;
        ctx.fillRect(x,y,cs+1,cs+1);
      }
    }
    const W2M=(x,z)=>this.worldToMap(x,z,S);
    // live creature dots (surface population + lab horrors)
    if(G.mapEntities) for(const e of G.mapEntities){
      if(G.zone==='underground' ? !e.under : e.under) continue;
      const [x,y]=W2M(e.x,e.z);
      ctx.fillStyle=e.hostile?'#ff5544':'rgba(255,255,255,.9)';
      ctx.beginPath(); ctx.arc(x,y,e.hostile?3.4:2.6,0,7); ctx.fill();
      ctx.strokeStyle='rgba(0,0,0,.6)'; ctx.lineWidth=1; ctx.stroke();
    }
    ctx.font='bold 15px sans-serif'; ctx.textAlign='left';
    REGIONS.filter(r=>r.id!=='heart').forEach(r=>{
      const [x,y]=W2M(r.x,r.z);
      const exploredRegion=G.visited&&G.visited[r.id];
      ctx.fillStyle=exploredRegion?'rgba(0,0,0,.55)':'rgba(0,0,0,.38)'; ctx.fillRect(x+8,y-13,ctx.measureText(r.name).width+10,20);
      ctx.fillStyle=exploredRegion?'#fff':'rgba(255,255,255,.75)'; ctx.fillText(r.name,x+13,y+2);
      ctx.fillStyle='#ffd23f'; ctx.beginPath(); ctx.arc(x,y,4,0,7); ctx.fill();
    });
    if(G.objectivePos&&G.zone!=='underground'){
      const [x,y]=W2M(G.objectivePos.x,G.objectivePos.z);
      const r=9+Math.sin(now*4)*3;
      ctx.strokeStyle='rgba(255,210,63,.85)'; ctx.lineWidth=2.5;
      ctx.beginPath(); ctx.arc(x,y,r,0,7); ctx.stroke();
      ctx.fillStyle='#ffd23f'; ctx.beginPath(); ctx.arc(x,y,6,0,7); ctx.fill();
      ctx.fillStyle='#5a3c00'; ctx.font='bold 11px sans-serif'; ctx.textAlign='center'; ctx.fillText('!',x,y+4); ctx.textAlign='left';
    }
    if(G.markers) for(const m of G.markers){ const [x,y]=W2M(m.x,m.z); ctx.fillStyle=m.color; ctx.beginPath(); ctx.arc(x,y,5,0,7); ctx.fill(); }
    if(G.sarahPos&&G.flags.sarahFound&&!G.sarahGone){ const [x,y]=W2M(G.sarahPos.x,G.sarahPos.z); ctx.fillStyle='#4be1ff'; ctx.beginPath(); ctx.arc(x,y,6,0,7); ctx.fill(); }
    // player heading cone + arrow
    const [px,py]=W2M(G.playerPos.x,G.playerPos.z);
    const ang=Math.atan2(G.forward.z,G.forward.x);
    ctx.fillStyle='rgba(255,255,255,.16)';
    ctx.beginPath(); ctx.moveTo(px,py); ctx.arc(px,py,36,ang-0.4,ang+0.4); ctx.closePath(); ctx.fill();
    ctx.save(); ctx.translate(px,py); ctx.rotate(-G.yaw+Math.PI);
    ctx.fillStyle='#fff'; ctx.strokeStyle='#000'; ctx.lineWidth=2;
    ctx.beginPath(); ctx.moveTo(0,-13); ctx.lineTo(8,9); ctx.lineTo(0,4); ctx.lineTo(-8,9); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
    ctx.fillStyle='#fff'; ctx.font='bold 17px sans-serif'; ctx.textAlign='left'; ctx.fillText('N ↑',14,24);
    ctx.textAlign='right';
    const wIcon=G.weather==='storm'?'⛈':G.weather==='rain'?'🌧':(G.isNight?'🌙':'☀️');
    ctx.fillText(`${wIcon} Day ${G.day} ${G.clockText||''}`,S-14,24);
    ctx.textAlign='left';
  }
  // ---------- HUD updates ----------
  updateHUD(G){
    const set=(id,v)=>{ const e=$(id); if(e) e.style.width=Math.max(0,Math.min(100,v))+'%'; };
    set('bar-health',G.stats.health); set('bar-hunger',G.stats.hunger); set('bar-thirst',G.stats.thirst); set('bar-energy',G.stats.energy);
    $('bar-health').classList.toggle('low',G.stats.health<30);
    $('num-health').textContent=Math.ceil(G.stats.health);
    $('num-hunger').textContent=Math.ceil(G.stats.hunger);
    $('num-thirst').textContent=Math.ceil(G.stats.thirst);
    $('num-energy').textContent=Math.ceil(G.stats.energy);
    $('clock').textContent=`${G.isNight?'🌙':'☀️'} Day ${G.day} · ${G.clockText}`;
    $('region-label').textContent=G.region?G.region.name:'';
    // quest
    const q=G.currentQuest;
    if(q){
      $('quest-chapter').textContent=CHAPTER_TITLES[q.chapter]||'';
      $('quest-title').textContent=q.title;
      $('quest-hint').textContent=q.hint;
      $('quest-dist').textContent=G.objectiveDistText||'';
    }
    this.renderWeaponBar(G);
  }
  renderWeaponBar(G){
    const bar=$('weapon-bar'); if(!bar) return;
    const weapons=WEAPON_ORDER.filter(w=>G.inventory[w]>0).concat(G.inventory.raftKit>0?['raftKit']:[]);
    const rest=Object.keys(ITEMS).filter(id=>G.inventory[id]>0&&!weapons.includes(id)&&!ITEMS[id].quest);
    const slots=weapons.concat(rest).slice(0,10);
    const sig=slots.map(id=>id+'x'+G.inventory[id]).join(',')+'|'+G.equipped;
    if(bar._key===sig) return; bar._key=sig;
    bar.innerHTML='';
    slots.forEach((id,i)=>{
      const it=ITEMS[id]; const b=document.createElement('button');
      b.className='wslot'+(G.equipped===id?' active':'');
      b.innerHTML=`<span class="hs-key">${i+1}</span><span>${it.icon}</span>`+(it.tool?'':`<span class="hs-cnt">×${G.inventory[id]}</span>`);
      b.title=`${it.name} — ${it.desc}`;
      if(it.tool) b.addEventListener('click',()=>this.cb.onEquip&&this.cb.onEquip(id));
      else if(it.food||it.water||it.heal||it.use) b.addEventListener('click',()=>this.cb.onUseItem&&this.cb.onUseItem(id));
      bar.appendChild(b);
    });
    for(let i=slots.length;i<10;i++){ const e=document.createElement('div'); e.className='wslot empty'; bar.appendChild(e); }
    if(slots.length===0&&bar.firstChild) bar.firstChild.innerHTML='✊';
  }
  setToolTip(text){ const e=$('tool-tip'); if(e) e.textContent=text||''; }
  setInteract(label){
    const p=$('interact-prompt');
    if(label){ p.classList.remove('hidden'); $('interact-label').textContent=label; }
    else p.classList.add('hidden');
  }
  setBuildPrompt(on){ $('build-prompt').classList.toggle('hidden',!on); }
  toast(msg,ms=2600){
    const t=this.els.toast; t.textContent=msg; t.classList.add('show');
    clearTimeout(this._toastTimer); this._toastTimer=setTimeout(()=>t.classList.remove('show'),ms);
  }
  banner(msg,ms=4200){
    const b=this.els.banner; b.textContent=msg; b.classList.remove('hidden');
    clearTimeout(this._bannerTimer); this._bannerTimer=setTimeout(()=>b.classList.add('hidden'),ms);
  }
  damageFlash(strength=1){
    const v=$('damage-vignette'); v.style.transition='none'; v.style.opacity=Math.min(0.95,0.35*strength+0.25);
    requestAnimationFrame(()=>{ v.style.transition='opacity .7s'; v.style.opacity=0; });
  }
  setBoss(frac,label){
    const bb=$('boss-bar');
    if(frac===null){ bb.classList.add('hidden'); return; }
    bb.classList.remove('hidden');
    $('boss-fill').style.width=(Math.max(0,frac)*100)+'%';
    if(label) $('boss-sub').textContent=label;
  }
  setMutedIcon(m){ const b=$('btn-sound'); if(b) b.textContent=m?'🔇':'🔊'; }
  fade(on=true){ $('fade').style.opacity=on?1:0; $('fade').style.pointerEvents=on?'all':'none'; }
  // ---------- dialogue & cinematic ----------
  showDialogue(lines,onDone){
    this.dlg={active:true,lines:lines.slice(),idx:0,onDone:onDone||null};
    $('dialogue').classList.remove('hidden'); this.renderDialogue(); this.cb.onDialogue&&this.cb.onDialogue(true);
  }
  renderDialogue(){
    const l=this.dlg.lines[this.dlg.idx]; if(!l){ this.endDialogue(); return; }
    $('dlg-speaker').textContent=l.speaker||''; $('dlg-speaker').style.color = l.speaker==='SARAH'?'#4be1ff': l.speaker==='SYSTEM'?'#7de08a': l.speaker==='THE GUARDIAN'?'#ff6b9d':'#ffb347';
    $('dlg-text').textContent=l.text;
  }
  advanceDialogue(){
    if(!this.dlg.active) return false;
    this.dlg.idx++;
    if(this.dlg.idx>=this.dlg.lines.length){ this.endDialogue(); }
    else this.renderDialogue();
    if(this.cb.onClickSound) this.cb.onClickSound();
    return true;
  }
  endDialogue(){
    this.dlg.active=false; $('dialogue').classList.add('hidden');
    this.cb.onDialogue&&this.cb.onDialogue(false);
    const f=this.dlg.onDone; this.dlg.onDone=null; if(f) f();
  }
  showCinematic(lines,onDone){
    this.cine={active:true,lines:lines.slice(),idx:0,onDone:onDone||null};
    $('cinematic').classList.remove('hidden'); this.renderCine();
  }
  renderCine(){
    const l=this.cine.lines[this.cine.idx];
    $('cine-speaker').textContent=l.speaker||'';
    $('cine-text').textContent=l.text;
  }
  advanceCinematic(){
    if(!this.cine.active) return false;
    this.cine.idx++;
    if(this.cine.idx>=this.cine.lines.length){ this.endCinematic(); }
    else this.renderCine();
    return true;
  }
  endCinematic(){
    this.cine.active=false; $('cinematic').classList.add('hidden');
    const f=this.cine.onDone; this.cine.onDone=null; if(f) f();
  }
  showEnding(ending){
    $('ending-kicker').textContent='THE FORGOTTEN ISLAND';
    $('ending-title').textContent=ending.title;
    $('ending-lines').innerHTML=ending.lines.map(l=>`<p>${l}</p>`).join('');
    $('ending-tag').textContent=ending.tag;
    $('ending-screen').classList.remove('hidden');
  }
  // ---------- modal panels ----------
  openPanel(kind){
    this.currentPanel=kind;
    const titles={inventory:'🎒 INVENTORY',craft:'🔨 CRAFTING',build:'🏕️ BUILDING',map:'🗺️ ISLAND MAP — aerial survey',journal:'📖 JOURNAL',settings:'⚙️ SETTINGS',how:'🎮 HOW TO PLAY'};
    $('modal-title').textContent=titles[kind]||kind;
    $('modal').classList.remove('hidden');
    this.cb.onPanelOpen&&this.cb.onPanelOpen(true);
    const c=$('modal-content'); const G=this.G;
    if(kind==='inventory') c.innerHTML=this.inventoryHTML(G);
    else if(kind==='craft') c.innerHTML=this.craftHTML(G);
    else if(kind==='build') c.innerHTML=this.buildHTML(G);
    else if(kind==='map') c.innerHTML=this.mapHTML(G);
    else if(kind==='journal') c.innerHTML=this.journalHTML(G);
    else if(kind==='settings') c.innerHTML=this.settingsHTML(G);
    else if(kind==='how') c.innerHTML=this.howHTML();
    this.wirePanel(kind);
    if(kind==='map'){
      const cv=document.createElement('canvas'); cv.id='big-map'; cv.width=cv.height=760;
      const host=c.querySelector('.map-host');
      if(host){ host.replaceChildren(cv); this._bigMapCanvas=cv; this.drawWorldMap(cv,G); }
      if(this._mapTimer) clearInterval(this._mapTimer);
      this._mapTimer=setInterval(()=>{ if(this.currentPanel==='map'&&this._bigMapCanvas) this.drawWorldMap(this._bigMapCanvas,this.G); },600);
    } else if(this._mapTimer){ clearInterval(this._mapTimer); this._mapTimer=null; }
  }
  closePanel(){
    if(this._mapTimer){ clearInterval(this._mapTimer); this._mapTimer=null; }
    if($('modal').classList.contains('hidden')) return;
    $('modal').classList.add('hidden'); this.currentPanel=null;
    this.cb.onPanelOpen&&this.cb.onPanelOpen(false);
  }
  get panelOpen(){ return !$('modal').classList.contains('hidden'); }
  ingHTML(of,G){
    return Object.entries(of).map(([id,n])=>{
      const have=G.inventory[id]||0; const it=ITEMS[id];
      return `<span class="${have>=n?'ok':'no'}">${it?it.icon+' '+it.name:''} ${have}/${n}</span>`;
    }).join(' · ');
  }
  recipeAvailable(r,G){
    if(r.unlock && !(G.inventory[r.unlock]>0||G.flags['crafted_'+r.unlock])) return {ok:false,why:'Locked — first craft/find: '+(ITEMS[r.unlock]?.name||r.unlock)};
    if(r.station==='campfire' && !G.nearCampfire) return {ok:false,why:'Must stand at a campfire'};
    if(r.station==='workbench' && !G.nearWorkbench) return {ok:false,why:'Must stand at a workbench (B)'};
    for(const [id,n] of Object.entries(r.of)) if((G.inventory[id]||0)<n) return {ok:false,why:'Missing materials'};
    return {ok:true};
  }
  inventoryHTML(G){
    const entries=Object.entries(G.inventory).filter(([,n])=>n>0);
    if(!entries.length) return '<p>Your pack is empty. Gather wood, stone and food from the island.</p>';
    let h='<div class="inv-grid">';
    for(const [id,n] of entries){
      const it=ITEMS[id]; if(!it) continue;
      h+=`<div class="inv-item"><div class="ic">${it.icon}</div><div class="nm">${it.name}</div><div class="ct">×${n}</div><div class="ds">${it.desc||''}</div>`;
      if(it.food||it.water||it.heal) h+=`<button data-use="${id}">${it.food?'🍗 Eat':it.water?'💧 Drink':'❤️ Use'}</button>`;
      else if(it.tool) h+=`<button data-equip="${id}">${G.equipped===id?'✓ Equipped':'Equip'}</button>`;
      else if(id==='coconut') h+=`<button data-use="${id}">Eat / Drink</button>`;
      h+='</div>';
    }
    return h+'</div>';
  }
  craftHTML(G){
    let h='<p style="opacity:.85">Crafting stations: <b>campfire</b> recipes need you beside a lit campfire. <b>Workbench</b> recipes need a workbench nearby.</p>';
    for(const r of RECIPES){
      const out=ITEMS[r.out]; const av=this.recipeAvailable(r,this.G);
      h+=`<div class="recipe"><div class="ic">${out.icon}</div><div class="info"><div class="nm">${out.name}</div>
        <div class="ds" style="opacity:.8">${out.desc||''}</div>
        <div class="ing">${this.ingHTML(r.of,G)}</div>
        ${!av.ok?`<div class="locked">🔒 ${av.why}</div>`:''}
        <div style="opacity:.7;font-size:12px">${r.hint||''}</div></div>
        <button data-craft="${r.id}" ${av.ok?'':'disabled'}>Craft</button></div>`;
    }
    return h;
  }
  buildHTML(G){
    let h='<p style="opacity:.85">Choose a structure, then it appears in front of you: <b>click / tap ⚔️</b> to build, <b>R</b> to rotate, <b>B / ✕</b> to cancel. Yellow ghost = too close to colliding objects/water.</p><div class="build-grid">';
    for(const b of BUILDINGS){
      const can=Object.entries(b.of).every(([id,n])=>(G.inventory[id]||0)>=n);
      h+=`<div class="build-card"><div class="ic">${b.icon}</div><div class="info"><div class="nm">${b.name}</div>
        <div class="ds" style="opacity:.8">${b.desc}</div><div class="ing">${this.ingHTML(b.of,G)}</div></div>
        <button data-build="${b.id}" ${can?'':'disabled'}>Place…</button></div>`;
    }
    return h+'</div>';
  }
  mapHTML(G){
    return `<img class="map-img" src="assets/images/island-map.png" alt="Forgotten Island map">
      <p style="margin:12px 0 6px"><b>Live expedition map</b> — you are the white arrow, objective is <span style="color:#ffd23f">● gold</span>, campfires are orange, Sarah is cyan.</p>
      <div class="map-host"></div>
      <div class="legend">${REGIONS.map(r=>`<span>● ${r.name} <i>(${r.diff})</i></span>`).join('')}</div>
      <p style="opacity:.8;font-size:12.5px">Compass · minimap (top-right) updates live. The Heart Chamber lies below the south-west fissure.</p>`;
  }
  journalHTML(G){
    let h='';
    QUESTS.forEach((q,i)=>{
      const done=q.done(G) || (G.questIndex>i);
      const cur=i===G.questIndex;
      if(i> G.questIndex+2 && !done) return;
      h+=`<div class="journal-item ${done?'done':cur?'current':''}"><div class="jt">${done?'✔':cur?'▶':'·'} ${q.title}</div><div class="jh">${CHAPTER_TITLES[q.chapter]||''} — ${q.hint}</div></div>`;
    });
    return h||'<p>No quests.</p>';
  }
  settingsHTML(G){
    const s=G.settings;
    return `
    <div class="set-row"><span>Graphics quality<br><small style="opacity:.75">Shadows / resolution. Lower for smooth mobile fps.</small></span>
      <select id="set-quality"><option value="low">Low (mobile)</option><option value="medium" ${s.quality==='medium'?'selected':''}>Medium</option><option value="high" ${s.quality==='high'?'selected':''}>High</option></select></div>
    <div class="set-row"><span>Mouse / camera sensitivity</span><input id="set-sens" type="range" min="0.4" max="2.4" step="0.1" value="${s.sensitivity||1}"></div>
    <div class="set-row"><span>Ambient music &amp; nature sounds</span><button id="set-sound">${G.soundMuted?'🔇 Off':'🔊 On'}</button></div>
    <div class="set-row"><span>Erase save &amp; start over<br><small style="opacity:.75">Deletes your autosave.</small></span><button id="set-reset" style="background:#7a2216;border-color:#ff8a7a">🗑️ Reset save</button></div>
    <p style="opacity:.8;font-size:12.5px">Autosave: your run saves automatically on day change, sleep, major story beats and when you quit to menu.</p>`;
  }
  howHTML(){
    return `<p><b>Goal:</b> survive the island, find Sarah, uncover Project Eclipse — and choose how the story ends. Then keep surviving in free roam.</p>
    <p><b>Move:</b> WASD / left joystick · <b>Look:</b> mouse (click to lock) / drag right side<br>
    <b>Sprint</b> Shift / 🏃 · <b>Jump / climb out of water</b> Space / ⬆️</p>
    <p><b>Attack / Gather</b> Left-click (hold a bow to draw) / ⚔️ — swing at trees, rocks, animals. You gather automatically when your tool connects.<br>
    <b>Interact</b> E / E button · <b>Inventory</b> I · <b>Craft</b> C · <b>Build</b> B · <b>Map</b> M · <b>Journal</b> J · <b>Rotate build</b> R</p>
    <p><b>Survival:</b> eat berries/cooked meat, drink coconuts/river water (filter it!), sleep at a shelter to restore energy and save. Nights are dangerous — stay by firelight and keep a torch handy in the Dark Forest.</p>
    <p><b>Weapons:</b> click a tool in the bottom bar (1–6 keys too): Stone Axe → Spear → Machete → Bow → Rifle. Sarah fights beside you once rescued.</p>
    <p><b>Story path:</b> wreck beach → old house (notebook) → military radio → FIND SARAH → ancient map &amp; seals → repair tower → survive the Great Storm → Heart Chamber → defeat the Guardian → choose your ending.</p>`;
  }
  wirePanel(kind){
    const c=$('modal-content');
    c.querySelectorAll('[data-use]').forEach(b=>b.onclick=()=>{ this.cb.onUseItem&&this.cb.onUseItem(b.dataset.use); this.openPanel('inventory'); });
    c.querySelectorAll('[data-equip]').forEach(b=>b.onclick=()=>{ this.cb.onEquip&&this.cb.onEquip(b.dataset.equip); this.openPanel('inventory'); });
    c.querySelectorAll('[data-craft]').forEach(b=>b.onclick=()=>{ this.cb.onCraft&&this.cb.onCraft(b.dataset.craft); this.openPanel('craft'); });
    c.querySelectorAll('[data-build]').forEach(b=>b.onclick=()=>{ const id=b.dataset.build; this.closePanel(); this.cb.onBuildSelect&&this.cb.onBuildSelect(id); });
    const q=$('set-quality'); if(q) q.onchange=()=>this.cb.onQuality&&this.cb.onQuality(q.value);
    const sens=$('set-sens'); if(sens) sens.oninput=()=>{ this.G.settings.sensitivity=parseFloat(sens.value); };
    const snd=$('set-sound'); if(snd) snd.onclick=()=>{ this.cb.onToggleSound&&this.cb.onToggleSound(); this.openPanel('settings'); };
    const rst=$('set-reset'); if(rst) rst.onclick=()=>{ if(rst._armed){ localStorage.removeItem('forgottenIslandSaveV1'); this.cb.onResetSave&&this.cb.onResetSave(); } else { rst._armed=true; rst.textContent='⚠️ Tap again to erase save'; } };
  }
}
