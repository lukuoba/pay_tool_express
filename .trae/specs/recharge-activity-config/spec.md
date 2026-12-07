# 充值送活动配置（多档位 + 赠券/赠次卡）— 规格说明

## 1. 背景与结论

用户问「现在的优惠券能否做到这个充值赠送活动」，并给出商家端「充值送」截图。结论：**现有优惠券无法直接实现**，缺少活动主体、多档位、赠次卡、赠品发放记录等能力，需要新增「充值送活动」模块。

已确认的产品规则：

1. 一次充值命中多个档位时，只赠送**最高档**（实现层面不在本期落地，本期只做配置）。
2. 档位配置的次卡数量 = 发放 N 张独立次卡。
3. 余额入账优先，券/次卡发放失败写入「待补发记录」（本期只建表，不实现发放）。
4. 仅会员（`isGuest=0`）可充值（本期不涉及充值流程）。
5. 本期范围：**只做活动配置**——6 张表 + 商家端增删改查/发布/停用 + C 端门店活动列表；**不做**充值订单、余额账户/桶/流水、回调入账、支付适配层、赠品实际发放逻辑。

## 2. 数据模型（新增 6 张表）

迁移文件：`migrations/20261117000003-create-recharge-activity.js`、`migrations/20261117000004-create-recharge-activity-store.js`（纯增量，可回滚；后者回填旧单门店数据）。

### 2.1 `recharge_activity` 充值送活动

| 字段 | 类型 | 说明 |
|---|---|---|
| id | BIGINT UNSIGNED PK AI | |
| activity_no | VARCHAR(32) NOT NULL | 活动编号，`genNo(NO_PREFIX.RECHARGE_ACTIVITY)` → `RAyyyyMMdd########` |
| merchant_id | BIGINT UNSIGNED NOT NULL | 所属商户 |
| activity_name | VARCHAR(15) NOT NULL | 活动标题，最长 15 字 |
| scope_type | TINYINT NOT NULL DEFAULT 1 | 1 全部门店 / 2 仅总店 / 3 指定门店 |
| scope_store_id | BIGINT UNSIGNED NOT NULL DEFAULT 0 | 历史单门店字段，新数据固定 0；多门店见 `recharge_activity_store` |
| start_at | DATETIME NULL | 活动开始时间，NULL=无限制 |
| end_at | DATETIME NULL | 活动结束时间，NULL=无限制 |
| total_count | INT NOT NULL DEFAULT -1 | 参与总次数上限，-1=不限（预留） |
| used_count | INT NOT NULL DEFAULT 0 | 已参与次数（预留） |
| per_user_limit | INT NOT NULL DEFAULT 0 | 每人参与上限，0=不限（预留） |
| status | TINYINT NOT NULL DEFAULT 1 | 1 启用（已发布）/ 2 停用 / 3 已删除 |
| sort | INT NOT NULL DEFAULT 0 | 排序值，越大越靠前 |
| version | INT NOT NULL DEFAULT 0 | 乐观锁 |
| created_by | BIGINT UNSIGNED DEFAULT 0 | 创建者 ID |
| created_by_type | TINYINT NOT NULL DEFAULT 2 | 1 平台账号 / 2 商户管理员 |
| created_at / updated_at | DATETIME NOT NULL | |

索引：`uk_activity_no(activity_no)` 唯一、`idx_merchant_status(merchant_id, status)`、`idx_scope(merchant_id, scope_type, scope_store_id)`、`idx_time(start_at, end_at)`。

`recharge_activity_store` 保存 `scope_type=3` 的适用门店集合：`activity_id`、`store_id`，唯一键 `uk_activity_store(activity_id, store_id)`，索引 `idx_store(store_id)`。

### 2.2 `recharge_activity_tier` 活动档位

