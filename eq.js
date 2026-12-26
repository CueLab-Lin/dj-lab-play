// Fourth-order Linkwitz-Riley crossovers, 24 dB/octave.
// Web Audio low/high-pass Q is in dB. All-pass Q is linear.
export function createEQ(ctx,deck){
 const input=ctx.createGain(),output=ctx.createGain()
 const gains={},last={}
 function filter(src,type,hz){
  const f=ctx.createBiquadFilter()
  f.type=type
  f.frequency.value=hz
  f.Q.value=type==='allpass'?Math.SQRT1_2:20*Math.log10(Math.SQRT1_2)
  src.connect(f)
  return f
 }
 function split(src,type,hz){return filter(filter(src,type,hz),type,hz)}
 const upper=split(input,'highpass',200)
 // Match the phase rotation of the upper split on the bass branch.
 const paths={
  low:filter(split(input,'lowpass',200),'allpass',2800),
  mid:split(upper,'lowpass',2800),
  high:split(upper,'highpass',2800)
 }
 for(const key of Object.keys(paths)){
  gains[key]=ctx.createGain()
  paths[key].connect(gains[key]).connect(output)
 }
 function update(d,immediate=false){
  for(const key of ['low','mid','high']){
   const db=d[key]
   if(!immediate&&last[key]===db)continue
   last[key]=db
   const target=db<=-24?0:10**(db/20)
   const param=gains[key].gain
   if(immediate){
    param.cancelScheduledValues(0)
    param.setValueAtTime(target,ctx.currentTime)
   }
   else{
    const now=ctx.currentTime
    if(param.cancelAndHoldAtTime)param.cancelAndHoldAtTime(now)
    else{const current=param.value;param.cancelScheduledValues(now);param.setValueAtTime(current,now)}
    param.linearRampToValueAtTime(target,now+.012)
   }
  }
 }
 update(deck,true)
 return {input,output,update}
}
// 9 o'clock is -8 dB. The last part of the cut range leads to full kill.
export function eqValue(v){
 const p=2*v-1
 if(Math.abs(p)<.01)return 0
 return p>=0?p*6:p>=-.75?p*12:-9+(p+.75)*60
}
export function eqFraction(db){
 return .5+.5*(db>=0?db/6:db>=-9?db/12:-.75+(db+9)/60)
}
