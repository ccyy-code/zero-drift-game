const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({headless:true});
  try{
    for(const viewport of [{width:1280,height:720},{width:390,height:844}]){
      const context=await browser.newContext({viewport,hasTouch:viewport.width<500,isMobile:viewport.width<500});
      const page=await context.newPage(),errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      await page.addInitScript(()=>{
        if(sessionStorage.seeded)return;
        localStorage.setItem('tf2_ach','{bad');
        localStorage.setItem('tf2_shop_hp','999');
        localStorage.setItem('another_app','keep');
        sessionStorage.seeded='yes';
      });
      await page.goto('http://127.0.0.1:8000',{waitUntil:'domcontentloaded'});
      await page.locator('[data-page=fleet]').click();
      await page.locator('#module').selectOption('armor');
      await page.locator('#fleet .back').click();
      await page.locator('#startBtn').click();await page.waitForTimeout(400);
      assert.equal(await page.locator('#overlay').isVisible(),false);
      assert.match(await page.locator('#hp-label').textContent(),/18/);
      if(viewport.width<500){
        const client=await context.newCDPSession(page);
        const touchPoints=[];
        for(const id of ['dpad-left','fire-btn']){
          const box=await page.locator('#'+id).boundingBox();
          touchPoints.push({id:touchPoints.length+1,x:box.x+box.width/2,y:box.y+box.height/2});
          await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints});
        }
        await page.waitForFunction(()=>parseInt(document.getElementById('fire-btn').textContent)>25);
        await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
        await page.waitForFunction(()=>document.getElementById('fire-btn').textContent.endsWith('s'));
        await page.locator('#skill-btn').tap();
      }else{
        await page.keyboard.press('f');
      }
      await page.waitForFunction(()=>document.getElementById('skill-btn').textContent.endsWith('s'));
      await page.locator('#pause-btn').click();assert.equal(await page.locator('#pause-overlay').isVisible(),true);
      await page.locator('#resumeBtn').click();assert.equal(await page.locator('#pause-overlay').isVisible(),false);
      await page.locator('#pause-btn').click();await page.locator('#pauseMenuBtn').click();
      for(const id of ['endlessBtnMenu','dailyBtn']){
        await page.locator('#'+id).click();await page.waitForTimeout(250);
        assert.equal(await page.locator('#pause-btn').getAttribute('aria-label'),'暂停游戏');
        await page.locator('#pause-btn').click();await page.locator('#pauseMenuBtn').click();
      }
      await page.locator('[data-page=settings]').click();
      page.once('dialog',d=>d.accept());await Promise.all([page.waitForNavigation({waitUntil:'domcontentloaded'}),page.locator('#clearSaveBtn').click()]);
      assert.equal(await page.evaluate(()=>localStorage.getItem('tf2_module')),null);
      assert.equal(await page.evaluate(()=>localStorage.getItem('another_app')),'keep');
      assert.deepEqual(errors,[]);await context.close();
      console.log('PASS browser '+viewport.width+'x'+viewport.height);
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
