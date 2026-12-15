'use strict';
const $=id=>document.getElementById(id);
const fmt=(x,d=2)=>x.toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
let zh=false;
const t=(ja,cn)=>zh?cn:ja;
const keys=['risk','days','size'];
const copy=[...document.querySelectorAll('[data-zh]')].map(el=>[el,el.innerHTML,el.dataset.zh.replace('|','<br>')]);
const descriptions={
 risk:['予定日を過ぎた明細を1、それ以外を0として、発注月と数量から遅延確率を求めます。学習には対数損失を使います。','迟交记为 1，按时或提前交付记为 0。模型用发单月份和数量估算迟交概率，拟合时使用对数损失。'],
 days:['遅れた明細だけを使い、発注月と数量から平均で何日遅れるかを推定します。','只用迟交的明细，根据发单月份和数量估计一旦迟交，平均会晚多少天。'],
 size:['同じ品目の直近5行と過去全体の平均数量から、次の発注明細の数量を推定します。','用同一商品最近 5 条明细的均值和全部历史均值，估计下一条采购明细的数量。']
};
function row(id,items){
 const tr=$(id).insertRow();for(const item of items)tr.insertCell().textContent=item;
 return tr;
}
function trial(){
 const qty=+$('vol').value,m=+$('mo').value,a=2*Math.PI*(m-1)/12;
 const score=model=>[Math.log1p(qty),Math.sin(a),Math.cos(a)].reduce((s,x,j)=>s+(x-model.mu[j])/model.sd[j]*model.w[j+1],model.w[0]);
 const p=1/(1+Math.exp(-score(report.risk))),d=Math.max(0,score(report.days));
 const day=t('日',' 天'),unit=t('個',' 件');
 $('qty').textContent=fmt(qty,0);$('month').textContent=m+'月';
 $('risk').textContent=fmt(100*p)+'%';$('chance').style.width=100*p+'%';
 $('duration').textContent=fmt(d)+day;$('exposure').textContent=fmt(p*d)+day;
 $('math').textContent=t('予定日までに届く場合は0日。全体の平均は ','按时交付记为 0 天。计入所有情况后，平均延迟为 ')+fmt(100*p)+'% × '+fmt(d)+day+' ≈ '+fmt(p*d)+day+'。';
 for(const b of presets)b.setAttribute('aria-pressed',b.dataset.pair===qty+','+m);
 const i=+$('inv').value,g=+$('guar').value,reserve=Math.max(0,100-g);
 $('invO').textContent=i+unit;$('guarO').textContent=g+unit;
 $('limit').textContent=i<reserve?t('Aの分が不足','A 的货不足'):Math.min(200,i-reserve)+unit;
 $('reason').textContent=i<reserve?t('Aの納期までに、あと'+(reserve-i)+'個の確保が必要です。','还需在 A 的交期内落实 '+(reserve-i)+' 件供货。'):
 t('在庫'+i+'個のうち、A向けに'+reserve+'個を残せば足ります。Bの注文は200個です。','库存 '+i+' 件，给 A 留出 '+reserve+' 件即可。B 的订单上限为 200 件。');
}
function plot(id,series,labels,percent){
 const compact=matchMedia('(max-width:760px)').matches;
 const wide=compact?400:percent?810:500,h=compact?220:percent?260:240,l=percent?58:85,top=23,bottom=h-38;
 const values=series.flat(),min=percent?0:Math.min(...values),max=Math.max(...values);
 const X=j=>l+(wide-l-32)*j/(series[0].length-1),Y=v=>bottom-(bottom-top)*(v-min)/(max-min||1);
 let html='<g font-size="'+(compact?14:percent?18:14)+'" fill="#435d61">';
 for(let n=0;n<=4;n++){
  const v=min+(max-min)*n/4, y=Y(v),label=percent?fmt(v*100,1)+'%':max>1000000?fmt(v/1e6,2)+'M':fmt(v,max<1?3:1);
  html+='<path stroke="#d7e4df" d="M'+l+' '+y+'H'+(wide-32)+'"/><text x="'+(l-8)+'" y="'+(y+5)+'" text-anchor="end">'+label+'</text>';
 }
 labels.forEach((label,i)=>{if(compact&&percent&&i%2)return;html+='<text text-anchor="middle" x="'+X(i*(series[0].length-1)/(labels.length-1))+'" y="'+(h-10)+'">'+label+'</text>'});
 series.forEach((a,k)=>{
  const color=k?'#b65b13':'#087e6d';
  html+='<polyline fill="none" stroke="'+color+'" stroke-width="3" points="'+a.map((v,j)=>X(j)+','+Y(v)).join(' ')+'"/>';
  if(percent)a.forEach((v,j)=>html+='<g transform="translate('+X(j)+' '+Y(v)+')" fill="'+color+'"><title>'+(k?t('予測','预测'):t('実績','实际'))+' '+labels[j]+' '+fmt(v*100)+'%</title>'+(k?'<path d="M0-7L7 0 0 7 -7 0Z"/>':'<circle r="5"/>')+'</g>');
 });
 $(id).innerHTML=html+'</g>';
}

