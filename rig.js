export const roles={A:'左 CDJ · A',B:'右 CDJ · B',M:'Mixer · 混音器'}
export function roleOf(action){
 const [deck,control]=action.split(':')
 return ['play','cue','jog','pitch'].includes(control)?deck:'M'
}
export function accepts(split,ports,action,id){
 return !split||!!id&&ports[roleOf(action)]===id
}
export function normalize(v,m){
 if(m.min==null||m.max==null||m.max===m.min)return v
 return Math.max(0,Math.min(1,(v-m.min)/(m.max-m.min)))
}
export function sameInput(m,port,code,legacy,unique){
 return m.port?m.port===port&&m.code===code:unique&&m.key===legacy
}
export function externalBus(ctx,decks){
 const dest=ctx.destination
 if(dest.maxChannelCount<4)throw Error('外接 Mixer 需要可用的四聲道音訊輸出。')
 dest.channelCount=4
 dest.channelInterpretation='discrete'
 const merger=ctx.createChannelMerger(4)
 const pairs=decks.map((d,i)=>{
  const trim=ctx.createGain()
  trim.gain.value=.7
  trim.channelCount=2;trim.channelCountMode='explicit';trim.channelInterpretation='speakers'
  const split=ctx.createChannelSplitter(2)
  trim.connect(split)
  split.connect(merger,0,2*i);split.connect(merger,1,2*i+1)
  return {trim,split}
 })
 merger.connect(dest)
 return {pairs,close(){merger.disconnect();pairs.forEach(({trim,split},i)=>{decks[i].eq.input.disconnect(trim);trim.disconnect();split.disconnect()})}}
}
