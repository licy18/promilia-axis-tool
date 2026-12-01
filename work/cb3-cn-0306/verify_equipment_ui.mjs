import { chromium } from 'playwright';
import fs from 'node:fs/promises';
const browser=await chromium.launch({headless:true,channel:'msedge'});
try {
  const page=await browser.newPage({viewport:{width:1600,height:1100}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:4197',{waitUntil:'networkidle'});
  await page.locator('[title="查看角色详细配置"]').first().click();
  await page.getByTestId('workbench-team-loadout-panel').waitFor();
  const open=async()=>{
    const native=page.locator('.native-equipment').first();
    if(!(await native.getAttribute('open'))) await native.locator('summary').click();
    await native.locator('[aria-label="武器装备"]').waitFor();
    return native;
  };
  let native=await open();
  const id=await native.locator('[aria-label="武器装备"] option').nth(1).getAttribute('value');
  await native.locator('[aria-label="武器装备"]').selectOption(id);
  await native.locator('[aria-label="武器品质"]').selectOption('5');
  const level=await native.locator('[aria-label="武器强化"] option').last().getAttribute('value');
  await native.locator('[aria-label="武器强化"]').selectOption(level);
  await native.locator('[aria-label="武器品阶"]').selectOption('1');
  await native.screenshot({path:'work/cb3-cn-0306/cn-equipment-skills-ui.png'});
  await page.getByRole('button',{name:'保存',exact:true}).click();
  await page.reload({waitUntil:'networkidle'});
  await page.locator('[title="查看角色详细配置"]').first().click();
  native=await open();
  const saved={id:await native.locator('[aria-label="武器装备"]').inputValue(),
    quality:await native.locator('[aria-label="武器品质"]').inputValue(),
    grade:await native.locator('[aria-label="武器品阶"]').inputValue(),
    level:await native.locator('[aria-label="武器强化"]').inputValue()};
  if(saved.id!==id||saved.quality!=='5'||saved.grade!=='1'||saved.level!==level||errors.length) throw new Error(JSON.stringify({saved,expected:{id,level},errors}));
  const report={url:page.url(),saved,errors,passed:true};
  await fs.writeFile('work/cb3-cn-0306/cn-equipment-skills-ui-validation.json',JSON.stringify(report,null,2));
  console.log(report);
} finally {await browser.close();}
