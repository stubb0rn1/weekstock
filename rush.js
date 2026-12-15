'use strict';
// Each independent cycle has one decision today and a possible order tomorrow.
function generate(seed=42) {
  function random() {
    seed=(Math.imul(1664525,seed)+1013904223)>>>0;
    return seed/4294967296;
  }
  return Array.from({length:1200},(_,i)=>{
    const inquiry=Number(random()<.3), peak=Number(random()<.35);
    const y=Number(random()<sigmoid(-3+1.9*inquiry+1.1*peak));
    const r=random(), capacity=r<.2?0:r<.5?100:200;
    return {id:i+1,inquiry,peak,y,capacity,late:Number(random()<.15)};
  });
}
const sigmoid=z=>1/(1+Math.exp(-z));
const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
const loss=(p,y)=>-Math.log(Math.max(1e-15,y?p:1-p));
function fit(rows) {
  const weights=[0,0,0], history=[];
  const predict=r=>sigmoid(weights[0]+weights[1]*r.inquiry+weights[2]*r.peak);
  for(let step=0;step<=500;step++){
    const gradient=[0,0,0];
    let sum=0;
    for(const r of rows){
      const p=predict(r), error=p-r.y;
      sum+=loss(p,r.y);
      gradient[0]+=error;
      gradient[1]+=error*r.inquiry;
      gradient[2]+=error*r.peak;
    }
    history.push(sum/rows.length);
    if(step<500) gradient.forEach((g,j)=>weights[j]-=.5*g/rows.length);
  }
  return {weights,history,predict};
}
function cost(row,pre) {
  const ready=pre?100:0;
  if(!row.y) return {cost:ready*(10-9),onTime:0};
  const express=Math.min(200-ready,row.capacity);
  const onTime=ready+express*(1-row.late);
  return {cost:200*10+express*3+(200-onTime)*6,onTime};
}
function expected(p,pre){
  let total=(1-p)*cost({y:0},pre).cost;
  for(const [capacity,q] of [[0,.2],[100,.3],[200,.5]]){
    for(const late of [0,1]){
      total+=p*q*(late?.15:.85)*cost({y:1,capacity,late},pre).cost;
    }
  }
  return total;
}
const saving=expected(1,false)-expected(1,true);
const risk=expected(0,true)-expected(0,false);
const threshold=risk/(risk+saving);
const choose=p=>p>=threshold;
function experiment(seed=42){
  const rows=generate(seed),train=rows.slice(0,900),test=rows.slice(900);
  const model=fit(train),base=mean(train.map(r=>r.y));
  function evaluate(fn){
    const predictions=test.map(fn);
    const outcomes=test.map((r,i)=>cost(r,choose(predictions[i])));
    const orders=test.filter(r=>r.y).length;
    return {orders,pre:predictions.filter(choose).length,
      brier:mean(test.map((r,i)=>(r.y-predictions[i])**2)),
      logLoss:mean(test.map((r,i)=>loss(predictions[i],r.y))),
      avgCost:mean(outcomes.map(o=>o.cost)),
      complete:orders?outcomes.filter(o=>o.onTime===200).length/orders:null,
      units:orders?outcomes.reduce((s,o)=>s+o.onTime,0)/(orders*200):null};
  }
  return {rows,model,base,fixed:evaluate(()=>base),learned:evaluate(model.predict)};
}
if(typeof module!=='undefined'){
  module.exports={generate,fit,cost,expected,choose,threshold,experiment};
  if(require.main===module){
    const {base,model,fixed,learned}=experiment();
    console.log({base,threshold,weights:model.weights,loss:[0,1,10,100,500].map(i=>model.history[i]),fixed,learned});
  }
}
