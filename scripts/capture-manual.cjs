const {chromium}=require('playwright');
const fs=require('fs');
fs.mkdirSync('public/manual',{recursive:true});
(async()=>{
const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
const page=await browser.newPage({viewport:{width:1920,height:1200},deviceScaleFactor:1.5});
page.on('pageerror',e=>console.log('PAGE ERROR',e.message));
const branch={id:'b1',name:'サンプル 蓮田営業所'},customer={id:'c1',name:'サンプル 松宮商店'},supplier={id:'s1',name:'サンプル ガスメーカー'},owner={id:'o1',name:'サンプル 自社'},gas={id:'g1',name:'サンプル 酸素'},inspection={id:'i1',name:'サンプル 検査所'};
const containers=Array.from({length:4},(_,i)=>({id:'v'+i,serial_number:'DEMO-000'+(i+1),management_number:'M-000'+(i+1),barcode:'DEMO-BC-000'+(i+1),container_type:'酸素',container_form:'単瓶',status:i===1?'on_loan':'in_stock',condition:'normal',capacity_value:7,capacity_unit:'m³',pressure_test_due_month:'2027-02-01',branches:i===1?null:branch,customers:i===1?customer:null,container_owners:owner,gas_types:gas}));
const batch={id:'demo-batch',source_filename:'サンプル_ハンディ実績.csv',created_at:'2026-11-25T00:00:00Z',total_rows:2,applied_rows:1,error_rows:1,status:'applied'};
const raw={処理日:'2026-11-25',処理区分:'出荷',バーコード:'DEMO-BC-0002',営業所:branch.name,顧客:customer.name,仕入先:'',伝票番号:'DEMO-001',備考:'',ガス種:gas.name,容量:'7',容量単位:'m³',実充填量:'7.2',実充填量単位:'m³',occurredOn:'2026-11-25',action:'出荷',barcode:'DEMO-BC-0002',branchName:branch.name,customerName:customer.name,supplierName:'',referenceNumber:'DEMO-001',gasName:gas.name,capacityValue:'7',capacityUnit:'m³',actualFillValue:'7.2',actualFillUnit:'m³',note:''};
const importRows=[{lineNumber:2,barcode:'DEMO-BC-0001',occurredOn:'2026-11-25',action:'出荷',status:'applied',error:null,raw:{...raw,barcode:'DEMO-BC-0001'}},{lineNumber:3,barcode:raw.barcode,occurredOn:raw.occurredOn,action:'出荷',status:'error',error:'現在の状態が貸出中のため出荷できません。',raw}];
const billing={billingMonth:'2026-11-01',items:[{loanId:'l1',containerId:'v1',containerSerialNumber:'DEMO-0002',managementNumber:'M-0002',customerId:customer.id,customerName:customer.name,deliveredOn:'2026-07-01',recoveredOn:null,billableDays:30,amountYen:580,calculated:false,calculatedAt:null}],summary:{count:1,pending:1,calculated:0,amountYen:580}};
const candidate={id:1,lineNumber:2,deliveredOn:'2026-11-25',referenceNumber:'DEMO-001',customer:customer.name,branch:branch.name,serialNumber:'DEMO-0001',gasName:gas.name,quantity:7.2,unit:'m³',productCode:'DEMO-O2',productName:'サンプル 酸素',supplier:supplier.name,saleUnitPrice:500,purchaseUnitPrice:300,note:'',confirmed:false,confirmedAt:null,suggestion:{productCode:'DEMO-O2',productName:'サンプル 酸素',supplier:supplier.name,unit:'m³',saleUnitPrice:500,purchaseUnitPrice:300,source:'master',warnings:[]},quantitySuggestion:null,actualFillSuggestion:{quantity:7.2,unit:'m³',source:'ハンディCSV',standardQuantity:7,differsFromStandard:true},actualFillWarning:null,quantitySource:'actual_fill',quantityReason:'ハンディ実績を確認',quantityRuleId:null};
await page.route('**/api/**',async route=>{
 const url=new URL(route.request().url());let data={};
 switch(url.pathname){
 case '/api/ledger': data={containers,masters:{branches:[branch],customers:[customer],suppliers:[supplier],owners:[owner],gases:[gas],inspections:[inspection]}};break;
 case '/api/container-history':data={history:[{id:2,containerId:'v1',containerSerialNumber:'DEMO-0002',managementNumber:'M-0002',occurredOn:'2026-11-25',action:'delivered',actionLabel:'出荷',from:'営業所',to:'得意先',customer:customer.name,supplier:'',handledBranch:branch.name,gasName:gas.name,ownerName:owner.name,ownerKind:'自社瓶',capacity:'7m³',source:'CSV',registeredAt:'2026-11-25',sequenceError:'出荷前の入荷がありません。'},{id:1,containerId:'v1',containerSerialNumber:'DEMO-0002',managementNumber:'M-0002',occurredOn:'2026-11-25',action:'received',actionLabel:'入荷',from:'仕入先',to:'営業所',customer:'',supplier:supplier.name,handledBranch:branch.name,gasName:gas.name,ownerName:owner.name,ownerKind:'自社瓶',capacity:'7m³',source:'CSV',registeredAt:'2026-11-25',sequenceError:null}]};break;
 case '/api/handheld-imports':data={rows:importRows,importId:batch.id,applied:1,errors:1};break;
 case '/api/handheld-reconciliation':data=url.searchParams.has('importId')?{batch,rows:[{id:1,lineNumber:2,action:'delivered',barcode:'DEMO-BC-0001',serialNumber:'DEMO-0001',occurredOn:'2026-11-25',status:'applied',customer:customer.name,supplier:supplier.name,branch:branch.name,referenceNumber:'DEMO-001',gasName:gas.name,capacity:'7',capacityUnit:'m³',error:null,issues:[],decision:'unreviewed',note:'',checkedAt:null}],finalized:null,summary:{applied:1,errors:1,matched:0,held:0,unreviewed:1}}:{batches:[batch]};break;
 case '/api/sales-candidates':data=url.searchParams.has('importId')?{batch,candidates:[candidate],summary:{total:1,confirmed:0,pending:1,totalSalesYen:0}}:{batches:[{...batch,finalizedAt:'2026-11-25T09:00:00Z'}]};break;
 case '/api/sales-masters':data={gases:[],customers:[],suppliers:[],owners:[],products:[],prices:[],quantities:[]};break;
 case '/api/sales-price-history':data={history:[],note:'サンプル：過去の確認記録なし'};break;
 case '/api/usage-charges':data=billing;break;
 case '/api/operations':data=route.request().method()==='POST'?{session:{id:'demo-stocktake'}}:{inventory:{expected:3,scanned:2,missing:[containers[2]],unexpected:[{container_id:'v1',containers:containers[1]}]}};break;
 case '/api/monthly-reports':data={month:'2026-11',snapshotNote:'サンプル表示：在庫は現在の台帳状況です。',inventoryTotal:3,inventory:[{owner:owner.name,branch:branch.name,gas:gas.name,count:3}],alerts:[{serialNumber:'DEMO-0001',managementNumber:'M-0001',branch:branch.name,due:'2027-02',kind:'期限接近'}],inventorySessions:[{id:'demo-stocktake',branch:branch.name,countedOn:'2026-11-30',status:'closed',expected:3,scanned:2,missing:1,unexpected:1}]};break;
 }
 await route.fulfill({json:data});
});
const pause=()=>page.waitForTimeout(250);
const nav=async name=>{await page.locator('.legacySidebar').getByRole('button',{name,exact:true}).click();await pause();};
// Capture the entire relevant UI, not the visible fragment of a scrollable table.
// These CSS adjustments are local to the isolated screenshot browser.
const shot=async(name,selector)=>{
 await pause();
 const style=await page.addStyleTag({content:`
 .legacyLayout{max-width:none!important;grid-template-columns:210px minmax(0,1fr)!important}
 .legacyMain{width:100%!important;max-width:none!important;padding:24px 30px 32px!important}
 .singleColumn{width:100%!important;max-width:none!important}
 .twoColumns{grid-template-columns:minmax(0,1fr)!important}
 .legacyMain .legacyPanel,.legacyMain .importDetails,.legacyMain .tableWrap{overflow:visible!important;max-height:none!important}
 .legacyMain .tableWrap{max-width:100%!important}
 .legacyMain table{width:100%!important;min-width:0!important;table-layout:auto!important}
 .legacyMain th,.legacyMain td{white-space:normal!important;overflow-wrap:anywhere!important;word-break:normal!important}
 .legacyMain .salesEditPanel,.legacyMain .salesEditGrid,.legacyMain .reconciliationActions{min-width:0!important}
 .legacyHeader,.legacySidebar{position:static!important}
 .legacyMain .networkActivityIndicator{display:none!important}
 `});
 try{
  await page.evaluate(()=>document.fonts.ready);
  const locator=selector?page.locator(selector).first():page.locator('.legacyMain');
  await locator.waitFor({state:'visible'});
  const bounds=await locator.evaluate(el=>{const r=el.getBoundingClientRect();const outside=[...el.querySelectorAll('table,button,input,select,textarea')].filter(x=>{const b=x.getBoundingClientRect();return b.width>0&&b.height>0&&(b.right>r.right+2||b.left<r.left-2||b.bottom>r.bottom+2||b.top<r.top-2)});return {width:r.width,height:r.height,overflow:outside.map(x=>x.tagName+':'+(x.textContent||'').slice(0,35))};});
  if(bounds.overflow.length)throw new Error(name+' clipped controls: '+JSON.stringify(bounds));
  await locator.screenshot({path:'public/manual/'+name+'.jpg',type:'jpeg',quality:90,timeout:20000,animations:'disabled'});
  console.log('CAPTURE',name,JSON.stringify(bounds));
 }finally{await style.evaluate(el=>el.remove());}
};
await page.goto('http://127.0.0.1:3000',{waitUntil:'networkidle',timeout:90000});
await page.locator('.legacySidebar').waitFor();
await nav('容器移動入力');await page.locator('[name=containerText]').fill('DEMO-0001');await page.locator('[name=occurredOn]').fill('2026-11-25');await shot('daily');
await nav('容器台帳照会');await shot('ledger');
await nav('容器移動履歴照会');await page.locator('.legacyMain').getByLabel('容器',{exact:true}).fill('DEMO-0002');await page.getByRole('button',{name:'履歴を表示',exact:true}).click();await pause();await page.getByRole('button',{name:'順序確認',exact:true}).first().click();await page.locator('.historyOrderPanel').waitFor();await shot('history');
await nav('ハンディ取り込み');await page.locator('input[name=file]').setInputFiles({name:'サンプル.csv',mimeType:'text/csv',buffer:Buffer.from('処理日,処理区分,バーコード\n2026-11-25,出荷,DEMO-BC-0001')});await page.locator('select[name=mode]').selectOption('apply');await page.getByRole('button',{name:'CSV処理',exact:true}).click();await pause();await page.getByRole('button',{name:'訂正',exact:true}).click();await shot('handheld','.singleColumn > .legacyPanel');await shot('reconciliation','.reconciliationPanel');
await nav('耐圧検査');await shot('inspection');
await nav('営業所 棚卸');await page.locator('[name=branchId]').fill(branch.name);await page.locator('[name=countedOn]').fill('2026-11-30');await page.getByRole('button',{name:'棚卸を開始',exact:true}).click();await pause();await page.getByRole('button',{name:'差異を更新',exact:true}).click();await shot('stocktake');
await nav('使用料計算');await page.locator('.billingMonthSelect').selectOption('2026-11');await page.getByRole('button',{name:'使用料一覧を表示',exact:true}).click();await shot('billing');
await nav('請求・販売管理連携デモ');await page.getByRole('button',{name:'請求書プレビューを表示',exact:true}).click();await shot('invoice');
await nav('売上候補確認');await page.getByRole('button',{name:'確定済み取込を読み込む',exact:true}).click();await pause();await page.locator('.salesBatchSelect select').selectOption(batch.id);await pause();await page.getByRole('button',{name:'入力・確認',exact:true}).click();await shot('sales','.salesCandidatePanel');
await nav('月次処理・帳票');await page.getByRole('button',{name:'月次データを表示',exact:true}).click();await shot('monthly');
await nav('マスタ一覧');await shot('masters');
await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
