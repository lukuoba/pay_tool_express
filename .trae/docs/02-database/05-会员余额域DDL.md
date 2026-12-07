<!--
file: 05-会员余额域DDL.md
depends: [00-数据规范.md, 01-组织域DDL.md, 02-用户域DDL.md, 06-会员档案与会员卡DDL.md]
depended_by: [03-api/05-充值活动与充值接口.md, 03-api/14-会员与会员卡接口.md, 04-flow/03-充值入账流程.md]
scope: member_account/member_balance_bucket/member_flow/recharge_record/recharge_activity 系列
note: 平台不接触资金; 门店收现金后由店员录单入账; 余额不可提现; 撤销充值仅回滚剩余权益
-->
# 会员储值与现金充值域 DDL

> **本域边界**：系统不接支付通道、不代收资金、不做结算/提现/对账。
> 会员储值来源于**门店线下收取现金**，由店员在系统录入「现金充值记录」，系统据此增加会员余额。
> 余额是**门店对会员的负债**，只能在适用门店消费抵扣，不可提现。
>
> ⚠️ `member_account` / `member_balance_bucket` / `member_flow` / `recharge_record` 为储值域规划表，**当前尚未建表**（见 `06-dev/04-遗留与待补缺清单.md` P0-1）；本文档为设计 DDL。`recharge_activity` 系列表已落地。

## 设计原则

| 原则 | 说明 |
|---|---|
| 账户聚合 | 按 `(store_id, user_id)` 聚合为一个储值账户，作为所有余额写操作的锁锚点 |
| 桶即账 | 每次现金充值生成 1~2 个桶（本金桶 + 赠送桶），桶是记账、扣减、过期的最小单位 |
| 无冻结 | 没有在线支付，不存在「先冻结后确认」，消费时直接扣减桶 |
| 范围快照 | 桶的 `scope_type` / `scope_store_id` 在录单时从活动固化，后续活动改范围不影响已发余额 |
| 本金赠送分桶 | 赠送桶可单独设有效期；抵扣顺序「有有效期优先 → 早过期优先 → 赠送先于本金」 |
| 流水只追加 | `member_flow` 只 INSERT 不 UPDATE，作为审计依据 |
| 撤销留痕 | 撤销充值不改历史流水，追加 `flow_type=7` 负数流水并回滚剩余权益 |

## 适用范围枚举 scope_type（与项目/优惠券域统一）

| 值 | 含义 | 可用门店 |
|---|---|---|
| 2 | 仅本门店（**默认值**） | 本门店 |
| 3 | 指定门店 | 仅 `scope_store_id` 指向的门店 |

> 旧值 `1`（ALL_STORE）已废除，后端静默归一化为 `2`。

> 余额能否在**消费门店**使用，取决于桶的 scope 是否覆盖该门店，与充值门店无关。

---

## member_account 储值账户（聚合）

### DDL
```sql
CREATE TABLE member_account (
  id            BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  account_no    VARCHAR(32) NOT NULL COMMENT '账户编号, 例: MA2026112500012345',
  store_id   BIGINT UNSIGNED NOT NULL COMMENT '所属门店ID',
  user_id       BIGINT UNSIGNED NOT NULL COMMENT 'C端会员ID app_user.id',
  total_balance BIGINT NOT NULL DEFAULT 0 COMMENT '账户总余额(所有有效桶remain之和, 单位:分)',
  version       INT NOT NULL DEFAULT 0 COMMENT '乐观锁版本号',
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_account_no (account_no),
  UNIQUE KEY uk_store_user (store_id, user_id),
  KEY idx_user (user_id)
) COMMENT='会员储值账户(按门店+会员聚合, 余额操作锁锚点)';
```

### 字段说明

| 字段 | 类型 | 说明 |
|---|---|---|
| id | BIGINT UNSIGNED | 主键自增 |
| account_no | VARCHAR(32) | 账户编号，`MA` + yyyyMMdd + 序列，唯一 |
| store_id | BIGINT UNSIGNED | 所属门店 |
| user_id | BIGINT UNSIGNED | C 端会员 ID |
| total_balance | BIGINT | 总余额，单位分；等于所有 `status=1` 桶 `remain_amount` 之和 |
| version | INT | 乐观锁版本号 |

