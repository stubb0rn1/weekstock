'use strict';
const Supply=(()=>{
 const mean=a=>a.reduce((s,v)=>s+v,0)/a.length;
 const days=(a,b)=>Math.round((Date.parse(a)-Date.parse(b))/86400000);
 const dot=(w,x)=>w.reduce((s,v,i)=>s+v*x[i],0);
 const sigmoid=z=>1/(1+Math.exp(-z));
 function fit(rows,kind){
   const logistic=kind==='risk';
   const cols=rows[0].x.map((_,j)=>rows.map(r=>r.x[j]));
   const mu=cols.map(mean),sd=cols.map((a,j)=>Math.sqrt(mean(a.map(v=>(v-mu[j])**2)))||1);
   const transform=x=>[1,...x.map((v,j)=>(v-mu[j])/sd[j])];
   const w=Array(mu.length+1).fill(0),history=[];
   const data=rows.map(r=>[transform(r.x),r.y]);
   for(let step=0;step<=400;step++){
     let loss=0;
     const grad=w.map(()=>0);
     for(const [x,y] of data){
       const z=dot(w,x),err=(logistic?sigmoid(z):z)-y;
       loss+=logistic?Math.max(0,z)-z*y+Math.log1p(Math.exp(-Math.abs(z))):err*err/2;
       for(let j=0;j<w.length;j++) grad[j]+=err*x[j];
     }
     history.push(loss/data.length);
     if(step<400) grad.forEach((g,j)=>w[j]-=.15*g/data.length);
   }
   return {w,mu,sd,history,predict:x=>logistic?sigmoid(dot(w,transform(x))):Math.max(0,dot(w,transform(x)))};
 }
 function samples(rows){
   const result=[],hist=new Map();
   for(let i=0;i<rows.length;){
     let end=i+1;
     while(end<rows.length&&rows[end][0]===rows[i][0])end++;
     for(let j=i;j<end;j++){
       const [po,due,actual,qty,mode,item,logged,order]=rows[j];
       const past=(hist.get(item)||[]).filter(r=>r.order!==order&&r.logged&&r.logged<po&&r.actual<po);
       const late=Math.max(0,days(actual,due));
       const month=2*Math.PI*(Number(po.slice(5,7))-1)/12;
       const size=past.length>=5?[mean(past.slice(-5).map(r=>r.qty)),mean(past.map(r=>r.qty))]:null;
       result.push({po,due,actual,qty,mode,item,logged,order,late,size,
         x:[Math.log1p(qty),Math.sin(month),Math.cos(month)]});
     }
     for(let j=i;j<end;j++){
       const r=result[j];
       if(!hist.has(r.item))hist.set(r.item,[]);
       hist.get(r.item).push(r);
     }
     i=end;
   }
   return result;
 }

 function run(rows){
   const all=samples(rows);
   const train=all.filter(r=>r.po<'2012-07-01'&&r.logged&&r.actual<'2013-01-01'&&r.logged<'2013-01-01');
   const test=all.filter(r=>r.po>='2013-01-01'&&r.po<'2015-01-01');
   function task(kind){
     const logistic=kind==='risk';
     const select=a=>a.filter(r=>kind==='size'?r.size:logistic||r.late>0).map(r=>({
       x:kind==='size'?r.size:r.x,y:kind==='size'?r.qty:logistic?+(r.late>0):r.late,date:r.po}));
     const tr=select(train),te=select(test),model=fit(tr,kind);
     const sorted=tr.map(r=>r.y).sort((a,b)=>a-b);
     const median=(sorted[Math.floor((tr.length-1)/2)]+sorted[Math.floor(tr.length/2)])/2;
     const base=mean(sorted);
     const score=(a,fn)=>mean(a.map(r=>Math.abs(fn(r)-r.y)**(logistic?2:1)));
     const summarize=a=>a.length>=2?{n:a.length,base:score(a,()=>base),medianError:score(a,()=>median),ml:score(a,r=>model.predict(r.x)),actual:mean(a.map(r=>r.y)),pred:mean(a.map(r=>model.predict(r.x)))}:{n:a.length,base:null,medianError:null,ml:null,actual:null,pred:null};
     return {...model,avg:base,median,n:tr.length,test:summarize(te),
       periods:Array.from({length:8},(_,k)=>summarize(te.filter(r=>r.date.startsWith(String(2013+Math.floor(k/4)))&&Math.floor((+r.date.slice(5,7)-1)/3)===k%4)))};
   }
   return {count:rows.length,orders:new Set(all.map(r=>r.order)).size,late:all.filter(r=>r.late).length,
    lateOrders:new Set(test.filter(r=>r.late).map(r=>r.order)).size,
    train:train.length,test:test.length,risk:task('risk'),days:task('days'),size:task('size')};
 }
 return {samples,run,fit};
})();
module.exports=Supply;
if(require.main===module){
 const data=require('./supply-data');
 const report=Supply.run(data.rows);
 for(const key of ['risk','days','size']){
   const m=report[key];
   console.log(key,m.n,m.avg,m.test,m.w);
   m.history=m.history.filter((_,i)=>i%5===0);
 }
 require('node:fs').writeFileSync(__dirname+'/report.js','const report = '+JSON.stringify(report,(_,v)=>typeof v==='number'?+v.toFixed(9):v)+';\n');
}
