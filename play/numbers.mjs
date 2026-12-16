import {shuffle} from './common.mjs'
export function rush(size,random=Math.random){
  const board=shuffle(Array.from({length:size*size},(_,i)=>i+1),random)
  let next=1,errors=0
  return {board,select(i){
    if(next>board.length)return null
    const correct=board[i]===next
    if(correct)next++
    else errors++
    return {correct,next,errors,done:next>board.length,accuracy:100*(next-1)/(next-1+errors)}
  }}
}