### 业务规则

| 规则 | 说明 |
|---|---|
| 一门店一账户 | `uk_store_user` 保证同一会员在同一门店只有一个账户 |
| 自动创建 | 首次现金充值确认时，若账户不存在则自动 INSERT |
| 锁锚点 | 充值/撤销/消费/调账/过期均先 `SELECT ... FOR UPDATE` 本行，串行化同一会员的并发写 |
| 汇总一致 | `total_balance` 与桶明细在同一事务内更新 |
| 禁止直接改余额 | 业务代码不得直接 UPDATE `total_balance`，必须通过桶操作 + 流水 + 账户同步 |

---

## member_balance_bucket 储值桶（明细）

### DDL
```sql
CREATE TABLE member_balance_bucket (
  id                 BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  bucket_no          VARCHAR(32) NOT NULL COMMENT '桶编号, 例: BB2026112500012345',
  user_id            BIGINT UNSIGNED NOT NULL COMMENT 'C端会员ID',
  store_id           BIGINT UNSIGNED NOT NULL COMMENT '收款门店ID(负债归属门店)',
  recharge_record_id BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '来源现金充值记录ID, 0=调账/补偿',
  activity_id        BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '来源充值活动ID, 0=无活动',
  bucket_type        TINYINT NOT NULL COMMENT '桶类型:1本金 2赠送',
  scope_type         TINYINT NOT NULL DEFAULT 2 COMMENT '适用范围:2仅本门店(默认) 3指定门店(录单时快照)',
  scope_store_id     BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'scope_type=3时的门店ID',
  total_amount       BIGINT NOT NULL COMMENT '桶总金额(单位:分)',
  used_amount        BIGINT NOT NULL DEFAULT 0 COMMENT '已消费金额(单位:分)',
  remain_amount      BIGINT NOT NULL COMMENT '剩余可用 = total_amount - used_amount',
  expire_at          DATETIME DEFAULT NULL COMMENT '失效时间, NULL=永久有效; 赠送桶可设置',
  status             TINYINT NOT NULL DEFAULT 1 COMMENT '状态:1有效 2已过期 3已用完 4已作废',
  version            INT NOT NULL DEFAULT 0 COMMENT '乐观锁版本号',
  created_at         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_bucket_no (bucket_no),
  KEY idx_user_store (store_id, user_id, status),
  KEY idx_user_scope (user_id, scope_type, scope_store_id),
  KEY idx_record (recharge_record_id),
  KEY idx_store (store_id),
  KEY idx_expire (status, expire_at)
) COMMENT='储值桶(每次现金充值/调账生成, 记账最小单位)';
```

### 字段说明

| 字段 | 类型 | 说明 |
|---|---|---|
| bucket_no | VARCHAR(32) | 桶编号，`BB` + yyyyMMdd + 序列 |
| store_id | BIGINT UNSIGNED | 收款门店（负债归属），即会员在哪个门店充的值 |
| recharge_record_id | BIGINT UNSIGNED | 来源现金充值记录，0 表示调账/补偿 |
| activity_id | BIGINT UNSIGNED | 来源活动，0 表示无活动充值 |
| bucket_type | TINYINT | 1=本金（会员现金）2=赠送（活动赠送） |
| scope_type / scope_store_id | | 适用范围快照 |
| total_amount | BIGINT | 桶总额 |
| used_amount | BIGINT | 已消费金额 |
| remain_amount | BIGINT | 剩余可用 |
| expire_at | DATETIME | 失效时间，`NULL` 永久；赠送桶可设 |
| status | TINYINT | 1有效 2已过期 3已用完 4已作废 |

### 业务规则

| 规则 | 说明 |
|---|---|
| 一次充值两桶 | 有赠送金额时生成两条桶：本金桶 + 赠送桶；无赠送时只生成本金桶 |
| scope 固化 | 录单时从活动快照写入，活动后续修改不影响已发余额 |
| 负债归属 | `store_id` 记录「哪家门店收了现金」，消费可用范围由 scope 决定 |
| 过期处理 | 每日 01:00 将 `status=1 AND expire_at < NOW()` 的桶置 2，`remain_amount=0`，写 `flow_type=6` 负流水 |
| 作废 | 撤销充值时，桶置 4，剩余金额回滚，写 `flow_type=7` 负流水 |
| remain 不可负 | 所有扣减使用条件 UPDATE，保证 `remain_amount >= 扣减量` |