function fitting(){
 const key=$('task').value,m=report[key];
 $('method').textContent=key==='risk'?t('ロジスティック回帰','逻辑回归'):t('線形回帰','线性回归');
 $('desc').textContent=t(...descriptions[key])+(key==='risk'?'':t('学習時の損失は平均二乗誤差の半分です。','训练损失取均方误差的一半。'));
 $('fitInfo').textContent=t('学習率 0.15　400回更新後の損失','学习率 0.15，更新 400 次后的损失')+'　'+fmt(m.history[0],4)+' → '+fmt(m.history.at(-1),4)+(key==='size'?t('（図のMは100万）','（图中 M 表示百万）'):'');
 $('weights').replaceChildren();
 const labels=key==='size'?[t('直近5行','最近 5 条'),t('過去全体','全部历史')]:['ln(数量 + 1)',t('発注月 sin','发单月份 sin'),t('発注月 cos','发单月份 cos')];
 row('weights',[t('切片','截距'),'—','—',fmt(m.w[0],4)]);
 labels.forEach((v,j)=>row('weights',[v,fmt(m.mu[j],4),fmt(m.sd[j],4),fmt(m.w[j+1],4)]));
 $('loss').setAttribute('aria-label',t('更新回数と学習損失','迭代次数与训练损失'));
 plot('loss',[m.history],[0,100,200,300,400],false);
}
function quarterInfo(){
 const q=report.risk.periods[+$('period').value];
 $('periodInfo').textContent=t(q.n+'行中'+Math.round(q.actual*q.n)+'行が遅延',q.n+' 行中有 '+Math.round(q.actual*q.n)+' 行迟交')+t('　実績 ','　实际 ')+fmt(q.actual*100)+'%'+t('　予測 ','　预测 ')+fmt(q.pred*100)+'%';
}
function charts(){
 quarterInfo();
 fitting();
 $('quarter').setAttribute('aria-label',t('四半期別の実績と予測','各季度实际与预测迟交率'));
 plot('quarter',['actual','pred'].map(key=>report.risk.periods.map(r=>r[key])),['13 Q1','Q2','Q3','Q4','14 Q1','Q2','Q3','Q4'],true);
}
function render(){
 document.documentElement.lang=zh?'zh-Hans':'ja';
 document.title='Weekstock | '+t('納期予測と在庫配分','交期预测与库存分配');
 $('ja').setAttribute('aria-pressed',!zh);$('zh').setAttribute('aria-pressed',zh);
 for(const [el,ja,cn] of copy)el.innerHTML=t(ja,cn);
 document.querySelectorAll('details').forEach((el,i)=>{
   const [heading,...paragraphs]=t(...notes[i]);
   el.querySelectorAll('summary,p').forEach(n=>n.remove());
   el.prepend(...[heading,...paragraphs].map((v,j)=>{
     const n=document.createElement(j?'p':'summary');n.textContent=v;return n;
   }));
 });
 $('counts').replaceChildren();$('results').replaceChildren();
 keys.forEach((key,j)=>{
   const m=report[key],d=j===0?5:2;
   const indicator=['Brier',t('遅延日数 MAE（日）','迟交天数 MAE（天）'),t('数量 MAE','数量 MAE')][j];
   row('counts',[$('task').options[j].textContent,j?t('線形回帰','线性回归'):t('ロジスティック回帰','逻辑回归'),fmt(m.n,0),fmt(m.test.n,0)]);
   const errors=[m.test.base,j?m.test.medianError:Infinity,m.test.ml];
   const tr=row('results',[indicator,...errors.map(v=>isFinite(v)?fmt(v,d):'—')]);
   tr.cells[1+errors.indexOf(Math.min(...errors))].className='best';
 });
 charts();trial();
}
$('save').onclick=()=>{
 const csv=['task,quarter,n,actual_mean,predicted_mean,mean_baseline_error,median_baseline_mae,model_error'];
 for(const key of keys)report[key].periods.forEach((r,i)=>csv.push([key,(2013+Math.floor(i/4))+'Q'+(i%4+1),r.n,r.actual,r.pred,r.base,key==='risk'?null:r.medianError,r.ml].join(',')));
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv.join('\r\n')],{type:'text/csv'}));
 a.download='weekstock-quarterly.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
};
const presets=document.querySelectorAll('[data-pair]');
presets.forEach(b=>b.onclick=()=>{[$('vol').value,$('mo').value]=b.dataset.pair.split(',');trial()});
report.risk.periods.forEach((_,i)=>$('period').add(new Option((2013+Math.floor(i/4))+' Q'+(i%4+1),i)));
$('period').value='2';
$('period').onchange=quarterInfo;
$('task').onchange=fitting;
document.querySelectorAll('input').forEach(x=>x.oninput=trial);
matchMedia('(max-width:760px)').addEventListener('change',charts);
const url=new URL(location.href);
for(const lang of ['ja','zh'])$(lang).onclick=()=>{
 zh=lang==='zh';render();
 const next=new URL(location.href);next.searchParams.set('lang',lang);
 if(next.protocol!=='file:')history.replaceState(null,'',next);
};
zh=url.searchParams.get('lang')==='zh';render();
