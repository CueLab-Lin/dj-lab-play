// Playhead-driven effects: no independent timers or audio changes.
export function stage(g,w,h,beats,locked,blind){
 const phase=beats%1,bar=beats%4,tau=Math.PI*2
 const kick=Math.exp(-phase*5),drop=Math.exp(-bar*2.8)
 const palette=locked?['#ffae36','#fff2a0']:['#14ffed','#e365ff']
 g.save()
 g.translate(w/2,h/2)
 g.globalCompositeOperation='lighter'
 for(const side of [-1,1]){
  g.save();g.scale(side,1)
  const tint=palette[+(side>0)]
  g.strokeStyle=tint;g.fillStyle=tint
  // Moving banks of stage lights fan out behind the two waveform lanes.
  const wash=g.createLinearGradient(0,0,w*.51,0)
  wash.addColorStop(0,'transparent');wash.addColorStop(.65,tint+'44');wash.addColorStop(1,tint)
  g.fillStyle=wash
  for(let i=0;i<6;i++){
   const y=h*(.41*Math.sin(beats*tau/8+i*.92))
   const origin=(i%2?1:-1)*h*.48
   g.globalAlpha=.13+.15*kick+.11*drop
   g.beginPath();g.moveTo(0,y);g.lineTo(w*.51,origin-h*.12);g.lineTo(w*.51,origin+h*.12);g.fill()
  }
  g.fillStyle=tint
  for(let i=0;i<46;i++){
   const u=(beats*.32+i*.61803)%1
   const dist=.035+u*u*.52
   const y=Math.sin(i*19.77)*h*dist
   const len=.008+u*.026+drop*.066
   g.globalAlpha=Math.sin(Math.PI*u)*(.48+kick*.32)
   g.lineWidth=i%5?1:2
   g.beginPath();g.moveTo(w*dist,y);g.lineTo(w*(dist+len),y*(1+len/dist));g.stroke()
  }
  // A comet travels along both edges on every beat.
  for(const sign of [-1,1]){
   const x=(1-(1-phase)**3)*w*.55
   const y=sign*(h/2-2)
   const trail=g.createLinearGradient(x-w*.23,0,x,0)
   trail.addColorStop(0,'transparent');trail.addColorStop(1,tint)
   g.fillStyle=trail;g.globalAlpha=.95*(1-phase)
   g.fillRect(x-w*.23,y-1.5,w*.23,3)
  }
  g.restore()
 }
 for(let i=0;i<3;i++){
  const u=bar-i*.13
  if(u<0||u>1.3)continue
  g.globalAlpha=.83*(1-u/1.3)**2
  g.strokeStyle=palette[i%2];g.lineWidth=3-i*.85
  g.beginPath();g.ellipse(0,0,w*(.025+u*.62),h*(.09+u*1.24),0,0,tau);g.stroke()
 }
 if(locked&&!blind){
  g.fillStyle='#fff3a1'
  for(let j=0;j<36;j++){
   const p=(beats*.57+j*.357)%1
   g.globalAlpha=Math.sin(p*Math.PI)
   const x=Math.sin(j*81)*w*.49*p,y=h*(.22-p*.93+.42*p*p)*Math.cos(j*2.3)
   g.fillRect(x-1,y-2,2,5)
  }
 }
 g.restore()
}