### 可用范围判定（消费时）
```js
function isBucketUsable(bucket, consumeStore) {
  if (bucket.status !== 1) return false;
  if (bucket.remain_amount <= 0) return false;
  switch (bucket.scope_type) {
    case 2: return consumeStore.id === bucket.store_id;      // 仅本门店
    case 3: return bucket.scope_store_id === consumeStore.id; // 仅指定门店
    default: return false;
  }
}
```

### 抵扣顺序（消费扣减时选桶）
```
1. 过滤: store_id=? AND user_id=? AND status=1 AND remain_amount>0 AND scope 覆盖消费门店
2. 排序: expire_at IS NULL ASC(有有效期优先), expire_at ASC(早过期优先), bucket_type DESC(赠送优先于本金)
3. 依次扣减, 直到凑够消费金额; 不足则返回 70028 余额不足
```

---

## member_flow 余额流水（审计，只追加）

### DDL
```sql
CREATE TABLE member_flow (
  id            BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  flow_no       VARCHAR(32) NOT NULL COMMENT '流水号, 例: MF2026112500012345',
  user_id       BIGINT UNSIGNED NOT NULL COMMENT '会员ID',
  store_id      BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '关联门店ID(充值/消费/调账门店)',
  bucket_id     BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '储值桶ID, 0=账户级操作',
  flow_type     TINYINT NOT NULL COMMENT '流水类型:1现金充值本金 2活动赠送 3消费抵扣 4调账增加 5调账扣减 6过期清零 7撤销充值',
  change_amount BIGINT NOT NULL COMMENT '变动金额(分), 增加为正, 扣减为负',
  before_amount BIGINT NOT NULL COMMENT '变动前桶剩余(分)',
  after_amount  BIGINT NOT NULL COMMENT '变动后桶剩余(分)',
  biz_no        VARCHAR(32) NOT NULL DEFAULT '' COMMENT '业务单号(record_no/card_no/adjust_no)',
  operator_type TINYINT NOT NULL DEFAULT 0 COMMENT '操作人类型:0系统 1平台账号 2门店管理员 3C端会员',
  operator_id   BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '操作人ID',
  operator_name VARCHAR(64) COMMENT '操作人姓名(冗余,便于审计)',
  remark        VARCHAR(255) COMMENT '备注',
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uk_flow_no (flow_no),
  KEY idx_bucket (bucket_id),
  KEY idx_user (user_id),
  KEY idx_store (store_id),
  KEY idx_type_time (flow_type, created_at),
  KEY idx_biz_no (biz_no)
) COMMENT='余额流水(只追加, 审计依据)';
```

### 流水类型枚举

| flow_type | 含义 | 符号 | 触发场景 |
|---|---|---|---|
| 1 | 现金充值本金 | + | 现金充值录单确认，本金桶 |
| 2 | 活动赠送 | + | 现金充值录单确认，赠送桶 |
| 3 | 消费抵扣 | - | 门店录消费单，扣减储值 |
| 4 | 调账增加 | + | 管理员人工增加余额 |
| 5 | 调账扣减 | - | 管理员人工扣减余额 |
| 6 | 过期清零 | - | 定时任务，桶过期清零 |
| 7 | 撤销充值 | - | 撤销现金充值记录，回滚剩余金额 |

### 业务规则
- **只追加**：任何情况下不得 UPDATE / DELETE `member_flow`
- **同事务**：每条流水对应一次桶变更，与桶、账户汇总在同一事务写入
- **审计**：调账（4/5）与撤销（7）必须记录 `operator_type/operator_id/operator_name/remark`

---

## recharge_record 现金充值记录（核心业务单据）

