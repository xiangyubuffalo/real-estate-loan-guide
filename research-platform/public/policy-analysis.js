/* Deterministic, descriptive event analysis. No fitted causal effect, no invented observations. */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.PolicyAnalysis=factory()})(typeof globalThis!=='undefined'?globalThis:this,function(){
  const monthKey=s=>Number(s.slice(0,4))*12+Number(s.slice(5,7))-1;
  const keyLabel=k=>Math.floor(k/12)+'-'+String(k%12+1).padStart(2,'0');
  const num=x=>x==null||x===''?null:Number.isFinite(Number(x))?Number(x):null;
  const mean=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:null;
  function analyze(records,eventDate,windowMonths,frequency=1){
    const em=monthKey(eventDate);
    if(!Number.isFinite(em)||![3,6,12].includes(windowMonths)||![1,3].includes(frequency))throw Error('Invalid event/window/frequency');
    const event=frequency===3?Math.floor(em/3)*3+2:em,n=windowMonths/frequency;
    const values=new Map(records.filter(r=>num(r.value)!==null).map(r=>[monthKey(r.period),{...r,value:num(r.value)}]));
    const timeline=[];
    // Event month/quarter excluded completely: no pre/post attribution inside partial period.
    for(let k=-n;k<=n;k++){
      const m=event+k*frequency,r=values.get(m),base=values.get(m-12);
      timeline.push({relative:k,period:keyLabel(m),actual:r?.value??null,baseline:base?.value??null,source:r?.source??null,
      baselineSource:base?.source??null,delta:r&&base?r.value-base.value:null,group:k<0?'before':k>0?'after':'event'});
    }
    const a=timeline.filter(r=>r.group==='before'&&r.actual!==null),b=timeline.filter(r=>r.group==='after'&&r.actual!==null);
    const ap=a.filter(r=>r.baseline!==null),bp=b.filter(r=>r.baseline!==null);
    const before=mean(a.map(x=>x.actual)),after=mean(b.map(x=>x.actual));
    const preSeason=mean(ap.map(x=>x.delta)),postSeason=mean(bp.map(x=>x.delta));
    return {timeline,expected:n,beforeCount:a.length,afterCount:b.length,before,after,
      beforeMatched:ap.length,afterMatched:bp.length,postBaseline:mean(bp.map(x=>x.baseline)),postActualMatched:mean(bp.map(x=>x.actual)),
      difference:before===null||after===null?null:after-before,
      sameSeasonDifference:postSeason,
      seasonalShift:preSeason===null||postSeason===null?null:postSeason-preSeason,
      complete:a.length===n&&b.length===n,seasonalComplete:ap.length===n&&bp.length===n};
  }
  // Direct monthly reported data has priority; reconstruct only when cumulative reconciliation is possible.
  function householdMonth(records,base){
    const monthly=new Map(),ytd=new Map();
    records.forEach(r=>{if(r.code===base+'_month')monthly.set(monthKey(r.period),r);
                         if(r.code===base+'_ytd')ytd.set(monthKey(r.period),r)});
    const all=[...new Set([...monthly.keys(),...ytd.keys()])].sort((a,b)=>a-b),out=[];
    for(const k of all){
      if(monthly.has(k)){out.push({...monthly.get(k),basis:'官方当月'});continue}
      const cur=ytd.get(k);if(!cur)continue;
      const m=k%12;let prev=0,sources=[];
      if(m){
        // Find closest cumulative anchor; then add all intervening direct reported months.
        let anchor=k-1;while(anchor>=k-m&&!ytd.has(anchor))anchor--;
        if(anchor>=k-m){prev=Number(ytd.get(anchor).value);sources.push(ytd.get(anchor).source)}
        else anchor=k-m-1;
        let ok=true;for(let i=anchor+1;i<k;i++){if(!monthly.has(i)){ok=false;break}prev+=Number(monthly.get(i).value);sources.push(monthly.get(i).source)}
        if(!ok)continue;
      }
      out.push({...cur,value:Number(cur.value)-prev,basis:'累计与已披露月份差分',previous_sources:sources});
    }
    return out;
  }
  return {analyze,householdMonth,monthKey,keyLabel,num,mean};
});
