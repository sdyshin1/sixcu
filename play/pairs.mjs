import {shuffle} from './common.mjs'
export function memory(pairs,random=Math.random){
  const values=shuffle(Array.from({length:pairs*2},(_,i)=>i%pairs),random)
  const matched=new Set()
  let first=-1,locked=false,tries=0
  return {
    flip(i){
      if(locked||i===first||matched.has(i)||values[i]===undefined) return
      const face=values[i]
      if(first===-1){first=i;return {face,tries}}
      const old=first
      first=-1; tries++
      if(values[old]===face){matched.add(old);matched.add(i)}
      else locked=true
      return {face,old,tries,match:!locked,count:matched.size/2,done:matched.size===values.length}
    },
    unlock(){locked=false}
  }
}
