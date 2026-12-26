// Vestax VCI-380 owner's manual, MIDI table p. 28. Channels are one-based.
export const is380=p=>/vci[\s_-]*380/i.test(p.name||'')
export const presets380=new Set(['A','B'].flatMap(d=>['play','cue','pfl','volume','low','mid','high','jog','pitch'].map(k=>d+':'+k)).concat('cross'))
export function factory380(){
 const fine=new Map(),coarse=new Map()
 return function decode(port,status,number,value){
  const ch=status&15,kind=status&240
  if(ch!==7&&ch!==8)return null
  const deck=ch===7?'A':'B'
  if(kind===128||kind===144){
   const name=({23:'play',22:'cue',10:'pfl',68:'touch'})[number]
   return name?{action:deck+':'+name,mode:'button'}:null
  }
  if(kind!==176)return null
  if(number===8&&ch===7)return {action:'cross',mode:'absolute',raw:value===64?.5:value/127}
  const name=({7:'volume',70:'low',71:'mid',72:'high',69:'jog',45:'pitch',13:'pitch'})[number]
  if(!name)return null
  const action=deck+':'+name
  if(name==='pitch'){
   const id=port.id+':'+deck
   // 粗調 CC13、細調 CC45 不論先後都要合併，否則慢推時會用到上一次的細調值而跳動。
   ;(number===45?fine:coarse).set(id,value)
   if(!coarse.has(id))return {action,mode:'fine'}
   const n=coarse.get(id)*128+(fine.get(id)||0)
   return {action,mode:'absolute',raw:n===8192?.5:n/16383}
  }
  if(name==='jog')return {action,mode:value>=48&&value<=80?'offset':'relative'}
  return {action,mode:'absolute'}
 }
}
