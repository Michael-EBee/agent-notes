# EBee的个人网站

一个记录 AI Agent 使用经历的个人网站。使用 HTML、CSS 和少量原生 JavaScript，无需安装依赖或构建。

## 页面

- `index.html`：首页、最近记录（AI 游戏、MLP 实验）、五项实践入口。
- `notes.html`：文章列表。
- `about.html`：个人介绍。
- `posts/starting.html`：五个项目的总览与详细文章入口。
- `posts/spotify-design.html`、`song-research.html`、`knowledge-base.html`、`engineering-workflow.html`、`game-mod.html`：五篇项目手记。
- [AI 游戏：智能体如何在博弈中学会策略？](posts/ai-game.html)：四章第一人称冒险和 3D 竞速直接使用最终方案。迷宫演化与车队训练可在实验室单独演示。原理实验可对照 Q-Learning 与 SARSA，也可体验奖励漏洞。赛车支持手绘赛道、五代冠军同场竞速和陌生赛道考试。
- [MLP 如何学会奇偶判断？](posts/mlp-parameters.html)：交互式神经网络参数实验，可在浏览器中单步训练网络并观察参数更新。
- `assets/`：手记页面视觉样式、交互实验样式与脚本、网站图标。

现有八篇手记，包括一篇总览、五篇项目回顾与两篇交互式 AI 实验。项目回顾依据本人授权查阅的项目会话与相关材料整理。

- Spotify：依据“简历修改”项目的完整相关讨论及历史简历，区分榜单数据清洗、五项指标与图表产物的历史分析介绍，以及垂类热榜、评分卡和对话式选曲工具的后续方案，文章现已包含业务目标、数据管道、分群评分、AI 工作流、应用架构、合成使用示例、异常恢复和验收标准；示例权重与接口约定标为案例补全，不把推演功能当作已完成部署。
- 歌曲研究：保留固定样本、未确认记录和来源缺口的边界。
- 个人知识库：检索数据仅描述当时固定问题集的验收结果，知识资产化框架不等于真实产品已完成交付。
- 工程工作流：描述历史规则与简化过程，不替代各项目当前仓库的规则。
- 游戏 Mod：基于已归档的 More Enemies 会话。ARK 修复有当时用户实测反馈，后续 Camp2／桥面候选仍未完成同等实机验证；不分发游戏或 Mod 资源。

迷宫对照和赛车实验可分别从 `posts/ai-game.html#compare` 和 `posts/ai-game.html#race-lab` 进入。雷达赛车演示中的冠军对照和考试在训练不足 30 代时会自动补足。考试固定冠军参数，先复跑训练赛道，再测三条对照路线和一条随机山路。用 Node.js 运行 `node --test tests/maze.test.js tests/race.test.js` 可复查引擎结果。

## 雾钟修道院

