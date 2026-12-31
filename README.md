# EBee的个人网站

一个记录 AI Agent 使用经历的个人网站。使用 HTML、CSS 和少量原生 JavaScript，无需安装依赖或构建。

## 页面

- `index.html`：首页、最近记录（AI 游戏、MLP 实验）、五项实践入口。
- `notes.html`：文章列表。
- `about.html`：个人介绍。
- `posts/starting.html`：五个项目的总览与详细文章入口。
- `posts/spotify-design.html`、`song-research.html`、`knowledge-base.html`、`engineering-workflow.html`、`game-mod.html`：五篇项目手记。
- [AI 游戏：智能体如何在博弈中学会策略？](posts/ai-game.html)：演化迷宫并训练 AI 追猎者，体验第一人称冒险。原理实验可对照 Q-Learning 与 SARSA，也可体验奖励漏洞。赛车支持手绘赛道、五代冠军同场竞速和陌生赛道考试。
- [MLP 如何学会奇偶判断？](posts/mlp-parameters.html)：交互式神经网络参数实验，可在浏览器中单步训练网络并观察参数更新。
- `assets/`：手记页面视觉样式、交互实验样式与脚本、网站图标。

现有八篇手记，包括一篇总览、五篇项目回顾与两篇交互式 AI 实验。项目回顾依据本人授权查阅的项目会话与相关材料整理。

- Spotify：依据“简历修改”项目的完整相关讨论及历史简历，区分榜单数据清洗、五项指标与图表产物的历史分析介绍，以及垂类热榜、评分卡和对话式选曲工具的后续方案，文章现已包含业务目标、数据管道、分群评分、AI 工作流、应用架构、合成使用示例、异常恢复和验收标准；示例权重与接口约定标为案例补全，不把推演功能当作已完成部署。
- 歌曲研究：保留固定样本、未确认记录和来源缺口的边界。
- 个人知识库：检索数据仅描述当时固定问题集的验收结果，知识资产化框架不等于真实产品已完成交付。
- 工程工作流：描述历史规则与简化过程，不替代各项目当前仓库的规则。
- 游戏 Mod：基于已归档的 More Enemies 会话。ARK 修复有当时用户实测反馈，后续 Camp2／桥面候选仍未完成同等实机验证；不分发游戏或 Mod 资源。

迷宫对照和赛车实验可分别从 `posts/ai-game.html#compare` 和 `posts/ai-game.html#race` 进入。赛车竞速和考试在训练不足 30 代时会自动补足。考试固定冠军参数，先复跑训练赛道，再测三条对照路线和一条随机山路。用 Node.js 运行 `node --test tests/maze.test.js tests/race.test.js` 可复查引擎结果。

## 雾钟修道院

从 [策略学习实验室](posts/ai-game.html#abbey) 进入 [第一人称迷宫](posts/maze.html)，沿北门后的路线连续探索三章。

1. 雾钟修道院沿用 `GridWorldRL.PRESETS.maze.grid` 的经典布局、起点和出口。集齐三枚铜印后开启北门。积水在游戏中减速，在原实验中仍是陷阱。
2. 悬雾断桥有两处断口。保持前进，出现提示时跳过缺口。失足会回到当前断桥前。
3. 回声钟楼需要按门楣上的线索敲钟，再开启晨曦门。敲错时保留已完成的顺序。

也可以从[训练迷宫与追猎者](posts/ai-game.html#workshop)进入[训练挑战](posts/maze.html?seed=42&gen=12&hunt=100)。选代数、训练轮数或换种子时在本机计算，游戏按链接里的同一组参数重建第一章和策略，无需上传或存档。断桥与钟楼保留原关卡。

- 迷宫对墙体布局进行交叉、变异和筛选，保留连通的通道、三处祭坛和至少两个绕墙回路。评分用集齐三印再到北门的最短四向步数。种子 42 从原图的 31 步演化到第 12 代的 45 步。该指标不计积水减速、追击和自由走位。
- 守钟人按自己与玩家的格子组合学习 Q 表。每轮对每组不同位置采样一次合法动作，追到得 1，其余得 0，折扣 0.95。预览追到率以所有静止目标和起点组合计算，不能当作真人玩家的被捕率。点击通道可查看对应追击路线。
- 游戏中守钟人延迟 5 秒出发，每过一个格心按玩家的最新位置选路。可以贴边躲避，或在训练时选择关闭。被追上后回到入口并保留铜印。原理实验可载入同一布局，将积水视为通道，单独训练到出口的路线。临时编辑不改变游戏。

用 WASD 移动，Shift 奔跑，鼠标或方向键环视，空格跳跃，E 互动，M 查看地图，Esc 暂停。触屏用左侧摇杆移动，右侧滑动环视，点按跳跃或互动。暂停后可重新开始本章，进度仅保留在当前页面。游戏复用赛车随站提供的 Three.js 和许可，使用本地贴图、[脚步实录](assets/maze/footsteps.md)和 Web Audio 环境音效。通过下方 HTTP 服务打开页面，运行 `node --test tests/abbey.test.js tests/maze.test.js tests/evolve.test.js tests/hunter.test.js tests/challenge.test.js` 可复查关卡、训练及追击。

## 夜航环线

玩家参赛使用 WebGL 追尾视角，可切换 2D。Three.js 0.160.1 在首次进入驾驶视角时从本站加载，许可见 `assets/circuit/vendor/LICENSE`。比赛中车辆按有方向的矩形检测碰撞，擦墙时保留切向速度，正撞后可按 S 倒车。AI 训练与独立评分仍按撞墙淘汰。驾驶音效由 Web Audio 合成，夜航电台在浏览器合成三首原创电子乐，也支持选择本机音频、自动连播和 [ / ] 切歌。导入的歌曲保存在本浏览器的 IndexedDB，播放位置和音量保存在本地。回访时点击播放可续听，不会上传或跨设备同步。

独立页面 `posts/circuit.html#versus` 支持 WASD 驾驶，`#train`、`#cup`、`#exam`、`#edit` 分别进入训练、大奖赛、泛化考试和编辑器。默认雾岭车队加载种子 2026、48 辆车、变异率 14% 的五代冠军参数。进入训练后用本机车队。运行 `node --test tests/circuit.test.js` 可重新训练并核实冠军权重。自定义赛道与训练进度只保留在当前页面。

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
