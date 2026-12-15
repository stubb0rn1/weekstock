'use strict';
const mean = a => a.reduce((x,y)=>x+y,0)/a.length;
const names = ['前週と同じ','直近4週平均','リッジ回帰'];

function demo(seed=7) {
  function random() {
    seed = (1664525*seed+1013904223) >>> 0;
    return seed/4294967296;
  }
  return Array.from({length:156},(_,i)=>Math.round(
    90 + i*.25 + 23*Math.sin(2*Math.PI*i/52) +
    (random()-.5)*40 + (random()<.1 ? 55:0)));
}

function parseCSV(s) {
  const lines=s.trim().split(/\r?\n/);
  if(lines.shift().trim()!=='week,demand' || lines.length<104 || lines.length>520)
    throw Error('week,demand の順で104〜520週分を用意してください。');
  return lines.map((line,i)=>{
    const [week,demand,...extra]=line.split(',');
    if(+week!==i+1 || extra.length || !/^\d{1,7}$/.test(demand??''))
      throw Error((i+2)+'行目を確認してください。週番号は1から連番、需要は0〜9999999の整数です。');
    return Number(demand);
  });
}

// All features refer to completed weeks or the known calendar.
function features(y,t) {
  const angle=2*Math.PI*t/52;
  return [t,y[t-1],mean(y.slice(t-4,t)),Math.sin(angle),Math.cos(angle)];
}

function ridge(y) {
  const rows=y.slice(4).map((_,i)=>features(y,i+4));
  const target=y.slice(4), base=mean(target);
  const cols=rows[0].map((_,j)=>rows.map(row=>row[j]));
  const mu=cols.map(mean);
  const sd=cols.map((c,j)=>Math.sqrt(mean(c.map(x=>(x-mu[j])**2)))||1);
  const z=cols.map((c,j)=>c.map(x=>(x-mu[j])/sd[j]));
  const w=cols.map(()=>0), residual=target.map(x=>x-base);
  // Coordinate descent, squared error + 10 * sum(w^2), intercept unpenalized.
  for(let iter=0;iter<60;iter++) {
    z.forEach((c,j)=>{
      let numerator=0, denominator=10;
      for(let i=0;i<c.length;i++){
        numerator+=c[i]*(residual[i]+w[j]*c[i]);
        denominator+=c[i]*c[i];
      }
      const next=numerator/denominator;
      for(let i=0;i<c.length;i++) residual[i]-=(next-w[j])*c[i];
      w[j]=next;
    });
  }
  return features(y,y.length).reduce((p,x,j)=>p+w[j]*(x-mu[j])/sd[j],base);
}

function forecast(y) {
  return [y.at(-1),mean(y.slice(-4)),ridge(y)].map(v=>Math.max(0,Math.round(v)));
}

function backtest(y) {
  // 26 weeks for initial calibration, then 26 out-of-sample decisions.
  return Array.from({length:53},(_,i)=>{
    const t=y.length-52+i;
    return {week:t+1,actual:y[t],pred:forecast(y.slice(0,t))};
  });
}

function plan(rows,j,short,over) {
  const q=short/(short+over);
  const path=rows.slice(26).map((row,i)=>{
    const errors=rows.slice(i,i+26).map(r=>r.actual-r.pred[j]).sort((a,b)=>a-b);
    const point=row.pred[j], stock=Math.max(0,point+errors[Math.ceil(26*q)-1]);
    const gap=row.actual===undefined?null:row.actual-stock;
    return {week:row.week,actual:row.actual,point,stock,gap};
  });
  const test=path.slice(0,-1);
  return {path, next:path.at(-1), mae:mean(test.map(r=>Math.abs(r.actual-r.point))),
    cost:test.reduce((s,r)=>s+Math.max(r.gap*short,-r.gap*over),0),
    missing:test.filter(r=>r.gap>0).length};
}
if(typeof module!=='undefined')module.exports={demo,parseCSV,forecast,backtest,plan,names};
