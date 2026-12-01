import { chromium } from 'playwright';
import fs from 'node:fs/promises';
const catalog=JSON.parse(await fs.readFile('src/data/generated/cn-equipment-catalog.json','utf8'));
const browser=await chromium.launch({headless:true,channel:'msedge'});
try {
  const page=await browser.newPage({viewport:{width:1600,height:1400}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:4197',{waitUntil:'networkidle'});
  await page.locator('[title="查看角色详细配置"]').first().click();
  const panel=page.locator('.native-equipment').first();
  await panel.locator('summary').click();await panel.locator('[aria-label="武器装备"]').waitFor();
  const labels={2:'上装',3:'下装',4:'耳饰',5:'戒指'},chosen=[];
  for(const [type,label] of Object.entries(labels)) {
    const item=catalog.tables.accessory.find(i=>i.setId===14&&i.type===Number(type));
    chosen.push(item.id);await panel.locator(`[aria-label="${label}装备"]`).selectOption(String(item.id));
  }
  const text=await panel.innerText();
  if(!text.includes('隙间锐影')||!text.includes('触发已支持，需三测事件数据')||errors.length) throw new Error(JSON.stringify({text,errors}));
  await panel.screenshot({path:'work/cb3-cn-0306/cn-four-piece-ui.png'});
  await fs.writeFile('work/cb3-cn-0306/cn-four-piece-ui-validation.json',JSON.stringify({chosen,text,errors,passed:true},null,2));
  console.log({chosen,errors,passed:true});
} finally {await browser.close();}
