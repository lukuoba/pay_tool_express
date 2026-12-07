# Tasks：去除商户维度（门店单一主体）

> 策略：重建库，直接改迁移文件定义；表名/模型类名保留，仅字段与语义去 merchant 化。先数据/鉴权层，再服务/控制器，再文档，最后编译核查。

---

## [ ] T1 数据模型层：store 重塑 + 删 merchant + 各表去 merchant_id
**迁移文件（直接修改定义，非新增迁移）**
- `migrations/20261106000002-create-merchant.js` → **删除整个文件**
- `migrations/20261106000003-create-store.js`：移除 `merchant_id`、`is_head_store`、`head_store_uk` 唯一索引；新增 `owner_type`(TINYINT 默认2)、`owner_id`(BIGINT 默认0)、`contact_name`、`contact_phone`；加 `idx_store_owner (owner_type, owner_id)`
- `migrations/20261106000004-create-merchant-admin.js`：移除 `merchant_id`；`store_id` 改 `allowNull:false`（去掉默认0语义），加索引；`is_owner` 注释改「1门店老板 0门店员工」；表注释改「门店管理员(老板/员工)」
- `migrations/20261106000005-create-merchant-salesperson.js`：`merchant_id` → `store_id`，唯一键改 `(store_id, salesperson_id)`，表注释改「门店-代理商拓展关系」
- `migrations/20261106000008-create-product.js`、`...014-coupon.js`、`...016-member-coupon.js`、`...017-coupon-use-record.js`、`...010-member-times-card.js`、`...011-times-card-flow.js`、`...013-times-card-refund-record.js`、`...012-create-verify-code.js`：移除 `merchant_id` 列及其索引
- `migrations/20261117000003-create-recharge-activity.js`：移除 `merchant_id`；`scope_type` 注释去掉「1全商户」，仅保留指定门店；移除 `merchant_id` 相关索引
- `migrations/20261119000001-create-merchant-member.js`：`merchant_id` → `store_id`，唯一键 `(store_id, user_id)`
- `migrations/20261123000001-create-merchant-member-card.js`：`merchant_id` → `store_id`，唯一键 `store_id`
- 检查 `recharge_gift_issue_record` 所在迁移/模型，移除 `merchant_id`

**模型文件**
- 删除 `src/models/Merchant.ts`；从 `src/models/index.ts` 移除 import 与注册
- `src/models/Store.ts`：去 `merchantId`/`isHeadStore` 字段与 init，新增 `ownerType`/`ownerId`/`contactName`/`contactPhone`；接口与 CreationAttributes 同步；表注释改「门店(唯一经营主体)」
- `src/models/MerchantAdmin.ts`：去 `merchantId`，`storeId` 必填，`isOwner` 注释改
- `src/models/MerchantSalesperson.ts`：`merchantId` → `storeId`
- 11 个业务模型（Product/Coupon/MemberCoupon/CouponUseRecord/MemberTimesCard/TimesCardFlow/TimesCardRefundRecord/VerifyCode/RechargeActivity/RechargeGiftIssueRecord/MerchantMember/MerchantMemberCard）：移除 `merchantId` 字段、接口属性、init 定义

**验收**
- `rg "merchantId" src/models/` 仅剩 MerchantAdmin/MerchantSalesperson/MerchantMember/MerchantMemberCard 的 storeId 化之后不应再有（应为 0）
- `npx sequelize-cli db:migrate` 在空库可成功（库可用时）；`tsc --noEmit` 无模型层错误

---

## [ ] T2 鉴权与权限层
**文件**：`src/middlewares/auth.ts`、`src/utils/scope.ts`
**要求**
- `JwtPayload` 移除 `merchantId` 字段
- `resolveRole`：`MERCHANT_ADMIN` 分支改为 —— `isOwner===1` → `'STORE_OWNER'`，否则 → `'STORE_STAFF'`；删除 `MERCHANT_OWNER`/`MERCHANT_SUB_ADMIN` 分支与 `storeId===0` 判断
- 注释里「商户管理员」→「门店管理员」；`merchantAdminAuth` 保留（principalType 仍 MERCHANT_ADMIN）但注释说明是门店管理员
- `scope.ts`：`withScope` 移除 `merchantField` 选项与 SALESPERSON/MERCHANT_ADMIN 的 merchantField 分支；`MERCHANT_ADMIN` 一律 `result[storeField] = user.storeId`；SALESPERSON 分支改为 `result[storeField] = result[storeField] ?? { [Op.in]: [] }`（由 Service 注入 store 集合）
- `getSalespersonMerchantIds` → `getSalespersonStoreIds`（返回 `[]`，待接入）
- `forceStoreId`：条件简化为 `user.principalType === 'MERCHANT_ADMIN'` 即强制 store_id（不再判断 storeId>0）

