import {factory380,is380,presets380} from './vci380.js?v=1.1.2'
import {stage} from './stage.js?v=1.1.2'
import {roles,roleOf,accepts,normalize,sameInput,externalBus} from './rig.js?v=1.1.2'
'use strict';
import {createEQ,eqValue,eqFraction} from './eq.js?v=1.1.2'
import {audience} from './audience.js?v=1.1.2'
import {render,roll} from './patterns.js?v=1.1.2'
import {titles,pathFor,prepareParts,printAtTempo} from './records.js?v=1.1.2'
import {songs,draw as drawSongs} from './songs.js?v=1.1.2'
let playlist=read('djlab-shuffle-v1',null)??{}
const $=id=>document.getElementById(id), clamp=(x,a,b)=>Math.min(b,Math.max(a,x)), mod=(x,n)=>((x%n)+n)%n;
function read(k,f){try{return JSON.parse(localStorage.getItem(k))??f}catch{return f}}
function save(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{}}
// 旋鈕連續轉動時，停手後才寫入一次
const lateSaves=new Map()
function saveLater(k,v){clearTimeout(lateSaves.get(k)?.timer);lateSaves.set(k,{v,timer:setTimeout(()=>{lateSaves.delete(k);save(k,v)},400)})}
window.addEventListener('pagehide',()=>{for(const [k,x] of lateSaves){clearTimeout(x.timer);save(k,x.v)}lateSaves.clear()})
// 文字沒變就不碰畫面，避免多餘的重新排版
function put(id,text){const el=$(id);text=String(text);if(el.textContent!==text)el.textContent=text}
function setVar(el,name,value){const seen=el.cssSeen||={};if(seen[name]!==value){seen[name]=value;el.style.setProperty(name,value)}}
// 裝置或網路沒回應時不能無限等待，否則按鈕會一直鎖住
function within(job,ms,text){let timer;return Promise.race([job,new Promise((_,no)=>{timer=setTimeout(()=>no(Error(text)),ms)})]).finally(()=>clearTimeout(timer))}
let meter,level="easy",ranked=false,busy=false,ctx, master, midi, learning=null, mappings=read('djlab-mappings',[]), history=read('djlab-history',[]), session=null, initPromise;
const levels={easy:'純鼓',medium:'器樂',hard:'英文演唱'};const decks=['A','B'].map((id,i)=>({id,i,bpm:i?128:124,pitch:0,pos:0,at:0,playing:false,source:null,buffer:null,original:true,name:i?'Pulse / Percussion':'Grid / House',volume:i?0:1,low:0,mid:0,high:0,angle:0}));
const rate=d=>1+d.pitch/100, bpm=d=>Math.round(d.bpm*rate(d)*10)/10;
// Unwrapped playback clock keeps the vinyl moving across audio loop boundaries.
const degreesPerSecond=200
function rotation(d,now=ctx?.currentTime||0){
 return d.angle+(d.playing?elapsed(d,now)*degreesPerSecond:0)
}
function paintDisc(d,now){
 const angle=rotation(d,now)
 const disc=$('disc'+d.id)
 setVar(disc,'--rotation',mod(angle,360).toFixed(3)+'deg')
 if(disc.classList.contains('spinning')!==d.playing)disc.classList.toggle('spinning',d.playing)
}
function position(d,at=ctx?.currentTime){return d.buffer?mod(d.pos+(d.playing?elapsed(d,at):0),d.buffer.duration):0}
function audioBuffer(base,type,song){
 const sr=ctx.sampleRate,beat=60/base
 const b=ctx.createBuffer(1,Math.round(sr*beat*32),sr),d=decks[type]
 d.pattern=song==null?roll(d.pattern,decks[1-type].pattern):{drum:song}
 const track=songs[d.pattern.drum]
 d.name=level==='easy'?'Drum Kit '+(d.pattern.drum+1):track.name+' · '+titles[d.pattern.drum][1]
 d.loaded=level==='easy'
 d.solo=false;d.vocal=null
 const button=$('vocal'+d.id)
 button.hidden=level!=='hard'||ranked
 button.setAttribute('aria-pressed','false')
 button.textContent='清唱'
 if(d.loaded)render(b.getChannelData(0),sr,beat,type,level,d.pattern)
 return b
}
async function prepareTrack(d,parts){
 if(d.loaded||!d.buffer)return
 const pending=d.buffer
 const [song,voice]=parts||await prepareParts(ctx,d.pattern.drum,level==='hard')
 if(d.buffer!==pending)return
 d.buffer=printAtTempo(ctx,song,d.bpm)
 d.vocal=voice?printAtTempo(ctx,voice,d.bpm):null
 d.loaded=true
 peaks(d)
}
function switchVocal(d,on){
 const live=d.playing
 if(live)stop(d)
 d.solo=on
 const btn=$('vocal'+d.id)
 btn.setAttribute('aria-pressed',String(on))
 btn.textContent=on?'混音':'清唱'
 if(live)start(d)
}
function peaks(d){let a=d.buffer.getChannelData(0), count=4096;d.peaks=new Float32Array(count);for(let i=0;i<count;i++){let s=Math.floor(i*a.length/count),e=Math.floor((i+1)*a.length/count),m=0;for(let j=s;j<e;j++)m=Math.max(m,Math.abs(a[j]));d.peaks[i]=m}}
function setOriginal(d,base,song){stop(d);d.original=true;d.bpm=base;d.name=d.i?'Pulse':'Grid';d.pitch=0;d.pickup=false;d.pendingPitch=null;d.pos=0;d.angle=0;d.buffer=audioBuffer(base,d.i,song);peaks(d);syncUI(d)}
let program,phones,route='off',links=[],headAudio,deviceKey='',masterKey='',switching=false
const panel=$('routing')
function notifyRoute(msg){$('routingMsg').textContent=msg}
function showRouting(){if(!panel.open){panel.showModal();$('applyRoute').disabled=!!session;$('checkMain').disabled=switching;$('checkPhones').disabled=!!session||route==='off';if(session)notifyRoute('可直接測試主喇叭，計時會繼續。更換輸出需先結束本局。')}}
function cueState(d,on){
 d.listening=on
 const button=$('pfl'+d.id)
 button.setAttribute('aria-pressed',String(on))
 button.textContent='內耳 CUE '+d.id+(on?' · 開':'')
 if(d.tap)d.tap.gain.setTargetAtTime(on?1:0,ctx.currentTime,.004)
}
function monitorHint(msg){
 const el=$('monitorHint')
 el.textContent=msg
 el.hidden=false
 clearTimeout(monitorHint.timer)
 monitorHint.timer=setTimeout(()=>el.hidden=true,6500)
}
function listen(d){
 if(switching||external)return
 if(route==='off'){
  monitorHint(session?'耳機還沒設定。請在本局結束後按右上角「耳機設定」。':'要用耳機預聽，請先按右上角「耳機設定」。')
  return
 }
 cueState(d,!d.listening)
 if(d.listening&&!d.playing)monitorHint(d.id+' 軌監聽已開，按 PLAY 才會有聲音。')
}
const output380=()=>[...$('mainDevice').options].find(o=>o.value&&/vci[\s_-]*380/i.test(o.text))
const default380=()=>ctx.destination.maxChannelCount>=4&&inputs().some(active380)
let external=null
function externalUI(on){
 $('checkMain').textContent=on?'測試 A · 1–2':'測試主喇叭'
 $('checkPhones').textContent=on?'測試 B · 3–4':'測試耳機'
 for(const id of ['pflA','pflB','hpGain','cross'])$(id).disabled=on
 document.querySelectorAll('.knobBank .encoder').forEach(el=>{el.inert=on;el.style.opacity=on?'.45':''})
 mix()
}
function direct(){
 if(external){external.close();external=null}

 program.disconnect();phones.disconnect()
 for(const node of links)node.disconnect()
 links=[]
 if(headAudio){headAudio.pause();headAudio.srcObject=null;headAudio=null}
 route='off';deviceKey='';externalUI(false)
 decks.forEach(d=>cueState(d,false))
 ctx.destination.channelCount=2
 ctx.destination.channelInterpretation='speakers'
 program.connect(ctx.destination)
 $('audioSetup').textContent='耳機設定'
 $('checkPhones').disabled=true
}
function stereo(node){node.channelCount=2;node.channelCountMode='explicit';node.channelInterpretation='speakers';return node}
function fourChannels(reverse){
 const dest=ctx.destination
 if(dest.maxChannelCount<4)throw Error('瀏覽器僅提供 '+dest.maxChannelCount+' 聲道。請檢查系統的四聲道設定，或改選兩個獨立輸出。')
 dest.channelCount=4;dest.channelInterpretation='discrete'
 if(dest.channelCount!==4)throw Error('無法啟用四聲道。')
 const merger=ctx.createChannelMerger(4);links.push(merger)
 program.disconnect()
 for(const [bus,offset] of [[program,reverse?2:0],[phones,reverse?0:2]]){
  const split=ctx.createChannelSplitter(2);links.push(split)
  bus.connect(split)
  split.connect(merger,0,offset);split.connect(merger,1,offset+1)
 }
 merger.connect(dest)
}
async function scan(ask=false){
 try{
 if(ask&&![...$('mainDevice').options].some(o=>o.value&&/vci[ -]?380/i.test(o.text))){
 const stream=await navigator.mediaDevices.getUserMedia({audio:true})
 stream.getTracks().forEach(t=>t.stop())
 }
 const list=(await within(navigator.mediaDevices.enumerateDevices(),5000,'讀取裝置逾時')).filter(x=>x.kind==='audiooutput'&&x.deviceId&&!['default','communications'].includes(x.deviceId))
 for(const id of ['mainDevice','headDevice']){
 const field=$(id),old=field.value
 field.replaceChildren(new Option(id==='mainDevice'?'系統預設主輸出':'選擇獨立耳機裝置',''))
 list.forEach((x,i)=>field.add(new Option(x.label||'輸出 '+(i+1),x.deviceId)))
 if(old&&list.some(x=>x.deviceId===old))field.value=old
 else if(id==='mainDevice')field.value=masterKey
 }
 if(ask)notifyRoute('已更新裝置清單，請選擇輸出後套用。')
 }catch{notifyRoute('無法讀取更多裝置。可先在系統設定將控制器設為預設輸出，再嘗試四聲道。')}
}
async function applyRoute(){
 if(switching||session)return
 switching=true;$('applyRoute').disabled=true;$('question').disabled=true
 try{
 await init()
 decks.forEach(clearCue);decks.forEach(stop)
 direct()
 const mode=$('routeMode').value,main=$('mainDevice').value,hp=$('headDevice').value
 if(main!==masterKey){
 if(!ctx.setSinkId)throw Error('此瀏覽器無法切換輸出，請改用系統預設裝置。')
 const change=ctx.setSinkId(main).then(()=>{masterKey=main});await within(change,8000,'輸出裝置沒有回應，請重新接上後再試。')
 }
 if(mode==='external'){
  external=externalBus(ctx,decks)
  program.disconnect()
  decks.forEach((d,i)=>d.eq.input.connect(external.pairs[i].trim))
 }
 if(mode==='four'||mode==='reverse')fourChannels(mode==='reverse')
 if(mode==='pair'){
 if(!main||!hp||main===hp)throw Error('請明確選擇兩個不同的輸出裝置，不能使用系統預設。')
 const stream=ctx.createMediaStreamDestination()
 headAudio=new Audio()
 if(!headAudio.setSinkId)throw Error('此瀏覽器無法指定第二個音訊輸出。')
 await within(headAudio.setSinkId(hp),8000,'耳機裝置沒有回應，請重新接上後再試。')
 headAudio.srcObject=stream.stream
 await within(headAudio.play(),8000,'耳機裝置沒有回應，請重新接上後再試。')
 phones.connect(stream);links.push(stream);deviceKey=hp
 }
 route=mode
 rememberRoute()
 if(external){
  externalUI(true)
  $('checkPhones').disabled=false
  $('audioSetup').textContent='外接 Mixer'
  notifyRoute('已分軌，請先調低 Mixer 音量，測試左右兩組輸出。VOL 僅用於交卷。')
  return
 }
 $('checkPhones').disabled=mode==='off'
 $('audioSetup').textContent=mode==='off'?'耳機設定':mode==='pair'?'耳機 · 雙裝置':'耳機 · 4CH'
 notifyRoute(mode==='off'?'目前只輸出主聲道。':'已套用。先調低音量，分別試聽兩個輸出，確認耳機測試音沒有從喇叭傳出。')
 }catch(e){if(program)direct();notifyRoute(e.message||'輸出無法啟用，已關閉耳機監聽。')}
 finally{switching=false;$('applyRoute').disabled=false;$('question').disabled=false}
}
async function ping(head){
 if(switching||(head&&route==='off'))return
 if(!head&&!external&&!+$('master').value){notifyRoute('請先調高 MASTER 再測試。');return}
 await init()
 if(!head)notifyRoute('測試音送往目前套用的主輸出，未套用的選項不會生效。')
 const tone=ctx.createOscillator(),vol=ctx.createGain(),t=ctx.currentTime
 tone.frequency.value=head?740:370
 vol.gain.setValueAtTime(0,t);vol.gain.linearRampToValueAtTime(.095,t+.02);vol.gain.linearRampToValueAtTime(0,t+.45)
 tone.connect(vol).connect(external?external.pairs[head?1:0].trim:head?phones:master);tone.start(t);tone.stop(t+.5)
}
$('checkMain').onclick=()=>ping(false).catch(e=>notifyRoute('測試失敗：'+e.message))
$('checkPhones').onclick=()=>ping(true)
$('routeMode').onchange=()=>{$('headField').hidden=$('routeMode').value!=='pair';$('externalInfo').hidden=$('routeMode').value!=='external'}
$('audioSetup').onclick=showRouting

