// 32-beat studio edits, all printed at 124 BPM. Browser decode runs only on demand.
export const titles=[
 ['last','One More Song'],['rain','Rain on the Glass'],['shore','Turn Up the Waves'],
 ['red','Red Lights'],['west','Keep Driving West'],['skate','Wheels of Light'],
 ['blue','Under the Blue'],['roof','Up on the Roof'],['mars','Last Train to Mars'],['vinyl','Spin It Back']
]
const moduleURL=new URL(import.meta.url)
export const pathFor=(id,part)=>{
 const url=new URL('tracks/'+titles[id][0]+'-'+part+'.mp3',moduleURL)
 const version=moduleURL.searchParams.get('v')
 if(version)url.searchParams.set('v',version)
 return url.href
}
const cache=new Map()
export function getPart(ctx,id,part){
 const path=pathFor(id,part)
 if(cache.has(path))return cache.get(path)
 const job=(async()=>{
  const res=await fetch(path,{signal:AbortSignal.timeout(20000)}).catch(e=>{throw e.name==='TimeoutError'?Error('歌曲下載太久，請檢查網路後再試。'):e})
  if(!res.ok)throw Error('無法載入 '+titles[id][1])
  const buffer=await ctx.decodeAudioData(await res.arrayBuffer().catch(()=>{throw Error('歌曲下載太久，請檢查網路後再試。')}))
  if(Math.abs(buffer.duration-32*60/124)>.12)throw Error('音軌長度錯誤')
  return buffer
 })()
 cache.set(path,job)
 job.catch(()=>cache.delete(path))
 if(cache.size>6)cache.delete(cache.keys().next().value)
 return job
}
export function prepareParts(ctx,id,hard){
 return Promise.all([getPart(ctx,id,hard?'mix':'beat'),hard?getPart(ctx,id,'vox'):null])
}
export function printAtTempo(ctx,src,bpm){
 const length=Math.round(ctx.sampleRate*32*60/bpm)
 const out=ctx.createBuffer(src.numberOfChannels,length,ctx.sampleRate)
 const frames=Math.round(src.sampleRate*32*60/124)
 // Some decoders expose encoder padding. Trim only when a full MP3 frame of excess is present.
 const padding=src.length-frames
 const start=padding>1000*src.sampleRate/44100?Math.min(padding,Math.round(1105*src.sampleRate/44100)):0
 const count=start?frames:src.length,ratio=count/length
 for(let channel=0;channel<src.numberOfChannels;channel++){
  const x=src.getChannelData(channel),y=out.getChannelData(channel)
  for(let i=0;i<length;i++){
   const p=i*ratio+start,k=Math.floor(p),f=p-k
   const next=k+1>=start+count?start:k+1
   y[i]=x[k]*(1-f)+(x[next]||0)*f
  }
  // Smooth residual MP3 edge error over the last 2 ms without shifting beat one.
  const span=Math.min(length-1,Math.round(ctx.sampleRate*.002))
  const jump=y[0]-y[length-1]
  for(let j=0;j<span;j++)y[length-1-j]+=jump*.5*(1+Math.cos(Math.PI*j/span))
 }
 return out
}
