import {songs,phrase} from './songs.js?v=1.1.1'
const chords=[
 [38,53,57,60,64],[34,53,57,60,62],[41,52,57,60,67],
 [36,52,55,57,62],[33,52,55,60,64],[31,53,58,62,69]
]
const drums=[
 [46,5.2,14,'3b'],[52,4,22,'7f'],[58,3.2,19,'6e'],[44,7,13,'a'],[65,3,25,'3ae'],
 [48,4,16,'67e'],[55,6,21,'2b'],[49,7,18,'7ad'],[60,3.8,23,'36b'],[42,6,15,'79f']
]
export function roll(previous,other){
 const pool=songs.map((_,i)=>i).filter(i=>i!==previous?.drum&&i!==other?.drum)
 return {drum:pool[Math.floor(Math.random()*pool.length)]}
}
function synth(kind,a,x,u){
 const sin=Math.sin,exp=Math.exp
 const env=Math.min(1,(1-u)*9,x*240)
 const saw=(z)=>sin(z)+.48*sin(2*z)+.31*sin(3*z)+.18*sin(4*z)+.13*sin(5*z)
 switch(kind){
 case 'bell':return env*exp(-3*u)*(sin(a)+.55*sin(a*2.71)*exp(-9*x)+.18*sin(a*4.1))
 case 'wood':return env*exp(-5*u)*(sin(a)+.55*sin(3*a)*exp(-23*x)+.26*sin(a*5.17)*exp(-40*x))
 case 'acid':return env*exp(-2*u)*sin(a+2.8*exp(-12*x)*sin(a*2)+.7*sin(2*a))
 case 'saw':return env*Math.min(1,x*40)*(.47*saw(a)+.37*saw(a*1.006))
 case 'brass':return env*Math.min(1,x*55)*exp(-u)*(saw(a-.43*exp(-60*x))+.2*sin(3*a))
 case 'organ':return env*.72*(sin(a)+.63*sin(2*a)+.45*sin(3*a)+.21*sin(4*a))
 case 'dub':return env*exp(-3*u)*(.75*sin(a)+.45*sin(1.005*a)+.3*sin(2*a))
 case 'pluck':return env*exp(-4*u)*(saw(a)+.33*sin(3*a)*exp(-18*x))
 case 'pad':return env*Math.min(1,x*6)*.55*(sin(a)+sin(a*1.007)+.36*sin(2*a))
 case 'arp':return env*exp(-3*u)*(.61*saw(a)+.46*saw(a*1.012))
 case 'flute':return env*Math.min(1,x*21)*(.87*sin(a+.14*sin(32*x))+.18*sin(2*a))
 default:return env*exp(-4*u)*(sin(a+.62*sin(2*a)*exp(-16*x))+.23*sin(a*2.003))
 }
}
const tau=Math.PI*2
export function render(out,sr,beat,type,level,p){
 // The same pitch per beat on both decks keeps tuning aligned at matched speed.
 const tuning=60/(beat*124)
 const hz=n=>440*2**((n-69)/12)*tuning
 const music=level==='easy'?null:new Float32Array(out.length)
 const score=songs[p.drum]
 const timbres=new Map()
 let target=out
 let seed=12345+type*431+p.drum*329
 const noise=()=>{seed=(Math.imul(seed,1664525)+1013904223)|0;return seed/2147483648}
 function note(start,duration,fn){
  const j=Math.round(start*sr*beat),end=Math.min(out.length-j,Math.round(duration*sr))
  for(let i=0;i<end;i++)target[j+i]+=fn(i/sr)*Math.min(1,(end-i)/85)
 }
 const [kick,sweep,decay,ghost]=drums[p.drum]
 for(let bar=0;bar<8;bar++){
  const base=bar*4
  const steps=(mask,fn)=>{for(const k of mask)fn(base+parseInt(k,16)*.25)}
  const form=score.form[bar]
  // Full opening, pull back in bar five, then rebuild into the loop.
  const lift=[1,.92,.82,.96,.28,.48,.76,1][bar]
  steps(music?score.kicks:'048c',t=>{
   const j=t-base
   note(base+j,.32,x=>(j===0?.8:.68)*Math.exp(-x*decay)*Math.sin(tau*((kick+type*3)*x+sweep*(1-Math.exp(-x*28)))))
   note(base+j,.042,x=>noise()*(type?.22:.092)*Math.exp(-x*105))
  })
  steps(ghost,t=>note(t,.095,x=>.105*Math.sin(tau*(108+5*p.drum)*x)*Math.exp(-x*37)))
  if(level==='easy')continue
  // Swing the quiet sixteenths only. The kick and offbeats stay on grid.
  const swing=t=>t+(Math.round(t*4)%2?score.swing:0)
  steps(score.hats,t=>{
   let last=0
   const open=t%1===.5
   note(swing(t),open?.19:.064,x=>{
    const s=noise(),v=s-last;last=s
    return v*(.38+.62*lift)*(open?.087:.052)*Math.exp(-x*(open?28:64))
   })
  })
  steps(score.clap,t=>{
   let last=0
   note(t,.19,x=>{
    const s=noise(),v=s-.65*last;last=s
    return v*(.12*Math.exp(-x*19)+(x<.026?.18*Math.exp(-(x%.009)*275):0))+.071*Math.sin(tau*184*x)*Math.exp(-x*32)
   })
  })
  const end=form==='R'
  if(end)for(const j of [3.25,3.5,3.75])note(base+j,.09,x=>
   (.07+.09*(j-3))*(noise()+Math.sin(tau*(220-105*(j-3))*x))*Math.exp(-x*34))
  if(bar===7){
   let prev=0
   note(base,beat*3.9,x=>{
    const u=x/(beat*4),s=noise(),high=s-prev
    prev=s
    return u*u*(.06*high+.04*Math.sin(tau*(180*x+210*x*u)))
   })
  }
  if(bar===0)note(0,beat*1.65,x=>.095*noise()*Math.exp(-5*x))
  target=music
  const [bass,...keys]=chords[+score.changes[bar]]
  const sub=p.drum===6||p.drum===9
  if(bar!==4)steps(score.bass,t=>{
   if(end&&t-base>=3)return
   const f=hz(bass+(t-base>=3&&bar%2?12:0))
   note(swing(t),beat*(sub?1.25:.49),x=>{
    const a=tau*f*x
    const body=p.drum===3?Math.sin(a+1.35*Math.sin(a*2)*Math.exp(-12*x)):Math.sin(a)
    return .31*(body+(sub?.19:.43)*Math.sin(2*a)+.15*Math.sin(3*a))*Math.exp(-x*(sub?3:6))*Math.min(1,x*170)
   })
  })

  const key=(kind,t,n,amp,len)=>{
   const id=kind+n+':'+len
   if(!timbres.has(id)){
    const f=hz(n),wave=new Float32Array(Math.round(len*beat*sr))
    for(let i=0;i<wave.length;i++){
     const x=i/sr,a=tau*f*x
     wave[i]=synth(kind,a,x,i/wave.length)
    }
    timbres.set(id,wave)
   }
   const wave=timbres.get(id),start=Math.round(t*sr*beat),count=Math.min(wave.length,out.length-start)
   for(let i=0;i<count;i++)music[start+i]+=amp*wave[i]*Math.min(1,(count-i)/85)
  }
  // Sustained detuned chords and an individual arpeggio per track.
  keys.forEach(n=>key('pad',base,n,.036,4))
  for(let step=0;step<16;step++){
   if(step%2===0&&(bar<6||bar===7&&step>=12))continue
   if(bar===4||bar===7&&step>=14)continue
   const n=keys[+score.arp[step%8]]+(step>=8?12:0)
   key('arp',base+step*.25,n,(level==='hard'?.047:.077)*lift,.42)
  }
  if(form!=='H'&&form!=='D')steps(score.stabs,t=>{
   const len=score.comp==='pad'?2.75:score.comp==='pluck'?.39:score.comp==='rhodes'?1.68:.64
   keys.forEach((n,i)=>key(score.comp,swing(t)+.006*i,n,score.comp==='pad'?.039:.052,len))
  })
  if(level==='hard'){
   // An instrumental answer in the gaps between sung phrases.
   if(bar%2){
    const motif=phrase(score.melody,bar)
    const pickup=motif.at(-1)[1]
    key(score.lead,base+3.12,pickup,.119,.47)
    key('arp',base+3.52,keys[1]+12,.101,.45)
    if(bar===7)key('bell',base+3.76,keys[2]+12,.066,.22)
   }
  }else if(form!=='S'&&form!=='D'){
   const notes=phrase(score.melody,bar)
   notes.forEach(([tick,n],i)=>{
    if(end&&tick>=13)return
    const span=(notes[i+1]?.[0]??16)-tick
    const sustain=['flute','saw','organ'].includes(score.lead)
    const length=sustain?span*.21:Math.min(1.3,span*.25+.24)
    const amp=.18*(sustain||score.lead==='brass'?.72:1)
    if((bar<2||bar===6)&&score.lead!=='saw')key('saw',base+tick/4,n,.046,length)
    key(score.lead,swing(base+tick/4),n+(bar>=4&&i===0&&n<=69?12:0),amp,length)
   })
  }
  target=out
 }
 if(music){
  const delay=Math.round(beat*score.echo*sr),len=out.length
  let filtered=0
  for(let i=0;i<len;i++){
   const phase=(i/(sr*beat))%1
   const duck=.32+.68*Math.min(1,phase*3.6,(1-phase)*28)
   const beatIndex=i/(sr*beat)
   const openness=beatIndex<16?1:Math.min(1,(beatIndex-16)/14)
   const cutoff=1-Math.exp(-tau*(720+8800*openness*openness)/sr)
   filtered+=cutoff*(music[i]-filtered)
   out[i]+=duck*(filtered+(p.drum===6?.42:.115)*music[(i+len-delay)%len]+.045*music[(i+len-2*delay)%len])
  }
 }
 for(let i=0;i<out.length;i++)out[i]=Math.tanh(out[i]*.86)
 if(!music)return
 // Match average levels across arrangements without clipping the kick.
 let energy=0,peak=0
 for(let i=0;i<out.length;i++){
  energy+=out[i]*out[i]
  peak=Math.max(peak,Math.abs(out[i]))
 }
 const gain=Math.min(.95/peak,.14/Math.sqrt(energy/out.length))
 for(let i=0;i<out.length;i++)out[i]*=gain
 for(let i=0;i<64;i++){
  out[i]*=i/64
  out[out.length-1-i]*=i/64
 }
}
