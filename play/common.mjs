export const $ = id => document.getElementById(id)
export const seconds = ms => (ms/1000).toFixed(2)+'초'
export function shuffle(values,random=Math.random) {
  for(let i=values.length-1;i>0;i--){
    const j=Math.floor(random()*(i+1))
    ;[values[i],values[j]]=[values[j],values[i]]
  }
  return values
}
export function seeded(text){
  let s=5381
  for(const c of text) s=Math.imul(33,s)^c.charCodeAt(0)
  return ()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296}
}
export function setup({id,levels,start,fields=[],mode=()=>'',better=(a,b)=>a.ms<b.ms||a.ms===b.ms&&a.errors<b.errors,format=r=>seconds(r.ms)}) {
  let cleanup, key, best, history, readable, active=false
  const day=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul'}).format(new Date())
  const level=$('level')
  levels.forEach((name,i)=>level.add(new Option(name,i)))
  for(const [label,min,max,value] of fields){
    const el=document.createElement('label'),input=document.createElement('input')
    el.textContent=label
    Object.assign(input,{type:'number',min,max,value,required:true})
    el.append(input)
    $('custom').append(el)
  }
  const custom=()=>+level.value===levels.length-1
  function refresh(){
    $('custom').hidden=!custom()
    $('daily').disabled=custom()
    if(custom()) $('daily').checked=false
    const kind=$('daily').checked?day():'practice'
    key=['grow.v7',id,mode(),level.value,kind,...(custom()?[...$('custom').querySelectorAll('input')].map(i=>i.value):[])].join(':')
    best=null; history=[];readable=true
    try{
      const data=JSON.parse(localStorage.getItem(key)||'{}')
      history=data.history||[]
      if(!Array.isArray(history)||data.best&&!Number.isFinite(data.best.ms)) throw Error()
      best=data.best
    }catch{readable=false}
    $('best').textContent=best?'개인 최고 · '+format(best):'첫 기록에 도전하세요!'
  }
  function screen(name){
    for(const s of ['setup','play','result']) $(s).hidden=name!==s
    $('reset').hidden=name==='setup'
    window.scrollTo(0,0)
  }
  function reset(){
    cleanup?.();active=false
    screen('setup');refresh()
  }
  function run(){
    cleanup?.()
    refresh()
    if(custom()&&![...$('custom').querySelectorAll('input')].every(i=>i.reportValidity())) return
    $('tools').replaceChildren();$('board').replaceChildren()
    $('feedback').textContent=''
    screen('play');active=true
    const random=$('daily').checked?seeded(key):Math.random
    const started=performance.now()
    const elapsed=()=>Math.floor(performance.now()-started)
    const tick=()=>{$('clock').textContent=seconds(elapsed())}
    tick()
    const timer=setInterval(tick,80)
    let dispose
    cleanup=()=>{clearInterval(timer);dispose?.()}
    function finish(reason,record,details){
      if(!active) return
      active=false;cleanup()
      const improved=!best||better(record,best)
      const message=improved?'개인 최고 기록!':'개인 최고 · '+format(best)
      $('reason').textContent=reason
      $('score').textContent=format(record)
      $('details').textContent=details
      try{
        if(!readable) throw Error()
        const entry={...record,date:new Date().toISOString()}
        localStorage.setItem(key,JSON.stringify({best:improved?entry:best,history:[entry,...history].slice(0,50)}))
        $('saved').textContent=message+' · 이 브라우저에 저장됨'
      }catch{$('saved').textContent='저장 공간을 확인하세요. 기록을 저장하지 못했습니다.'}
      screen('result')
    }
    dispose=start({difficulty:+level.value,values:[...$('custom').querySelectorAll('input')].map(i=>+i.value),random,elapsed,finish,stopClock:()=>clearInterval(timer)})
  }
  $('setup').addEventListener('change',refresh)
  $('reset').onclick=$('change').onclick=reset
  $('start').onclick=$('again').onclick=run
  reset()
}
