'use strict';
const el=id=>document.getElementById(id);
let rows, result;
function chart(path){
  const max=Math.max(1,...path.flatMap(r=>[r.actual||0,r.point,r.stock]));
  const cap=Math.ceil(max/4)*4, x=i=>81+i*30, y=v=>218-188*v/cap;
  let svg='<svg viewBox="0 0 910 265" role="img" aria-label="需要予測と目標在庫"><rect x="846" y="15" width="42" height="210" fill="#eff6ee"/>';
  for(let i=0;i<=4;i++){
    const v=cap*i/4;
    svg+='<path stroke="#dfebe7" d="M76 '+y(v)+'H888"/><text text-anchor="end" x="70" y="'+(y(v)+4)+'" font-size="12">'+v+'</text>';
  }
  ['stock','actual','point'].forEach((key,j)=>{
    const pts=path.map((r,i)=>r[key]==null?'':x(i)+','+y(r[key])).join(' ');
    svg+='<polyline fill="none" stroke="'+['#c07832','#18313e','#009780'][j]+'" stroke-width="2.7" stroke-dasharray="'+(j?'none':'6 4')+'" points="'+pts+'"/>';
  });
  path.forEach((r,i)=>{
    if(i%4===0||i===26) svg+='<text x="'+x(i)+'" y="245" font-size="13" text-anchor="middle">'+(i===26?'翌週':'W'+r.week)+'</text>';
    svg+='<rect x="'+(x(i)-15)+'" y="10" width="30" height="218" fill="transparent"><title>W'+r.week+'　実績 '+(r.actual??'—')+'　予測 '+r.point+'　目標 '+r.stock+'</title></rect>';
  });
  el('plot').innerHTML=svg+'</svg>';
}
function draw(){
  const j=el('method').selectedIndex, rate=+el('ratio').value;
  const stock=Math.max(0,Math.floor(+el('onhand').value));
  const plans=names.map((_,i)=>plan(rows,i,rate,1));
  result=plans[j];
  const n=result.next;
  el('multiple').textContent=rate+'倍';
  el('point').textContent=n.point;
  el('target').textContent=n.stock;
  el('order').textContent=el('onhand').checkValidity()?Math.max(0,n.stock-stock):'—';
  el('calc').textContent='目標 '+n.stock+' 個 − 在庫 '+stock+' 個（下限0）';
  el('quantile').textContent='誤差の'+(100*rate/(rate+1)).toFixed(1)+'%分位を加算';
  el('scores').innerHTML=plans.map((p,i)=>'<tr class="'+(i===j?'active':'')+'"><td>'+names[i]+'</td><td>'+p.mae.toFixed(2)+'</td><td>'+p.missing+' / 26</td><td>'+p.cost.toLocaleString()+'</td></tr>').join('');
  chart(result.path);
}
function loadSeries(data,label){
  rows=backtest(data);
  el('source').textContent=label+'　/　'+data.length+'週　/　第'+(data.length+1)+'週の発注判断';
  el('error').textContent='';
  draw();
}
el('reset').onclick=()=>loadSeries(demo(),'文具卸・ノート（合成データ）');
el('open').onclick=()=>el('file').click();
el('file').onchange=async e=>{
  const f=e.target.files[0]; if(!f)return;
  try{
    if(f.size>50000)throw Error('50 KB 以下の CSV を指定してください。');
    loadSeries(parseCSV(await f.text()),'読み込みデータ');
  }catch(err){el('error').textContent=err.message+' 表示中のデータは変更していません。'}
  e.target.value='';
};
const csv=s=>'data:text/csv;charset=utf-8,'+encodeURIComponent(s);
el('sample').href=csv('week,demand\n'+demo().map((v,i)=>[i+1,v].join(',')).join('\n'));
el('save').onclick=()=>{
  const a=document.createElement('a');
  a.download='forecast.csv';
  a.href=csv('week,actual,forecast,target,model_id,shortage_cost\n'+result.path.map(r=>[r.week,r.actual,r.point,r.stock,el('method').selectedIndex,el('ratio').value].join(',')).join('\n'));
  a.click();
};
['method','ratio','onhand'].forEach(id=>el(id).oninput=draw);
el('reset').onclick();
