(()=>{'use strict';
 const $=id=>document.getElementById(id),el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
 const safeURL=s=>{try{const u=new URL(s,location.href);return /^https?:$/.test(u.protocol)?u.href:'';}catch{return '';}};
 const canon=s=>{try{const u=new URL(s);u.hash='';for(const k of [...u.searchParams.keys()])if(/^(utm_|fbclid|gclid)/i.test(k))u.searchParams.delete(k);return u.href.replace(/\/$/,'');}catch{return '';}};
 const fmt=s=>s&&Number.isFinite(Date.parse(s))?new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Taipei',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(s)):'时间待核验';
 const link=(label,url)=>{const a=el('a',label);a.href=safeURL(url)||'#';a.target='_blank';a.rel='noopener noreferrer';return a;};
 let rows=[],visible=[];const columns={news:['全球要闻',5],models:['模型动态',4],insights:['技术深度',4],insights2:['投资与商业',3],tools:['工具箱',1]};
 const request=async (url,timeout=20000)=>{const r=await fetch(url,{cache:'no-cache',signal:AbortSignal.timeout(timeout)});if(!r.ok)throw Error('读取失败');return r.json();};
 function render(){const q=$('desk-query').value.trim().toLowerCase(),state=$('desk-state').value,channel=$('desk-channel').value,section=$('desk-section').value;
  visible=rows.filter(x=>(!q||[x.title,x.source,x.summary].join(' ').toLowerCase().includes(q))&&(channel==='all'||x.channel===channel)&&(state==='all'||state==='selected'&&x.review_status==='selected'||state==='needs_time_review'&&x.time_status==='needs_time_review'&&x.review_status!=='selected'||state==='unreviewed'&&x.review_status!=='selected'));
  visible=visible.filter(x=>section==='all'||section==='unassigned'&&!x.section||x.section===section);
  const frag=document.createDocumentFragment();for(const x of visible){const card=el('article',undefined,'candidate'+(x.review_status==='selected'?' selected':''));const selected=x.review_status==='selected',review=x.time_status==='needs_time_review';card.append(el('span',selected?'已发布 · '+(columns[x.section]?.[0]||'入选'):review?'需补发布时间':'待核验 · 待分栏','pill'+(review&&!selected?' review':'')),el('h3',x.title));const meta=el('div',undefined,'candidate-meta');meta.append(el('span',[x.channel,x.source].filter(Boolean).join(' · ')),el('span',selected?'已收录于 '+x.edition_date:fmt(x.published_at)));card.append(meta,link('原文 ↗',x.url));
   if (x.also_seen_in?.length) card.append(el('p','其他采集渠道 · '+x.also_seen_in.join('、'),'muted'));
   if (x.related?.length) {
     const box = el('details');
     box.append(el('summary','可能相关 · '+x.related.length));
     for (const other of x.related) box.append(link(other.source+' · '+other.title,other.url));
     card.append(box);
   }
   frag.append(card);}
  if(!visible.length)frag.append(el('p','没有匹配的线索。试试清除筛选。','empty'));$('desk-board').replaceChildren(frag);$('desk-count').textContent=`显示 ${visible.length} 条 / 共 ${rows.length} 条 · 全部时间按台北时间`;$('desk-export').disabled=!visible.length;
 }
 async function latestSnapshot(){const urls=['https://raw.githubusercontent.com/Yaojingwen2002/janet-public-site/main/data/briefing-candidates.json','data/briefing-candidates.json'];const responses=await Promise.allSettled(urls.map(url=>request(url,6000)));const available=responses.flatMap((r,i)=>r.status==='fulfilled'&&/^\d{4}-\d\d-\d\d$/.test(r.value.date)&&Number.isFinite(Date.parse(r.value.generated_at))&&Array.isArray(r.value.candidates)&&Array.isArray(r.value.source_results)&&r.value.window?[{...r.value,snapshot_channel:i===0?'云端快照':'站点缓存'}]:[]).sort((a,b)=>b.date.localeCompare(a.date)||Date.parse(b.generated_at)-Date.parse(a.generated_at));if(!available.length)throw Error('snapshot_unavailable');return available[0];}
 function relatedStories(items) {
   // Keep independent accounts, including those with identical headlines.
   // Suggestions are reversible, never counted as confirmations or exclusions.
   const groups = new Map();
   for (const row of items) {
     const title = row.title.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ');
     const terms = title.match(/[a-z0-9]+(?: [0-9]+)*|[\p{Script=Han}]{2,}/gu) || [];
     const keys = new Set(terms.filter(x=>x.length>2 && !['with','that','this','from','into','the','for','and','new','its','how','our','your','release','updates'].includes(x)));
     if (keys.size < 3) continue;
     for (const [other, otherKeys] of groups) {
       if (canon(row.url) === canon(other.url) || row.source === other.source) continue;
       const overlap = [...keys].filter(x=>otherKeys.has(x)).length;
       if (overlap < 3 || overlap / Math.max(keys.size,otherKeys.size) < .75) continue;
       (other.related ||= []).push(row);
       (row.related ||= []).push(other);
     }
     groups.set(row,keys);
   }
 }
 async function coverage(id) {
   const data = await request('data/source-coverage.json');
   if (data.latest !== id || !data.coverage?.length) return;
   const root = $('coverage');
   const count = data.coverage.reduce((sum,x)=>sum+x.stories,0);
   root.querySelector('summary').textContent = '近 30 天 · '+data.issues.length+' 期 · '+count+' 条报道 · '+data.coverage.length+' 个来源域名';
   root.querySelector('p').textContent = data.since+' 至 '+id+'，按原文域名统计。配图记录统计附有出处链接的条数，不代表授权或可信度评分。';
   for (const row of data.coverage) {
     const li = el('li');
     li.append(el('strong',row.host),el('span',row.stories+' 条 · '+row.days+' 天 · 配图记录 '+row.images+' 条'));
     root.querySelector('ol').append(li);
   }
   root.hidden = false;
 }
 async function init(){try{const [pool,snapshot,index]=await Promise.all([request('data/briefing-sources.json'),latestSnapshot(),request('data/news-index.json')]);
  $('desk-stamp').textContent=`最近采集：${fmt(snapshot.generated_at)} · 记录日期 ${snapshot.date} · ${snapshot.snapshot_channel}`;$('desk-window').textContent=`新闻时间窗：${fmt(snapshot.window.start)} 至 ${fmt(snapshot.window.end)}。页面展示此次采集快照。`;
  rows=snapshot.candidates.map(x=>({...x}));let selected=[];const id=index.latest_edition_id;
  if(/^\d{4}-\d\d-\d\d$/.test(id)){try{const content=await request(`data/${id}/content.json`);selected=Object.entries(content.sections).flatMap(([section,s])=>s.items.map(x=>({title:x.title,url:x.url,source:x.source,summary:x.body,channel:section==='models'?'模型与衍生版本':section==='insights2'?'融资与财报':section==='insights'?'研究与应用':'官方发布',section,edition_date:id,review_status:'selected'})));}catch{$('desk-stamp').append(' · 本期内容暂不可读');}}
  if (selected.length) {
    const edition = el('a', '查看 ' + id + ' 完整晨报 ↗');
    edition.href = 'data/' + id + '/output.html';
    $('desk-stamp').append(document.createElement('br'), '入选栏目按最近一期统计 · ', edition);
  }
  coverage(id).catch(()=>{});
  const selectedMap=new Map(selected.map(x=>[canon(x.url),x]));rows=rows.map(x=>selectedMap.has(canon(x.url))?{...x,...selectedMap.get(canon(x.url)),channel:x.channel}:x);const present=new Set(rows.map(x=>canon(x.url)));rows.push(...selected.filter(x=>!present.has(canon(x.url))));
  relatedStories(rows);
  for(const [section,[label,target]]of Object.entries(columns)){const button=el('button');button.type='button';button.setAttribute('aria-label','筛选'+label);button.append(el('strong',`${selected.filter(x=>x.section===section).length} / ${target}`),el('span',label));button.addEventListener('click',()=>{$('desk-query').value='';$('desk-channel').value='all';$('desk-section').value=section;$('desk-state').value='selected';render();});$('desk-quota').append(button);}
  const stats=[['待核验',rows.filter(x=>x.review_status!=='selected').length],['最近一期入选',selected.length],['自动来源连接',`${snapshot.source_results.filter(x=>x.status==='ok'&&pool.sources.some(s=>s.id===x.id&&s.format!=='manual')).length}/${pool.sources.filter(x=>x.format!=='manual').length}`],['来源与渠道',pool.sources.length]];
  for(const [label,value]of stats){const n=el('div',undefined,'desk-stat');n.append(el('strong',String(value)),el('span',label));$('desk-stats').append(n);}
  for(const c of [...new Set(rows.map(x=>x.channel))].sort()){$('desk-channel').append(new Option(c,c));}
  for(const source of pool.sources){const status=snapshot.source_results.find(x=>x.id===source.id),card=el('article',undefined,'source-card '+(status?.status||''));const state=el('div',undefined,'source-state');state.append(el('span',source.channel),el('span',status?.status==='ok'?`本次已连接 · ${status.count} 条`:status?.status==='failed'?`本次连接失败 · ${status.error}`:'人工补充'));card.append(state,el('h3',source.name),link('访问来源 ↗',source.home));if(source.note)card.append(el('p',source.note));$('desk-sources').append(card);}
  $('desk-filters').addEventListener('submit',e=>e.preventDefault());$('desk-query').addEventListener('input',render);for(const id of ['desk-state','desk-channel','desk-section'])$(id).addEventListener('change',render);$('desk-filters').addEventListener('reset',()=>requestAnimationFrame(render));
  $('desk-export').addEventListener('click',()=>{const cell=s=>'"'+String(s||'').replace(/^[\s]*[=+@-]/,"'$&").replaceAll('"','""')+'"';const lines=[['标题','来源','渠道','原文','发布时间','核验状态'],...visible.map(x=>[x.title,x.source,x.channel,x.url,x.published_at,x.review_status==='selected'?'本期入选':'待核验'])];const b=new Blob(['\uFEFF'+lines.map(r=>r.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}),u=URL.createObjectURL(b),a=el('a');a.href=u;a.download=`janet-news-${snapshot.date}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);});render();
 }catch{$('desk-stamp').textContent='采集记录暂时不可用。';$('desk-board').replaceChildren(el('p','请稍后刷新，或从晨报归档继续阅读。','empty'));}}
 init();
})();
