'use strict';
const $=id=>document.getElementById(id);
const fmt=(x,d=2)=>x.toLocaleString('ja-JP',{minimumFractionDigits:d,maximumFractionDigits:d});
const tasks={
 risk:['遅延の有無','Brier スコア','ロジスティック回帰','予定日を過ぎた明細を1、それ以外を0とします。対数損失が小さくなるように係数を調整します。'],
 days:['遅れた場合の日数','遅延日数 MAE（日）','線形回帰','遅れた明細に限定し、実際に何日遅れたかを学習します。損失は平均二乗誤差の半分です。'],
 size:['同じ品目の数量','数量 MAE（明細単位）','線形回帰','同じ品目の過去5行の平均数量と過去全体の平均数量から、次の明細の数量を予測します。損失は平均二乗誤差の半分です。']
};
function row(id,items){
 const tr=$(id).insertRow();for(const item of items)tr.insertCell().textContent=item;
}
function trial(){
 const qty=+$('vol').value,m=+$('mo').value,a=2*Math.PI*(m-1)/12;
 const score=model=>[Math.log1p(qty),Math.sin(a),Math.cos(a)].reduce((s,x,j)=>s+(x-model.mu[j])/model.sd[j]*model.w[j+1],model.w[0]);
 const p=1/(1+Math.exp(-score(report.risk))),d=Math.max(0,score(report.days));
 $('qty').textContent=fmt(qty,0);$('month').textContent=m+'月';
 $('risk').textContent=fmt(100*p)+'%';$('duration').textContent=fmt(d)+'日';$('exposure').textContent=fmt(p*d)+'日';
 const i=+$('inv').value,g=+$('guar').value;
 $('invO').textContent=i+'個';$('guarO').textContent=g+'個';
 $('limit').textContent=i+g<100?'確保が必要':Math.min(200,i,i+g-100)+'個';
 $('reason').textContent=i+g<100?'Aの確保分があと'+(100-i-g)+'個不足しています。':'在庫 '+i+' ＋ 確定入荷 '+g+' − A向け 100 ＝ '+(i+g-100)+'個。手元の在庫とBの注文量が上限です。';
}
function plot(id,series,labels,percent){
 const wide=percent?810:500,h=percent?260:240,l=percent?60:92,top=23,bottom=h-38;
 const values=series.flat(),min=percent?0:Math.min(...values),max=Math.max(...values);
 const X=j=>l+(wide-l-32)*j/(series[0].length-1),Y=v=>bottom-(bottom-top)*(v-min)/(max-min||1);
 let html='<g font-size="'+(percent?18:14)+'" fill="#435d61">';
 for(let n=0;n<=4;n++){
  const v=min+(max-min)*n/4, y=Y(v),label=percent?fmt(v*100,1)+'%':max>1000000?fmt(v/1e6,2)+'M':fmt(v,max<1?3:1);
  html+='<path stroke="#d7e4df" d="M'+l+' '+y+'H'+(wide-32)+'"/><text x="'+(l-8)+'" y="'+(y+5)+'" text-anchor="end">'+label+'</text>';
 }
 labels.forEach((label,i)=>html+='<text text-anchor="middle" x="'+X(i*(series[0].length-1)/(labels.length-1))+'" y="'+(h-10)+'">'+label+'</text>');
 series.forEach((a,k)=>{
  const color=k?'#b65b13':'#087e6d';
  html+='<polyline fill="none" stroke="'+color+'" stroke-width="3" points="'+a.map((v,j)=>X(j)+','+Y(v)).join(' ')+'"/>';
  if(percent)a.forEach((v,j)=>html+='<g transform="translate('+X(j)+' '+Y(v)+')" fill="'+color+'"><title>'+labels[j]+' '+fmt(v*100)+'%</title>'+(k?'<path d="M0-7L7 0 0 7 -7 0Z"/>':'<circle r="5"/>')+'</g>');
 });
 $(id).innerHTML=html+'</g>';
}
function fitting(){
 const key=$('task').value,m=report[key];
 $('method').textContent=tasks[key][2];$('desc').textContent=tasks[key][3];
 $('fitInfo').textContent='学習率 0.15　横軸：更新回数　縦軸：損失'+(key==='size'?'（M＝100万）':'');
 $('weights').textContent='';
 const labels=key==='size'?['直近5行','過去全体']:['ln(数量 + 1)','発注月 sin','発注月 cos'];
 row('weights',['切片','—','—',fmt(m.w[0],4)]);
 labels.forEach((v,j)=>row('weights',[v,fmt(m.mu[j],4),fmt(m.sd[j],4),fmt(m.w[j+1],4)]));
 plot('loss',[m.history],[0,100,200,300,400],false);
}
const csv=['task,quarter,n,actual_mean,predicted_mean,mean_baseline_error,median_baseline_mae,model_error'];
for(const [k,t] of Object.entries(tasks)){
 const m=report[k],d=k==='risk'?5:2;
 row('counts',[t[0],t[2],fmt(m.n,0),fmt(m.test.n,0)]);
 row('results',[t[1],fmt(m.test.base,d),k==='risk'?'—':fmt(m.test.medianError,d),fmt(m.test.ml,d)]);
 m.periods.forEach((r,i)=>csv.push([k,(2013+Math.floor(i/4))+'Q'+(i%4+1),r.n,r.actual,r.pred,r.base,k==='risk'?null:r.medianError,r.ml].join(',')));
}
$('save').onclick=()=>{
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv.join('\r\n')],{type:'text/csv'}));
 a.download='weekstock-quarterly.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
};
plot('quarter',['actual','pred'].map(key=>report.risk.periods.map(r=>r[key])),['13 Q1','Q2','Q3','Q4','14 Q1','Q2','Q3','Q4'],true);
$('task').onchange=fitting;fitting();
document.querySelectorAll('input').forEach(x=>x.oninput=trial);trial();