### DDL
```sql
CREATE TABLE recharge_record (
  id             BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  record_no      VARCHAR(32) NOT NULL COMMENT '充值记录号, 例: RC2026112500012345',
  store_id       BIGINT UNSIGNED NOT NULL COMMENT '收款门店ID',
  user_id        BIGINT UNSIGNED NOT NULL COMMENT 'C端会员ID',
  activity_id    BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '参与活动ID, 0=无活动充值',
  tier_id        BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '活动档位ID, 0=无活动充值',
  cash_amount    BIGINT NOT NULL COMMENT '实收现金(分), >0',
  gift_amount    BIGINT NOT NULL DEFAULT 0 COMMENT '活动赠送金额(分), >=0',
  credit_amount  BIGINT NOT NULL COMMENT '实际入账合计 = cash_amount + gift_amount(分)',
  pay_method     TINYINT NOT NULL DEFAULT 1 COMMENT '收款方式:1现金(当前唯一)',
  status         TINYINT NOT NULL DEFAULT 1 COMMENT '状态:1已确认 2已撤销',
  operator_type  TINYINT NOT NULL DEFAULT 2 COMMENT '操作人类型:1平台账号 2门店管理员',
  operator_id    BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '录单店员ID',
  operator_name  VARCHAR(64) COMMENT '录单店员姓名(冗余,便于审计)',
  remark         VARCHAR(255) COMMENT '备注',
  revoked_at     DATETIME DEFAULT NULL COMMENT '撤销时间',
  revoked_by     BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '撤销人ID',
  revoke_reason  VARCHAR(255) COMMENT '撤销原因',
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_record_no (record_no),
  KEY idx_store_time (store_id, created_at),
  KEY idx_user (user_id),
  KEY idx_activity (activity_id)
) COMMENT='现金充值记录(门店收现金录单, 系统记账与审计单据)';
```

### 字段说明

| 字段 | 类型 | 说明 |
|---|---|---|
| record_no | VARCHAR(32) | 记录号，`RC` + yyyyMMdd + 序列，唯一 |
| store_id / user_id | BIGINT UNSIGNED | 收款门店 / 会员 |
| activity_id / tier_id | BIGINT UNSIGNED | 参与活动与档位，0 表示无活动充值 |
| cash_amount | BIGINT | 实收现金，必须 > 0 |
| gift_amount | BIGINT | 活动赠送金额，>= 0 |
| credit_amount | BIGINT | 实际入账合计 = cash + gift |
| pay_method | TINYINT | 1=现金（当前唯一收款方式） |
| status | TINYINT | 1=已确认 2=已撤销 |
| operator_* | | 录单店员审计 |
| revoked_* | | 撤销审计 |

### 业务规则

| 规则 | 说明 |
|---|---|
| 录单即确认 | 现金当面收取，录单成功即 `status=1`，余额立即入账，无中间态 |
| 金额校验 | `cash_amount > 0`；有活动档位时 `cash_amount >= tier.recharge_amount`，且按档位计算 `gift_amount` |
| 入账合计 | `credit_amount = cash_amount + gift_amount`，本金桶 = `cash_amount`，赠送桶 = `gift_amount` |
| 活动计数 | 确认成功后活动 `used_count + 1`，校验 `total_count` 与 `per_user_limit` |
| 可撤销 | 仅 `status=1` 可撤销；撤销后 `status=2`，记录审计字段 |
| 撤销回滚 | 回滚桶剩余金额、写 `flow_type=7` 负流水、账户汇总回退、活动 `used_count - 1`；已消费部分不追回 |
| 不产生负余额 | 撤销以桶 `remain_amount` 为上限，不得使任何桶或账户余额为负 |
| 查询维度 | 门店/门店/会员/时间/状态/活动 均可筛选 |

### 撤销时「桶已部分消费」的处理（权威口径）

1. 计算该记录生成的每个桶的 `remain_amount`；
2. 仅回滚剩余部分，已消费部分视为真实消费，不追回、不冲负；
3. 桶 `status=4`（已作废），`remain_amount=0`；
4. 写 `flow_type=7`，`change_amount = -回滚金额`，`before_amount/after_amount` 如实记录；
5. `recharge_record.status=2`，`remark` 中记录「已消费 X 分，未追回」；
6. 账户 `total_balance` 减去回滚金额。

> 不允许通过撤销制造负余额；如需追偿已消费部分，走线下沟通，不进入系统账本。

---

## recharge_activity 充值送活动

