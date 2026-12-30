export function render(r){
  const table=(headers,rows)=>'<table><thead><tr>'+headers.map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+
    rows.map(row=>'<tr>'+row.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
  const modes={en2zh:'英选中',zh2en:'中选英',pic2en:'图选英',listen:'听选中'};
  const names={base:'原规则',orb:'每珠 +50',hold:'加伤并等一轮',heal:'领先回血减半'};
  return `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>星火学院 · 机制模拟</title>
<style>body{margin:auto;max-width:960px;padding:4%;color:#183450;background:#f3f6fa;font:18px/1.6 system-ui}h2{margin:2em 0 .4em;color:#12645e}table{width:100%;background:white;border-collapse:collapse;font-variant-numeric:tabular-nums}th,td{text-align:right;padding:10px;border-bottom:1px solid #dae2ec}th{background:#183450;color:white}td:first-child,th:first-child{text-align:left}a{color:#12645e}small{color:#6b4a1a} @media print{table{break-inside:avoid}}</style>
<small>星火学院　/　离线试验　/　合成数据</small><h1>机制模拟结果</h1>
<p>固定种子，双方换座。结果仅用于筛选方案，无法估算家庭再战率、留存或学习提升。正式规则保持原样。</p>
<h2>C7　救援减少等待，也让通关更容易</h2>
<p>普通双人合作，每组 200 局。指定队员开局剩 1 血并答错。等待包含再次倒地的时间。</p>
${table(['重击救援','平均等待','救起局数','再次倒地次数','通关率'],Object.values(r.coop).map((v,i)=>[['关闭','全队一次','不限次'][i],v.waitSeconds.toFixed(1)+' 秒',v.rescuedGames,v.repeatDowns,100*v.clears/v.games+'%']))}
<h2>B5 · C6　分桶校准值得复核，短窗口易误判</h2>
<p>每组 400 局。校准同时改变能力估计和逐题预测。动态方案取最近五题。全新题包预测相同，改变抽样路径也会带来小幅波动。同水平组只追踪指定一方。</p>
${table(['条件','原胜率','候选胜率','指定弱方次数','方向错误次数'],[['已知题校准','knownPrior','knownCalibrated'],['匿名有题目估计','anonymous'],['新包无估计','new'],['仅速度不同','speed'],['同水平同速','equal']].map(([label,k,alt])=>{
 const a=r.fair[k],b=r.fair[alt||k+'Live'];return [label,a.weakWin+'%',b.weakWin+'%',alt?'静态':b.assigned,alt||k==='equal'?'—':b.wrongSide];
}))}
<h2>D8 · D9　星未达到 47%～53%</h2>
${table(['阵容','方案','对局','星胜率','触发次数','胜者变化局数'],[r.duel,r.expanded].flatMap((set,i)=>Object.entries(set).map(([k,v])=>[i?'含瑞兽':'初始英雄',names[k],v.games,v.rates.nova+'%',k==='hold'?v.delays:v.bonuses+v.halves,v.flips])))}
<p>等待方案统计延迟大招次数。其余方案统计加伤或减疗次数。胜者变化按相同种子和座位对照。</p>
<h2>A2 · B4 · B6　周目标与复习</h2>
<p>每周 ${r.week.patterns} 种出勤组合中 ${r.week.eligible} 种可领一次。验证 ${r.l7.length} 条合成 L7 记录。间隔单位为自然日。</p>
${table(['档位','轮换','缺图缺音','原间隔','高错','全对'],r.review.map(v=>[v.box,...[v.modes,v.offline].map(a=>Array.from(new Set(a)).map(x=>modes[x]).join(' / ')),v.base,v.hard,v.clean]))}
<p><a href="results.json">原始统计与 L7 样本</a>　<a href="voices.html">打开角色盲听</a></p></html>`;
}
