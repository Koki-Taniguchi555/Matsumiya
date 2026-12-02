"use client";
import { useMemo, useState } from "react";
export type HistoryItem = {id:number;containerId:string;containerSerialNumber:string;managementNumber?:string|null;occurredOn:string;action:string;actionLabel:string;from:string;to:string;customer:string;supplier:string;handledBranch:string;source:string;registeredAt:string;sequenceError:string|null;orderAdjusted?:boolean;gasName?:string;ownerName?:string;ownerKind?:string;capacity?:string};
const actions=[["received","入荷"],["delivered","出荷"],["recovered","回収"],["supplier_return","仕入れ返却"]] as const;
const dimensions=[["supplier","仕入先"],["customer","得意先"],["gasName","ガス種"],["handledBranch","処理営業所"],["ownerName","保有者"],["ownerKind","所有区分"],["month","処理月"]] as const;
type Dim=typeof dimensions[number][0];
const detailHeaders=["瓶号","管理番号","処理日","処理区分","移動元","移動先","得意先","仕入先","処理営業所","ガス種","保有者","所有区分","容量","順序確認"];
const detailCells=(r:HistoryItem)=>[r.containerSerialNumber,r.managementNumber||"－",r.occurredOn,r.actionLabel,r.from,r.to,r.customer,r.supplier,r.handledBranch,r.gasName||"未設定",r.ownerName||"未設定",r.ownerKind||"未設定",r.capacity||"－",r.sequenceError||"正常"+(r.orderAdjusted?"（表示順訂正済み）":"")];
const value=(r:HistoryItem,d:Dim)=>d==="month"?r.occurredOn.slice(0,7):r[d]||"未設定";
export function summarizeHistory(rows:HistoryItem[],dims:Dim[]){
 const groups=new Map<string,{keys:string[];counts:number[];total:number;errors:number}>();
 for(const row of rows){const keys=dims.map(d=>value(row,d));const key=JSON.stringify(keys);const group=groups.get(key)??{keys,counts:[0,0,0,0,0],total:0,errors:0};const index=actions.findIndex(a=>a[0]===row.action);group.counts[index<0?4:index]++;group.total++;if(row.sequenceError)group.errors++;groups.set(key,group);}
 return [...groups.values()].sort((a,b)=>a.keys.join("／").localeCompare(b.keys.join("／"),"ja"));
}
function csv(rows:(string|number)[][],name:string){
 const safe=(v:string|number)=>{let s=String(v);if(/^[\s]*[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
 const url=URL.createObjectURL(new Blob(["\uFEFF"+rows.map(r=>r.map(safe).join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"}));
 const link=document.createElement("a");link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function printReport(title:string,condition:string,headers:string[],rows:(string|number)[][]){
 const w=window.open("","_blank");if(!w){window.alert("印刷画面を開けません。ポップアップの許可を確認してください。");return;}
 const d=w.document;d.title=title;d.documentElement.lang="ja";const style=d.createElement("style");style.textContent="@page{size:A4 landscape;margin:10mm}body{font-family:sans-serif;font-size:10pt;color:#111}h1{font-size:16pt}p{white-space:pre-wrap}table{border-collapse:collapse;width:100%;font-size:8pt}th,td{border:1px solid #aaa;padding:4px;overflow-wrap:anywhere}th{background:#eef2f5}thead{display:table-header-group}tr{break-inside:avoid}";d.head.appendChild(style);const h=d.createElement("h1");h.textContent=title;d.body.appendChild(h);const p=d.createElement("p");p.textContent=condition+"\n出力日時："+new Date().toLocaleString("ja-JP");d.body.appendChild(p);const table=d.createElement("table");const head=table.createTHead().insertRow();for(const v of headers){const th=d.createElement("th");th.textContent=v;head.appendChild(th);}const body=table.createTBody();for(const row of rows){const tr=body.insertRow();for(const v of row){tr.insertCell().textContent=String(v);}}d.body.appendChild(table);w.focus();w.print();
}
export default function HistoryReport({rows,searchLabel,onOrder}:{rows:HistoryItem[];searchLabel:string;onOrder:(item:HistoryItem)=>void}){
 const [view,setView]=useState<"detail"|"summary">("detail");
 const [from,setFrom]=useState("");const [to,setTo]=useState("");const [action,setAction]=useState("");const [gas,setGas]=useState("");const [owner,setOwner]=useState("");const [kind,setKind]=useState("");
 const [dims,setDims]=useState<Dim[]>(["supplier","gasName","ownerKind"]);
 const invalid=!!from&&!!to&&from>to;
 const filtered=useMemo(()=>invalid?[]:rows.filter(r=>(!from||r.occurredOn>=from)&&(!to||r.occurredOn<=to)&&(!action||r.action===action)&&(!gas||r.gasName===gas)&&(!owner||r.ownerName===owner)&&(!kind||r.ownerKind===kind)),[rows,from,to,action,gas,owner,kind,invalid]);
 const summary=useMemo(()=>summarizeHistory(filtered,dims),[filtered,dims]);
 const totals=summarizeHistory(filtered,[])[0]??{counts:[0,0,0,0,0],total:0,errors:0};
 const options=(d:"gasName"|"ownerName"|"ownerKind")=>[...new Set(rows.map(r=>r[d]||"未設定"))].sort((a,b)=>a.localeCompare(b,"ja"));
 const summaryHeaders=[...dims.map(d=>dimensions.find(x=>x[0]===d)![1]),...actions.map(a=>a[1]),"その他","合計（移動本数）","順序エラー件数"];
 const summaryRows=[...summary.map(g=>[...g.keys,...g.counts,g.total,g.errors]),["合計",...dims.slice(1).map(()=>""),...totals.counts,totals.total,totals.errors]];
 const headers=view==="detail"?detailHeaders:summaryHeaders;
 const data=view==="detail"?filtered.map(detailCells):summaryRows;
 const condition=searchLabel+" ／ 処理期間："+(from||"指定なし")+"～"+(to||"指定なし")+" ／ 処理区分："+(actions.find(a=>a[0]===action)?.[1]||"全区分")+" ／ ガス種："+(gas||"全て")+" ／ 保有者："+(owner||"全て")+" ／ 所有区分："+(kind||"全て")+"\n対象移動 "+filtered.length+"件（移動1件＝1本。実充填量・在庫残高・ユニーク容器数ではありません）";
 return <div className="historyReport"><div className="historyReportFilters"><h3>集計・出力条件</h3><div className="historyReportGrid"><label>処理開始日<input type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label><label>処理終了日<input type="date" value={to} onChange={e=>setTo(e.target.value)}/></label><label>処理区分<select value={action} onChange={e=>setAction(e.target.value)}><option value="">すべて</option>{actions.map(a=><option key={a[0]} value={a[0]}>{a[1]}</option>)}</select></label><label>ガス種<select value={gas} onChange={e=>setGas(e.target.value)}><option value="">すべて</option>{options("gasName").map(v=><option key={v}>{v}</option>)}</select></label><label>保有者<select value={owner} onChange={e=>setOwner(e.target.value)}><option value="">すべて</option>{options("ownerName").map(v=><option key={v}>{v}</option>)}</select></label><label>所有区分<select value={kind} onChange={e=>setKind(e.target.value)}><option value="">すべて</option>{options("ownerKind").map(v=><option key={v}>{v}</option>)}</select></label></div><button type="button" className="subtleButton" onClick={()=>{setFrom("");setTo("");setAction("");setGas("");setOwner("");setKind("");}}>集計条件クリア</button>{invalid&&<p role="alert">開始日は終了日以前にしてください。</p>}</div>
 <div className="historyReportTotals"><strong>対象移動 {filtered.length.toLocaleString()} 件</strong>{actions.map((a,i)=><span key={a[0]}>{a[1]} {totals.counts[i]} 本</span>)}<span>順序エラー {totals.errors} 件</span></div>
 <p className="instruction">移動1件を1本として集計します。同じ容器が複数回移動した場合はその都度計上します。実充填量や在庫残高ではありません。順序エラーも件数に含めます。ガス種・保有者等は履歴保存値を優先し、保存値がない場合は現行台帳を参照します。</p>
 <div className="historyReportToolbar"><div className="masterTabs"><button type="button" className={view==="detail"?"selected":""} onClick={()=>setView("detail")}>移動明細一覧</button><button type="button" className={view==="summary"?"selected":""} onClick={()=>setView("summary")}>集計一覧</button></div><div><button type="button" className="subtleButton" disabled={invalid||!filtered.length} onClick={()=>csv([headers,...data],"matsumiya_history_"+view+"_"+new Date().toISOString().slice(0,10)+".csv")}>CSV出力</button><button type="button" className="actionButton" disabled={invalid||!filtered.length} onClick={()=>printReport(view==="detail"?"容器移動履歴明細":"容器移動実績集計",condition,headers,data)}>帳票印刷・PDF保存</button></div></div>
 {view==="summary"&&<div className="historyReportDimensions"><strong>集計項目（複数選択可）</strong>{dimensions.map(([d,label])=><label key={d}><input type="checkbox" checked={dims.includes(d)} onChange={e=>setDims(old=>e.target.checked?[...old,d]:old.length>1?old.filter(x=>x!==d):old)}/>{label}</label>)}<small>少なくとも1項目を選択してください。</small></div>}
 <div className="tableWrap"><table className="legacyTable"><thead><tr>{headers.map(h=><th key={h}>{h}</th>)}{view==="detail"&&<th>同日順序訂正</th>}</tr></thead><tbody>{!filtered.length?<tr><td colSpan={headers.length+(view==="detail"?1:0)}>該当する移動履歴はありません。</td></tr>:view==="detail"?filtered.map(r=><tr key={r.id} className={r.sequenceError?"sequenceError":""}>{detailCells(r).map((v,i)=><td key={i}>{i===0?<b>{v}</b>:v}</td>)}<td><button type="button" className="subtleButton historyOrderButton" onClick={()=>onOrder(r)}>順序確認</button></td></tr>):summaryRows.map((r,i)=><tr key={i} className={i===summaryRows.length-1?"historyReportTotalRow":""}>{r.map((v,j)=><td key={j}>{v}</td>)}</tr>)}</tbody></table></div>
 </div>;
}
