import {$,seconds,setup} from './common.mjs'
import {extend,hasPath,generate,rectangle,hasRectangle,total,removeTen} from './ten.mjs'
const mode=$('mode')
function explain(){
  $('guide').textContent=mode.value==='A'?'처음과 끝을 누르거나 직사각형으로 드래그하세요.':'상하좌우로 이어 누르거나 드래그한 뒤 선택 완료를 누르세요. 빈칸과 같은 타일을 다시 지나도 합은 늘지 않습니다.'
}
if(location.hash==='#B')mode.value='B'
mode.onchange=explain
explain()
setup({id:'apple',mode:()=>mode.value,
levels:['초급 · 5×5 · 60초','중급 · 8×8 · 90초','고급 · 10×10 · 120초','전문가 · 10×17 · 120초','자유 훈련'],
fields:[['가로 칸',2,10,5],['세로 칸',2,17,5],['제한 시간(초)',5,600,30]],
better:(a,b)=>a.score>b.score||a.score===b.score&&a.ms<b.ms,
format:r=>r.score+'점 · 마지막 득점 '+(r.score?seconds(r.ms):'없음'),
start({difficulty,values,elapsed,finish,random,stopClock}){
  stopClock()
  const [w,h,limit]=[[5,5,60],[8,8,90],[10,10,120],[10,17,120],values][difficulty]
  const cells=generate(w,h,random)
  const board=$('board')
  const pathMode=mode.value==='B'
  let score=0,last=0,ids=[],anchor=-1,gesture=null,ended=false
  board.style.setProperty('--n',w)
  board.style.maxWidth='min(600px, max('+w*27+'px, calc((100dvh - 260px) * '+w+' / '+h+')))'
  function end(reason){
    ended=true;gesture=null
    finish(reason,{score,ms:last},'MODE '+mode.value+' · 남은 타일 '+(cells.length-score)+'개 · 진행 '+seconds(Math.min(limit*1000,elapsed())))
  }
  function expired(){
    if(ended)return true
    const left=limit*1000-elapsed()
    if(left<=0){end('시간 종료');return true}
    $('clock').textContent=Math.ceil(left/1000)+'초'
    return false
  }
  function paint(note=''){
    $('target').textContent=mode.value+' · '+score+'점 · 남은 타일 '+(cells.length-score)+'개'
    $('feedback').textContent='선택 합계 '+total(cells,ids)+' / 10'+(note?' · '+note:'')
    const selected=new Set(ids)
    for(let i=0;i<cells.length;i++){
      const b=board.children[i]
      b.textContent=cells[i]||''
      b.className=(cells[i]?'':'blank ')+(selected.has(i)?'picked':'')
      b.setAttribute('aria-label',(i+1)+'번 '+(cells[i]||'빈칸'))
    }
    if(pathMode){
      board.querySelector('svg')?.remove()
      if(ids.length>1){
        const points=ids.map(i=>{
          const el=board.children[i]
          return (el.offsetLeft+el.offsetWidth/2)+','+(el.offsetTop+el.offsetHeight/2)
        })
        board.insertAdjacentHTML('beforeend','<svg aria-hidden="true" style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none"><polyline points="'+points.join(' ')+'" fill="none" stroke="#d445603f" stroke-width="8" stroke-linejoin="round"/></svg>')
      }
    }
    if(ids.length)board.children[ids.at(-1)].classList.add('tip')
  }
  function cancel(note=''){ids=[];anchor=-1;gesture=null;paint(note)}
  function submit(){
    if(expired())return
    const n=removeTen(cells,ids)
    if(!n){cancel('합이 10일 때만 제거됩니다');return}
    score+=n;last=elapsed()
    cancel('+'+n+'점')
    if(score===cells.length) end('모두 지웠어요!')
    else if(!(pathMode?hasPath:hasRectangle)(cells,w)) end('가능한 조합이 없습니다')
  }
  function step(i){
    if(extend(ids,i,w))paint()
    else paint('상하좌우로만 연결하세요')
  }
  function pick(i){
    if(pathMode)return step(i)
    if(anchor===-1){anchor=i;ids=[i];paint('끝점을 선택하세요')}
    else {ids=rectangle(w,anchor,i);submit()}
  }
  for(let i=0;i<cells.length;i++){
    const b=document.createElement('button')
    b.dataset.index=i
    b.onclick=e=>{if(e.detail===0&&!expired())pick(i)}
    board.append(b)
  }
  function tool(label,fn){
    const b=document.createElement('button')
    b.textContent=label;b.onclick=fn;$('tools').append(b)
  }
  if(pathMode){
    tool('한 칸 뒤로',()=>{ids.pop();paint()})
    tool('선택 완료',submit)
  }
  tool('선택 취소',()=>cancel())
  // 포인터가 타일 사이의 틈을 지나도 마지막 유효 선택을 유지한다.
  function hit(e){
    const el=document.elementFromPoint(e.clientX,e.clientY)
    return el?.parentElement===board?Number(el.dataset.index):-1
  }
  board.onpointerdown=e=>{
    const i=hit(e)
    if(gesture||i<0||e.button!==0||expired())return
    board.setPointerCapture(e.pointerId)
    gesture={pointer:e.pointerId,origin:i,prev:i,moved:false,first:anchor===-1}
    if(pathMode)return step(i)
    if(anchor===-1)anchor=i
    ids=rectangle(w,anchor,i);paint()
  }
  board.onpointermove=e=>{
    if(!gesture||gesture.pointer!==e.pointerId||expired())return
    const i=hit(e)
    if(i<0||i===gesture.prev)return
    if(pathMode){
      const prev=ids.at(-1)
      if(i===prev)return
      if(i%w!==prev%w&&Math.floor(i/w)!==Math.floor(prev/w)){
        paint('대각선은 연결할 수 없습니다');return
      }
      const delta=Math.sign(i-prev)*(i%w===prev%w?w:1)
      for(let k=prev+delta;k!==i+delta;k+=delta)extend(ids,k,w)
      gesture.prev=i;paint();return
    }
    gesture.moved=true
    ids=rectangle(w,anchor,i)
    gesture.prev=i;paint()
  }
  board.onpointerup=e=>{
    if(!gesture||gesture.pointer!==e.pointerId||expired())return
    board.onpointermove(e)
    if(!gesture)return
    const g=gesture;gesture=null
    if(pathMode){paint('선택 완료로 확정하세요');return}
    if(g.moved||!g.first)submit()
    else paint('끝점을 선택하세요')
  }
  board.onpointercancel=e=>{if(gesture?.pointer===e.pointerId)cancel()}
  const resize=()=>{if(pathMode&&!ended)paint()}
  window.addEventListener('resize',resize)
  paint();expired()
  const timer=setInterval(expired,80)
  return ()=>{window.removeEventListener('resize',resize);clearInterval(timer);gesture=null;ended=true}
}})
