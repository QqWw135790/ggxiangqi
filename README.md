# 暮光棋室

一间可以环视的中式书房。夕阳穿过木格窗，照在一局未完的中国象棋上。可以从窗边看晚霞、俯身读棋，也可以转身看书架和挂画。

![临窗视角的棋盘、松树与茶具](public/window.jpg)

## 本地运行

使用 Node.js 22.12 或更新版本，建议使用开启硬件加速且支持 WebGL 2 的浏览器。

```sh
npm ci
npm run dev
```

打开 Vite 输出的地址。运行 `npm run build` 做严格类型检查并构建静态站点，运行 `npm run preview` 预览构建结果。将 `dist/` 中的内容完整托管到静态服务器即可。资源使用相对路径，支持 GitHub Pages 的仓库子路径，无需后端或外部 CDN。

## 操作

| 动作 | 鼠标 | 触屏 | 键盘 |
| --- | --- | --- | --- |
| 环绕棋桌 | 左键拖动 | 单指拖动 | 方向键 |
| 转头环视 | 右键或 Shift + 左键拖动 | 双指同向移动 | Shift + 方向键 |
| 拉近或拉远 | 滚轮 | 双指捏合或展开 | + / − |
| 恢复临窗视角 | 双击画面 | 双击画面 | R 或 Home |

右下角的视角菜单可切换 **临窗、俯瞰棋局、环顾书房**，对应数字键 1、2、3。按 H 隐藏或显示界面。全屏按钮只在浏览器支持时显示。

## 棋局与渲染

- 棋局仅供观赏。程序从初始局面逐步复现中炮过河车对屏风马的一条变化，停在第 18 回合黑方卒１进１后，共 28 枚棋子。完整 ICCS 着法在 `src/board.ts`。
- 使用 Three.js、TypeScript 与 Vite。棋具、盆景、家具和茶具均由几何体构建。窗外采用曲面全景，棋盘与棋子的字、格线和木纹在本地绘制。
- 静态场景缓存投影，触屏设备降低阴影分辨率。开启系统「减少动态效果」或检测到软件渲染时，关闭持续动画和视角过渡，仍可手动调整视角。

## 资源

- 中文题字和棋子使用 [马善政毛笔楷书](https://github.com/googlefonts/mashanzheng) 的字形子集，遵循 [SIL OFL 1.1](public/Brush-OFL.txt)。
- 木材和墙面来自 Poly Haven 的 [Dark Wood](https://polyhaven.com/a/dark_wood)、[Wood Table 001](https://polyhaven.com/a/wood_table_001)、[Brown Planks 03](https://polyhaven.com/a/brown_planks_03) 和 [Plastered Wall 02](https://polyhaven.com/a/plastered_wall_02)，按 [CC0](https://polyhaven.com/license) 授权，转为 WebP 存放。
- 窗外山水为本项目生成的全景图，加载封面由应用实际渲染画面截取。