$('scan').onclick=()=>scan(true)
$('applyRoute').onclick=applyRoute
$('doneRouting').onclick=()=>panel.close()
$('hpGain').value=read('djlab-hp',.3);$('hpValue').textContent=Math.round(+$('hpGain').value*100)+'%'
$('hpGain').oninput=()=>{const v=+$('hpGain').value;saveLater('djlab-hp',v);put('hpValue',Math.round(v*100)+'%');if(phones)phones.gain.setTargetAtTime(v,ctx.currentTime,.01)}
navigator.mediaDevices?.addEventListener?.('devicechange',async()=>{
 // macOS 常在插拔其他裝置或取得權限時觸發 devicechange；只有正在使用的輸出真的消失才關閉監聽。
 await scan()
 if(route!=='off'&&!switching&&!routeAlive()){
 if(external){if(session)endRound();decks.forEach(clearCue);decks.forEach(stop)}
 direct();$('status').textContent='耳機輸出裝置已拔除，接回後再播放會自動恢復。'
 notifyRoute('使用中的輸出裝置已拔除，已關閉監聽。接回後，下次播放或開局會自動恢復上次的設定。')
 }else if(route==='off'&&ctx&&program)restoreRoute()
})
// 記住上次成功套用的耳機設定，下次開啟或裝置接回時自動套用。
function rememberRoute(){
 const label=id=>$(id).selectedOptions[0]?.text||''
 save('djlab-route',{mode:route,main:$('mainDevice').value,mainLabel:$('mainDevice').value?label('mainDevice'):'',hp:$('headDevice').value,hpLabel:$('headDevice').value?label('headDevice'):''})
}
function pickDevice(id,key,text){
 const opts=[...$(id).options]
 const hit=opts.find(o=>key&&o.value===key)||opts.find(o=>text&&o.value&&o.text===text)
 return hit?hit.value:null
}
function routeAlive(){
 const has=k=>!k||[...$('mainDevice').options].some(o=>o.value===k)
 if(!has(masterKey))return false
 if(route==='pair'&&!has(deviceKey))return false
 if((route==='four'||route==='reverse')&&ctx.destination.maxChannelCount<4)return false
 return true
}
let restoring=null,askedDevices=false
function restoreRoute(){
 // 同時多處呼叫時共用同一次恢復，播放會等它完成
 return restoring||=applySaved().finally(()=>{restoring=null})
}
async function applySaved(){
 const saved=read('djlab-route',null)
 if(saved?.mode==='off'||route!=='off'||switching||session||decks.some(d=>d.playing))return
 await scan()
 if(!saved){
  // 第一次使用：認得出 VCI-380 就直接開四聲道，不用手動設定
  const device=ctx.setSinkId&&output380()
  if(!device&&!default380())return
  $('routeMode').value='four';$('routeMode').onchange()
  $('mainDevice').value=device?device.value:''
  await applyRoute()
  if(route==='four')monitorHint('已自動開啟耳機監聽。')
  return
 }
 const four=saved.mode==='four'||saved.mode==='reverse'
 let main=saved.main?pickDevice('mainDevice',saved.main,saved.mainLabel):''
 // 讀不到裝置清單時，若 Mac 預設輸出就是四聲道的控制器，直接用預設輸出。
 if(main==null&&four&&ctx.destination.maxChannelCount>=4)main=''
 // 上次用預設輸出，但預設已換成兩聲道裝置：改找 VCI-380
 if(main===''&&four&&ctx.destination.maxChannelCount<4)main=output380()?.value??null
 const hp=saved.mode==='pair'?pickDevice('headDevice',saved.hp,saved.hpLabel):''
 if(main==null||hp==null){askDevices();return}
 $('routeMode').value=saved.mode;$('routeMode').onchange()
 $('mainDevice').value=main;$('headDevice').value=hp
 // 聲道數要切到該裝置後才知道，由 applyRoute 檢查
 await applyRoute()
 monitorHint(route===saved.mode?'已自動套用上次的耳機設定。':'耳機設定無法自動恢復：'+$('routingMsg').textContent)
}
// Chrome 沒有麥克風權限時不會給裝置名稱。每次開頁最多問一次，不擋住播放。
async function askDevices(){
 const missing='找不到上次的耳機輸出。請確認控制器已接上並開機。'
 if(askedDevices){monitorHint(missing);return}
 askedDevices=true
 let state=''
 try{state=(await navigator.permissions.query({name:'microphone'})).state}catch{}
 if(state==='granted'){monitorHint(missing);return}
 if(state!=='denied'){
  monitorHint('要恢復耳機設定，請在 Chrome 選「每次造訪都允許」麥克風。只用來辨識控制器，不會錄音。')
  try{
   const stream=await navigator.mediaDevices.getUserMedia({audio:true})
   stream.getTracks().forEach(t=>t.stop())
   if(decks.some(d=>d.playing)||session)monitorHint('已取得權限。暫停兩軌後再按播放，耳機就會恢復。')
   else await restoreRoute()
   return
  }catch{}
 }
 monitorHint('Chrome 沒有麥克風權限，認不出控制器。請點網址列左側的圖示，允許麥克風後重新整理。')
}
scan()

async function init(){
 if(!ctx){
  ctx=new (window.AudioContext||window.webkitAudioContext)()
  ctx.onstatechange=audioState
 }
 const wake=ctx.state==='running'?Promise.resolve():ctx.resume()
 if(!initPromise)initPromise=(async()=>{master=ctx.createGain();master.gain.value=+$('master').value;const limiter=ctx.createDynamicsCompressor();limiter.threshold.value=-3;limiter.ratio.value=12;program=stereo(ctx.createGain());phones=stereo(ctx.createGain());phones.gain.value=+$('hpGain').value;meter=ctx.createAnalyser();meter.fftSize=1024;meter.smoothingTimeConstant=.4;master.connect(limiter);limiter.connect(program);limiter.connect(meter);program.connect(ctx.destination);for(const d of decks){d.eq=createEQ(ctx,d);d.gain=ctx.createGain();d.vu=ctx.createAnalyser();d.vu.fftSize=1024;d.samples=new Float32Array(1024);d.gain.connect(d.vu);d.gain.gain.value=d.volume;d.tap=ctx.createGain();d.tap.gain.value=0;d.eq.output.connect(d.tap).connect(phones);d.eq.output.connect(d.gain).connect(master);setOriginal(d,d.bpm)}mix()})();await initPromise;await within(wake,8000,'音訊裝置沒有回應，請檢查系統輸出後再試。')
 audioState()
 if(route==='off'&&!switching)await restoreRoute()
}
function audioState(){
 const live=ctx.state==='running'
 $('audioStatus').textContent=live?'● 音訊已啟動':'音訊暫停'
 $('audioStart').hidden=live
 $('audioStart').textContent='恢復音訊'
}
const samples=new Float32Array(1024)
let lastSignal=-Infinity
setInterval(()=>{
 if(!panel.open)return
 let message='尚未啟動音訊，請按「測試主喇叭」。'
 if(ctx&&ctx.state!=='running')message='音訊暫停，請按「測試主喇叭」恢復。'
 else if(external)message='A、B 分軌輸出，請檢查外接混音器。'
 else if(meter){
  meter.getFloatTimeDomainData(samples)
  if(samples.some(v=>Math.abs(v)>.0001))lastSignal=performance.now()
  message=!+$('master').value?'MASTER 為 0，請先調高總音量。'
   :performance.now()-lastSignal<1200?'主輸出有訊號。若無聲，請檢查分頁靜音和系統輸出裝置。'
   :'主輸出無訊號。請測試主喇叭，或檢查播放鍵與推桿。'
 }
 if($('signalCheck').textContent!==message)$('signalCheck').textContent=message
},50)
function elapsed(d,t){
 const dt=Math.max(0,t-d.at)
 return dt*rate(d)+(d.bend||0)*Math.min(dt,.075)
}
function rim(d,delta){
 if(!delta||!d.buffer)return
 if(!d.playing){seek(d,delta);return}
 const now=ctx.currentTime
 const left=(d.bend||0)*Math.max(0,.075-(now-d.at))
 d.angle=mod(rotation(d,now),360);d.pos=position(d,now);d.at=now
 d.bend=clamp((left+delta)/.075,-.075,.075)
 const r=d.source.playbackRate
 r.cancelScheduledValues(now)
 r.setValueAtTime(rate(d)+d.bend,now)
 r.setValueAtTime(rate(d),now+.075)
}
function grab(d,on){
 if(on){
  if(d.held||!d.buffer||busy||switching||$('result').open)return
  const resume=d.playing
  stop(d);d.held=true;d.resumeDisc=resume
  $('jog'+d.id).classList.add('held')
 }else if(d.held){
  const resume=d.resumeDisc
  stop(d)
  if(resume&&!busy&&!switching&&!$('result').open){start(d);transportStatus()}
 }
}
function scrub(d,seconds){
 if(!d.held||!seconds)return
 d.pos=mod(d.pos+seconds,d.buffer.duration)
 d.angle=mod(d.angle+seconds*degreesPerSecond,360)
 if(ctx.currentTime-(d.grainAt??-1)<.016)return
 const now=ctx.currentTime,g=ctx.createGain(),s=ctx.createBufferSource()
 s.buffer=d.solo&&d.vocal?d.vocal:d.buffer
 s.loop=true
 s.playbackRate.value=clamp(Math.abs(seconds)/.018,.45,1.65)
 s.connect(g);g.connect(d.eq.input)
 g.gain.setValueAtTime(0,now);g.gain.linearRampToValueAtTime(.68,now+.006);g.gain.linearRampToValueAtTime(0,now+.038)
 s.start(now,d.pos);s.stop(now+.04)
 s.onended=()=>{g.disconnect();s.disconnect()}
 d.grainAt=now
}
function moveJog(d,steps,speed=1){
 if(!steps)return
 const amount=clamp(steps,-12,12)*speed
 if(d.held)scrub(d,amount*.003)
 else rim(d,amount*.00032)
}