> 活动只影响赠送金额、赠券、赠次卡与余额适用范围，与支付无关。
> 现金充值录单时若指定活动与档位，系统按档位计算赠送并固化 scope。

### DDL
```sql
CREATE TABLE recharge_activity (
  id              BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  activity_no     VARCHAR(32) NOT NULL COMMENT '活动编号, 例: RA2026112500012345',
  store_id     BIGINT UNSIGNED NOT NULL COMMENT '所属门店ID',
  activity_name   VARCHAR(15) NOT NULL COMMENT '活动标题, 最长15字',
  scope_type      TINYINT NOT NULL DEFAULT 2 COMMENT '适用范围:2本门店(默认) 3指定门店(集合见 recharge_activity_store)',
  scope_store_id  BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '保留字段, 单店模型下等于 store_id; 指定门店集合见 recharge_activity_store',
  start_at        DATETIME DEFAULT NULL COMMENT '活动开始时间, NULL=无限制',
  end_at          DATETIME DEFAULT NULL COMMENT '活动结束时间, NULL=无限制',
  total_count     INT NOT NULL DEFAULT -1 COMMENT '活动总可参与次数, -1=不限',
  used_count      INT NOT NULL DEFAULT 0 COMMENT '已参与次数',
  per_user_limit  INT NOT NULL DEFAULT 0 COMMENT '每人限参与次数, 0=不限',
  status          TINYINT NOT NULL DEFAULT 1 COMMENT '状态:1启用 2停用 3已删除',
  sort            INT NOT NULL DEFAULT 0 COMMENT '排序值, 越大越靠前',
  version         INT NOT NULL DEFAULT 0 COMMENT '乐观锁版本号',
  created_by      BIGINT UNSIGNED DEFAULT 0 COMMENT '创建者ID',
  created_by_type TINYINT NOT NULL DEFAULT 2 COMMENT '创建者类型:1平台账号 2门店管理员',
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_activity_no (activity_no),
  KEY idx_store_status (store_id, status),
  KEY idx_time (start_at, end_at)
) COMMENT='充值送活动';
```

### recharge_activity_tier 活动档位
```sql
CREATE TABLE recharge_activity_tier (
  id               BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  activity_id      BIGINT UNSIGNED NOT NULL COMMENT '活动ID',
  recharge_amount  BIGINT NOT NULL COMMENT '单次充值满额(分)',
  gift_amount      BIGINT NOT NULL DEFAULT 0 COMMENT '赠送金额(分)',
  gift_valid_days  INT DEFAULT NULL COMMENT '赠送金额有效期天数, NULL=不限',
  sort             INT NOT NULL DEFAULT 0 COMMENT '档位排序',
  created_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_activity (activity_id)
) COMMENT='充值送活动档位';
```

### recharge_activity_gift_coupon 档位赠券
```sql
CREATE TABLE recharge_activity_gift_coupon (
  id          BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  activity_id BIGINT UNSIGNED NOT NULL COMMENT '活动ID',
  tier_id     BIGINT UNSIGNED NOT NULL COMMENT '档位ID',
  coupon_id   BIGINT UNSIGNED NOT NULL COMMENT '优惠券模板ID',
  quantity    INT NOT NULL DEFAULT 1 COMMENT '赠送张数',
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_tier (tier_id)
) COMMENT='充值送活动档位赠券';
```

### recharge_activity_gift_times_card 档位赠次卡
```sql
CREATE TABLE recharge_activity_gift_times_card (
  id          BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  activity_id BIGINT UNSIGNED NOT NULL COMMENT '活动ID',
  tier_id     BIGINT UNSIGNED NOT NULL COMMENT '档位ID',
  product_id  BIGINT UNSIGNED NOT NULL COMMENT '次卡项目ID(product_type=2)',
  quantity    INT NOT NULL DEFAULT 1 COMMENT '赠送张数',
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_tier (tier_id)
) COMMENT='充值送活动档位赠次卡';
```

### recharge_activity_store 活动适用门店
```sql
CREATE TABLE recharge_activity_store (
  id          BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  activity_id BIGINT UNSIGNED NOT NULL COMMENT '活动ID',
  store_id    BIGINT UNSIGNED NOT NULL COMMENT '适用门店ID',
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_activity_store (activity_id, store_id),
  KEY idx_store (store_id)
) COMMENT='充值送活动适用门店';
```