| 字段 | 类型 | 说明 |
|---|---|---|
| id | BIGINT UNSIGNED PK AI | |
| activity_id | BIGINT UNSIGNED NOT NULL | 活动 ID |
| recharge_amount | BIGINT NOT NULL | 单次充值满额（分） |
| gift_amount | BIGINT NOT NULL DEFAULT 0 | 赠送金额（分） |
| gift_valid_days | INT NULL | 赠送金额有效期天数，NULL=不限 |
| sort | INT NOT NULL DEFAULT 0 | 档位排序 |
| created_at / updated_at | DATETIME NOT NULL | |

索引：`idx_activity(activity_id)`。

### 2.3 `recharge_activity_gift_coupon` 档位赠券

| 字段 | 类型 | 说明 |
|---|---|---|
| id | BIGINT UNSIGNED PK AI | |
| activity_id | BIGINT UNSIGNED NOT NULL | 活动 ID |
| tier_id | BIGINT UNSIGNED NOT NULL | 档位 ID |
| coupon_id | BIGINT UNSIGNED NOT NULL | 优惠券模板 ID |
| quantity | INT NOT NULL DEFAULT 1 | 赠送张数 1~9999 |
| created_at / updated_at | DATETIME NOT NULL | |

索引：`idx_tier(tier_id)`、`idx_activity(activity_id)`。

### 2.4 `recharge_activity_gift_times_card` 档位赠次卡

| 字段 | 类型 | 说明 |
|---|---|---|
| id | BIGINT UNSIGNED PK AI | |
| activity_id | BIGINT UNSIGNED NOT NULL | 活动 ID |
| tier_id | BIGINT UNSIGNED NOT NULL | 档位 ID |
| product_id | BIGINT UNSIGNED NOT NULL | 次卡项目 ID（product_type=2） |
| quantity | INT NOT NULL DEFAULT 1 | 赠送张数 1~999 |
| created_at / updated_at | DATETIME NOT NULL | |

索引：`idx_tier(tier_id)`、`idx_activity(activity_id)`。

### 2.5 `recharge_gift_issue_record` 赠品发放记录（待补发）

| 字段 | 类型 | 说明 |
|---|---|---|
| id | BIGINT UNSIGNED PK AI | |
| activity_id / tier_id | BIGINT UNSIGNED NOT NULL | 来源活动/档位 |
| recharge_order_no | VARCHAR(32) NOT NULL | 充值订单号 |
| user_id / merchant_id | BIGINT UNSIGNED NOT NULL | 用户/商户 |
| gift_type | TINYINT NOT NULL | 1 优惠券 / 2 次卡 |
| gift_ref_id | BIGINT UNSIGNED NOT NULL | 券模板 ID 或项目 ID |
| quantity | INT NOT NULL | 应发数量 |
| issued_count | INT NOT NULL DEFAULT 0 | 已发数量 |
| status | TINYINT NOT NULL DEFAULT 1 | 1 待发放 / 2 已发放 / 3 失败 |
| retry_count | INT NOT NULL DEFAULT 0 | 重试次数 |
| fail_reason | VARCHAR(255) NULL | 失败原因 |
| created_at / updated_at | DATETIME NOT NULL | |

唯一键：`uk_order_gift(recharge_order_no, gift_type, gift_ref_id)`；索引：`idx_status(status)`。

## 3. 服务端实现

### 3.1 新增 Model 文件

- `src/models/RechargeActivity.ts`
- `src/models/RechargeActivityStore.ts`
- `src/models/RechargeActivityTier.ts`
- `src/models/RechargeActivityGiftCoupon.ts`
- `src/models/RechargeActivityGiftTimesCard.ts`
- `src/models/RechargeGiftIssueRecord.ts`

统一 `sequelize` + `tableName` + `underscored: true`，字段为 camelCase，与现有 Model 风格一致。在 `src/models/index.ts` 导入、注册并导出。

### 3.2 `src/services/RechargeActivityService.ts`

与 `CouponService` 相同的分层与风格。

权限：