window.addEventListener('blur',()=>decks.forEach(d=>grab(d,false)))
function stop(d){if(d.held){d.held=false;d.resumeDisc=false;$('jog'+d.id).classList.remove('held')}if(d.playing){const now=ctx.currentTime;d.angle=mod(rotation(d,now),360);d.pos=position(d,now);d.playing=false}d.bend=0;if(d.source){try{d.source.stop();d.source.disconnect()}catch{}d.source=null}syncUI(d)}
function start(d,when=ctx.currentTime){if(!d.buffer||!d.loaded||d.playing||$('records').open)return;if(d.held)stop(d);const src=ctx.createBufferSource();src.buffer=d.solo&&d.vocal?d.vocal:d.buffer;src.loop=true;src.playbackRate.value=rate(d);src.connect(d.eq.input);d.at=when;src.start(d.at,mod(d.pos,d.buffer.duration));d.source=src;d.playing=true;syncUI(d)}
function transportStatus(){
 mix()
 if(!session)return
 const paused=decks.filter(d=>!d.playing).map(d=>d.id)
 $('status').textContent=paused.length?'計時中 · '+paused.join('、')+' 軌暫停':'計時中 · 雙軌推滿即結算'
 checkFinish()
}
function clearCue(d){
 d.cueRequest=null
 d.cueDown=false
 $('cue'+d.id).classList.remove('holding')
}
async function toggle(d){
 if(busy||switching||$('result').open)return
 clearCue(d)
 try{
  await init()
  await prepareTrack(d)
  if(!busy&&!switching)d.playing?stop(d):start(d)
  transportStatus()
 }catch(e){$('audioStatus').textContent='音訊錯誤：'+e.message}
}
async function cuePress(d){
 if(d.cueDown||busy||switching||$('result').open)return
 d.cueDown=true
 $('cue'+d.id).classList.add('holding')
 const request=d.cueRequest=Symbol()
 try{
  if(ctx?.state!=='running')await init()
  await prepareTrack(d)
  if(d.cueRequest!==request||busy||switching||$('result').open)return
  stop(d);d.pos=0;d.angle=0
  start(d);transportStatus()
 }catch(e){$('audioStatus').textContent='音訊錯誤：'+e.message}
}
function cueRelease(d){
 d.cueDown=false
 $('cue'+d.id).classList.remove('holding')
}
function bindCue(d){
 const el=$('cue'+d.id)
 el.title='按一下從第一拍立即播放，放開繼續播放'
 el.onpointerdown=e=>{
  if(e.button!==0)return
  el.setPointerCapture(e.pointerId);cuePress(d)
 }
 el.onpointerup=el.onpointercancel=el.onlostpointercapture=el.onblur=()=>cueRelease(d)
 el.oncontextmenu=e=>e.preventDefault()
 el.onkeydown=e=>{
  if(e.key===' '||e.key==='Enter'){e.preventDefault();if(!e.repeat)cuePress(d)}
 }
 el.onkeyup=e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();cueRelease(d)}}
 el.onclick=e=>{if(e.detail===0&&!d.cueDown){cuePress(d);cueRelease(d)}}
}
window.addEventListener('blur',()=>decks.forEach(cueRelease))
function seek(d,delta,absolute=false){if(session&&absolute)return;if(!d.buffer)return;let p=absolute?delta:position(d)+delta,was=d.playing;stop(d);d.angle=absolute?delta*degreesPerSecond:d.angle+delta*degreesPerSecond;d.pos=mod(p,d.buffer.duration);if(was)start(d);syncUI(d)}
// 粗、細兩則訊號幾乎同時到，等成對後只套用最後的位置，避免中間值閃動。
function settlePitch(d,value){
 d.fader=value
 if(d.faderTimer)return
 d.faderTimer=setTimeout(()=>{
  d.faderTimer=0
  if(busy||$('result').open)return
  hardwarePitch(d,Number(pitchDirection.value)<0?1-d.fader:d.fader)
 },4)
}
function hardwarePitch(d,value){
 const v=value*24-12
 if(d.pickup){
  const gap=v-d.pitch
  if(Math.abs(gap)>.12&&(d.pendingPitch==null||d.pendingPitch*gap>0)){
   d.pendingPitch=gap
   syncUI(d)
   return
  }
  d.pickup=false;d.pendingPitch=null;syncUI(d)
  return
 }
 // 停在兩格 0.1 BPM 交界時不來回閃動
 if(Math.abs(d.bpm*v/10-Math.round(d.bpm*d.pitch/10))<=.6)return
 pitch(d,v)
}
function pitch(d,v){
 const limit=Math.floor(d.bpm*1.2+1e-8)
 const ticks=clamp(Math.round(d.bpm*v/10),-limit,limit)
 v=clamp(ticks*10/d.bpm,-12,12)
 if(d.pitch===v)return
 if(d.playing){const now=ctx.currentTime;d.angle=mod(rotation(d,now),360);d.pos=position(d,now);d.at=now;d.bend=0;d.source.playbackRate.cancelScheduledValues(now);d.source.playbackRate.setValueAtTime(1+v/100,ctx.currentTime)}d.pitch=v;syncUI(d)}
function mix(){
 const x=clamp(+$('cross').value,-1,1)
 const [a,b]=decks
 put('xfStatus',external?'外接 Mixer · VOL 交卷':x===1?(!b.playing?'B 未播放 · 請按 B 播放':!b.volume?'B 音量為 0 · 請推高 B 軌 VOL':!+$('master').value?'MASTER 為 0':'主輸出 · 僅 B'):x===-1?'主輸出 · 僅 A':x===0?'中央 · A + B':(x>0?'偏 B ':'偏 A ')+Math.round(Math.abs(x)*100)+'%')
 if(!ctx)return
 decks.forEach(d=>{
 const k=x===1?d.i:x===-1?1-d.i:d.i?Math.sin((x+1)*Math.PI/4):Math.cos((x+1)*Math.PI/4)
 const v=d.volume*k
 d.mainLevel=v;if(!v)d.magnitude=0;if(d.sentGain!==v){d.sentGain=v;if(!v){d.gain.gain.cancelScheduledValues(ctx.currentTime);d.gain.gain.setValueAtTime(0,ctx.currentTime)}
 else d.gain.gain.setTargetAtTime(v,ctx.currentTime,.015)}d.eq.update(d)})
 const total=+$('master').value
 if(master.sent!==total){master.sent=total;master.gain.setTargetAtTime(total,ctx.currentTime,.015)}}
function syncUI(d){if(!$('track'+d.id))return;let id=d.id;put('track'+id,d.name);put('meta'+id,levels[level]+' · 8 小節');put('bpm'+id,(session&&ranked)?'— —':d.original?bpm(d).toFixed(1):'— —');const slider=$('pitch'+id),span=Math.floor(d.bpm*1.2+1e-8)/10
 slider.min=-span;slider.max=span;slider.value=(bpm(d)-d.bpm).toFixed(1)
 slider.setAttribute('aria-valuetext',ranked&&session?'速度隱藏':bpm(d).toFixed(1)+' BPM')
 const label=$('pitchVal'+id)
 label.style.color=d.pendingPitch!=null?'#ffca69':''
 put('pitchVal'+id,d.pendingPitch!=null?(d.pendingPitch>0?'↑ 回推':'↓ 回推'):(d.pitch>=0?'+':'')+d.pitch.toFixed(1)+'%');put('play'+id,d.playing?'Ⅱ 暫停':'▶ 播放');$('play'+id).classList.toggle('playing',d.playing)}
