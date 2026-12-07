# 充值送活动配置 — 任务清单

- [x] T1 新增迁移 `migrations/20261117000003-create-recharge-activity.js`：创建 `recharge_activity`、`recharge_activity_tier`、`recharge_activity_gift_coupon`、`recharge_activity_gift_times_card`、`recharge_gift_issue_record` 五张表及索引/唯一键，实现 `up/down`。
- [x] T2 新增 5 个 Model 文件：`RechargeActivity`、`RechargeActivityTier`、`RechargeActivityGiftCoupon`、`RechargeActivityGiftTimesCard`、`RechargeGiftIssueRecord`，并在 `src/models/index.ts` 注册导出。
- [x] T3 实现 `src/services/RechargeActivityService.ts`：角色/商户/分店权限校验，创建、编辑（整组替换档位与赠品，赠券/赠次卡非必填）、启停、软删除、列表、详情、C 端门店活动列表，全部校验规则与错误码按 spec 执行。
- [x] T4 新增 `src/controllers/merchant/RechargeActivityController.ts` 与 `src/controllers/app/RechargeActivityAppController.ts`，仅做参数取值与响应包装。
- [x] T5 新增 `src/routes/merchant/rechargeActivity.ts` 与 `src/routes/app/rechargeActivity.ts`，并在 `src/routes/index.ts` 注册。
- [x] T6 编译检查：`npx tsc --noEmit`、`npm run build` 均通过。
- [x] T7 执行迁移并在本地 3309 库实测：创建（含赠券+赠次卡）、各类校验失败场景、分店管理员越权、列表/详情、编辑替换、停用/启用、删除、C 端门店列表 scope 过滤；已清理测试数据并停止临时服务。
- [x] T8 同步文档：`.trae/docs/02-database/05-会员余额域DDL.md`、`.trae/docs/03-api/05-充值活动与充值接口.md`、`.trae/docs/03-api/openapi.yaml`。
