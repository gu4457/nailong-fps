# 奶龙突击队 · 运输船（网页版 3D 第一人称射击）

单文件、离线可运行的 Three.js 卡通 FPS 小游戏：**3 张地图**（彩虹运输船 / 糖果码头 / 极地冰堡）、**3 种模式**（团队竞技 / 奶瓶争夺战 / 生化感染）、4 把武器 + 匕首、手榴弹、奶龙翻滚、可破坏木箱油桶、动态平衡人机强度。

## 在线游玩

部署到 GitHub Pages 后直接打开：`https://<你的用户名>.github.io/nailong-fps/`

也可以直接下载 `index.html`（或 `奶龙突击队-运输船.html`）双击本地打开，无需联网。

## 操作

| 按键 | 功能 | 按键 | 功能 |
| --- | --- | --- | --- |
| W A S D | 移动 | 鼠标 | 瞄准 |
| 鼠标左键 | 开火 | 鼠标右键 | 机瞄 / 开镜（狙击枪） |
| F | 奶龙翻滚 | G | 手榴弹 / 僵尸扑击 |
| R | 装填 | 1 2 3 4 | 切换武器（泡泡枪 / 霰弹枪 / 狙击枪 / 匕首） |
| 空格 | 跳跃 | Shift | 冲刺 |
| ESC | 暂停 | M | 静音 |

## 项目结构

```
index.html            # 构建产物（GitHub Pages 入口，与中文名成品一致）
奶龙突击队-运输船.html  # 构建产物（本地双击用，已加入 .gitignore）
build.mjs             # 打包脚本：内联 CSS / Three.js / 全部 JS 模块为单文件
src/
  template.html       # 页面骨架与 UI
  style.css           # 全部样式
  js/
    00-utils.js       # 配置、武器数值、难度、音效
    10-textures.js    # 程序化 canvas 纹理
    20-world.js       # 场景、三张地图、物理、寻路、主题
    30-nailong.js     # 奶龙角色 / 僵尸 / 武器视图模型
    40-effects.js     # 粒子、命中特效、飘字
    45-fun.js         # 拾取物、翻滚、手榴弹、空投
    46-objective.js   # 奶瓶争夺战
    47-bio.js         # 生化感染玩法与僵尸 AI
    48-destruct.js    # 可破坏木箱 / 油桶
    49-balance.js     # 动态平衡（橡皮筋机制）
    50-game.js        # 主循环、HUD、输入、小地图、菜单
vendor/three.min.js   # Three.js r149
```

## 重新构建

```bash
node build.mjs
```

会同时生成 `奶龙突击队-运输船.html` 和 `index.html`。改完源码后重新构建、提交并推送即可自动更新线上页面。

## 技术说明

- 纯前端静态页面，无后端、无外部请求，全部资源内联在单个 HTML 中（约 970 KB）。
- 使用 Three.js r149 的卡通渲染 + 描边风格，纹理全部由 Canvas 程序化生成。
- 部署于 GitHub Pages（`main` 分支根目录，`.nojekyll` 跳过 Jekyll 处理）。
