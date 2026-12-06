const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({headless:true});
  try{
    for(const viewport of [{width:1280,height:720},{width:390,height:844}]){
      const context=await browser.newContext({viewport,hasTouch:viewport.width<500,isMobile:viewport.width<500});
      const page=await context.newPage(),errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      await page.addInitScript(()=>{localStorage.setItem('tf2_ach','{bad');localStorage.setItem('tf2_shop_hp','999');localStorage.setItem('another_app','keep');});
      await page.goto('http://127.0.0.1:8000',{waitUntil:'domcontentloaded'});
      await page.locator('#startBtn').click();await page.waitForTimeout(400);
      assert.equal(await page.locator('#overlay').isVisible(),false);
      await page.locator('#pause-btn').click();assert.equal(await page.locator('#pause-overlay').isVisible(),true);
      await page.locator('#resumeBtn').click();assert.equal(await page.locator('#pause-overlay').isVisible(),false);
      await page.locator('#pause-btn').click();await page.locator('#pauseMenuBtn').click();
      for(const id of ['endlessBtnMenu','dailyBtn']){
        await page.locator('#'+id).click();await page.waitForTimeout(250);
        await page.locator('#pause-btn').click();await page.locator('#pauseMenuBtn').click();
      }
      page.once('dialog',d=>d.accept());await page.locator('#clearSaveBtn').click();await page.waitForLoadState('domcontentloaded');
      assert.equal(await page.evaluate(()=>localStorage.getItem('another_app')),'keep');
      assert.deepEqual(errors,[]);await context.close();
      console.log('PASS browser '+viewport.width+'x'+viewport.height);
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