- `assertManageRole`：仅 `SUPER_ADMIN` / `MERCHANT_ADMIN`，否则 `10003`。
- `resolveMerchantId`：`MERCHANT_ADMIN` 强制取 token `merchantId`，忽略入参；`SUPER_ADMIN` 必须传 `merchantId`，否则 `10002`。
- 分店管理员（`principalType=MERCHANT_ADMIN && storeId>0`）**不允许**管理活动，直接 `10003`（活动为商户级配置）。
- 编辑/停用/删除时校验 `activity.merchantId === user.merchantId`，否则 `30002`；活动不存在或 `status=3` 返回 `70023`。

创建/编辑入参（`RechargeActivityBody`）：

```ts
{
  merchantId?: number;          // 仅平台账号需要
  activityName: string;         // 必填 1~15 字
  scopeType?: 1 | 2 | 3;        // 默认 1
  scopeStoreIds?: number[];     // scopeType=3 必填，至少 1 个且不可重复
  startAt?: string | null;      // 与 endAt 同时为空=无限制
  endAt?: string | null;
  sort?: number;
  tiers: Array<{
    rechargeAmount: number;     // 分，必须 >0
    giftAmount?: number;        // 分，默认 0，必须 >=0
    giftValidDays?: number | null; // NULL 或 >=1
    giftCoupons?: Array<{ couponId: number; quantity: number }>;      // 非必填，1~9999
    giftTimesCards?: Array<{ productId: number; quantity: number }>;  // 非必填，1~999
  }>;
}
```

> 说明：赠券与赠次卡**均为非必填**。档位可以只配置「赠送金额」，也可以只配赠券、只配赠次卡或任意组合；`giftCoupons` / `giftTimesCards` 省略或传空数组均合法，此时不生成对应赠品记录。

校验规则：

1. `activityName` 去空格后非空且长度 ≤15，否则 `10002`。
2. `tiers` 至少 1 档，否则 `10002`。
3. 每档 `rechargeAmount` 为正整数（分），`giftAmount` 为非负整数（分）；`giftValidDays` 为 `null` 或 ≥1。
4. 档位按 `rechargeAmount` **严格升序且不得重复**，否则 `10002`。
5. 赠券（非必填）：未配置时跳过校验；一旦配置，`couponId` 必须属于本商户且 `status=1`（否则 `70004`），同档不得重复选择同一张券（`10002`），数量 1~9999。
6. 赠次卡（非必填）：未配置时跳过校验；一旦配置，`productId` 必须属于本商户、`productType=2`、`status!=3`（否则 `70013`），同档不得重复，数量 1~999；次卡项目图片等字段不影响本模块校验。
7. `scopeType` 必须为 1/2/3；为 3 时 `scopeStoreIds` 至少 1 个、不可重复，且必须均为本商户有效门店（`status=1`），否则 `30005`。
8. 时间窗：`startAt`、`endAt` 要么同时为空（无限制），要么同时存在且 `startAt < endAt`，否则 `10002`。

方法：

- `create(user, body)`：事务内 INSERT 活动 → 批量 INSERT 适用门店/档位 → 按需批量 INSERT 赠券/赠次卡（未配置则跳过）。活动 `status=1`（发布即启用）。返回活动 ID/编号/名称/状态。
- `update(user, activityId, body)`：事务内更新活动主体字段 → 整组替换适用门店 → 删除旧档位与赠品 → 重新插入（赠券/赠次卡未配置则不插入）。状态为 `2` 允许编辑；`3` 不允许。
- `toggleStatus(user, activityId, status)`：只允许 1/2；`UPDATE ... WHERE id=? AND status IN (1,2)`，失败返回 `10002`。
- `remove(user, activityId)`：软删除 `status=3`，仅允许当前状态 1/2。
- `list(user, query)`：按数据权限过滤（超管全部；商户管理员本商户），支持 `status`、`keyword`（活动名/编号模糊）、分页 `page/pageSize`（默认 1/10，上限 50）；返回档位数量与档位摘要；按 `sort DESC, id DESC`。
- `detail(user, activityId)`：返回活动完整信息 + 档位 + 每档赠券（含券名称）+ 赠次卡（含项目名称）；未配置时对应数组返回 `[]`，不报错。
- `storeActivityList(storeId)`：C 端门店活动列表。先按 `storeId` 查有效门店得到 `merchantId` 与 `isHeadStore`（门店不存在/停用返回 `30005`），再查 `status=1` 且时间窗有效（`start_at IS NULL OR start_at<=now`、`end_at IS NULL OR end_at>=now`）且 scope 覆盖该店（1 全部；2 仅总店；3 指定店）的活动，按 `sort DESC, id DESC`，档位按 `rechargeAmount ASC` 返回赠品摘要（无赠券/赠次卡时返回空数组）。

