# SurfBrake

Firefox 浏览时间管理扩展。追踪活跃浏览时间，通过两级预算（站点 + 组）约束浏览行为，用递进摩擦（呼吸引导 → 挑战题）阻止越界。

## 项目文档

- `需求分析.md` — 完整需求，含竞品分析、功能列表、验收标准
- `技术方案.md` — 架构设计、数据模型、核心流程、技术选型

## 技术栈

- **框架**: WXT (Firefox MV2, persistent background page)
- **UI**: React 19 + Tailwind CSS 4
- **存储**: Dexie.js (IndexedDB, 时间数据) + browser.storage.local (规则/设置)
- **图表**: Chart.js
- **语言**: TypeScript
- **包管理**: pnpm

## 常用命令

```bash
pnpm dev:firefox          # 开发模式（HMR）
pnpm build --browser firefox  # 生产构建 → .output/firefox-mv2/
pnpm run build:questions  # CSYanKu markdown → assets/questions.json
```

## 签名发布

Unlisted 签名（不上架 AMO，仅供个人安装）：

1. 先升 `package.json` 的 `version`（AMO 拒绝重复版本号）
2. 构建 + 签名：
```bash
pnpm build --browser firefox
npx web-ext sign \
  --source-dir .output/firefox-mv2/ \
  --channel unlisted \
  --api-key "$(grep 'JWT issuer' MozillaAdd-ons-API-JWT-issuer+secret.md | sed 's/.*`\(.*\)`.*/\1/')" \
  --api-secret "$(grep 'JWT secret' MozillaAdd-ons-API-JWT-issuer+secret.md | sed 's/.*`\(.*\)`.*/\1/')"
```
3. 签名产物在 `web-ext-artifacts/*.xpi`
4. Firefox → `about:addons` → 齿轮 → Install Add-on From File → 选 xpi

API 密钥存在项目根目录 `MozillaAdd-ons-API-JWT-issuer+secret.md`（已 gitignore）。

## 架构要点

- **Background 是唯一权威**: 所有计时、预算判定、拦截决策在 background page 完成。Content script 只做展示和汇报，不做决策
- **计时双重模式**: Content script 每秒 tick 并汇报 → background 校验后落盘。参考 sheepzh/timer 的架构
- **覆盖层隔离**: 拦截 UI 注入到 closed Shadow DOM，防止页面 CSS/JS 干扰
- **批量写入**: 每 10 秒写一次 Dexie，崩溃最大丢失 10 秒
- **反规避**: MutationObserver 监听覆盖层移除并重建；background 每 2 秒 ping content script

## 数据流

```
Content Script (1s tick) → background (校验 + 累计) → Dexie (10s 批量写)
                                    ↓
                          Budget Manager (预算判定)
                                    ↓
                    tabs.sendMessage → Content Script (SHOW_SOFT / SHOW_HARD / UNBLOCK)
```

## 消息协议

Content → Background: FOCUS_CHANGE, SOFT_CONTINUE, SOFT_LEAVE, HARD_CHALLENGE_ANSWER, QUERY_STATUS
Background → Content: SHOW_SOFT, SHOW_HARD, CHALLENGE_RESULT, GRANT_PASS, UNBLOCK, PING

## 目录结构

```
src/
├── entrypoints/          # WXT 入口
│   ├── background.ts     # 后台主入口
│   ├── content.ts        # Content Script 主入口
│   ├── popup/            # 工具栏弹窗
│   └── options/          # 配置页面
├── background/           # 后台模块 (timer, budget, rules, storage)
├── content/              # 覆盖层组件 (tsx)
├── options/              # 配置页组件 (tsx)
├── popup/                # 弹窗组件 (tsx)
└── shared/               # 类型、常量、消息定义
```

## 关键设计决策

1. MV2 而非 MV3 — 需要 persistent background page 保证计时连续
2. 站点规则最多归属一个组 — 避免预算归属歧义
3. 放行只解锁当前站点，不解锁整个组 — 防止一次硬门槛解锁所有
4. 自然日重置时间默认凌晨 4:00 — 照顾夜猫子
5. 题库来源 CSYanKu 选择题，构建时预处理为 JSON

## 里程碑

- M1: 活跃时间统计 + 域名规则 + 数据落盘 + Popup 快览
- M2: 组与站点两级预算的配置界面
- M3: 预算判定 + 页面拦截 + 软摩擦
- M4: 硬门槛（三轮呼吸 + 标语 + 挑战题 + 放行）
- M5: 报表

## Git 使用

- 每完成一个里程碑或一组相关修复后立即提交，不要攒着
- commit message 用中文，说明 WHY 而非 WHAT，格式：一行标题 + 空行 + 详细说明
- 功能开发中也可以按逻辑单元拆分提交，保持粒度合理
- 不需要用户提醒才 commit — 代码改完、构建通过就提交

## 编码规范

- 不写注释，除非 WHY 不明显
- 不加多余的错误处理和特性开关
- 所有浏览数据仅本地存储，无任何上报
- 拦截相关逻辑只在 background 决策，content script 只执行展示指令
