(function(root){
'use strict';
const n=v=>v===null||v===undefined||v===''?null:Number.isFinite(Number(v))?Number(v):null;
const key=p=>String(p).slice(0,7);
const mm=p=>Number(key(p).slice(5,7)), yr=p=>Number(key(p).slice(0,4));
function shift(p,count){const d=new Date(Date.UTC(yr(p),mm(p)-1+count,1));return d.toISOString().slice(0,7)}
const ratio=(a,b,scale=1)=>n(a)===null||n(b)===null||n(b)<=0?null:n(a)/n(b)*scale;
const growth=(a,b)=>ratio(a,b)===null?null:(ratio(a,b)-1)*100;
function index(rows){return new Map(rows.map(r=>[key(r.period),r]))}
function amount(row,additive){if(!row||!additive)return null;return mm(row.period)===2?n(row.value):mm(row.period)>2?n(row.monthly):null}
function marketPoint(map,p,additive){
 const row=map.get(key(p)),v=amount(row,additive),last=map.get(shift(p,-12));
 return {row,amount:v,monthlyYoy:growth(v,amount(last,additive)),basis:mm(p)===2?'1—2月合计':'单月差分',prior:last};
}
function windowTotal(map,p,k){
 // January is intentionally not a released period. Paired Jan-Feb is valid only if both months are in window.
 const slots=Array.from({length:k},(_,i)=>shift(p,-i));let sum=0;
 for(const x of slots){if(mm(x)===1){if(!slots.includes(shift(x,1)))return null;continue}
 if(mm(x)===2&&!slots.includes(shift(x,-1)))return null;
 const v=amount(map.get(x),true);if(v===null)return null;sum+=v;}
 return sum;
}
function quarterlyNet(map,p){if(![3,6,9,12].includes(mm(p)))return null;const a=n(map.get(key(p))?.value),b=n(map.get(shift(p,-3))?.value);return a===null||b===null?null:a-b}
function priceBreadth(rows,j){const vals=rows.map(x=>n(x[j])).filter(x=>x!==null);return {up:vals.filter(x=>x>100).length,flat:vals.filter(x=>x===100).length,down:vals.filter(x=>x<100).length,total:vals.length}}
function latestAt(rows,p){return [...rows].filter(r=>key(r.period)<=key(p)).sort((a,b)=>key(b.period).localeCompare(key(a.period)))[0]}
const api={n,key,mm,yr,shift,ratio,growth,index,amount,marketPoint,windowTotal,quarterlyNet,priceBreadth,latestAt};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ResearchMath=api;
})(typeof window!=='undefined'?window:globalThis);