错误码：`10002` 参数错误、`10003` 无权限、`30002` 跨商户、`30005` 门店不存在、`70004` 优惠券不存在、`70013` 次卡项目不存在、`70023` 活动不存在/已删除。

### 3.3 Controller / 路由

新增：

- `src/controllers/merchant/RechargeActivityController.ts`
- `src/controllers/app/RechargeActivityAppController.ts`
- `src/routes/merchant/rechargeActivity.ts`
- `src/routes/app/rechargeActivity.ts`

商家端接口（`adminAuth`）：

| 方法 | 路径 | 说明 |
|---|---|---|
| POST | `/merchant/recharge-activity` | 创建并发布活动 |
| PUT | `/merchant/recharge-activity/:activityId` | 编辑（整组替换档位） |
| POST | `/merchant/recharge-activity/:activityId/toggle-status` | 启用/停用 |
| DELETE | `/merchant/recharge-activity/:activityId` | 软删除 |
| GET | `/merchant/recharge-activity/list` | 活动列表 |
| GET | `/merchant/recharge-activity/:activityId` | 活动详情 |

C 端接口（游客可浏览，无需登录）：

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/app/store/:storeId/recharge-activity/list` | 门店充值送活动列表 |

注册：`src/routes/index.ts` 中 `router.use('/merchant', merchantRechargeActivityRouter)` 与 `router.use('/app', appRechargeActivityRouter)`。

## 4. 文档同步

- `.trae/docs/02-database/05-会员余额域DDL.md`：将单档 `recharge_activity` 设计改为「活动 + 档位 + 赠券 + 赠次卡 + 发放记录」5 张表。
- `.trae/docs/03-api/05-充值活动与充值接口.md`：补充商家端 6 个接口与 C 端门店活动列表的请求/响应示例、错误码。
- `.trae/docs/03-api/openapi.yaml`：补充上述接口定义。

## 5. 验收 / 验证步骤

1. `npx tsc --noEmit`（或 `npm run build`）通过。
2. 本地 3309 库执行迁移：`NODE_ENV=development npx sequelize-cli db:migrate`；执行 `db:migrate:undo` 可回滚。
3. 启动服务后实测（准备超级管理员或商户管理员 token）：
   - 创建活动：2 档，档 1 赠券（2 张）+ 赠次卡（1 张），档 2 仅赠金额（不配赠券/赠次卡）→ 均成功，返回活动 ID。
   - 创建校验：重复充值额、跨商户券、非次卡项目、scopeType=3 传他店、startAt>endAt、标题超 15 字 → 均返回对应错误。
   - 分店管理员（storeId>0）创建 → `10003`。
   - 列表/详情返回档位、赠券/次卡名称正确。
   - 编辑：删除一档并新增一档 → 详情仅保留新档位。
   - 停用 → C 端门店列表不再返回；启用后重新返回。
   - 删除 → 列表不再返回，详情返回 `70023`。
   - C 端：总店/分店按 scopeType 正确过滤；无时间限制活动始终可见。
4. 清理实测产生的活动、档位、赠品数据，停止本地服务。

## 6. 明确不做

充值订单、余额账户/桶/流水、支付回调、赠品实际发放与补发重试、C 端充值页。本期仅提供活动配置与查询能力，为后续充值域留好表结构。