### recharge_gift_issue_record 赠品发放记录
```sql
CREATE TABLE recharge_gift_issue_record (
  id                 BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  activity_id        BIGINT UNSIGNED NOT NULL COMMENT '活动ID',
  tier_id            BIGINT UNSIGNED NOT NULL COMMENT '档位ID',
  recharge_record_no VARCHAR(32) NOT NULL COMMENT '现金充值记录号(原 recharge_order_no, 待代码改名)',
  user_id            BIGINT UNSIGNED NOT NULL COMMENT 'C端会员ID',
  store_id        BIGINT UNSIGNED NOT NULL COMMENT '所属门店ID',
  gift_type          TINYINT NOT NULL COMMENT '1优惠券 2次卡',
  gift_ref_id        BIGINT UNSIGNED NOT NULL COMMENT '券模板ID或次卡项目ID',
  quantity           INT NOT NULL DEFAULT 1 COMMENT '应发数量',
  issued_count       INT NOT NULL DEFAULT 0 COMMENT '已发数量',
  status             TINYINT NOT NULL DEFAULT 1 COMMENT '1待发放 2已发放 3失败',
  retry_count        INT NOT NULL DEFAULT 0 COMMENT '重试次数',
  fail_reason        VARCHAR(255) COMMENT '失败原因',
  created_at         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_record_no (recharge_record_no),
  KEY idx_status (status)
) COMMENT='充值送赠品发放记录(待补发)';
```

> **代码待改**：现有模型字段为 `recharge_order_no`，文档按 `recharge_record_no` 定义，后续迁移同步改名。

### 活动业务规则

| 规则 | 说明 |
|---|---|
| 活动状态 | 1启用 2停用 3已删除；停用/删除不影响已发余额与赠品 |
| 时间窗口 | `start_at` / `end_at` 同时为空或同时存在；不在窗口内报 `70025` |
| 总次数 | `total_count=-1` 不限；`used_count >= total_count` 时不可参与 |
| 每人限充 | `per_user_limit=0` 不限；按 `(activity_id,user_id)` 统计已确认记录数 |
| 档位匹配 | 录单金额需 >= 档位 `recharge_amount`；多档命中时取满足条件的最高档 |
| 赠品发放 | 赠券/赠次卡在录单事务内发放；失败写 `recharge_gift_issue_record` 待补发，不回滚充值 |
| 范围校验 | 赠券/赠次卡必须与活动适用范围有交集，否则 `70035` |

---

## 一致性与事务

### 现金充值录单事务
```
BEGIN
  1. 校验门店数据权限、会员存在、活动与档位有效
  2. INSERT recharge_record (status=1)
  3. INSERT member_account ... ON DUPLICATE KEY / SELECT FOR UPDATE
  4. INSERT 本金桶（+ 赠送桶）
  5. INSERT member_flow (type=1/2)
  6. UPDATE member_account.total_balance += credit_amount
  7. UPDATE recharge_activity.used_count += 1（条件更新防超限）
  8. 发放赠券/赠次卡；失败写 recharge_gift_issue_record
COMMIT
```

### 撤销事务
```
BEGIN
  1. SELECT recharge_record FOR UPDATE，校验 status=1
  2. SELECT member_account FOR UPDATE
  3. 按桶回滚 remain_amount，置 status=4
  4. INSERT member_flow (type=7, 负数)
  5. UPDATE member_account.total_balance -= 回滚金额
  6. UPDATE recharge_activity.used_count -= 1
  7. UPDATE recharge_record SET status=2, revoked_*
  8. 已发赠品作废/回收（按券/次卡状态处理）
COMMIT
```

## 已废弃的表与字段（不建、不引用）

| 废弃对象 | 替代 |
|---|---|
| `recharge_order` | `recharge_record` |
| `pay_order` / `channel_trade` | 无（系统不接支付） |
| `member_account.frozen_amount` | 无（无冻结） |
| `member_balance_bucket.frozen_amount` | 无（无冻结） |
| `recon_bill` / `settle_*` / `withdraw_*` | 无（不做对账/结算/提现） |