从[策略学习实验室](posts/ai-game.html#abbey)进入[四章冒险](posts/maze.html)。游戏只呈现定稿关卡，实验参数和旧版训练链接都不会改变正式游戏。

1. 雾钟修道院有 12 个绕墙回路。去三个不同的区域收集铜印，打开北门。首章地图从 11 × 13 庭院离线演化而来，种子 10，第 12 代。集齐铜印并到达北门的最短四向路线从 58 步增加到 66 步。
2. 悬雾断桥由两段必须跳过的断桥和数条石廊连接。注意脚步，木板、积水和奔跑声传得更远。失足后回到断口前。
3. 回声钟楼的西翼、东翼和北侧各有一口钟。依次敲响月、星、日，前两口钟会打开近道，敲错保留已完成的顺序。守钟人会去查钟声和脚步的来源，近道可能被截。
4. 破晓圣堂里，守钟人可穿墙拦截。红圈提前 1.6 秒标出落点，落地后有 0.7 秒不能抓人，冷却 14 秒。取到破晓灯，等守钟人在 12 米内且中间没有墙时举灯，驱散它后从晨曦门逃离。尾声为 16 秒实时 3D 动画，可跳过或重播。

守钟人每章延迟 5 秒出发。巡查时会搜索没走过的支路，只有进入视野且无遮挡才会锁定并转头追击。失去视野后去最后目击处，第二章起能听脚步，第三章起会估计移动方向。首章用固定种子 42、100 轮 Q-Learning 得到的策略选择通往已知线索的路径。感知、搜索、截击和后续章节的寻路由游戏规则控制。被追上回到本章入口，保留已收集的物品和机关进度。

[训练演示](posts/ai-game.html#workshop)沿用 7 × 10 教学地图。演化时交叉、变异墙体，筛选连通性、绕墙回路、两侧分岔和死路，再对比三枚铜印的六种拾取顺序。分数只计算最短四向步数。Q 表预览在所有不同起点和静止目标的组合上测试，追到率不代表玩家被捕率。点选通道可观察追击路线。可将教学地图载入原理实验，单独训练到出口的路线。

WASD 移动，Shift 奔跑，鼠标或方向键环视，空格跳跃，E 互动或举灯，M 查看地图，Esc 暂停。触屏左侧摇杆推满奔跑，右侧滑动环视，点按跳跃或互动。游戏复用随站提供的 Three.js 和许可，使用本地贴图、[脚步实录](assets/maze/footsteps.md)和 Web Audio 音效。进度仅保留在当前页面。

用 `node --test tests/abbey.test.js tests/maze.test.js tests/evolve.test.js tests/hunter.test.js tests/challenge.test.js tests/pursuit.test.js tests/topology.test.js` 可复查地图演化、视听追击、跳跃和四章通关路线。

## 夜航环线

玩家参赛使用 WebGL 追尾视角，可切换 2D。Three.js 0.160.1 在首次进入驾驶视角时从本站加载，许可见 `assets/circuit/vendor/LICENSE`。比赛中车辆按有方向的矩形检测碰撞，擦墙时保留切向速度，正撞后可按 S 倒车。AI 训练与独立评分仍按撞墙淘汰。驾驶音效由 Web Audio 合成，夜航电台在浏览器合成三首原创电子乐，也支持选择本机音频、自动连播和 [ / ] 切歌。导入的歌曲保存在本浏览器的 IndexedDB，播放位置和音量保存在本地。回访时点击播放可续听，不会上传或跨设备同步。

[正式竞速](posts/circuit.html#versus)保留车库、人机竞速、超级跑车杯和性能实测，支持 WASD 直接发车。比赛只使用已保存的最终冠军参数，切换车型或赛道不启动训练。中央街区和极夜大奖赛使用经过完赛验证的跨车型组合，AMG ONE 使用 F80 车手，Divo 使用 DMC-12 车手。

[车队实验室](posts/circuit.html?lab=1#train)保留群体训练、历代冠军大奖赛、单代对照、跨车考试、泛化考试和赛道编辑。自定义赛道与训练进度只保留在当前页面。运行 `node --test tests/circuit.test.js` 可重新训练并核实冠军权重。

## 本地查看

在这个目录运行：

```powershell
python -m http.server 8000 --bind 127.0.0.1
```

打开 <http://127.0.0.1:8000>。按 Ctrl+C 停止服务器。

## 更新文章

1. 复制一篇 `posts/` 中的项目手记（例如 `spotify-design.html`），改成新的英文文件名，例如 `first-agent-task.html`。
2. 修改 `<title>`、描述、日期、文章标题和 `<article>` 正文。保留页面的相对资源路径。
3. 在 `notes.html` 中复制一条 `.archive-entry`，填写新文章链接、日期、标题、简介，并更新文章总数。
4. 在 `index.html` 中更新 `.featured-note` 的链接及内容，指向最新文章；项目入口变化时同步更新首页和关于页。
5. 检查文字、链接及个人信息后提交到网站仓库。GitHub Pages 从 main 分支根目录发布时会自动更新。

文章建议写清：任务背景、与 Agent 的协作过程、验证方式、实际结果、遇到的问题、下一次的改进。区分已完成、进行中和未验证的内容。

## GitHub Pages

仓库建议命名为 `agent-notes`。在仓库 **Settings → Pages** 中选择 **Deploy from a branch → main → /(root)**。保留 `.nojekyll` 文件。

如果使用其他仓库名或账号，需同步调整 `404.html` 的绝对首页地址以及全站 GitHub 个人页链接。

官方说明：https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site

## 线上地址

- 网站：https://michael-ebee.github.io/agent-notes/
- 源码：https://github.com/Michael-EBee/agent-notes
