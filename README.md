# 暮光棋室

[下载安卓正式版](https://github.com/QqWw135790/ggxiangqi/releases/latest/download/ggxiangqi.apk) · [Android 编译与签名说明](android/README.md)

一间可以环视的中式书房。夕阳穿过木格窗，照在一局未完的中国象棋上。可以从窗边看晚霞、俯身读棋，也可以点棋盘靠近，和朋友或 Bot 从初始局面开始对弈。

![临窗视角的棋盘、松树与茶具](public/window.jpg)

## 本地运行

使用 Node.js 22.12 或更新版本，建议使用开启硬件加速且支持 WebGL 2 的浏览器。

```sh
npm ci
npm run dev
```

打开 Vite 输出的地址。运行 `npm run build` 做严格类型检查并构建静态站点，运行 `npm run preview` 预览构建结果。将 `dist/` 中的内容完整托管到静态服务器即可。资源使用相对路径，支持 GitHub Pages 的仓库子路径，无需后端或外部 CDN。

## 操作

Android 8.x 和旧版 WebView 默认显示轻量模式，直接点「开始对弈」就能下棋。轻量模式使用可拖动的窗景和二维棋盘，与 3D 模式共用棋规和棋子图案。支持 WebGL 2 时可以点「尝试 3D 棋室」。旧内核只允许内置引擎，详情见 [Android 兼容说明](android/README.md)。

| 动作 | 鼠标 | 触屏 | 键盘 |
| --- | --- | --- | --- |
| 环绕棋桌 | 左键拖动 | 单指拖动 | 方向键 |
| 转头环视 | 右键或 Shift + 左键拖动 | 双指同向移动 | Shift + 方向键 |
| 拉近或拉远 | 滚轮 | 双指捏合或展开 | + / − |
| 恢复临窗视角 | 双击画面 | 双击画面 | R 或 Home |

右下角的视角菜单可切换 **临窗、俯瞰棋局、环顾书房**，对应数字键 1、2、3。按 H 隐藏或显示界面。全屏按钮只在浏览器支持时显示。

## 开始对弈

在棋室点棋盘、用滚轮拉近或用双指放大。靠近后点「开始对弈」，镜头会平滑移到棋盘上方。也可直接从右上角「设置」开局。观景时展示中炮过河车对屏风马第 18 回合的中盘，开局后恢复标准 32 子。

在 Android Chrome 中，单指轻点选子，再点交叉点落子。棋盘会随横竖屏切换调整。对局中锁定镜头，金圈为选子，绿色圆点为可走位置，红圈为可吃的子或被将军的将帅。「设置 → 规则引擎」可关闭合法落点或上一步标记。

| 模式 | 行棋和悔棋 |
| --- | --- |
| 人机对战 | 默认执红，对手为 **gpt 6.2 astra**。执黑时自动翻转棋盘。悔棋退回到最近一次玩家决策前，包括撤销对手的应答。 |
| 人人对战 | 同设备轮流走棋，悔棋退一手。 |
| Bot 对战 | 红黑双方可分别选引擎，自动轮流落子。悔棋退一手并暂停，点「继续」恢复。 |

玩家默认不限时，可设每步 5–120 秒。Bot 默认每步 2 秒，可设 0.5–60 秒。暂停、切到后台或进入设置时中止搜索。继续时沿用这手剩余时间，Bot 重新搜索。更改模式、引擎或时限后重新开局生效。局面、设置和外部 Bot 仅在当前页面保留。

### 棋规和裁决

- 主线程用 `src/rules.ts` 生成合法着法，复核双方所有落子。限制九宫、过河、马腿、象眼、炮架、照面和送将。被将必须应将，将死和困毙均判负。
- 重复局面采用与内置 Bot 相同的判例。棋形和行棋方相同，第三次出现时，先判单方长将负，再判单方长捉负，其余判和。长捉跟踪同一枚棋子，要求非将军着中移动的棋子持续新攻同一个无合法保护的目标。将帅、兵卒不算捉子者，未过河兵卒不算被捉目标。
- 连续 120 手未吃子，或双方仅剩将帅、士、象时判和。超时、Bot 运行出错或返回非法着法均判当前方负，不替它随机落子。

## 导入 JavaScript Bot

进入「设置 → Bot API」，选择一个自包含的 UTF-8 `.js` 或 `.mjs` 模块（最多 2 MiB）。在「对弈」确认执棋方后开局。示例见 [example-bot.js](public/example-bot.js)。

```js
export function chooseMove(position) {
  const captures = position.legalMoves.filter(m => position.board[m.to] !== null)
  return captures[0] ?? position.legalMoves[0]
}
```

Xiangqi Arena Bot API v1 的参数与返回值在 `src/bot.ts` 和 `src/rules.ts` 中定义。返回 `{ from, to }` 或能在沙箱内完成的 Promise。

| 字段 | 约定 |
| --- | --- |
| version | 固定为 1 |
| board | 90 项数组，红方视角从左上至右下逐行编号。a9 为 0，i0 为 89。空位为 null，K A E H R C P 对应帅仕相马车炮兵，红方大写，黑方小写。翻转视角不改变编号。 |
| turn / check | 当前执棋方 `red` 或 `black`，以及是否被将军 |
| legalMoves | 当前合法着法数组。from 和 to 均为 0–89 的整数。 |
| history | 已走各手的 from、to、piece、captured（空为 null）、check（该手是否将军） |
| timeLimitMs | 本手剩余的毫秒预算，包含外部模块求值。建议预留返回时间。 |

每手创建一个独立 Web Worker。内置引擎作为随包模块运行，外部源码仅交给 Worker 中的 QuickJS WebAssembly 虚拟机解释，使用 64 MiB 虚拟机内存限额和 512 KiB 栈限额。不向外部脚本提供模块加载器、网络、宿主计时器、DOM、文件或存储接口。可用 `performance.now()` 估计用时。只传入棋局副本，结果在沙箱内收缩为坐标，再由主线程验证。每手结束、取消或超时销毁 Worker。宿主包装器启动另限 15 秒。

## 测试与渲染

使用 Node.js 24 可直接执行以下检查。首次运行浏览器测试前安装 Chromium，或设置 `CHROMIUM_PATH` 指向现有 Chromium 可执行文件。

```sh
npx playwright install chromium
npm test
npm run build
```

- `npm run test:unit` 检查开局前三层合法走法、棋规裁决、悔棋、竞态、计时和相机投影。
- `npm run test:browser` 在 Chromium 中检查真实 Worker、脚本隔离、异常与超时，以及 Android 触控模拟下的完整对弈流程。
- 棋室使用 Three.js、TypeScript 和 Vite。棋具、盆景、家具和茶具由几何体构建，窗外采用曲面全景。对局按棋位更新棋子实例、接触阴影和投影。开启「减少动态效果」或检测到软件渲染时，镜头直接切换并停用持续动画。

## 资源

- 中文题字和棋子使用 [马善政毛笔楷书](https://github.com/googlefonts/mashanzheng) 的字形子集，遵循 [SIL OFL 1.1](public/Brush-OFL.txt)。
- 木材和墙面来自 Poly Haven 的 [Dark Wood](https://polyhaven.com/a/dark_wood)、[Wood Table 001](https://polyhaven.com/a/wood_table_001)、[Brown Planks 03](https://polyhaven.com/a/brown_planks_03) 和 [Plastered Wall 02](https://polyhaven.com/a/plastered_wall_02)，按 [CC0](https://polyhaven.com/license) 授权，转为 WebP 存放。
- 窗外山水为本项目生成的全景图，加载封面由应用实际渲染画面截取。
