# 22: iPad 手测清单

**What to build:** 一份简短的 iPad 手测清单作为文档提交，覆盖自动化测试不碰的部分：安装到主屏、断网打开、选文件、下载备份、横竖屏切换（右轨消失而状态行仍在）、对话框里弹出输入法。逐项记录结果，不通过的项回到对应 ticket。

**Blocked by:** 18 Excel 导入与模板, 20 从备份恢复, 21 PWA 与添加到主屏幕

**Spec:** spec.md「Testing Decisions（不作为测试 seam 的部分）」

**Status:** wontfix

- [x] 清单文档放在仓库里，每项有通过 / 不过与日期
- [ ] 安装：Safari 分享 → 添加到主屏幕 → 从图标打开全屏无地址栏；横幅在安装后不再出现
- [ ] 离线：开飞行模式后从主屏图标打开，六个视图与题目页都能进入，能作答、录入、收藏
- [ ] 文件：导入页选 .pdf / .docx / .xlsx / .doc 各一次；备份页导出到「文件」app，再从「文件」恢复
- [ ] 横竖屏：练习页竖屏没有右轨，标签行的间隔 / 到期 / 对错仍在；横屏右轨出现；对话框弹出时输入法可用、按钮不被遮挡
- [ ] 长列表校对页的 sticky 警示条与题号跳转
- [ ] 不通过的项写成对应 ticket 的备注，不在本张里修

## Comments

- 2026-11-26 · agent：清单文档已生成并合入 `feat/knowledgekeeper-v1`：`docs/ipad-manual-checklist.md`（commit `8ebf2c5 docs: 添加 iPad 手测清单`）。第 1 项「清单就位」已完成。
- **本工单为 `ready-for-human`，保持未关闭**：第 2–7 项必须由人在真实 iPad Safari 上执行并逐项记录「通过 / 不过」、日期、设备 / iPadOS 版本与备注。agent 无法代做，也不伪造结果。
- 不通过的项按文档末尾映射表写回对应工单（02 / 13 / 16 / 17 / 18 / 19 / 20 / 21）的备注，不在本张里修；全部通过后请把本工单 `Status` 改为 `resolved`。
- 2026-11-30 · 用户：没有 iPad 检查环境，只能在 Windows 浏览器测试，iPad 直接交给使用者使用；真机清单无人执行也无人维护。已删除 `docs/ipad-manual-checklist.md` 与配套 `docs/matching-sticky-test-data.md`，并把两份 spec 的 Testing Decisions 改为「开发用浏览器人工核对」。本工单改判 `wontfix`，上面的勾选列表仅作历史记录保留。
