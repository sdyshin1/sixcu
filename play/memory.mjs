import {$,seconds,setup} from './common.mjs'
import {memory} from './pairs.mjs'
const drawings=[
'M30 53C-15 21 16 0 30 20C44 0 75 21 30 53',
'M30 3 38 21 58 22 43 36 48 56 30 44 12 56 17 36 2 22 22 21Z',
'M4 36Q8 14 30 14T56 36H34V51H26V36Z',
'M43 5Q12 28 54 43Q40 62 18 50T10 15Q22 2 43 5',
'M5 15H55L30 56Z M5 15 17 4H43L55 15Z',
'M9 54V24L30 5 51 24V54H36V34H24V54Z',
'M4 30 25 17V8Q61 27 25 52V43Z',
'M8 18 20 24 30 6 40 24 52 18 47 47H13Z',
'M25 6H35V25H54V35H35V54H25V35H6V25H25Z',
'M24 10 52 5V42A9 9 0 1 1 45 33V16L30 19V48A9 9 0 1 1 24 39Z',
'M22 6H38L55 22V38L38 55H22L5 38V22Z',
'M28 4H48L34 24H51L13 57 24 34H8Z']
const colors=['#e23d69','#ed9416','#b348d7','#6366dd','#0a9daa','#e36545']
setup({id:'memory',levels:['초급 · 6쌍','중급 · 8쌍','고급 · 12쌍','자유 훈련'],fields:[['카드 쌍 수',2,12,4]],
format:r=>seconds(r.ms)+' · '+r.errors+'회 시도',
start({difficulty,values,random,elapsed,finish}){
  const pairs=[6,8,12,values[0]][difficulty]
  const game=memory(pairs,random)
  const board=$('board')
  board.style.setProperty('--n',pairs<=3?2:pairs<=8?4:Math.ceil(Math.sqrt(2*pairs)))
  let timer
  $('target').textContent='0 / '+pairs+'쌍'
  $('feedback').textContent='카드 두 장을 선택하세요.'
  for(let i=0;i<pairs*2;i++){
    const b=document.createElement('button')
    const close=el=>{el.className='';el.textContent='?';el.setAttribute('aria-label',(Number(el.dataset.i)+1)+'번 카드')}
    b.dataset.i=i;close(b)
    b.onclick=()=>{
      const r=game.flip(i)
      if(!r)return
      b.className='open'
      b.setAttribute('aria-label',(i+1)+'번 그림 '+(r.face+1))
      b.innerHTML='<svg viewBox="0 0 60 60"><path fill="'+colors[r.face%6]+'" d="'+drawings[r.face]+'"/></svg>'
      if(r.old===undefined)return
      $('target').textContent=r.count+' / '+pairs+'쌍'
      const other=board.children[r.old]
      $('feedback').textContent=r.tries+'회 시도 · '+(r.match?'짝을 찾았어요!':'다시 기억해 보세요.')
      if(r.match){
        for(const el of [b,other]){el.classList.add('paired');el.disabled=true}
        if(r.done)finish('모든 짝을 찾았어요!',{ms:elapsed(),errors:r.tries},pairs+'쌍 완성')
      }else timer=setTimeout(()=>{close(b);close(other);game.unlock()},650)
    }
    board.append(b)
  }
  return ()=>clearTimeout(timer)
}})