**验收**
- `rg "merchantId" src/middlewares src/utils` 无匹配
- `rg "MERCHANT_OWNER\|MERCHANT_SUB_ADMIN" src/middlewares src/utils` 无匹配
- `tsc --noEmit` 通过

---

## [ ] T3 服务层与控制器去 merchant 引用（按域）
> 所有 `user.merchantId` → `user.storeId`；查询条件 `merchant_id` 移除或改为 `store_id`；`withScope` 调用去掉 `merchantField` 参数。

**域拆分（可并行）**：
- **T3.1 组织与开店**：`MerchantService.ts`、`MerchantController.ts`、`MerchantAuthService.ts`、`SysUserService.ts`
  - 开店流程重写：不再建 merchant，直接建 store + 门店老板(MerchantAdmin) + 代理商关系(MerchantSalesperson.store_id)
  - `MerchantService` 中 `ownerId` 归属、统计商户数 → 统计门店数
- **T3.2 项目与次卡**：`ProductService.ts`、`TimesCardService.ts`、相关 controller（`product.ts`、`timesCard.ts`）
- **T3.3 优惠券**：`CouponService.ts`
- **T3.4 充值活动**：`RechargeActivityService.ts`（scope_type 去 MERCHANT）
- **T3.5 会员与会员卡**：`MemberService.ts`、`MemberCardService.ts`
- **T3.6 统计与 C 端**：`StoreStatsService.ts`、`AppUserService.ts`、`AppUserController.ts`
- **T3.7 模型内引用**：业务模型中 `scope` 默认作用域若含 merchant_id 一并清理（逐个检查 Product/Coupon 等的 `withScope`/默认 scope）

**验收**
- `rg "merchantId\|\.merchant_id\|user\.merchantId\|MERCHANT_OWNER\|MERCHANT_SUB_ADMIN" src/services src/controllers` 无匹配
- 每个 service 的数据过滤统一走 `withScope` 的 storeField

---

## [ ] T4 路由与开店种子
**文件**：`src/routes/index.ts`、`src/routes/merchant/*`、`seeders/20260203000000-admin-user.js`（如有开店示例）、检查是否有 demo seed 创建 merchant
**要求**
- 路由路径前缀保持 `/merchant`、`/admin`、`/app` 不变，仅确认中间件与 handler 引用正常
- 若存在创建 merchant 的 demo seed，改为创建 store + 门店老板
- 确认 `routes/index.ts` 挂载无 merchant 专属前缀依赖

**验收**
- `npm run build` 通过；启动后路由无 500

---

## [ ] T5 文档全面更新
**文件**：`.trae/docs/` 全量
**要求**
- `00-overview/01`、`02`、`03`：去除商户/总店/分店/跨店会员描述；角色矩阵改为 超管/代理商/门店老板/门店员工/C端用户
- `01-architecture/01`、`02`、`03`：ER 图去掉 merchant 实体；store 为顶层主体，归属 owner
- `02-database/01`：组织域 DDL 重写——删 merchant 表定义，store 吸收字段，merchant_admin/merchant_salesperson 字段更新
- `02-database/05`、`06`：储值域、会员档案唯一键改 (store_id, user_id)
- `02-database/02~04`：各业务表 DDL 去 merchant_id
- `03-api/*` 与 `openapi.yaml`：所有接口示例去 merchantId，返回结构对齐；角色枚举改 STORE_OWNER/STORE_STAFF；开店接口改为创建门店
- `04-flow/01`：开店流程重写为「创建门店 + 门店老板 + 代理商归属」
- `05-rules/03`：数据权限规则改为按 store_id
- `06-dev/01`、`04`：开发任务拆解与遗留清单同步

**验收**
- `rg "merchant_id\|总店\|分店\|跨店\|商户级\|MERCHANT_OWNER\|MERCHANT_SUB_ADMIN" .trae/docs/` 仅余「已废弃/历史对照」说明
- openapi.yaml YAML 解析通过、`$ref` 无悬空

---

## [ ] T6 编译与全量核查
**要求**
- `npm run build` 无 TS 错误
- `rg "merchantId" src/` 无匹配（允许文件名/表名保留的 merchant_*，但字段引用必须为 0）
- `rg "isHeadStore\|is_head_store" src/` 无匹配
- `rg "MERCHANT_OWNER\|MERCHANT_SUB_ADMIN" src/` 无匹配
- `node --check` 所有新增/修改的迁移文件
- 空库执行 `npx sequelize-cli db:migrate && npx sequelize-cli db:seed:all` 成功（库可用时）
- 输出核查结论

---

## 执行顺序与门禁
1. T1 → T2 → T3（域间可并行）→ T4 → T5 → T6
2. T3 各域依赖 T1（模型字段）、T2（鉴权）完成
3. T6 必须全部通过方可交付
