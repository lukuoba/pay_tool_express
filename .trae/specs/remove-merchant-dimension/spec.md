# 去除商户维度（门店单一主体）Spec

## Why
当前系统以「商户(merchant)」为经营主体，下设总店/分店，会员与各类资产按 `(merchant_id, user_id)` 归属。业务实际只需要「门店」这一层：门店平级、无总店/分店、无总公司概念，会员/储值/次卡/券只属于单个门店。因此去除 `merchant` 维度，把归属、联系人、状态等下沉到 `store`，所有数据直接挂在门店上。

## 已确认决策
1. **merchant 表**：删除，字段（owner_type/owner_id 代理商归属、contact_name、contact_phone、status）下沉到 `store`。
2. **门店管理员角色**：门店老板(STORE_OWNER) + 门店员工(STORE_STAFF)，无跨店管理员、无商户级管理员。
3. **会员归属粒度**：`(store_id, user_id)` 唯一，余额/次卡/券不跨店通用。
4. **数据迁移**：项目新建，重建库——直接修改迁移文件定义，重新 `db:migrate`，不保留旧数据。

## 命名策略（控制改动面）
- 表名 / 模型类名 / 文件名 **保持不变**（`merchant_admin`、`merchant_salesperson`、`merchant_member`、`merchant_member_card`），仅字段与语义去 merchant 化，避免大规模 import 与路由路径改动。
- `Merchant` 模型与 `merchant` 表 **物理删除**。
- `principalType` 保持 `'MERCHANT_ADMIN'` 不变（token 结构稳定），但 `resolveRole` 改为返回 `STORE_OWNER` / `STORE_STAFF`；旧 `MERCHANT_OWNER` / `MERCHANT_SUB_ADMIN` 角色废弃。
- 路由路径前缀 `/merchant`、`/admin` 暂保持不变，仅内部逻辑去 merchant 化，前端路径不受影响。

## What Changes
- **BREAKING**：`merchant` 表删除；`store` 去掉 `merchant_id` / `is_head_store`，新增 `owner_type` / `owner_id` / `contact_name` / `contact_phone`。
- **BREAKING**：`merchant_admin` 去掉 `merchant_id`，`store_id` 改为必填(>0)，`is_owner` 语义改为「1门店老板 0门店员工」，移除「商户级(store_id=0)」概念。
- **BREAKING**：`merchant_salesperson` 字段 `merchant_id` → `store_id`，代理商归属门店。
- **BREAKING**：所有业务表移除 `merchant_id` 列：`product` / `coupon` / `member_coupon` / `coupon_use_record` / `member_times_card` / `times_card_flow` / `times_card_refund_record` / `recharge_activity` / `recharge_gift_issue_record` / `verify_code`。
- **BREAKING**：`merchant_member` 唯一键 `(merchant_id, user_id)` → `(store_id, user_id)`；`merchant_member_card` 唯一键 `merchant_id` → `store_id`。
- **BREAKING**：JWT payload 移除 `merchantId`；所有 `req.user.merchantId` 引用改为 `req.user.storeId`。
- **BREAKING**：`resolveRole` 废弃 `MERCHANT_OWNER` / `MERCHANT_SUB_ADMIN`，新增 `STORE_OWNER` / `STORE_STAFF`；`withScope` 移除 `merchantField` 分支，门店管理员一律按 `store_id` 过滤；代理商按归属 `store_id` 集合过滤。
- **BREAKING**：`recharge_activity.scope_type` 去掉 `MERCHANT`(1) 取值，仅保留 `STORE`(指定门店)；`recharge_activity_store` 关联不变。
- 开店流程：不再创建 merchant + 总店，改为直接创建 store + 门店老板 + 代理商归属关系。
- 文档全面更新：00-overview / 01-architecture / 02-database / 03-api / 04-flow / 05-rules / 06-dev 去除商户、总店、分店、跨店会员描述。

## Impact
- 代码：`migrations/` 全部含 merchant_id 的迁移文件、`seeders/`、`src/models/Merchant.ts`(删除) + `models/index.ts`、`src/middlewares/auth.ts`、`src/utils/scope.ts`、31 个引用 merchantId 的 service/controller/model 文件、`src/routes/`。
- 文档：`.trae/docs/` 全量。

## REMOVED Requirements

### Requirement: 商户主体与总店/分店层级
**Reason**：业务仅需门店单一主体，无连锁总店/分店、无总公司。
**Migration**：`store` 吸收 merchant 的归属/联系人/状态字段；`is_head_store` 删除；门店平级。

### Requirement: 商户级管理员角色（MERCHANT_OWNER / MERCHANT_SUB_ADMIN）
**Reason**：无商户级后不存在跨店管理员。
**Migration**：`merchant_admin.store_id` 必填，`is_owner` 区分门店老板/员工；`resolveRole` 返回 STORE_OWNER / STORE_STAFF。

### Requirement: 跨店会员与资产通用
**Reason**：会员只属单店。
**Migration**：`merchant_member` / 储值账户 / 次卡 / 券均以 `store_id` 归属，不跨店。

## MODIFIED Requirements

### Requirement: 门店成为唯一经营主体
`store` 表 SHALL 包含：`store_no`、`store_name`、`owner_type`(1超管 2代理商)、`owner_id`、`contact_name`、`contact_phone`、`province_code/city_code/district_code`、`address`、照片、`status`(1正常 2停业)、`deleted_at`。不再有 `merchant_id`、`is_head_store`。

### Requirement: 门店管理员鉴权
JWT payload SHALL 为 `{ principalType, principalId, storeId, isOwner, exp, iat }`（移除 merchantId）。`principalType='MERCHANT_ADMIN'` 时，`resolveRole`：`isOwner=1` → `STORE_OWNER`，`isOwner=0` → `STORE_STAFF`；`storeId` 必须 >0。

### Requirement: 数据权限过滤
`withScope` SHALL：SUPER_ADMIN 全量；SALESPERSON 按其归属的 store_id 集合；MERCHANT_ADMIN 一律按 `user.storeId`；APP_USER 按 user_id。移除 `merchantField` 概念。
