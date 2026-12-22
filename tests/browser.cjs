const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({headless:true});
  try{
    for(const [width,height,touch] of [[1280,720,false],[390,844,true],[820,1180,true],[320,568,true]]){
      const viewport={width,height};
      const context=await browser.newContext({viewport,hasTouch:touch,isMobile:touch,deviceScaleFactor:touch?2:1});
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
      async function checkLayout(){
        assert.equal(await page.locator('#mobile-controls').isVisible(),touch);
        const layout=await page.evaluate(()=>{
          const rect=id=>document.getElementById(id).getBoundingClientRect();
          const canvas=document.querySelector('#c');
          const controls=['pause-btn','hiVal','hp-bar','weapon-display','bombs-display','dpad-left','dpad-right','dpad-up','dpad-down','skill-btn','fire-btn','ult-btn','bomb-btn','dash-btn'];
          const errors=[];
          for(const [index,id] of controls.entries()){
            const box=rect(id);
            if(!box.width)continue;
            if(box.left<0||box.top<0||box.right>innerWidth||box.bottom>innerHeight)errors.push(id+' clipped');
            for(const other of controls.slice(index+1)){
              const next=rect(other);
              if(next.width&&box.left<next.right&&box.right>next.left&&box.top<next.bottom&&box.bottom>next.top)errors.push(id+' overlaps '+other);
            }
          }
          if(canvas.width*canvas.height>1810000)errors.push('canvas too large');
          return errors;
        });
        assert.deepEqual(layout,[]);
      }
      await checkLayout();
      if(touch){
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
      await page.setViewportSize(touch?{width:height,height:width}:{width:2560,height:1440});
      await page.waitForTimeout(150);
      await page.locator('#resumeBtn').click();assert.equal(await page.locator('#pause-overlay').isVisible(),false);
      await checkLayout();
      if(touch){
        await page.locator('#dash-btn').tap();
        await page.waitForFunction(()=>Number(document.querySelector('#dash-btn').textContent)>0);
        await page.locator('#bomb-btn').tap();
        await page.waitForFunction(()=>document.querySelector('#bombs-display').textContent.endsWith('2'));
      }
      await page.setViewportSize(viewport);
      await page.waitForTimeout(150);
      await checkLayout();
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