function deckHTML(d){let id=d.id;return '<article class="deck '+(d.i?'bdeck':'')+'"><div class="deckhead"><span class="decklabel">DECK '+id+'</span><button class="vocalSolo" id="vocal'+id+'" hidden aria-pressed="false" title="此軌只播放英文人聲，保留推桿與 EQ">清唱</button><span class="signal" title="推桿後訊號"><i id="vu'+id+'"></i></span><span class="trackmeta" id="time'+id+'">00:00</span></div><div class="track" id="track'+id+'"></div><div class="trackmeta" id="meta'+id+'"></div><div class="deckgrid"><div class="platter" id="jog'+id+'" role="slider" tabindex="0" aria-label="Jog '+id+'，方向鍵微調"><div class="disc" id="disc'+id+'" aria-hidden="true"><div class="vinyl"><span class="stripe"></span><span class="groove"></span><span class="vinylLabel"><b>DJ LAB</b><em>'+id+'</em></span></div></div><span class="needleMark"></span></div><div class="pitch"><span class="bpm" id="bpm'+id+'"></span><span class="trackmeta">BPM</span><input type="range" id="pitch'+id+'" min="-12" max="12" step=".1" value="0" aria-label="Pitch '+id+'"><span class="trackmeta" id="pitchVal'+id+'">+0.0%</span></div></div><div class="transport"><button id="back'+id+'" aria-label="向後微調">− JOG</button><button id="cue'+id+'">CUE</button><button id="play'+id+'" class="play">▶ 播放</button><button id="forward'+id+'" aria-label="向前微調">+ JOG</button></div></article>'}
$('decks').innerHTML=decks.map(deckHTML).join('');
const box=document.createElement('div')
box.className='faders'
box.innerHTML='<b>VOL</b><div>'+decks.map(d=>'<label class="'+(d.i?'violet':'cyan')+'">'+d.id+'<span class="rail"><input type="range" min="0" max="1" step=".01" aria-label="音量 '+d.id+'" id="volume'+d.id+'" value=".75"></span><output id="volumeVal'+d.id+'">75%</output></label>').join('')+'</div><small id="volHelp">推桿控制外放</small>'
$('decks').insertBefore(box,$('decks').lastElementChild)
const bands=['high','mid','low']
const mixer=document.createElement('section')
mixer.className='knobBank'
mixer.innerHTML='<div class="masterKnob"><strong>MASTER</strong><div id="masterSlot"></div></div>'
const dialRender=new Map()
function makeKnob(d,key){
 const main=!d,id=main?'master':key+d.id
 const label=main?'總音量':d.id+' 軌 '+({high:'高音',mid:'中音',low:'低音'})[key]
 const wrap=document.createElement('div')
 wrap.className='dial '+(main?'gold':d.i?'purple':'teal')
 wrap.innerHTML='<div class="encoder" role="slider" tabindex="0" aria-orientation="vertical" aria-label="'+label+'" aria-valuemin="'+(main?0:-24)+'" aria-valuemax="'+(main?100:6)+'"><i></i></div><output></output>'
 const el=wrap.firstChild,out=wrap.lastChild
 el.title=label+' · 上下拖曳調整，雙擊復位'+(main?'':' · 向左到底切除該頻段')
 const value=()=>main?+$('master').value:d[key]
 const fraction=()=>main?value():eqFraction(value())
 function paint(){
  const p=fraction(),angle=p*270
  el.style.setProperty('--theta',(angle-135)+'deg')
  el.style.setProperty('--from',(main?0:Math.min(135,angle))+'deg')
  el.style.setProperty('--to',(main?angle:Math.max(135,angle))+'deg')
  const v=main?Math.round(value()*100):Math.round(value()*10)/10
  out.textContent=main?v+'%':v<=-24?'KILL':(v>0?'+':'')+v+' dB'
  el.setAttribute('aria-valuenow',v);el.setAttribute('aria-valuetext',out.textContent)
 }
 dialRender.set(id,paint)
 const set=v=>{if(main){$('master').value=clamp(v,0,1);$('master').oninput()}else setControl(d,key,clamp(Math.round(v*10)/10,-24,6))}
 const reset=()=>set(main?.7:0)
 let drag
 el.onpointerdown=e=>{
  if(e.button!==0)return
  el.setPointerCapture(e.pointerId)
  drag={x:e.clientX,y:e.clientY,p:fraction()}
 }
 el.onpointermove=e=>{
  if(!drag||!el.hasPointerCapture(e.pointerId))return
  let p=clamp(drag.p+(drag.y-e.clientY+e.clientX-drag.x)/(e.shiftKey?600:145),0,1)
  set(main?p:eqValue(p))
 }
 el.onlostpointercapture=()=>drag=null
 el.ondblclick=reset
 el.onkeydown=e=>{
  const step=main?.01:.5
  if(['ArrowRight','ArrowUp'].includes(e.key))set(value()+step)
  else if(['ArrowLeft','ArrowDown'].includes(e.key))set(value()-step)
  else if(e.key==='Home')set(main?0:-24)
  else if(e.key==='End')set(main?1:6)
  else if(e.key==='Enter'||e.key===' ')reset()
  else return
  e.preventDefault()
 }
 paint()
 return wrap
}
mixer.querySelector('#masterSlot').append(makeKnob(null,'master'))
for(const key of bands){
 const row=document.createElement('div')
 row.className='band'
 const title=document.createElement('b')
 title.textContent=key==='high'?'HI':key.toUpperCase()
 row.append(makeKnob(decks[0],key),title,makeKnob(decks[1],key))
 mixer.append(row)
}
box.prepend(mixer)

