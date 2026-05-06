# PuddingGuardV4

布丁守卫战是一个以布丁为主角的万圣节塔防原型。玩家操控站在国王布丁上方的主角，把不同布丁装填进炮台，长按蓄力后抛射出去：布丁砸中幽灵会触发命中技能，落在国王右侧地面会部署成防御布丁。

## 技术栈

- Vite
- React：游戏主循环、Canvas 渲染、输入和 HUD
- Vue：右侧布丁与幽灵规则图鉴
- TypeScript

## 运行

```bash
npm install
npm run dev
```

构建生产版本：

```bash
npm run build
```

GitHub Pages 本地构建预览：

```bash
VITE_BASE_PATH=/PuddingGuradV4/ npm run build
npm run preview
```

## 部署

项目已配置 GitHub Actions 工作流 `.github/workflows/deploy-pages.yml`。合并到 `main` 后，工作流会：

1. 使用 Node.js 22 安装依赖。
2. 使用 `VITE_BASE_PATH=/${{ github.event.repository.name }}/` 构建 Vite 静态资源。
3. 上传 `dist` 并发布到 GitHub Pages。

也可以在 GitHub Actions 页面手动运行 `Deploy to GitHub Pages` 工作流。

## 玩法

1. 在右侧选择要装填的布丁。
2. 按住战场或“按住蓄力发射”按钮开始蓄力。
3. 松开后布丁沿抛物线飞出，长按越久飞得越远、弧线越高。
4. 布丁砸中敌人时触发子弹技能；落在国王布丁右侧地面时部署为地面布丁。
5. 幽灵碰到国王布丁会直接造成伤害并消失，国王生命归零则失败。

## 布丁

- 焦糖布丁
  - 地面技能：周期性向敌人发射布丁子弹。
  - 子弹技能：造成大范围伤害并震退敌人。
- 奶油布丁
  - 地面技能：周期性产出金币。
  - 子弹技能：造成大范围小伤害并立即生成金币。
- 巧克力布丁
  - 地面技能：周期性增加护盾，最多 3 层。
  - 子弹技能：在地面炸出巧克力泥潭，范围内敌人减速。

## 敌人

- 普通幽灵：近战，普通移动速度。
- 远程幽灵：会吐出口水抛物线攻击。
- 精英幽灵：近战，高生命，移动稍快。
