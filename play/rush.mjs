import {$,setup,seconds} from './common.mjs'
import {rush} from './numbers.mjs'
setup({id:'rush',levels:['초급 · 3×3','중급 · 5×5','고급 · 7×7','전문가 · 10×10','자유 훈련'],fields:[['한 변의 칸 수',2,10,4]],
format:r=>seconds(r.ms)+' · 오답 '+r.errors+'회',
start({difficulty,values,random,elapsed,finish}){
  const n=[3,5,7,10,values[0]][difficulty]
  const game=rush(n,random)
  $('board').style.setProperty('--n',n)
  $('target').textContent='다음 숫자 1'
  $('feedback').textContent='오답 0회'
  game.board.forEach((v,i)=>{
    const b=document.createElement('button')
    b.textContent=v
    b.onclick=()=>{
      const r=game.select(i)
      if(!r)return
      if(r.correct){
        b.className='found'
        b.setAttribute('aria-label',v+' 완료')
      }
      $('feedback').textContent=(r.correct?'좋아요!':'다음 숫자를 확인하세요.')+' · 오답 '+r.errors+'회'
      $('target').textContent='다음 숫자 '+r.next
      if(r.done)finish('모든 숫자를 찾았어요!',{ms:elapsed(),errors:r.errors},n+'×'+n+' · 정확도 '+r.accuracy.toFixed(1)+'%')
    }
    $('board').append(b)
  })
}})
