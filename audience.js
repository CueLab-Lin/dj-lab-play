// Beat is the playhead in quarter notes, independent of the animation frame rate.
const scenes=new WeakMap()
export function audience(canvas,score,beat,heard,now){
 const state=score==null?(heard?1:0):score<40?2:score<70?3:score<90?4:score<100?5:6
 // Start each reaction on entry. Keep its timing through the 32-beat loop.
 let scene=scenes.get(canvas)
 if(!scene||scene.state!==state||now-scene.now>500){
  scene={state,beat,elapsed:0,now};scenes.set(canvas,scene)
 }
 const advance=beat-scene.beat
 scene.elapsed+=advance>=0&&advance<2?advance:advance< -30?32+advance:Math.max(0,(now-scene.now)/500)
 scene.beat=beat;scene.now=now
 const line=scene.elapsed%8
 const rage=state===2&&line<4, sad=state===3&&line<2, party=state===6&&line<2
 const slam=line%2, impact=slam-1
 const smash=rage&&line>=2
 const recoil=impact<0?0:Math.exp(-impact*6)
 const color=['#c7c7ff','#78ecff','#ff8198','#ffae79','#d0bfff','#5fffd9','#ffdf60'][state]
 if(canvas.id==='fan'){
  const mood=document.getElementById('mood'), label=document.getElementById('heard')
  const title=rage?(smash?'砸了啦！':'氣炸了！'):sad?'救救拍子…':party?'炸場啦！':['等你放歌','跟著點頭','拍子飛啦！','有點晃！','快對上了','超合拍！','完美！'][state]
  const text=heard?'外放 '+heard+(score==null?'':' · '+score+'%'):'主輸出靜音'
  if(label.textContent!==text)label.textContent=text
  if(mood.textContent!==title){mood.textContent=title;mood.style.color=color}
 }
 const c=canvas.getContext('2d'),ink='#211337',pink='#ff629e',skin='#ffe1d2',mint='#64fff4'
 const tau=Math.PI*2, time=now*.001
 const idle=!state, panic=state===2, happy=state>=5, perfect=state===6
 const b=idle?time*.87:beat, t=b*Math.PI
 const wave=Math.sin(t), groove=Math.sin(t*.5),breath=Math.sin(time*3)
 const bounce=Math.cos(t*2), bar=Math.sin(t*.25)
 // Four two-beat gestures. Ease into the pose, then release before the next beat pair.
 const act=Math.floor((state>=2?line:b)/2)%4, local=(state>=2?line:b)%2
 const strength=Math.min(1,local*4,(2-local)*4)
 const shock=panic&&act===0&&!rage, cry=panic&&act===2, cover=cry
 const hearts=happy&&act===1, peace=happy&&act===2
 const stretch=idle&&act===2, hello=idle&&act===1
 const cheer=happy&&act===3, focus=state===4&&act===2
 const zoom=1+strength*(shock?.14:hearts?.08:focus?.12:0)
 const sway=rage?5*Math.sin(t*5)*recoil:sad?2*Math.sin(29*time):party?4*wave:idle?6*wave:panic?13*Math.sin(t*2):groove*12+wave*(happy?15:6)
 const bob=rage?22*recoil-9*Math.sin(Math.PI*slam):sad?22*strength:party?-14*strength+6*bounce:idle?3*breath:bounce*(happy?12:5)+5*wave+(cry?16*strength:0)
 const tilt=rage?.13*Math.sin(t*3):sad?-.22*strength:panic?.32*Math.sin(t*2):.16*wave+.12*groove+(peace?.18*strength:0)+(state===4?.16:0)
 const blink=Math.max(0,1-Math.abs(time%2.93-2.7)*11)
 const look=2.4*Math.tanh(3*Math.sin(time*2.2))
 c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,384,360);c.lineJoin=c.lineCap='round'
 function p(d,f,s=ink,w=3){
  const a=new Path2D(d)
  if(f){c.fillStyle=f;c.fill(a)}
  if(s){c.strokeStyle=s;c.lineWidth=w;c.stroke(a)}
 }
 function o(x,y,r,h,f,s,w=3){
  c.beginPath();c.ellipse(x,y,r,h,0,0,tau);c.fillStyle=f;c.fill()
  if(s){c.strokeStyle=s;c.lineWidth=w;c.stroke()}
 }
 function grad(y,z,a,d){const g=c.createLinearGradient(0,y,0,z);g.addColorStop(0,a);g.addColorStop(1,d);return g}
 function pair(fn){for(const i of [-1,1]){c.save();c.scale(i,1);fn(i);c.restore()}}
 function sparkle(x,y,size,col){
  c.save();c.translate(x,y);c.scale(size,size)
  p('M0 -1 Q.1 -.1 .8 0 Q.1 .1 0 1 Q-.1 .1 -.8 0 Q-.1 -.1 0 -1',col,null);c.restore()
 }
 c.translate(192,0)
 if(rage||sad||party){
  const aura=grad(0,360,sad?'#20216aaa':rage?'#d126386e':'#ffa31c66','transparent')
  c.fillStyle=aura;c.fillRect(-192,0,384,360)
  if(sad){
   c.strokeStyle='#7bbcff96';c.lineWidth=3
   for(let j=0;j<32;j++){
    const y=((time*410+j*73)%410)-44,x=Math.sin(j*73)*183
    c.beginPath();c.moveTo(x,y);c.lineTo(x-8,y+34);c.stroke()
   }
  }
 }
 for(let j=-15;j<=15;j++){
  const h=15+(.5+.5*Math.sin(2*t+j*1.5))*(idle?22:happy?138:86)
  c.fillStyle=color+'38';c.fillRect(j*12-4,350-h,8,h)
 }
 for(let j=0;j<12;j++){
  let u=(time*.24+j*.37)%1
  sparkle((j%2?1:-1)*(121+51*Math.sin(j*12+u*3)),330-308*u,Math.sin(u*Math.PI)*(happy?13:6),j%3?color:pink)
 }
 if(perfect||panic){
  for(let j=0;j<24;j++){
   const f=(b*.37+j*.413)%1
   c.save()
   if(perfect){
    c.translate(Math.sin(19*j)*168+14*Math.sin(t+j),390*f-15);c.rotate(f*13+j)
    c.fillStyle=[mint,pink,'#ffee58','#ae7aff'][j%4];c.fillRect(-4,-8,8,16)
   }else{
    c.translate(0,162);c.rotate(j*tau/24)
    p('M0 128 L6 266 L-7 266Z',j%2?'#ff579590':'#ffe37988',null)
   }
   c.restore()
  }
 }
 function heart(x,y,size){
  c.save();c.translate(x,y);c.scale(size,size)
  p('M0 1 C-2 -.4 -.6 -1.5 0 -.63 C.6 -1.5 2 -.4 0 1','#ff397e','#64103c',.13)
  o(-.45,-.45,.18,.13,'white');c.restore()
 }
 c.translate(sway,158+bob);c.scale(zoom,zoom)
 const hair=grad(-135,98,'#393071','#138eaa')
 // The two high ponytails trail the head on the offbeats.
 pair(i=>{
  c.translate(84,-62);c.rotate(-.26+i*.21*Math.sin(t-.85)+.08*Math.sin(2*t-.9))
  p('M-6 0 C52 -54 80 36 47 113 Q26 165 61 186 Q25 191 14 164 L16 185 Q-24 147 0 85 Q19 39 -6 0',grad(-18,182,'#46338b','#39ece6'))
  p('M10 2 Q54 6 30 91 Q39 21 10 2','#88faff',null)
  p('M-11 -8 L19 -23 L25 -13 L-1 9Z',pink)
 })
 // Oversized bomber jacket, ribbed collar, lanyard.
 c.save();c.translate(-sway*.5,0);c.rotate(tilt*.42)
 p('M-115 230 Q-118 110 -60 101 L-24 87 L24 87 L60 101 Q118 110 115 230Z','#2a2054')
 p('M-39 90 L-17 129 L18 129 L39 90 L29 230 L-29 230Z','#faf3ff')
 p('M-25 69 L-23 102 Q0 131 23 102 L25 69Z',skin)
 p('M-23 92 Q0 102 23 92 L23 103 Q0 114 -23 103Z',ink)
 pair(i=>{
  p('M26 102 L68 86 L87 116 L60 134 L70 149 L32 208 L13 208Z',grad(97,195,'#9169ff','#5039a2'))
  p('M59 98 L32 145 L27 186',null,mint,5)
 })
 c.rotate(-tilt);p('M0 110 L11 122 L0 138 L-11 122Z',pink);sparkle(0,122,7,'white');c.restore()
 c.save();c.translate(sway*.4,3*Math.cos(t*2-.7));c.rotate(tilt)
 o(0,-15,105,116,hair,ink)
 p('M-88 -36 Q-96 47 -59 67 Q-16 96 0 97 Q16 96 59 67 Q96 47 88 -36Z',grad(-9,92,'#ffc6b7','#fff1dc'))
 pair(i=>{
  c.save();c.translate(98,1+3*Math.sin(2*t-.75));c.rotate(-.09)
  o(0,0,23,42,'#3b2668',ink,5);o(6,0,16,35,mint,ink)
  o(8,0,11,26,'#512d79');p('M9 -15 L3 0 L11 0 L7 15',null,'white',3);c.restore()
  o(54,43,16,6,panic?'#ee77a2':'#ff9ca3')
  for(let j=0;j<3;j++)p('M'+(45+j*7)+' 46 l4 -7',null,'#e97389',2)
  c.translate(40,13)
  const raise=(panic?10:4)+i*4*bar+3*breath
  c.save();c.translate(0,-raise);c.rotate(state===3?-.28:state===4?i*.22:.08)
  p('M-19 -24 Q0 -35 19 -26',null,'#542452',4);c.restore()
  const shut=(happy&&bar>.15)||(state===1&&bar<-.18)||(idle&&i===1&&time%6>5.5)
  if(rage){
   p('M-23 -6 L24 -22 Q20 32 -17 12Z','#fff',ink,4)
   o(0,2,9,10,'#ff253e',ink);o(0,2,3,6,ink)
   p('M-26 -11 L26 -31',null,ink,8)
  }else if(sad){
   o(0,2,22,25,'white',ink);o(-2,4,17,22,'#274081')
   o(-6,-5,8,8,'white');o(6,5,4,4,'white')
   o(0,21,22,8,'#72eaff','#fff',2)
   o(14,27+20*pulseValue(t),6,11,'#79ecff','white',2)
  }else if(party){
   sparkle(0,1,29,'#ffbc24');sparkle(0,1,16,'#fff')
  }else if(hearts){
   heart(0,0,22+3*bounce)
  }else if(cry){
   p('M-16 5 L16 -5 L-13 -15',null,ink,7)
   p('M9 4 Q26 1 22 16 L11 16Z','#68e6ff',null)
  }else if(shock){
   o(0,0,22,27,'white',ink);o(0,0,6+2*bounce,8,ink)
  }else if(panic&&act===3){
   p('M-14 -14 L14 14 M14 -14 L-14 14',null,ink,8)
  }else if((peace&&i===1)||(!peace&&shut)||blink>.93){
   p(happy||idle?'M-19 5 Q0 -17 20 3 L26 -2':'M-19 0 Q0 17 20 -1 L26 -6',null,ink,6)
  }else if(state===3&&i*groove>.15){
   p('M16 -11 L-13 0 L16 12',null,ink,6)
  }else{
   c.scale(1,Math.max(.08,(1-blink)*(panic?1.18:.91+.09*breath)))
   o(0,0,22,26,'#fff')
   c.save();c.translate(look*i,panic?2*wave:0)
   if(panic){
    c.rotate(i*t*2);p('M0 0 C9 -10 18 13 1 14 C-21 15 -18 -21 4 -20 Q21 -20 20 2',null,ink,5)
   }else{
    o(0,1,17,24,grad(-16,21,'#391557',perfect?'#ffb748':'#00cad4'),ink)
    o(0,-2,9,16,'#271547')
    p('M-11 13 Q0 23 11 13',null,perfect?'#fff871':mint,4)
    o(-7*i,-11,5,6,'white');sparkle(7*i,6,perfect?12:5,'white')
   }
   c.restore()
   p('M-22 -7 Q-12 -34 17 -23 L29 -28 L22 -17 L29 -17 L20 -9 Q4 -31 -22 -7',ink,ink,3)
   p('M12 23 L18 19',null,ink,2)
  }
 })
 const mouth=panic?11+6*bounce:happy?10+4*wave:state===4?6+3*bounce:7+2*Math.sin(time*5)
 c.save();c.translate(0,58);c.scale(1,state===3?1:mouth/10)
 if(rage){
  p('M-24 6 L-17 -10 L15 -10 L24 6 Z','#76162d',ink,4)
  p('M-17 -9 L-10 -2 L-5 -9 L3 -2 L10 -9 L16 -2 L15 -9Z','white',null)
 }else if(cry||shock||cheer||party){
  p('M-22 -6 Q0 -21 22 -6 Q19 20 0 19 Q-18 19 -22 -6','#611534')
  o(0,10,13,6,'#ff7392')
  p('M-15 -6 Q0 -14 15 -6',null,'white',4)
 }else if(hearts)p('M-14 -3 Q-8 11 0 0 Q8 11 14 -3',null,ink,4)
 else if(state===3)p('M-15 5 Q-7 -7 0 1 Q8 -7 15 5',null,ink,4)
 else if(panic||state===4)o(0,0,panic?11:6,12,'#7d284b',ink)
 else if(happy||bar>.12){
  p('M-18 -5 Q0 0 18 -5 Q1 30 -18 -5','#842451')
  o(0,6,8,4,'#ff879b')
 }else p('M-14 -4 Q0 11 14 -4',null,ink,4)
 c.restore()
 // Layered fringe and moving side locks
 p('M-94 -4 Q-116 -113 -13 -130 Q90 -142 95 -13 Q74 -36 59 -68 Q62 -39 81 -26 Q32 -39 17 -87 Q10 -45 -21 -26 L-13 -52 Q-35 -26 -77 -22 L-55 -53Z',hair)
 p('M-91 -47 Q-76 -122 0 -123 Q73 -125 92 -53',null,ink,12)
 p('M-91 -47 Q-76 -122 0 -123 Q73 -125 92 -53',null,mint,6)
 p('M-60 -74 Q-25 -110 23 -92 L11 -87 Q-14 -94 -29 -83 L-25 -91Z','#8dcaf2',null)
 pair(i=>{
  c.translate(81,-40);c.rotate(i*.08*Math.sin(t-.78))
  p('M-5 -22 Q-18 36 3 78 L-2 62 Q19 94 -8 119 Q22 110 15 49 L21 60 Q12 41 15 21 Q17 -2 -5 -22',hair)
  p('M1 33 Q18 74 4 100',null,mint,2)
 })
 p('M48 -65 L69 -47 M43 -56 L62 -40',null,pink,6)
 sparkle(-68,-53,16,'#ffe972')
 if(rage){
  c.save();c.translate(81,-77);c.rotate(wave*.2)
  for(let j=0;j<4;j++){c.rotate(Math.PI/2);p('M-21 -4 Q-4 -4 -4 -21',null,'#560923',10);p('M-21 -4 Q-4 -4 -4 -21',null,'#ff544e',6)}
  c.restore()
 }else if(panic||state===3){
  c.translate(70,-36+12*pulseValue(t));p('M0 -10 Q17 14 1 14 Q-14 14 0 -10','#7efaff',ink,2)
 }
 c.restore()
 if(cry||hearts||state===3||focus){
  pair(i=>{
   for(let j=0;j<4;j++){
    const f=(b*.85+j*.25)%1
    c.save();c.globalAlpha=Math.sin(Math.PI*f)
    if(cry){
     c.translate(56+127*f,21-90*f+175*f*f);c.rotate(1.5+f*1.6)
     p('M0 -19 Q18 10 0 10 Q-18 10 0 -19','#52e7ff','#fff',2)
    }else if(hearts)heart(86+f*72,50-f*200,13+7*f)
    else if(j===0){
     c.translate(120,-48-38*f);c.rotate(.25*i)
     c.font='900 64px sans-serif';c.fillStyle=color;c.fillText(focus?'!':'?',0,0)
    }
    c.restore()
   }
  })
 }
 // Strike a toy speaker on the desk. The broken pieces follow ballistic arcs.
 if(rage){
  c.fillStyle='#51304a';c.fillRect(-212,165,424,46)
  c.fillStyle='#ff9651';c.fillRect(-212,164,424,5)
  if(smash&&impact<0){
   c.save();c.translate(0,135)
   p('M-44 -27 H44 V28 H-44Z','#312746','#ffca5e',4)
   pair(()=>{o(22,0,17,17,ink,mint,3);o(22,0,8,8,'#987cff')});c.restore()
  }
 }
 // Alternate fist pumps and listening poses across the phrase.
 pair(i=>{
  const up=idle?.22+.19*i*groove:panic?.72+.18*Math.sin(3*t+i):happy?.67+.29*i*wave:state===4?.52+.35*i*groove:.35+.24*i*wave
  let x=104+22*up+i*8*groove,y=155-172*up
  function reach(a,d){x+=(a-x)*strength;y+=(d-y)*strength}
  if(rage){
   const down=slam<.7?0:slam<1?((slam-.7)/.3)**2:1-.26*Math.sin(impact*Math.PI)
   x=121-(smash?93:45)*down
   y=-48+20*Math.cos(slam*Math.PI)+(smash?162:216)*down
  }
  if(party){x=114;y=84+12*wave*i}
  if(sad)reach(66,72+5*bounce)
  if(cover||focus)reach(98,1+9*wave*i)
  if(shock)reach(141,18+14*wave)
  if(hearts)reach(27,118+4*bounce)
  if(peace)reach(107,43+13*i*wave)
  if(stretch||cheer)reach(125,-71+bounce*15)
  if(hello&&i===1)reach(124+16*Math.sin(4*t),-14)
  if(state===3&&act===1)reach(76,59+8*bounce)
  if(state===1&&act===2&&i===-1)reach(100,0)
  p('M71 218 Q71 167 '+(x-28)+' '+(y+13)+' l54 -2 Q'+(x+40)+' 169 126 226Z',grad(44,190,'#734dde','#3d2c79'))
  c.translate(x,y);c.rotate(.22*wave*i+.14)
  if(party){
   c.save();c.rotate(.4)
   p('M0 5 L-23 -62 H23Z','#ff4477','#fff4ac',3)
   p('M-18 -48 L17 -58 L13 -44 L-13 -36Z','#ffe56b',null)
   c.restore()
  }
  if(peace){
   p('M-14 -5 L-23 -41 Q-20 -52 -12 -43 L-2 -16 L6 -43 Q15 -50 18 -40 L10 -3Z',skin)
  }else if(hello&&i===1||shock||stretch||cheer){
   p('M-17 -4 L-26 -27 Q-26 -35 -18 -32 L-11 -18 L-13 -39 Q-10 -46 -5 -40 L-2 -20 L3 -43 Q9 -48 12 -40 L8 -18 L17 -33 Q26 -35 24 -26 L17 0Z',skin)
  }
  p('M-16 12 Q-25 1 -18 -13 Q-16 -18 -10 -15 Q-4 -23 3 -17 Q12 -21 15 -11 Q24 -10 18 5 L11 15Z',skin)
  p('M-18 3 Q-6 -10 5 -4 Q10 2 -1 5',skin,ink,2)
  p('M-24 7 L24 7 L26 31 L-26 31Z','#282041')
  p('M-23 16 H23',null,mint,5)
 })
 if(rage&&impact>=0){
  const f=impact
  if(smash){
   for(let j=0;j<22;j++){
    c.save();c.translate((j%2?1:-1)*(15+f*(80+22*(j%9))),141-(125+31*(j%8))*f+373*f*f)
    c.rotate(j+f*(j%2?9:-10));c.globalAlpha=1-f*f
    p('M-11 6 L-4 -10 L13 -5 L6 9Z',[mint,'#af96ff','#ffca5e','#362556'][j%4],ink,2);c.restore()
   }
  }
  if(f<.68){
   c.save();c.translate(0,smash?118:147);c.rotate(-.12);c.globalAlpha=Math.min(1,(.68-f)*4)
   c.scale(1+recoil*.34,1+recoil*.34)
   p('M-110 3 L-60 -11 L-76 -48 L-27 -26 L-12 -61 L10 -30 L66 -54 L55 -19 L111 -14 L69 7 L89 36 L33 26 L20 52 L-12 26 L-71 46 L-61 15Z','#ff5345','#ffed7d',4)
   c.font='italic 900 34px sans-serif';c.textAlign='center';c.lineWidth=8;c.strokeStyle=ink;c.fillStyle='#fff7be'
   const word=smash?'CRASH!':'BAM!'
   c.strokeText(word,0,12);c.fillText(word,0,12);c.restore()
  }
 }
 if(party)pair(i=>{
  for(let j=0;j<30;j++){
   const f=(line+j*.018)%2
   c.save();c.translate(132-(40+j%10*14)*f,35-(160+j%8*34)*f+241*f*f)
   c.rotate(i*f*(7+j%5));c.fillStyle=[mint,pink,'#ffdf60','white'][j%4]
   c.fillRect(-4,-8,8,16);c.restore()
  }
 })
 if(hearts)heart(0,107+5*bounce,31*strength+.01)
}
function pulseValue(t){return .5+.5*Math.sin(t*2)}
