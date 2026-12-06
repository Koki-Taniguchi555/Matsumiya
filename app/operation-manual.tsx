"use client";
import { useState } from "react";

type Target = "daily" | "handheld" | "ledger" | "history" | "inspection" | "stocktake" | "billing" | "invoice" | "monthly" | "sales" | "masters";
type Topic = { id: string; title: string; target: Target; menu: string; goal: string; steps: string[]; done: string; caution?: string; image: string; caption: string };
const daily: Topic[] = [
 {id:"daily-input",title:"容器の移動を手入力する",target:"daily",menu:"日常業務 ＞ 容器移動入力",goal:"ハンディを使わない移動や、未登録の実績を個別に記録します。",steps:["容器番号（瓶号など）を入力し、表示される現在状態を確認する。","処理区分（入荷・出荷・回収・仕入れ返却）と実際の処理日を入力する。","得意先・仕入先・処理営業所を実績に合わせて指定する。","「登録」を押し、処理結果を確認する。容器台帳・移動履歴で結果を確認する。"],done:"正しい所在・状態・処理日が移動履歴に反映されている。",caution:"原則は入荷→出荷→回収→仕入れ返却の順。出荷前の入荷漏れ等は先に実績を確認してください。ハンディで登録する同じ実績を二重登録しないでください。",image:"daily",caption:"容器移動入力：容器番号・処理区分・処理日・取引先・処理営業所を入力。"},
 {id:"handheld-import",title:"ハンディ実績CSVを取り込み、エラーを訂正する",target:"handheld",menu:"日常業務 ＞ ハンディ取り込み",goal:"複数容器の入荷・出荷・回収・返却を一括登録します。",steps:["「取込テンプレート出力」で形式を確認し、ハンディ実績CSVを用意する。処理日・処理区分・バーコード・営業所と必要な取引先情報を確認する。","CSVファイルを選び、「事前検証（登録しない）」で「CSV処理」。エラーや確認事項を確認し、必要に応じ元CSVを修正する。","実行内容を「取込確定（監査履歴に保存）」に変更し、「CSV処理」。登録成功・エラー件数を確認する。","エラー行の「訂正」を押し、紙伝票や現物に基づき入力を修正。訂正理由を記載して「再検証」、正常なら「訂正・再登録」を押す。","訂正後の明細と容器台帳を確認する。取込IDや結果を必要に応じて控える。"],done:"登録対象の実績が登録され、未解決のエラーは理由を把握している。",caution:"事前検証モードでは訂正登録できません。成功行を含む同一CSVの再取込は避け、確定後はエラー行だけを訂正します。ガス種不一致はエラー、容量差異は確認事項です。実充填量と公称容量は区別してください。",image:"handheld",caption:"取込結果のエラー明細と訂正フォーム（サンプルエラーを表示）。"},
 {id:"reconciliation",title:"紙伝票とハンディ実績を照合・確定する",target:"handheld",menu:"日常業務 ＞ ハンディ取り込み ＞ 取込後の伝票照合・確定",goal:"納品・回収などの登録内容と紙伝票の一致を確認します。",steps:["「取込履歴を読み込む」を押し、対象取込を選択する。","伝票番号・処理日・区分・得意先／仕入先・瓶号・ガス種等を紙伝票と突き合わせる。","個別に「紙伝票と一致」をチェックして「照合済にする」。差異が解消していない明細は理由を記入し「保留する」。","差異なしの未照合行は「照合対象をすべて選択」等で選択し、紙伝票確認のチェック後に「一括照合済みにする」。","未照合・保留を解消して「この取込の伝票照合を確定」。必要に応じ「確認済み出荷データCSV出力（売上未計上）」を実行する。"],done:"登録成功の明細がすべて照合済みとなり、対象取込が照合確定済み。",caution:"簡易版は手動照合です。取込エラーは確定・出力対象外なので先に解消してください。照合確定は売上計上ではありません。",image:"reconciliation",caption:"個別照合・一括照合・最終確定の操作欄。"},
 {id:"sales-confirm",title:"照合済み出荷から売上候補を確認する",target:"sales",menu:"請求・月次 ＞ 売上候補確認",goal:"出荷実績に商品・単価・数量を紐付け、販売管理連携用の明細を作成します。日々の出荷確認後に実施できます。",steps:["「確定済み取込を読み込む」を押し、照合確定済みの取込履歴を選ぶ。","対象明細の「入力・確認」を押す。編集欄が対象行の直下に開く。","商品コード・商品名・仕入先・数量・単位・売上単価・仕入単価を確認する。マスタ候補がある場合は反映し、実充填量や換算ルールとの差異を確認する。","数量を手動補正する場合や実充填量を採用する場合は根拠を記録し、「内容を確認して保存」を押す。","全明細が確認済みとなった後、「全明細確認済みの売上候補CSVを出力」を押す。"],done:"全出荷候補の確認が完了し、必要なCSVを出力できる。",caution:"実充填量は請求単位が一致する場合に候補へ反映されます。容量からの自動推定は行いません。単価が未設定ならマスタ確認または手動入力。CSV出力は正式な売上計上・外部送信ではありません。",image:"sales",caption:"売上候補一覧と行直下の入力・確認欄。"},
 {id:"ledger-search",title:"容器の所在・状態・耐圧期限を照会する",target:"ledger",menu:"照会 ＞ 容器台帳照会",goal:"容器がどこにあり、どの状態かを確認します。",steps:["瓶号・管理番号・バーコード・ガス種・営業所・得意先・保有者の該当項目へ入力する。","検索結果を確認する。複数条件はすべて一致するものが対象。不要な条件は「条件クリア」で解除する。","耐圧検査期限アラートの「対象容器を表示」で3か月以内・期限超過の容器を確認する。","対象容器の「移動履歴」で履歴に移動する。必要に応じ「再読込」で最新データを取得する。"],done:"該当容器の所在・状態・検査期限を確認できている。",image:"ledger",caption:"個別検索欄、耐圧期限アラート、容器一覧。"},
 {id:"history-review",title:"移動履歴を照会し、同日の順序を訂正する",target:"history",menu:"照会 ＞ 容器移動履歴照会",goal:"移動実績を追跡し、順序エラーを確認します。",steps:["容器・得意先・仕入先・処理営業所の必要な条件を指定し、「履歴を表示」を押す。","処理日・区分・移動元／先・順序確認をチェックする。","同じ容器・同じ日に複数記録がある場合、「順序確認」を押す。","実際の伝票に従い「上へ」「下へ」で古い順に並べ、訂正理由を記入し「訂正内容を保存」を押す。"],done:"履歴の表示順が実際の移動順と一致し、訂正理由が記録されている。",caution:"同日内の表示順の訂正であり、元の移動記録・現在所在・貸出・請求計算は変更しません。別日や登録漏れは元実績を確認してください。",image:"history",caption:"履歴一覧・順序エラー・同日順序訂正欄。"},
 {id:"inspection-register",title:"耐圧検査の依頼・完了を登録する",target:"inspection",menu:"照会 ＞ 耐圧検査",goal:"容器の検査実績と次回期限を管理します。",steps:["容器台帳のアラート等から対象容器を確認する。","容器・処理（検査へ依頼／検査完了）・検査日・検査先を指定する。","完了時は次回期限、合否、必要に応じ備考を入力する。","「検査情報を登録」を押し、台帳の期限・状態を確認する。"],done:"検査実績が登録され、対象容器の情報に反映されている。",image:"inspection",caption:"検査依頼・完了の入力フォーム。"},
 {id:"master-register",title:"必要なマスタを確認・登録する",target:"masters",menu:"マスタ・設定 ＞ マスタ一覧",goal:"取込・入力で使用する容器、取引先、ガス種等の基礎情報を管理します。",steps:["マスタ種別から営業所・得意先・仕入先・保有者・ガス種・検査先・容器を選ぶ。","下部の一覧で既存登録を確認し、重複がないことを確認する。","新規登録欄に必須項目を入力し、登録ボタンを押す。","商品コード・売上／仕入単価・数量換算ルールは「売上候補確認」の商品・単価マスタ登録欄で設定する。"],done:"必要なマスタが重複せず登録され、業務入力時に指定できる。",caution:"簡易版のサンプル環境では実在する個人情報や機密データを登録しないでください。",image:"masters",caption:"マスタ種別と新規登録フォーム。"}
];
const monthly: Topic[] = [
 {id:"stocktake",title:"営業所ごとに棚卸を実施し、差異を確認する",target:"stocktake",menu:"照会 ＞ 営業所 棚卸",goal:"営業所の帳簿在庫と実際に読み取った容器を照合します。",steps:["営業所・棚卸日を入力し、「棚卸を開始」を押す。","ハンディ棚卸CSVを用意する（バーコード・瓶号・管理番号のいずれかの列）。「サンプルCSV出力」で形式を確認できる。","ファイルを選択し「CSV一括取り込み」を実行する。個別の場合は「読取容器」から「読取登録」。","「棚卸差異」で「差異を更新」を押し、未読取・帳簿外読取を確認する。現物・移動履歴と突き合わせて原因を調べる。","差異確認を終えたら「棚卸を確定」。月次処理・帳票の「容器棚卸」で実施結果を確認する。"],done:"対象営業所の棚卸実績と差異を確認し、確定済みとなっている。",caution:"棚卸読取は移動登録や台帳在庫の変更ではありません。帳簿外・未読取があっても自動で所在は変更されません。",image:"stocktake",caption:"棚卸開始・ハンディ棚卸CSV・差異照会。"},
 {id:"billing",title:"対象月の容器使用料を計算・確定する",target:"billing",menu:"請求・月次 ＞ 使用料計算",goal:"貸出実績に基づき対象月の使用料明細を確認し、確定します。",steps:["先に対象月の出荷・回収漏れ、日付・取引先の誤り、未解決の移動エラーを確認する。","対象年月を選び、「使用料一覧を表示」を押す。","対象貸出・未確定・確定済・使用料合計を確認し、得意先・瓶号・納品日・回収日・課金日数・金額を点検する。","問題がなければ「未確定を一括確定」を押し、確認ダイアログで対象件数を確認する。","確定済みの件数とエラーの有無を確認し、必要に応じ「CSV出力」で明細を保存する。"],done:"対象月の使用料が確認・確定されている。",caution:"現行簡易版は93日間無料、94日目から31日あたり600円を日割り・月次切り捨てで計算し、回収日を含みます。確定済みは再計算できないため、確定前に必ず実績と金額を確認してください。",image:"billing",caption:"対象月の選択、使用料集計と明細・一括確定。"},
 {id:"invoice",title:"取引先別の請求書と販売管理連携CSVを確認する",target:"invoice",menu:"請求・月次 ＞ 請求・販売管理連携デモ",goal:"使用料明細を得意先別の請求書形式・連携用CSV形式で確認します。",steps:["使用料計算で対象月の明細を確認・確定する。","対象年月を指定し、「請求対象を表示」を押す。","「請求書プレビューを表示」を押し、請求先（取引先）を選択する。対象容器、明細、金額、確定状況を確認する。","必要な場合は「販売管理連携CSV（デモ）」を出力し、対象月・取引先・金額を点検する。"],done:"取引先別の請求内容と連携用データを確認している。",caution:"デモ金額は税処理前です。正式な請求書発行・送付、外部販売管理登録は行いません。未確定明細が含まれる場合は使用料計算へ戻って確認してください。",image:"invoice",caption:"得意先別の請求書プレビューと販売管理連携CSV。"},
 {id:"monthly-reports",title:"月次処理・帳票で在庫・検査・棚卸を確認する",target:"monthly",menu:"請求・月次 ＞ 月次処理・帳票",goal:"月次の管理対象を集約して確認し、必要な帳票CSVを保存します。",steps:["対象年月を選び、「月次データを表示」を押す。","「保有者別在庫」で保有者・営業所・ガス種別の本数を確認し、「在庫CSV出力」を実行する。","「耐圧期限アラート」で期限到来・3か月以内の対象容器を確認し、「期限CSV出力」を実行する。","「容器棚卸」で対象月の営業所別の状態・帳簿在庫・読取・差異を確認し、「棚卸CSV出力」を実行する。","「販売管理連携」から選択月の使用料計算へ移動できる。出荷売上の未確認・保留は「売上候補確認」「ハンディ取り込み」で別途確認する。"],done:"必要な月次帳票を出力し、未処理・差異・期限超過を確認している。",caution:"画面上の在庫の集計基準・注記を確認してください。対象月末の過去在庫と現在台帳の集計は同じとは限りません。外部システムへの自動送信は未実装です。",image:"monthly",caption:"月次業務の対象年月、業務タブ、在庫帳票の例。"}
];
export default function OperationManual({ kind, navigate }: { kind: "daily" | "monthly"; navigate: (target: Target) => void }) {
 const topics = kind === "daily" ? daily : monthly;
 const [missing, setMissing] = useState<Record<string, boolean>>({});
 const title = kind === "daily" ? "日常業務マニュアル" : "月次業務マニュアル";
 const flow = kind === "daily" ? ["容器移動・CSV取込","エラー訂正","紙伝票照合","売上候補確認","台帳・履歴確認"] : ["棚卸・差異確認","対象月の実績確認","使用料確定","請求内容確認","月次帳票出力"];
 const checklist = kind === "daily" ? ["実際の処理日と営業所・取引先を確認した","CSVの取込結果・エラー・確認事項を確認した","紙伝票と実績が一致し、保留を確認した","出荷の売上候補を確認し、未確認明細を把握した","台帳・履歴の登録結果を確認した"] : ["対象月と対象営業所を確認した","棚卸差異・耐圧期限・移動の未処理を確認した","使用料の明細と金額を確定前に確認した","得意先別の請求内容・売上候補を確認した","必要なCSVを保存した"];
 return <div className="operationManual">
   <div className="crumb">業務メニュー　&gt;　操作マニュアル　&gt;　{title}</div>
   <h1>{title}</h1>
   <section className="legacyPanel manualIntro">
     <h2>業務の流れ</h2><div className="manualPanelBody"><p>{kind === "daily" ? "日々の実績を正しく登録し、伝票照合と売上候補の確認まで行うための手順です。必要な照会・検査・マスタ登録も確認できます。" : "棚卸から使用料確定、請求確認、月次帳票出力までの手順です。対象月・締め日などは社内運用に従ってください。"}</p>
     <div className="manualFlow">{flow.map((item,i)=><span key={item}><b>{i+1}</b>{item}</span>)}</div>
     <p className="manualNote">簡易版・サンプルデータ用。画面画像は現行ソースを隔離環境で実行して撮影した操作例です。実際のデータや件数とは異なります。</p>
     <h3>目次</h3><div className="manualToc">{topics.map((topic,i)=><a href={"#"+topic.id} key={topic.id}>{i+1}. {topic.title}</a>)}</div></div>
   </section>
   {topics.map((topic,i)=><section className="legacyPanel manualTopic" id={topic.id} key={topic.id}>
     <div className="panelTitle"><h2>{String(i+1).padStart(2,"0")}　{topic.title}</h2><button type="button" className="subtleButton" onClick={()=>navigate(topic.target)}>操作画面を開く</button></div>
     <div className="manualPanelBody"><p className="manualPath">{topic.menu}</p><p>{topic.goal}</p>
     <ol className="manualSteps">{topic.steps.map(step=><li key={step}>{step}</li>)}</ol>
     {missing[topic.image] ? <p className="manualNote">画面画像を読み込めませんでした。ページを再読み込みしてください。</p> : <figure className="manualFigure"><a href={"/manual/"+topic.image+".jpg"} target="_blank" rel="noopener noreferrer"><img src={"/manual/"+topic.image+".jpg"} alt={topic.caption} loading="lazy" onError={()=>setMissing(current=>({...current,[topic.image]:true}))}/></a><figcaption>{topic.caption}　<br/><a className="manualImageLink" href={"/manual/"+topic.image+".jpg"} target="_blank" rel="noopener noreferrer">元のサイズで画像を開く</a></figcaption></figure>}
     <div className="manualCompletion"><b>完了の目安</b><p>{topic.done}</p></div>
     {topic.caution && <div className="manualCaution"><b>注意事項</b><p>{topic.caution}</p></div>}
   </div></section>)}
   <section className="legacyPanel manualChecklist"><h2>業務完了チェック</h2><div className="manualPanelBody"><p className="instruction">確認用のチェックリストです。チェック内容は業務データに保存されません。</p>{checklist.map(item=><label key={item}><input type="checkbox"/>{item}</label>)}</div></section>
 </div>;
}
