// Original eight-bar scores. Masks use hexadecimal sixteenths. Each lead
// and vocal phrase pairs a rhythm with scale positions in D minor.
function song(name,lead,comp,changes,arp,hats,bass,stabs,melody,vocal,form,swing,echo){
 return {style:"Progressive House",kicks:"048c",clap:"4c",name,lead,comp,changes,arp,hats,bass,stabs,melody,vocal,form,swing,echo}
}
// Form: F full, D drums and bass, S stripped keys, H hook only, R fill.
export const songs=[
 song('午夜吧台','rhodes','arp','04130452','01232102','267ae','26ad','26a',
 '035a:2457 68b:542 258e:0254 06a:320','268:245 05a:420 369:457 04b:520','FFSRSHFR',0.025,.75),
 song('玻璃雨','bell','pluck','55113300','30212013','2367abef','267ae','29',
 '027be:75424 368:720 028a:5479 6e:42','056b:7542 38:40 07a:457 06:20','FFHRDSFR',0.025,.5),
 song('椰林電台','wood','arp','00113040','02130213','2569ae','236ae','36b',
 '0368b:02452 25ad:0424 036b:7542 58d:420','036b:0245 5a:42 038b:2457 58:40','FFSFSFHR',0.012,.75),
 song('酸性隧道','acid','dub','00050030','01020302','26ae','26ae','6e',
 '013678ad:00702050 0269bef:0407502 0136ad:077540 238b:2007','08:00 26a:027 08:50 6b:20','HFFRDFHR',0.0,.25),
 song('落日公路','saw','pluck','11225533','03212321','26abe','256ae','26e',
 '08e:479 26:85 048:754 2a:20','08:47 26a:985 048:754 2:2','FFSHSFFR',0.0,1),
 song('霓虹溜冰場','brass','arp','24352403','21031203','23679abe','267be','36ae',
 '23a:557 046b:9754 236a:5542 0be:247','23a:557 06:94 236a:5420 0b:24','FSFRHFFR',0.025,.5),
 song('深水區','organ','dub','00330011','03132012','26ae','27ae','27',
 '27:02 5:4 0a:75 6:2','2:2 6a:40 0:5 38:20','FFSHDSFR',0.025,.75),
 song('屋頂派對','pluck','rhodes','31423150','02310231','2567ae','36ae','28a',
 '036ae:75420 358:242 0368a:45754 36b:320','036:754 38e:202 036a:4574 38:20','HFSRSFFR',0.018,.375),
 song('星際列車','arp','saw','01530123','01233210','26aef','26ae','2a',
 '02468ace:04797420 02468ace:25797542 02468ace:45797542 02468ace:24575420','0:7 48:95 06:74 08:20','FFHRSFFR',0.0,.75),
 song('黑膠巷口','flute','pluck','05240513','32120120','2569ade','26ae','2a',
 '04b:520 16ae:2452 079:754 3b:20','04:52 16a:245 07:74 3b:20','FSHRDFSF',0.025,.5)
]
export const scale=[62,64,65,67,69,70,72,74,76,77]
export function phrase(line,bar){
 const [mask,notes]=line.split(' ')[bar%4].split(':')
 return [...mask].map((k,i)=>[parseInt(k,16),scale[+notes[i]]])
}
export function draw(previous={}){
 let bag=previous.bag
 if(!Array.isArray(bag)||!bag.length||bag.length%2||new Set(bag).size!==bag.length||!bag.every(i=>Number.isInteger(i)&&songs[i])){
  bag=songs.map((_,i)=>i)
  for(let i=bag.length-1;i>0;i--){
   const j=Math.floor(Math.random()*(i+1))
   ;[bag[i],bag[j]]=[bag[j],bag[i]]
  }
  for(let i=0;i<2;i++)if(previous.pair?.includes(bag[i])){
   const j=bag.findIndex((v,k)=>k>=2&&!previous.pair.includes(v))
   if(j>=0)[bag[i],bag[j]]=[bag[j],bag[i]]
  }
 }
 return {pair:bag.slice(0,2),bag:bag.slice(2)}
}