function setControl(d,k,v){
 d[k]=v
 if(k==='volume'){
  $(k+d.id).value=v
  put(k+'Val'+d.id,Math.round(v*100)+'%')
 }else dialRender.get(k+d.id)()
 mix()
 if(k==='volume')checkFinish()
}
for(const d of decks){const id=d.id;$('pfl'+id).onclick=()=>listen(d);setControl(d,'volume',d.volume);syncUI(d);$('play'+id).onclick=()=>toggle(d);bindCue(d);$('vocal'+id).onclick=async()=>{
 if(busy||switching||ranked||level!=='hard')return
 try{
  await init()
  await prepareTrack(d)
  if(!d.vocal||busy||ranked||level!=='hard')return
  switchVocal(d,!d.solo)
  if(d.solo&&!d.playing)start(d)
  transportStatus()
 }catch{$('status').textContent='人聲載入失敗，請重試。'}
};$('back'+id).onclick=()=>seek(d,-.015);$('forward'+id).onclick=()=>seek(d,.015);$('pitch'+id).oninput=e=>pitch(d,+e.target.value*100/d.bpm);for(const k of ['volume'])$(k+id).oninput=e=>setControl(d,k,+e.target.value);const slider=$('pitch'+id)
 slider.title='上推減速、下拉加速。中央為原速，連按兩下歸零。'
 slider.ondblclick=()=>{d.pendingPitch=null;d.pickup=true;pitch(d,0);syncUI(d)}
 slider.onkeydown=e=>{
  if(!['ArrowUp','ArrowDown'].includes(e.key)||getComputedStyle(slider).writingMode==='horizontal-tb')return
  e.preventDefault();pitch(d,d.pitch+(e.key==='ArrowDown'?10:-10)/d.bpm)
 }
 const j=$('jog'+id)
let drag=null
j.title='外圈順時針輕推加速，逆時針減速。按住中央停盤，上推前進、下拉後退。'
function point(e){
 const rect=j.getBoundingClientRect()
 const x=e.clientX-rect.left-rect.width/2,y=e.clientY-rect.top-rect.height/2
 return {angle:Math.atan2(y,x)*180/Math.PI,r:Math.hypot(x,y)*2/rect.width,y}
}
j.onpointerdown=e=>{
 if(e.button!==0||busy||drag)return
 const p=point(e)
 drag={id:e.pointerId,inside:p.r<.70,p}
 j.setPointerCapture(e.pointerId)
 if(drag.inside)grab(d,true)
}
j.onpointermove=e=>{
 if(drag?.id!==e.pointerId)return
 const next=point(e),prev=drag.p
 if(drag.inside)scrub(d,(prev.y-next.y)*.003)
 else if(next.r>.45&&prev.r>.45)rim(d,(mod(next.angle-prev.angle+180,360)-180)*.00018)
 paintDisc(d,ctx?.currentTime)
 drag.p=next
}
j.onpointerup=j.onpointercancel=j.onlostpointercapture=e=>{
 if(drag?.id!==e.pointerId)return
 if(drag.inside)grab(d,false)
 drag=null
}
j.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();seek(d,e.key==='ArrowRight'?.015:-.015)}}}
$('audioStart').onclick=()=>init().catch(e=>alert(e.message));$('cross').oninput=mix;$('cross').ondblclick=()=>{if(!$('cross').disabled){$('cross').value=0;mix()}};$('master').oninput=()=>{dialRender.get('master')();mix()};
function previewWave(y,h,w,i,color){
 g.fillStyle=color
 for(let x=0;x<w;x+=2){let t=mod(x-w/2+i*24,70),v=(.08+.88*Math.exp(-t/13))*(.48+.52*Math.abs(Math.sin(x*8.221+i)))
 g.fillRect(x,y-v*h*.21,1.5,v*h*.42)}
}
const clock=ms=>String(Math.floor(ms/60000)).padStart(2,'0')+':'+(ms%60000/1000).toFixed(3).padStart(6,'0')
for(const d of decks){
 const buttons=document.createElement('div');buttons.className='precision'
 for(const step of [-.1,.1]){
 const b=document.createElement('button');b.textContent=step<0?'−':'+'
 b.title='Pitch '+d.id+' '+step+' BPM';b.setAttribute('aria-label',b.title)
 b.onclick=()=>pitch(d,d.pitch+step*100/d.bpm);buttons.append(b)
 }
 $('pitchVal'+d.id).after(buttons)
}
const player=$('name')
player.value=read('djlab-alias','')
function choose(r){
 ranked=r
 for(const d of decks){
  $('vocal'+d.id).hidden=level!=='hard'||ranked
  if(ranked&&d.solo)switchVocal(d,false)
 }
 $('volHelp').textContent=r?'雙軌滿格立即結算':'推桿控制外放'
 $('rules').textContent=r?'B 軌 VOL 為 0 時可用耳機預聽。推高後用 Crossfader 混音。雙軌播放且 VOL 都到 100% 即結算。':'按 B 播放，先推到 1～99% 試聽混音。兩軌播放中，A、B 的 VOL 都到 100% 就立即停表結算。'
 $('practice').classList.toggle('on',!r);$('race').classList.toggle('on',r)
 player.hidden=!r
 $('gameTitle').textContent=r?'競速計時':'練習計時'
 $('question').textContent=r?'▶　開始競速':'▶　開始練習'
 $('hint').textContent=r?'A 軌外放即計時。用耳機預聽 B 軌，對準後推滿交卷。':'開局後按 B 播放，推高 B 軌試聽。雙軌 100% 即結算。也可以用內耳 CUE B 預聽。'
 $('status').textContent='準備就緒'
 $('clock').textContent=clock(0)
 display(null)
}
$('practice').onclick=()=>choose(false)
$('race').onclick=()=>choose(true)
function pick(l){
 level=l;$('voicePanel').hidden=l!=='hard'
 document.querySelectorAll('[data-level]').forEach(b=>b.classList.toggle('on',b.dataset.level===l))
 decks.forEach(d=>{if(d.original){if(ctx)setOriginal(d,d.i?128:124);else syncUI(d)}})
 choose(ranked)
}
document.querySelectorAll('[data-level]').forEach(b=>b.onclick=()=>pick(b.dataset.level))
function lock(yes){
 document.querySelectorAll('.tabs button,.nav,#midiConnect,#name,#seeBoard,#listenList').forEach(b=>b.disabled=yes)
 $('steps').classList.toggle('referenceA',yes)
 $('steps').title=yes?'A 軌拍點 · 暫停時保留目前拍數':'四拍指示'
 $('question').textContent=yes?'放棄本局':ranked?'▶　開始競速':'▶　開始練習'
}
// GitHub 網頁版由 meta 指定排行榜伺服器，其他版本用同網站的 API
const raceApi=document.querySelector('meta[name=race-api]')?.content||'/api/race'
async function post(payload){
 const res=await fetch(raceApi,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(10000)})
 if(!res.ok)throw Error('排行榜連線或成績驗證失敗')
 return res.json()
}
function endRound(){
 session=null
 decks.forEach(clearCue);decks.forEach(stop);$('cross').value=0;mix()

 lock(false)
}
function randomPair(){
 const reference=110+Math.floor(Math.random()*31)
 let base
 do{base=110+Math.floor(Math.random()*31)}while(base===reference||Math.abs(reference/base-1)>.12)
 return {reference,base}
}
async function begin(){
 if(session){endRound();choose(ranked);return}
 if(busy||switching)return
 const name=player.value.trim()
 if(ranked&&!name){player.focus();$('status').textContent='請先輸入 DJ 暱稱';return}
 busy=true;lock(true);$('question').disabled=true;$('status').textContent='準備音軌中…'
 try{
 await init()
 decks.forEach(clearCue);decks.forEach(stop)
 const next=level==='easy'?null:drawSongs(playlist)
 if(next)$('status').textContent='載入雙軌音樂…'
 const parts=next?await Promise.all(next.pair.map(id=>prepareParts(ctx,id,level==='hard'))):[]
 const q=ranked?await post({start:true,name,level}):randomPair()
 if(ranked)save('djlab-alias',name)
 setOriginal(decks[0],q.reference,next?.pair[0]);setOriginal(decks[1],q.base,next?.pair[1])
 for(const d of decks)d.pickup=true
 if(next)await Promise.all(decks.map((d,i)=>prepareTrack(d,parts[i])))
 if(next){playlist=next;save('djlab-shuffle-v1',next)}
 $('cross').value=0
 // Restore both EQs before the first beat, including any pending gain ramps.
 for(const d of decks){
  for(const key of bands){
   d[key]=0
   dialRender.get(key+d.id)()
  }
  d.eq.update(d,true)
 }
 for(const d of decks){setControl(d,'volume',d.i?0:1)}
 decks[1].pos=0
 const at=ctx.currentTime
 session={id:q.id,mode:level,ranked,player:ranked?name:'',at,start:performance.now()}
 mix();start(decks[0],at);syncUI(decks[1]);display(null)
 $('status').textContent='計時中 · 等待 B 軌播放'
 $('hint').textContent=ranked?'按 B 播放，可用內耳 CUE B 預聽。':'按 B 播放，推高 B 軌試聽。雙軌 100% 即結算。'

 }catch(e){endRound();$('status').textContent=/沒有回應|太久/.test(e.message)?e.message:'無法開局，請檢查音訊或網路後再試。'}
 finally{busy=false;$('question').disabled=false}
}
$('question').onclick=begin
function measure(){
 const at=ctx.currentTime,[x,y]=decks,a=position(x,at),b=position(y,at),db=Math.round((bpm(y)-bpm(x))*10)/10,diff=b*y.bpm/60-a*x.bpm/60,dt=(diff-Math.round(diff))*60000/bpm(x)
 const ok=Math.abs(db)<=.10000001&&Math.abs(dt)<=20.000001
 return {a,b,ap:x.pitch,bp:y.pitch,db,dt,score:ok?100:clamp(Math.floor(100-Math.abs(db)*10-Math.abs(dt)*.22),0,99)}
}
function display(m){
 const score=m?m.score:'—'
 if($('score').dataset.value!==String(score)){
 $('score').dataset.value=score
 $('score').innerHTML=score+'<small>%</small>'
 studio.classList.toggle('locked',score===100)
 }
 const width=(m?.score||0)+'%';if($('scoreBar').style.width!==width)$('scoreBar').style.width=width
 put('bpmError',m?m.db.toFixed(1)+' BPM':'—')
 put('phaseError',m?m.dt.toFixed(1)+' ms':'—')
 put('phaseText',m?(m.score===100?'完美對拍':'對拍中'):session?(ranked?'競速中':'練習中'):'待命')
}
function assess(t){
 if(!session)return
 $('clock').textContent=clock(Math.max(0,Math.round(t-session.start)))

 if(!decks[0].playing){
  display(null)
  put('hint','A 軌已暫停，按播放續播。計時繼續。')
  return
 }
 if(external){
  display(!ranked&&decks[1].playing?measure():null)
  put('hint','用外接 Mixer 監聽與混音。雙軌播放後，將已配對或畫面上的兩支 VOL 推滿交卷。')
  return
 }
 if(!decks[1].playing){display(null);put('hint',ranked?'按 B 播放，可用內耳 CUE B 預聽。':'請按 B 軌的播放鍵，再推高 B 軌 VOL。');return}
 if(ranked){
  const x=+$('cross').value
  put('hint',!+$('master').value?'MASTER 為 0，請調高總音量。'
   :!decks[1].volume?'B 軌 VOL 為 0，可用耳機預聽或推高至 1～99% 混音。'
   :x===-1?'目前只外放 A，向右移動 Crossfader 加入 B。'
   :x===1?'目前只外放 B，向左移動 Crossfader 加入 A。'
   :'聽準後將 A、B 兩支 VOL 都推到 100% 交卷。')
  display(null)
  return
 }
 const m=measure()
 display(m)
 const listening=route!=='off'&&decks[1].listening&&+$('hpGain').value>0
 put('hint',+$('cross').value===1&&!decks[1].volume?'Crossfader 已在 B，請推高 B 軌 VOL 才會外放。':!listening&&!decks[1].volume?'B 軌音量為 0，請推高 B 軌 VOL 或開啟耳機預聽。':!listening&&+$('cross').value===-1?'Crossfader 在最左側，移回中央就能聽到 B 軌。':!listening&&!+$('master').value?'請轉高 MASTER 總音量。':m.score===100?'已對齊！將兩支 VOL 都推到 100% 結算。':Math.abs(m.db)>.1?(m.db>0?'B 軌太快，降低 B 的 Pitch。':'B 軌太慢，提高 B 的 Pitch。'):(m.dt>0?'B 軌超前，按 B 的 − JOG。':'B 軌落後，按 B 的 + JOG。'))
}
async function checkFinish(){
 if(!session||!decks.every(d=>d.playing))return
 if(!decks.every(d=>d.volume>=1))return
 const s=session,ms=Math.round(performance.now()-s.start),m=measure()
 endRound()
 display(m);$('clock').textContent=clock(ms);$('status').textContent='本局結束'
 $('hint').textContent=m.score===100?'完美對拍！':'下次先調速度，再修正拍點。'
 history.unshift({mode:s.mode,player:s.player,date:new Date().toLocaleString('zh-TW'),score:m.score,duration:(ms/1000).toFixed(3)})
 save('djlab-history',history);renderHistory()
 $('outcome').textContent=(ranked?'排行競速':'練習模式')+'　/　'+levels[level]
 $('points').textContent=m.score+'%　'+(m.score===100?'完美對拍':'再接再厲')
 $('timeResult').textContent=clock(ms)
 $('analysis').textContent='速度差 '+m.db.toFixed(1)+' BPM　拍點差 '+m.dt.toFixed(1)+' ms'
 $('saved').textContent=!ranked?'練習已完成，不列入排名。':m.score!==100?'本次未達滿分，不列入排名。':'正在登錄成績…'
 $('grade').textContent=m.score===100?'PERFECT':m.score>=90?'GREAT':m.score>=70?'GOOD':'RETRY'
 $('result').classList.toggle('perfect',m.score===100)
 $('result').classList.toggle('animate',['full','festival'].includes(effects.value))
 $('result').classList.toggle('festival',effects.value==='festival')
 $('result').returnValue=String(m.score)
 $('result').showModal()
 if(ranked&&m.score===100){
 const token=s.id;$('saved').dataset.token=token
 try{await post({id:token,ms,...m});if($('saved').dataset.token===token)$('saved').textContent='已登錄成績，排行榜保留個人最快紀錄。'}
 catch{if($('saved').dataset.token===token)$('saved').textContent='成績未上傳成功，僅保留本機紀錄。'}
 }
}
$('close').onclick=()=>$('result').close()
$('result').onclose=()=>{$('saved').dataset.token=''}
$('again').onclick=()=>{$('result').close();begin()}
const records=$('records'),preview=$('recordPlayer')
let selected=4
function showRecord(i,play,offset=0){
 selected=i
 const [,name]=titles[i]
 $('recordName').textContent=name
 $('recordSub').textContent=songs[i].name+'　/　124 BPM　/　8 小節'
 for(const [n,b] of [...$('recordList').children].entries())b.setAttribute('aria-pressed',String(n===i))
 const part=$('recordPart').value
 preview.src=pathFor(i,part)
 if(offset>0)preview.currentTime=offset
 if(play)preview.play().catch(()=>{})
}
titles.forEach(([,title],i)=>{
 const b=button('',()=>showRecord(i,true))
 const number=document.createElement('small'),name=document.createElement('span'),zh=document.createElement('span')
 number.textContent=String(i+1).padStart(2,'0');name.textContent=title;zh.textContent=songs[i].name
 b.append(number,name,zh);$('recordList').append(b)
})
$('listenList').onclick=()=>{
 if(session||busy||switching)return
 decks.forEach(clearCue);decks.forEach(stop)
 records.showModal();showRecord(selected,true)
}
preview.volume=.65
$('recordPart').onchange=()=>showRecord(selected,true,preview.currentTime)
$('recordClose').onclick=()=>records.close()
records.onclose=()=>preview.pause()
preview.onended=()=>{if(records.open)showRecord((selected+1)%titles.length,true)}
$('how').onclick=()=>$('guide').showModal()
$('seeBoard').onclick=$('ranks').onclick=()=>{$('guide').close();$('result').close();$('boardLevel').value=level;showView('board')}
$('boardLevel').onchange=$('refresh').onclick=loadBoard
$('challenge').onclick=()=>{pick($('boardLevel').value);choose(true);showView('studio');player.focus()}
let ticket=0
async function loadBoard(){
 const l=$('ranking'),n=++ticket
 l.textContent='讀取中…'
 try{
 const r=await fetch(raceApi+'?level='+$('boardLevel').value,{cache:'no-store'})
 const data=await r.json()
 if(!Array.isArray(data))throw Error()
 if(n!==ticket)return
 l.replaceChildren()
 if(!data.length)l.textContent='還沒有人達成滿分，來搶第一名！'
 data.forEach((row,i)=>{
 const div=document.createElement('div');div.className='row'
 for(const item of ['#'+(1+data.findIndex(a=>a.ms===row.ms)),row.name,clock(row.ms)]){const el=document.createElement('span');el.textContent=item;div.append(el)}
 l.append(div)
 })
 }catch{if(n===ticket)l.textContent='無法讀取排名，請稍後更新。'}
}
function renderHistory(){let list=$('historyList');list.replaceChildren();$('historyStats').textContent=history.length?'累計 '+history.length+' 次練習　｜　最高分 '+Math.max(...history.map(h=>h.score))+'　｜　平均 '+Math.round(history.reduce((a,b)=>a+b.score,0)/history.length):'尚未完成練習';if(!history.length){list.textContent='完成第一題後，成績將顯示於此。';return}for(const h of history){let r=document.createElement('div');r.className='historyitem';let l=document.createElement('div');l.textContent=(h.player||'練習')+' · '+levels[h.mode]+' · '+h.date;let sm=document.createElement('small');sm.textContent='耗時 '+h.duration+' 秒';let right=document.createElement('strong');right.textContent=h.score+' 分';l.append(document.createElement('br'),sm);r.append(l,right);list.append(r)}}
$('clearHistory').onclick=()=>{if(confirm('清除所有本機成績？')){history=[];save('djlab-history',history);renderHistory()}};renderHistory();
const c=$('wave'),g=c.getContext('2d'),studio=$('studio')
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const effects=$('effects')
try{localStorage.removeItem('fanMotion')}catch{}
const oldFx=read('djfx','full')
effects.value=reduced.matches?'off':read('djfx-stage',oldFx==='full'?'festival':oldFx)
effects.onchange=()=>save('djfx-stage',effects.value)
reduced.onchange=()=>{if(reduced.matches){effects.value='off'}}
const colors=['#24f5e4','#bb80ff']
// 光暈變數不往下繼承（見 style.css），只設定在真的用到的元素
const glowing=[studio,...studio.querySelectorAll('.wavepanel,.deck,.clockbox,#clock')]
const glow32=v=>String(Math.round(v*32)/32)
let light=false,lag=0
let lastPaint=-100,peakBuffer,lowMeter=0,previousNumber=-1
function polygon(x,y,rx,ry,r){
 g.beginPath()
 for(let k=0;k<8;k++){
  const a=(k+.5)*Math.PI/4+r
  g[k?'lineTo':'moveTo'](x+rx*Math.cos(a),y+ry*Math.sin(a))
 }
 g.closePath()
}
function tunnel(w,h,t,kick,hit,fx){
 const x=w/2,y=h*.5
 g.fillStyle='#050716';g.fillRect(0,0,w,h)
 const glow=g.createLinearGradient(0,0,w,0)
 glow.addColorStop(0,'#0087ac');glow.addColorStop(.32,'#0cdffe');glow.addColorStop(.53,'#6977ff');glow.addColorStop(.7,'#bd53ff');glow.addColorStop(1,'#ec2da8')
 g.save()
 g.globalAlpha=.1+.12*kick;g.fillStyle=glow;g.fillRect(0,0,w,h)
 g.globalCompositeOperation='lighter'
 g.strokeStyle=glow
 for(let i=0;i<56;i++){
  const a=(i/56)*Math.PI*2
  const dx=w*.85*Math.cos(a),dy=h*.95*Math.sin(a)
  const z=((i*0.618+t*.4)%1)**2
  g.globalAlpha=i%7===0?.23:.075
  g.lineWidth=1;g.beginPath();g.moveTo(x,y);g.lineTo(x+dx,y+dy);g.stroke()
  g.globalAlpha=.16+kick*.32
  g.lineWidth=i%4===0?2:.8
  const e=z+.008+hit*.055
  g.beginPath();g.moveTo(x+z*dx,y+z*dy);g.lineTo(x+e*dx,y+e*dy);g.stroke()
 }
 for(let i=0;i<12;i++){
  const p=((i+t*.9)%12)/12,z=.04+Math.pow(p,2)*.88
  g.lineWidth=.6+z*2
  g.globalAlpha=(.12+z*.28+kick*.13)*(1-p**10)
  polygon(x,y,z*w,z*h*1.44,Math.sin(i*.01+t*.1)*.08);g.stroke()
 }
 g.restore()
 const shade=g.createRadialGradient(x,y,0,x,y,w*.52)
 shade.addColorStop(0,'#03051caa');shade.addColorStop(.55,'#05051988');shade.addColorStop(1,'#03031522')
 g.fillStyle=shade;g.fillRect(0,0,w,h)
}
function waveform(d,w,h,p,beat,hide){
 const y=h*(d.i?.746:.254),color=colors[d.i],scale=w<550?96:191
 if(hide)return
 g.save()
 g.strokeStyle=color;g.globalAlpha=.36;g.beginPath();g.moveTo(0,y);g.lineTo(w,y);g.stroke()
 if(d.buffer&&d.original){
  const unit=60/d.bpm,dx=scale/rate(d)
  for(let j=Math.ceil((p-w/(2*dx))/unit);j*unit<p+w/(2*dx);j++){
   const x=w/2+(j*unit-p)*dx
   g.globalAlpha=j%4===0?.5:.22;g.fillStyle=color
   g.fillRect(x,y-h*.21,j%4===0?2:1,h*.42)
   g.fillRect(x-2,y-h*.21,5,4)
  }
 }
 g.beginPath()
 for(let x=0;x<w;x+=2){
  let v
  if(d.buffer){
   const idx=mod((p+(x-w/2)/scale*rate(d))/d.buffer.duration,1)*d.peaks.length|0
   v=d.peaks[idx]
  }else{
   let u=mod(x-w/2+d.i*33,94)
   v=(.07+.87*Math.exp(-u/17)+.31*Math.exp(-mod(u-47,94)/7))*(.51+.49*Math.abs(Math.sin(x*4.93)))
  }
  const amp=Math.min(.206*h,Math.max(.75,v*h*.31))*(1+.055*beat)
  g.moveTo(x,y-amp);g.lineTo(x,y+amp)
 }
 g.strokeStyle=color;g.lineWidth=1.6;g.globalAlpha=.95;if(!light){g.shadowBlur=7;g.shadowColor=color}g.stroke()
 g.shadowBlur=0;g.globalAlpha=.42;g.strokeStyle='white';g.lineWidth=.7;g.stroke();g.restore()
}
function draw(t){
 const fx=effects.value==='off'?0:effects.value==='soft'?.34:1
 const [a,b]=decks,blind=!!(ranked&&session),active=a.playing||(!blind&&b.playing)
 if(!active&&t-lastPaint<(fx?33:100))return
 lastPaint=t
 const w=c.clientWidth,h=c.clientHeight,dp=Math.min(window.devicePixelRatio||1,light?1:2)
 if(!w||!h)return
 if(c.width!==Math.round(w*dp)||c.height!==Math.round(h*dp)){c.width=Math.round(w*dp);c.height=Math.round(h*dp)}
 g.setTransform(dp,0,0,dp,0,0)
 const ref=session||a.playing?a:b.playing?b:a,at=ctx?.currentTime||0
 const musical=ref.playing&&ref.original
 const beats=musical||session?position(ref,at)*ref.bpm/60:0
 const n=Math.floor(beats)%4,phase=beats%1
 if(ref.playing&&!musical&&meter){
  peakBuffer??=new Uint8Array(meter.frequencyBinCount);meter.getByteFrequencyData(peakBuffer)
  lowMeter=Math.max(lowMeter*.78,(peakBuffer[1]+peakBuffer[2]+peakBuffer[3])/765)
 }
 const pulse=musical?Math.exp(-phase*6):session?0:active?lowMeter:.2+.13*Math.sin(t*.002)
 const kick=pulse*fx,hit=musical&&n===0?kick:0
 const festival=effects.value==='festival'&&musical
 const locked=festival&&!blind&&studio.classList.contains('locked')
 studio.classList.toggle('festival',festival)
 const time=festival?beats*.78:fx?t*.001*(active?1:.28):0
 tunnel(w,h,time,kick,hit,fx)
 if(festival)stage(g,w,h,beats,locked,blind)
 for(const d of decks){
  const p=position(d,at),masked=blind&&d.i
  const push=masked?0:d.playing&&d.original?fx*Math.exp(-mod(p*d.bpm/60,1)*7):d.playing?kick:0
  waveform(d,w,h,p,push,blind)
  put('time'+d.id,masked?'—:—':String(Math.floor(p/60)).padStart(2,'0')+':'+String(Math.floor(p%60)).padStart(2,'0'))
  if(d.vu){
   d.vu.getFloatTimeDomainData(d.samples)
   let peak=0
   for(let i=0;i<d.samples.length;i+=2)peak=Math.max(peak,Math.abs(d.samples[i]))
   d.magnitude=d.playing&&d.mainLevel>0&&bands.some(k=>d[k]>-24)?Math.max((d.magnitude||0)*.91,Math.min(1,peak*2)):0
   const scale='scaleX('+d.magnitude.toFixed(3)+')'
   if(d.vuScale!==scale){d.vuScale=scale;$('vu'+d.id).style.transform=scale}
  }
  paintDisc(d,at)
  setVar($('jog'+d.id),'--thump',glow32(push))
 }
 const x=w/2,y=h/2
 if(!blind){
  g.fillStyle='#ffffff';g.fillRect(x-1,0,2,h)
  for(const k of [1,-1]){
   const top=k===1?0:h
   g.beginPath();g.moveTo(x-7,top);g.lineTo(x+7,top);g.lineTo(x,top+k*10);g.fill()
  }
 }
 if(blind){
  g.save();g.translate(x,y)
  const fit=Math.min(1,h/126);g.scale(fit,fit)
  for(let j=0;j<4;j++){
   g.rotate(Math.PI/2);g.beginPath();g.arc(0,0,51+kick*6,.04,1.53);g.strokeStyle=n===j?'#fff':'#826eff';g.lineWidth=n===j?5:2;g.stroke()
  }
  g.font='italic 900 46px system-ui';g.textAlign='center';g.fillStyle='#fff';g.fillText(String(n+1),0,15);g.restore()
 }
 if(hit>0.012){
  g.save();g.globalAlpha=hit*.75;g.strokeStyle='#abfaff';g.lineWidth=2
  polygon(x,y,w*(.12+phase*1.9),h*(.16+phase*2.2),0);g.stroke();g.restore()
 }
 for(const el of glowing){setVar(el,'--kick',glow32(kick));setVar(el,'--drop',glow32(hit))}
 const visible=musical||session?n:-1
 if(previousNumber!==visible){previousNumber=visible;[...$('steps').children].forEach((e,i)=>e.classList.toggle('now',i===visible))}
 studio.classList.toggle('blind',blind)
 if($('waveLegend').dataset.blind!==String(blind)){$('waveLegend').dataset.blind=String(blind);$('waveLegend').textContent=blind?'純聽感 · A 軌節拍':'中央線為目前拍點'}
}
let lastAssessment=0,lastFrame=0,lastFan=0,drawErrors=0
// 電腦忙不過來時改用較省的畫質，拍點與聲音不受影響
function pace(t){
 const gap=t-lastFrame;lastFrame=t
 if(light||gap<=0||gap>250)return
 lag+=(gap-lag)*.02
 if(lag>26){light=true;console.info('DJ LAB：畫面較慢，已自動改用省電畫質')}
}
function resetCanvas(){for(const el of [c,$('fan'),$('encore')])el.width=el.width}
function frame(t){
 // 先預約下一格：單次繪圖失敗不會讓整個畫面停住
 requestAnimationFrame(frame)
 try{paint(t)}catch(e){
  resetCanvas()
  if(++drawErrors<=3)console.error('DJ LAB 畫面錯誤，已自動恢復',e)
 }
}
function paint(t){
 pace(t)
 if(!studio.classList.contains('hidden')){
 draw(t)
 const out=$('result')
 const live=!external&&ctx?.state==='running' && +$('master').value>0
 const audible=live?decks.filter(d=>d.playing&&d.mainLevel>0&&bands.some(k=>d[k]>-24)&&ctx.currentTime>=d.at):[]
 const lead=audible[0]
 // 沒有播放時人物用 30 fps 就夠
 if(audible.length||out.open||t-lastFan>=30){
 lastFan=t
 audience(out.open?$('encore'):$('fan'),out.open?+out.returnValue:!session?.ranked&&audible.length===2?measure().score:null,
 lead?position(lead)*lead.bpm/60:t/500,audible.map(d=>d.i?'B':'A').join(' + '),t)
 }
 if(external&&!out.open){put('heard','外接 Mixer');put('mood','外放未知')}
 }
 if(t-lastAssessment>=40){assess(t);lastAssessment=t}
}
requestAnimationFrame(frame)
const actions={};for(const d of decks){let i=d.id;for(const [key,label] of Object.entries({play:'播放 / 暫停',pfl:'內耳監聽 CUE',cue:'CUE 從第一拍播放',pitch:'Pitch 速度',jog:'Jog 微調',volume:'音量',high:'高音 HI',mid:'中音 MID',low:'低音 LOW'}))actions[i+':'+key]='Deck '+i+' · '+label}actions.hp='耳機音量';actions.cross='Crossfader';actions.master='總音量 MASTER';for(const [v,l] of Object.entries(actions)){let o=document.createElement('option');o.value=v;o.textContent=l;$('mapAction').append(o)}
const ports=read('djlab-ports',{})
const roleFields={}
let splitRig=read('djlab-split',false),calibrating=null
const inputs=()=>midi?[...midi.inputs.values()].filter(p=>p.state!=='disconnected'):[]
const profile=()=>splitRig?'djlab-split-mappings':'djlab-mappings'
const persist=()=>save(profile(),mappings.map(({prev,...m})=>m))
const portName=p=>(p.name||'MIDI')+' · '+p.id
const idleTip='點圖上的位置，再動一下控制器上的同一個，就配對完成。'
// 依序學習：list 為順序，i 為目前位置，codes 記住這一輪每個功能用掉的訊號
let run=null
function cancel(){
 learning=null;calibrating=null;run=null
 learnSay(idleTip)
}
function learnSay(text,done=false){
 $('learnStatus').textContent=text
 $('learnPrompt').classList.toggle('on',!!learning)
 $('learnPrompt').classList.toggle('done',done)
 $('cancelLearn').hidden=!learning
 $('skipLearn').hidden=!learning||!run
 $('backLearn').hidden=!learning||!run||!run.i
 $('cancelLearn').textContent=run?'結束':'取消'
 $('resetOne').hidden=!learning||!mappings.some(m=>m.action===learning.action)
 refreshBoard()
}
function button(text,click){
 const b=document.createElement('button');b.textContent=text;b.onclick=click;return b
}
for(const [role,title] of Object.entries(roles)){
 const label=document.createElement('label'),field=document.createElement('select')
 roleFields[role]=field;label.textContent=title;label.append(field);$('ports').firstElementChild.append(label)
 field.onchange=()=>{
  cancel();ports[role]=field.value;save('djlab-ports',ports)
  renderMaps()
 }
}
// 控制器圖：每個可配對的功能都是一個按鈕，外形對應實體控制項。
const parts={play:['播放','press'],cue:['CUE','press'],pfl:['內耳','press'],jog:['唱盤','jog'],pitch:['速度','fader'],volume:['音量','fader'],high:['高音','knob'],mid:['中音','knob'],low:['低音','knob'],hp:['耳機音量','knob'],master:['總音量','knob'],cross:['左右推桿','fader wide']}
const optional=new Set(['hp','master'])
const order=['play','cue','jog','pitch','high','mid','low','pfl','volume']
const required=['A','B'].flatMap(d=>order.map(k=>d+':'+k)).concat('cross')
const board={}
const partOf=a=>parts[a.split(':').pop()]
const spoken=a=>(a.includes(':')?a[0]+' 軌的「':'「')+partOf(a)[0]+'」'
const gesture=a=>({press:'按一下',jog:'慢慢轉動',knob:'來回轉動'})[partOf(a)[1]]||'來回推動'
function control(action){
 const [title,shape]=partOf(action),b=document.createElement('button')
 b.type='button';b.className='ctl '+shape;b.dataset.action=action
 const art=document.createElement('i'),text=document.createElement('span')
 art.setAttribute('aria-hidden','true');text.textContent=title;b.append(art,text)
 b.onclick=()=>{run=null;startLearn(action)}
 return board[action]=b
}
function zone(name,...items){const el=document.createElement('div');el.className=name;el.append(...items);return el}
const deckZone=id=>{const h=document.createElement('b');h.textContent=id+' 軌';return zone('mapDeck deck'+id,h,control(id+':jog'),control(id+':pitch'),control(id+':cue'),control(id+':play'))}
const strip=id=>zone('mapStrip deck'+id,...['high','mid','low','pfl','volume'].map(k=>control(id+':'+k)))
$('midiBoard').append(deckZone('A'),zone('mapMixer',zone('mapKnobs',control('hp'),control('master')),strip('A'),strip('B'),control('cross')),deckZone('B'))
function mapState(action){
 if(mappings.some(m=>m.action===action&&(!splitRig||accepts(true,ports,action,m.port))))return 'custom'
 if(presets380.has(action)&&inputs().some(active380))return 'ready'
 return optional.has(action)?'optional':'missing'
}
const stateNames={custom:'自己配對',ready:'內建可用',missing:'還沒配對',optional:'選配'}
function refreshBoard(){
 let ready=0
 for(const [action,b] of Object.entries(board)){
  const state=mapState(action),on=learning?.action===action
  if(!optional.has(action)&&(state==='custom'||state==='ready'))ready++
  b.dataset.state=state;b.classList.toggle('learning',on)
  b.setAttribute('aria-label',spoken(action)+'，'+(on?'等待控制器':stateNames[state]))
  b.title=stateNames[state]+'，點一下可重新配對'
 }
 const all=ready===required.length
 $('mapCount').textContent=midi?(all?'✓ 全部可以用，不用再配對':'已可用 '+ready+' / '+required.length):''
 $('mapCount').classList.toggle('all',all)
 $('mapAll').hidden=!!learning
 $('mapAll').textContent=midi&&!all&&ready?'繼續學習還沒配的':'依序學習'
}
function showSignal(m,raw){
 const b=board[m.action.replace(':touch',':jog')]
 if(!b)return
 if(m.mode==='absolute'){
  let v=normalize(m.raw??raw,m)
  if(m.action.endsWith(':pitch')&&Number(pitchDirection.value)>0)v=1-v
  b.style.setProperty('--v',v)
 }
 b.classList.add('hit');clearTimeout(b.hit);b.hit=setTimeout(()=>b.classList.remove('hit'),350)
}
async function startLearn(action,mode='auto',lead=''){
 calibrating=null
 if(!inputs().length)await connect()
 if(!inputs().length){learning=null;run=null;learnSay('還沒找到控制器。接上 USB、打開電源，再按「連接控制器」。');return}
 if(!inputs().some(p=>accepts(splitRig,ports,action,p.id))){
  learning=null;run=null;$('midiMore').open=true
  learnSay('請先在下方進階設定指定「'+roles[roleOf(action)]+'」的輸入埠。');return
 }
 learning={action,mode,seen:new Map()}
 $('mapAction').value=action;$('mapMode').value=mode;renderMaps()
 const step=run?(run.i+1)+' / '+run.list.length+'　':''
 learnSay(lead+step+(!run&&mapState(action)==='ready'?'這個已經可以用。想換成別的，就到控制器上':'請在控制器上')+gesture(action)+' '+spoken(action))
}
function stepLearn(lead=''){
 if(run.i<run.list.length)return startLearn(run.list[run.i],'auto',lead)
 const left=run.list.filter(a=>mapState(a)==='missing')
 learning=null;run=null
 learnSay(left.length?'走完了，還有 '+left.length+' 個沒配：'+left.map(spoken).join('、')+'。點圖上的就能單獨設定。':'✓ 全部走完！動動看控制器，哪個不對就點圖上的那一個單獨重設。',!left.length)
}
$('mapAll').onclick=()=>{
 const missing=required.filter(a=>mapState(a)==='missing')
 run={list:missing.length?missing:[...required],i:0,codes:new Map(),fine:new Set()};stepLearn()
}
$('skipLearn').onclick=()=>{run.i++;stepLearn()}
$('backLearn').onclick=()=>{run.i--;run.codes.delete(run.list[run.i]);stepLearn()}
$('resetOne').onclick=()=>{
 const a=learning.action;mappings=mappings.filter(m=>m.action!==a);persist()
 if(run){run.codes.delete(a);stepLearn();return}
 cancel();renderMaps()
}
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&learning)cancel()})
// 自動判斷訊號。回傳 null 表示還要再多動一點。
function detect(type,code,raw,b){
 const kind=partOf(learning.action)[1]
 // 剛配好的推桿可能還在動，這一輪用過的訊號不再配給下一個
 const taken=c=>!!run&&[...run.codes.values()].includes(c)
 const [head,num]=code.split(' '),main=head+' '+(num-32)
 // 同一支推桿的細調（CC n+32）也算用過；同一輪真的配到兩者時以粗調為準
 if(taken(code)||type===176&&num>=32&&num<64&&run?.fine?.has(code))return null
 if(kind==='press')return type===144&&b>0||type===176&&b>=64?{code,mode:'button'}:null
 if(type===224)return {code,mode:'absolute'}
 if(type!==176)return null
 const seen=learning.seen,list=seen.get(code)||[];list.push(b);seen.set(code,list)
 if(list.length<4)return null
 // 高精度推桿會同時送 CC n 與 n+32，配對要用粗調的 n。
 if(num>=32&&num<64&&seen.has(main)){run?.fine?.add(code);return taken(main)?null:{code:main,mode:'absolute'}}
 const lsb=head+' '+(+num+32)
 if(num<32&&seen.has(lsb))run?.fine?.add(lsb)
 const same=list.every(x=>x===list[0])
 const near=n=>list.every(x=>x!==0&&(x<=n||x>=128-n)),mid=n=>list.every(x=>x!==64&&Math.abs(x-64)<=n)
 if(kind==='jog')return {code,mode:mid(20)?'offset':near(20)?'relative':'absolute'}
 return {code,mode:same&&mid(5)?'offset':same&&near(5)?'relative':'absolute'}
}
function selectAction(){
 cancel()
 renderMaps()
}
$('mapAction').onchange=selectAction
$('rigAudio').onclick=showRouting
function changeRig(){
 splitRig=$('rig').value==='split';save('djlab-split',splitRig)
 mappings=read(profile(),[]);$('ports').hidden=!splitRig
 selectAction()
}
$('rig').value=splitRig?'split':'all';$('rig').onchange=()=>{changeRig();if(midi)devices()}
function renderMaps(){
 const list=$('mappingList');list.replaceChildren()
 for(const m of mappings){
  const row=document.createElement('div'),label=document.createElement('span'),tools=document.createElement('div')
  row.className='mappingitem';tools.className='mapControls'
  const stale=splitRig&&!accepts(true,ports,m.action,m.port)
  label.textContent=(actions[m.action]||m.action)+' · '+({button:'按鍵',absolute:'推桿 / 旋鈕',relative:'無段',offset:'無段（64 中心）'}[m.mode]||m.mode)+' · '+m.key+(stale?'（埠已變更，請重新學習）':'')
  if(m.action.endsWith(':jog')){
   const f=document.createElement('input');f.type='range';f.min=.1;f.max=4;f.step=.1;f.value=m.speed||1
   f.setAttribute('aria-label',actions[m.action]+' 靈敏度')
   const out=document.createElement('output');out.textContent=f.value+'×'
   f.oninput=()=>{m.speed=+f.value;out.textContent=f.value+'×';persist()}
   tools.append('Jog',f,out)
  }else if(m.mode==='absolute'){
   tools.append(button(calibrating?.m===m?'完成':m.min!=null?'重新校正':'校正',()=>{
    if(calibrating?.m===m){
     const {min,max}=calibrating
     if(max-min<.25){$('learnStatus').textContent='行程太短，請再推到兩端。';return}
     Object.assign(m,{min,max});persist();cancel();$('learnStatus').textContent='校正完成'
    }else{
     learning=null;calibrating={m,min:1,max:0}
     $('learnStatus').textContent='請將 '+actions[m.action]+' 推到兩端，再按完成。'
    }
    renderMaps()
   }))
  }
  tools.append(button('刪除',()=>{cancel();mappings=mappings.filter(x=>x!==m);persist();renderMaps()}))
  row.append(label,tools);list.append(row)
 }
}
const jogDirection=$('jogDirection')
jogDirection.value=read('djlab-380-direction',1)===1?'1':'-1'
jogDirection.onchange=()=>save('djlab-380-direction',Number(jogDirection.value))
// 使用者實機：推桿中央原速、往下加速、往上減速，與原始 MIDI 值方向相反，故預設反轉。
const pitchDirection=$('pitchDirection')
pitchDirection.value=read('djlab-pitch-direction',-1)===1?'1':'-1'
pitchDirection.onchange=()=>{save('djlab-pitch-direction',Number(pitchDirection.value));for(const d of decks){d.pickup=true;d.pendingPitch=null}}
let shown=null
let decode380=factory380(),signalCount=0
let forced=read('djlab-380-port','')
const active380=p=>!splitRig&&(!forced?is380(p):forced!=='off'&&p.id===forced)
function midiInfo(title,tip){
 if(shown)shown.info=null
 put('midiState',title)
 put('midiHelp',tip)
}
function noMidi(){
 midiInfo('此瀏覽器無法使用 Web MIDI','請在 Mac 用 Chrome 或 Edge 直接開啟此網址。Safari 原生不支援 Web MIDI。')
 $('devices').textContent='尚未取得 MIDI 存取權'
}
function showMidiReady(){
 const ins=inputs(),v=ins.find(active380)
 if(!midi){if(!navigator.requestMIDIAccess)noMidi();return}
 if(!ins.length)return midiInfo('找不到 MIDI 輸入','請檢查電源和 USB。Mac 開啟「音訊 MIDI 設定」→「視窗」→「顯示 MIDI 工作室」，確認裝置在線。')
 if(v)midiInfo('控制器已自動設定好','不用配對。動一下控制器確認圖上會亮，就可以回「對拍挑戰」開始練習。')
 else midiInfo('已連接，等待操作',splitRig?'請指定各輸入埠。只有一台控制器時，請改用一體式控制器。':'按「依序學習」，照提示一個一個動控制器就好。')
}
$('vestaxPort').onchange=e=>{forced=e.target.value;save('djlab-380-port',forced);cancel();if(midi)devices();else showMidiReady()}
function devices(){
 decks.forEach(cueRelease)
 const ins=inputs().sort((a,b)=>Number(is380(b))-Number(is380(a)))
 const field=$('vestaxPort')
 field.options.length=2
 for(const p of ins)field.add(new Option(portName(p),p.id))
 if(forced&&forced!=='off'&&!ins.some(p=>p.id===forced))field.add(new Option('未連接 · '+forced,forced))
 field.value=forced
 $('devices').textContent=ins.length?ins.map(portName).join('、'):'未找到 MIDI 輸入裝置'
 $('midiConnect').textContent=ins.some(active380)?'控制器已連接':ins.length?'MIDI '+ins.length+' 裝置':'連接 MIDI'
 showMidiReady()
 for(const [role,field] of Object.entries(roleFields)){
  field.replaceChildren(new Option('選擇輸入埠',''))
  for(const p of ins)field.add(new Option(portName(p),p.id))
  if(ports[role]&&!ins.some(p=>p.id===ports[role]))field.add(new Option('未連接 · '+ports[role],ports[role]))
  field.value=ports[role]||''
 }
 refreshBoard()
 // MIDI 認出控制器後再試一次；若正在恢復就等它結束
 if(program&&route==='off')Promise.resolve(restoring).then(restoreRoute)
 for(const p of ins){
  p.onmidimessage=message
  if(p.connection==='closed'&&p.open)p.open().catch(()=>midiInfo('無法開啟輸入埠','請先關閉其他 DJ 軟體，再重新偵測。'))
 }
}
async function connect(){
 showView('midi')
 if(!navigator.requestMIDIAccess)return noMidi()
 midiInfo('正在連接','請允許瀏覽器存取 MIDI 裝置。')
 // A hardware button does not count as a browser gesture for Web Audio.
 init().catch(()=>{$('audioStart').hidden=false})
 try{
  midi=await navigator.requestMIDIAccess({sysex:false})
  midi.onstatechange=e=>{if(e.port?.type==='input'&&e.port.state==='disconnected'){decode380=factory380();decks.forEach(d=>grab(d,false));cancel();if(shown)shown.line=null;put('midiLog','輸入已中斷，等待重新連接…')}devices()}
  devices()
 }catch(e){
  $('devices').textContent='連線失敗 · '+e.name
  midiInfo('無法取得 MIDI 權限','用 Chrome 直接開啟網站，點網址列左側的網站設定，允許 MIDI，再重新載入並連接。')
 }
}
$('midiConnect').onclick=$('midiConnect2').onclick=connect
$('learn').onclick=()=>{const mode=$('mapMode').value,action=$('mapAction').value;cancel();startLearn(action,mode)}
$('cancelLearn').onclick=()=>{cancel();renderMaps()}
$('clearMap').onclick=()=>{if(confirm('清除目前配置的所有 MIDI 映射？')){cancel();mappings=[];persist();renderMaps()}}
changeRig()
showMidiReady()
// 控制器每秒可送出數百個訊號，文字合併到每格畫面更新一次；聲音控制仍立即生效
function showSoon(part){
 if(!shown){shown={};requestAnimationFrame(()=>{const x=shown;shown=null;if(x?.line!=null)put('midiLog',x.line);if(x?.info)midiInfo(...x.info)})}
 Object.assign(shown,part)
}
const showLine=line=>showSoon({line}),showInfo=(...info)=>showSoon({info})
function message(e){
 const [status,a=0,b=0]=e.data,type=status&240
 if(![128,144,176,224].includes(type))return
 const port=e.currentTarget||e.target,preset=active380(port)?decode380(port,status,a,b):null
 const pitch380=!!preset?.action.endsWith(':pitch')
 // VCI-380 推桿的細調併入粗調代碼，自訂配對與校正也能用完整精度。
 const code=(type===128?status+16:status).toString(16)+(type===224?'':' '+(pitch380?13:a))
 const raw=type===224?((b<<7)+a)/16383:pitch380&&preset.raw!=null?preset.raw:b/127
 const key=portName(port)+' / '+code,legacy=(port.name||'MIDI')+' / '+code
 const unique=inputs().filter(p=>p.name===port.name).length===1
 const matches=m=>sameInput(m,port.id,code,legacy,unique)
 let line=portName(port)+' | HEX '+[...e.data].map(x=>x.toString(16).padStart(2,'0')).join(' ')+' | 值 '+raw.toFixed(3)
 const mapped=mappings.filter(m=>matches(m)&&accepts(splitRig,ports,m.action,port.id))
 if(!mapped.length&&preset&&!mappings.some(m=>m.action===preset.action&&(!m.port||m.port===port.id)))mapped.push(preset)
 const description=mapped.map(m=>actions[m.action]||m.action[0]+' 軌壓盤').join(' / ')
 line+=' · '+(description||'尚未配對')
 showLine(line)
 ++signalCount
 if(!learning&&!$('midi').classList.contains('hidden'))for(const m of mapped)showSignal(m,raw)
 if(!learning&&!calibrating)showInfo(description?'收到：'+description:'收到訊號，但還沒配對',description?'訊號正常。回「對拍挑戰」就能開始練習。':'在圖上點你要的功能，再動一次剛才的控制項。')
 if(preset?.action.endsWith(':touch')&&mapped.includes(preset)){
  const d=decks.find(d=>d.id===preset.action[0]),on=type===144&&b>0
  if(!on||(!learning&&!calibrating))grab(d,on)
  return
 }
 if(type===128||type===144&&!b||type===176&&!b&&!learning&&!calibrating){
  for(const m of mapped){
   if(m.action.endsWith(':cue'))cueRelease(decks.find(d=>d.id===m.action[0]))
  }
  if(type!==176)return
 }
 if(pitch380&&preset.mode==='fine')return
 if(learning){
  if(!accepts(splitRig,ports,learning.action,port.id))return
  if(pitch380&&a===45)return
  const found=learning.mode==='auto'?detect(type,code,raw,b):{code,mode:learning.mode}
  if(!found){
   const more='　收到了，再多動一點…'
   if(learning.seen.size&&!$('learnStatus').textContent.endsWith(more))$('learnStatus').textContent+=more
   return
  }
  const action=learning.action,foundKey=portName(port)+' / '+found.code
  const used=mappings.find(m=>m.action!==action&&sameInput(m,port.id,found.code,foundKey,false))
  mappings=mappings.filter(m=>m.action!==action&&m!==used)
  mappings.push({action,mode:found.mode,key:foundKey,code:found.code,port:port.id});persist()
  learning=null;renderMaps()
  if(run){run.codes.set(action,found.code);run.i++;stepLearn('✓ '+partOf(action)[0]+' 好了。');return}
  learnSay('✓ '+spoken(action)+' 配對完成！'+(used?spoken(used.action)+' 原本用同一個，已取消，請重新配對。':'再動一次，圖上會亮。'),true);return
 }
 if(calibrating){
  const cal=calibrating
  if(matches(cal.m)){
   cal.min=Math.min(raw,cal.min);cal.max=Math.max(raw,cal.max)
   $('learnStatus').textContent='行程 '+Math.round(cal.min*100)+'% ～ '+Math.round(cal.max*100)+'%'
  }
  return
 }
 if(busy||$('result').open)return
 for(const m of mapped){
 if(external&&!/:(volume|pitch|play|cue|jog)$/.test(m.action))continue
 const v=normalize(m.raw??raw,m)
let [id,act]=m.action.split(':'),d=decks.find(x=>x.id===id);let delta=m.mode==='offset'?b-64:b>64?b-128:b;if(m.mode==='button'&&type!==144&&v<.5)continue;if(d){if(act==='pfl'){if(v>0&&!panel.open&&!external){listen(d)}}else if(act==='play'){if(v>0)toggle(d)}else if(act==='cue'){if(v>0){cuePress(d);if(type===224)cueRelease(d)}}else if(act==='jog'){
 const relative=m.mode==='relative'||m.mode==='offset'
 const steps=relative?delta:m.prev===undefined?0:mod(v-m.prev+.5,1)-.5
 if(!relative)m.prev=v
 const direction=active380(port)||is380(port)?Number(jogDirection.value):1
 const signed=steps*direction
 if(signed){
  line+=' · '+(signed>0?'前進':'後退')+(d.held?'（壓盤）':'（外圈）')
  showLine(line)
  moveJog(d,signed,(relative?1:80)*(m.speed||1))
 }
}else if(act==='pitch'){
 const flip=Number(pitchDirection.value)
 if(m.mode==='relative'||m.mode==='offset')pitch(d,d.pitch+flip*delta*10/d.bpm)
 else if(pitch380)settlePitch(d,v)
 else hardwarePitch(d,flip<0?1-v:v)
}else if(act==='volume')setControl(d,act,v);else if(bands.includes(act))setControl(d,act,m.mode==='relative'||m.mode==='offset'?clamp(d[act]+delta*.5,-24,6):eqValue(v))}else if(id==='hp'){$('hpGain').value=v;$('hpGain').oninput()}else if(id==='cross'){$('cross').value=v*2-1;mix()}else if(id==='master'){$('master').value=m.mode==='relative'||m.mode==='offset'?clamp(+$('master').value+delta*.01,0,1):v;$('master').oninput()}}}
function showView(id){if(id!=='midi'){cancel();renderMaps()}if(id==='board')loadBoard();document.querySelectorAll('.view').forEach(v=>v.classList.toggle('hidden',v.id!==id));document.querySelectorAll('.nav').forEach(b=>b.classList.toggle('active',b.dataset.view===id));if(id==='history')renderHistory()}
document.querySelectorAll('.nav').forEach(b=>b.onclick=()=>showView(b.dataset.view));choose(false);
