# 零界巡航 V6 · 深空异变

HTML5 Canvas 射击游戏。保留普通、无尽、每日挑战、商店、战机、成就及本地存档。

## 运行
直接打开 index.html，或在项目根目录执行 `python -m http.server 8000` 并访问 http://localhost:8000。无需构建、后端或运行时 npm 依赖。界面使用系统字体。

鼠标/触屏拖动或 WASD/方向键移动，自动射击，长按蓄力后释放，Q/E 炸弹，F 战机技能，R 终极炮，Esc 暂停。移动端可同时按住方向和蓄力。设置可调节特效、震动、声音，支持导出和恢复 JSON 存档。

## 巡航
普通模式有 15 关，每三关切换一个星域。清剿需要足够击杀，生存和穿越需要坚持到倒计时结束。追击和要塞可优先摧毁标记目标，护送成功额外获得金币。蜂巢母舰和最终首领的侧炮可单独击毁。

每次过关可三选一，强化持续到本局结束。标准战机每次可重抽一次。暂停可查看当前强化，战绩页提供组合进化说明。机库可切换战机、研发技能冷却和选择出击模块。

## 结构
- index.html：页面与 HUD
- css/style.css：样式
- js/core.js：60 Hz 固定步长、局内调度器、随机数、空间网格
- js/storage.js：兼容原有 tf2_ 存档、校验和内存回退
- js/config.js：难度、战机、武器、商店、敌人与成就配置
- js/visuals.js：星域背景、战机、敌机和弹体缓存
- js/game.js：游戏实体、系统、渲染及界面整合（仍为一个闭包，后续可逐步拆分）
- tests/regression.cjs：无依赖模拟 DOM 回归检查
- tests/browser.cjs：Playwright 桌面/移动视口冒烟测试

## 测试
Node.js 22：`node tests/regression.cjs`。
浏览器测试需先运行本地 HTTP 服务，再执行：
```sh
npm install --no-save --no-package-lock playwright@1.56.1
npx playwright install chromium
node tests/browser.cjs
```
GitHub Actions 在 push/PR 执行语法、回归和浏览器检查。

## 设计说明
游戏逻辑以 60 Hz 更新，暂停冻结局内任务，退出或重开清空任务。每日挑战使用本地日期种子，游戏随机与纯视觉随机分离；相同种子、尺寸、难度、升级与输入才可期望一致轨迹，不提供线上排行榜或防作弊。存档仍采用浏览器本地存储；不可访问时暂存于内存，刷新后可能丢失；清档只删除 tf2_ 前缀键。现有视觉与玩法保留，避免全面重写。
