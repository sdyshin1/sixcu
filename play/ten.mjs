export function rectangle(w,a,b){
  const ids=[]
  for(let y=Math.floor(Math.min(a,b)/w);y<=Math.floor(Math.max(a,b)/w);y++)
    for(let x=Math.min(a%w,b%w);x<=Math.max(a%w,b%w);x++)ids.push(y*w+x)
  return ids
}
export function total(cells,ids){
  return [...new Set(ids)].reduce((s,i)=>s+cells[i],0)
}
export function removeTen(cells,ids){
  if(total(cells,ids)!==10)return 0
  let points=0
  for(const i of new Set(ids))if(cells[i]){points++;cells[i]=0}
  return points
}
export function hasRectangle(cells,w){
  const h=cells.length/w
  for(let top=0;top<h;top++){
    const sums=Array(w).fill(0)
    for(let bottom=top;bottom<h;bottom++){
      let sum=0,left=0
      for(let x=0;x<w;x++){
        sums[x]+=cells[bottom*w+x]
        sum+=sums[x]
        while(sum>10)sum-=sums[left++]
        if(sum===10)return true
      }
    }
  }
  return false
}
export function generate(w,h,random){
  const cells=Array.from({length:w*h},()=>1+Math.floor(random()*9))
  const k=Math.floor(random()*h)*w+Math.floor(random()*(w-1))
  cells[k+1]=10-cells[k]
  return cells
}

// 빈칸과 이미 고른 칸은 지나갈 수 있으나 같은 숫자는 한 번만 더한다.
export function extend(ids,i,w){
  if(!ids.length){ids.push(i);return true}
  const prev=ids.at(-1)
  const d=Math.abs(prev%w-i%w)+Math.abs(Math.floor(prev/w)-Math.floor(i/w))
  if(d!==1)return false
  ids.push(i)
  return true
}
export function hasPath(cells,w){
  const tried=new Set()
  const chosen=new Set()
  function search(sum){
    if(sum===10)return true
    const key=[...chosen].sort((a,b)=>a-b).join(',')
    if(tried.has(key))return false
    tried.add(key)
    // 연결된 빈칸을 먼저 탐색한 뒤 경계 숫자만 후보로 분기한다.
    const visited=new Set(chosen)
    for(const i of visited){
      for(const j of [i-w,i+w,i%w?i-1:-1,i%w===w-1?-1:i+1]){
        if(j<0||j>=cells.length||visited.has(j))continue
        if(!cells[j])visited.add(j)
        else if(!chosen.has(j)&&sum+cells[j]<=10){
          chosen.add(j)
          if(search(sum+cells[j]))return true
          chosen.delete(j)
        }
      }
    }
    return false
  }
  return cells.some((value,i)=>{
    if(!value)return false
    chosen.clear();chosen.add(i)
    return search(value)
  })
}
