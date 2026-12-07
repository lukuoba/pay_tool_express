# Spec：.trae 文档去支付化改造（门店现金充值 + 次卡现金售卡）

> 状态：待用户确认
> 范围：仅修改/新增 `.trae/docs/**` 与 `.trae/docs/03-api/openapi.yaml`，**不改任何 `src/**` 代码**
> 目标：让文档成为唯一权威口径，后续再按文档逐项改代码

---

## 1. 背景

项目定位为「门店活动 + 次卡 + 现金充值记录」工具。现有 `.trae/docs` 仍保留大量「第三方支付 / 支付回调 / 组合支付 / 冻结 / 对账 / 结算提现」内容，与真实业务不符，且 README 引用了不存在的文档（01-architecture/01、02；02-database/06、07、08；03-api/06、07、10、11；04-flow/02、04、05、07、08），会误导后续 AI 与开发者。

本 Spec 只做文档层重构：删除支付线，建立「门店收现金 → 给会员储值 → 消费抵扣/核销」的记账模型，并把已实现代码（会员、会员卡、充值送活动、次卡）对齐进文档。

## 2. 已确认的业务决策（不可再改口径）

| 编号 | 决策 |
|---|---|
| D1 | 系统**不接任何支付通道**：无下单、无支付参数、无回调、无签名验签、无第三方账单 |
| D2 | 唯一付费场景是「业务员开设门店需向平台缴费」，**线下完成**，系统只做业务开通，不记录支付 |
| D3 | 「现金充值记录」= 门店收取现金后，由店员在系统录单，给会员增加储值余额；可查询、可撤销、可审计 |
| D4 | 次卡购买 = 门店现场现金售卡，由店员录单发卡；无 C 端在线购买、无支付 |
| D5 | 充值送活动的赠额/赠券/赠次卡**不涉及支付**，录单确认后同步发放 |
| D6 | 不做线上退款、不做结算、不做提现、不做对账、不做分账；退款只在门店线下处理，系统仅支持「撤销充值记录」或「调账」留痕 |
| D7 | 余额是「门店对会员的负债」，不可提现，只能在适用门店消费抵扣 |
| D8 | 本轮不新增 `.trae/rules` 项目规则文件 |

## 3. 范围

### In scope
- 重写/修正 README 索引与阅读顺序
- 重写业务定位、术语表、总览 ER 图
- 新增系统架构、领域划分两篇架构文档
- 重写会员余额域 DDL 为「会员储值与现金充值域 DDL」
- 新增会员档案与会员卡 DDL、接口文档（对齐 `MerchantMember` / `MerchantMemberCard`）
- 重写充值活动与充值接口（活动管理 + 现金录单 + 记录查询/撤销 + 余额查询 + 调账）
- 重写充值入账流程为「现金充值入账 / 撤销 / 过期」
- 更新余额扣减算法、金额与费率规则（去支付、去冻结）
- 更新次卡购买与核销流程为现金售卡
- 更新开发任务拆解与遗留清单，给出代码改造顺序
- 清理所有失效引用与支付术语

### Out of scope
- 任何 `src/**`、`migrations/**`、`seeders/**` 代码改动
- 新增 `.trae/rules`
- 数据库真实迁移执行

## 4. 权威错误码（本域 70023~70035）

文档以本表为准，后续代码按此表改。

| code | 含义 | 说明 |
|---|---|---|
| 70023 | 充值活动不存在或已删除 | 与现有代码一致 |
| 70024 | 会员卡已存在（每商户唯一） | 现有代码语义，文档原「活动未开始」作废 |
| 70025 | 充值活动未开始或已结束 | 由活动时间判定 |
| 70026 | 充值活动已停用 | status=2 |
| 70027 | 超出该活动每人限充次数 | per_user_limit |
| 70028 | 余额不足 | 消费抵扣/调账扣减时 |
| 70029 | 会员账户不存在 | 查询/扣减前校验 |
| 70030 | 该笔余额不适用于当前门店 | scope 不覆盖；原「充值订单已支付」作废 |
| 70031 | 调账金额或调账类型不合法 | 调账专用 |
| 70032 | 余额桶已过期或已用完 | 选桶时跳过并最终报错 |
| 70033 | 现金充值记录不存在 | 新增 |
| 70034 | 充值记录状态不允许撤销（已撤销/重复撤销） | 新增 |
| 70035 | 赠品与活动适用范围无交集 | 新增；替代被复用的 70014/70015 |

**变更对照**（后续改代码时逐条核对）：
- `70024`：代码已是「会员卡已存在」→ 文档改齐
- `70025~70030`：整体后移一位，新增「活动未开始/已结束」占 70025
- `70014/70015`：RechargeActivityService 复用于赠品门店校验 → 改用 `70035`，把 70014/70015 还给次卡域
- `70030` 原「充值订单已支付」→ 改为「余额不适用当前门店」

## 5. 数据模型设计（文档需写全 DDL + 字段表 + 业务规则）

### 5.1 member_account 会员账户（聚合，无冻结）
| 字段 | 类型 | 说明 |
|---|---|---|
| id | BIGINT UNSIGNED | 主键 |
| account_no | VARCHAR(32) | `MA` + yyyyMMdd + 序列，唯一 |
| merchant_id | BIGINT UNSIGNED | 商户 |
| user_id | BIGINT UNSIGNED | C 端用户 |
| total_balance | BIGINT | 所有有效桶 remain 之和（分） |
| version | INT | 乐观锁 |
| created_at / updated_at | DATETIME | |

约束：`uk_account_no`、`uk_merchant_user(merchant_id,user_id)`、`idx_user`。
规则：一商户一账户；首次现金充值确认时自动创建；余额写操作先 `SELECT ... FOR UPDATE` 本行；**无 frozen_amount**。

### 5.2 member_balance_bucket 余额桶（无冻结）
| 字段 | 类型 | 说明 |
|---|---|---|
| id | BIGINT UNSIGNED | 主键 |
| bucket_no | VARCHAR(32) | `BB` + 日期 + 序列，唯一 |
| merchant_id / user_id | BIGINT UNSIGNED | 归属 |
| store_id | BIGINT UNSIGNED | 收款门店（负债归属） |
| recharge_record_id | BIGINT UNSIGNED | 来源现金充值记录，0=调账 |
| activity_id | BIGINT UNSIGNED | 来源活动，0=无活动 |
| bucket_type | TINYINT | 1本金 2赠送 |
| scope_type | TINYINT | 1全部门店 2仅总店 3仅指定门店（录单时快照） |
| scope_store_id | BIGINT UNSIGNED | scope_type=3 的门店 |
| total_amount | BIGINT | 桶总额（分） |
| used_amount | BIGINT | 已消费 |
| remain_amount | BIGINT | 剩余 = total - used |
| expire_at | DATETIME NULL | 赠送桶可设过期 |
| status | TINYINT | 1有效 2已过期 3已用完 4已作废 |
| version | INT | 乐观锁 |
| created_at / updated_at | DATETIME | |

规则：一次充值生成 1~2 个桶（本金 + 赠送）；scope 录单时固化；过期任务每日清零；remain 不允许为负（条件 UPDATE）；抵扣顺序「有有效期优先 → 早过期优先 → 赠送优先于本金」。

### 5.3 member_flow 余额流水（只追加）
| 字段 | 类型 | 说明 |
|---|---|---|
| id | BIGINT UNSIGNED | 主键 |
| flow_no | VARCHAR(32) | `MF` + 日期 + 序列，唯一 |
| merchant_id / user_id / store_id | BIGINT UNSIGNED | 归属 |
| bucket_id | BIGINT UNSIGNED | 关联桶，0=账户级 |
| flow_type | TINYINT | 1现金充值本金 2活动赠送 3消费抵扣 4调账增加 5调账扣减 6过期清零 7撤销充值 |
| change_amount | BIGINT | 增加为正，扣减为负 |
| before_amount / after_amount | BIGINT | 桶剩余前后值 |
| biz_no | VARCHAR(32) | 充值记录号 `RC...` / 次卡号 / 调账号 |
| operator_type | TINYINT | 0系统 1平台账号 2商户管理员 3C端用户 |
| operator_id / operator_name | | 审计 |
| remark | VARCHAR(255) | |
| created_at | DATETIME | |

规则：只 INSERT，不 UPDATE/DELETE；与桶变更、账户汇总同事务。

### 5.4 recharge_record 现金充值记录（新增核心表）
| 字段 | 类型 | 说明 |
|---|---|---|
| id | BIGINT UNSIGNED | 主键 |
| record_no | VARCHAR(32) | `RC` + yyyyMMdd + 序列，唯一 |
| merchant_id / store_id / user_id | BIGINT UNSIGNED | 商户/收款门店/会员 |
| activity_id / tier_id | BIGINT UNSIGNED | 参与活动与档位，0=无活动充值 |
| cash_amount | BIGINT | 实收现金（分），>0 |
| gift_amount | BIGINT | 活动赠送金额（分），>=0 |
| credit_amount | BIGINT | 实际入账合计 = cash + gift |
| pay_method | TINYINT | 1=现金（当前唯一） |
| status | TINYINT | 1已确认 2已撤销 |
| operator_type / operator_id / operator_name | | 录单店员审计 |
| remark | VARCHAR(255) | |
| revoked_at / revoked_by / revoke_reason | | 撤销审计 |
| created_at / updated_at | DATETIME | |

约束：`uk_record_no`、`idx_merchant_store_time(merchant_id,store_id,created_at)`、`idx_user(user_id)`、`idx_activity(activity_id)`。
规则：status=1 才可撤销；撤销需回滚桶 remain、写 `flow_type=7` 负流水、活动 used_count 回退、已发赠品按策略作废/回收（详见流程文档）。

### 5.5 现有活动表（保留，不改结构）
- `recharge_activity`：scope_type / start_at / end_at / total_count / used_count / per_user_limit / status / sort
- `recharge_activity_tier`：recharge_amount / gift_amount / gift_valid_days
- `recharge_activity_gift_coupon` / `recharge_activity_gift_times_card`
- `recharge_activity_store`：scope_type=3 的门店集合
- `recharge_gift_issue_record`：字段 `recharge_order_no` → **改名 `recharge_record_no`**（文档标注为待改代码项）

### 5.6 会员与会员卡（对齐现有代码）
- `merchant_member`：merchant_id + user_id 唯一，first_store_id / source / bound_at
- `merchant_member_card`：每商户唯一（merchant_id 唯一），card_name / description / card_image / usage_notice / menu_config(JSON: balance/coupon/timesCard) / created_by / created_by_type

### 5.7 次卡（对齐现有代码）
- `member_times_card`：购买来源改为「门店现金售卡」，无 pay_order 关联
- `times_card_flow`：发卡/核销/过期/撤销
- `times_card_refund_record`：门店线下退款登记，仅留痕

### 5.8 总览 ER 图必须包含
`MERCHANT_MEMBER`、`MERCHANT_MEMBER_CARD`、`MEMBER_ACCOUNT`、`MEMBER_BALANCE_BUCKET`、`MEMBER_FLOW`、`RECHARGE_RECORD`、`RECHARGE_ACTIVITY(+tier/gift/store)`、`MEMBER_TIMES_CARD`、`TIMES_CARD_FLOW`、`COUPON/MEMBER_COUPON`。
**不得出现** `PAY_ORDER`、`REFUND_ORDER`、`CHANNEL_TRADE`、`SETTLE_*`、`WITHDRAW_*`、`RECON_*`、`NOTIFY_LOG`。

## 6. 接口设计（文档需给出完整请求/响应/权限/错误码）

### 6.1 商户侧：充值活动（保留）
- `POST /merchant/recharge-activity` 创建并发布
- `PUT /merchant/recharge-activity/:activityId` 编辑（档位/赠品整组替换）
- `POST /merchant/recharge-activity/:activityId/toggle-status` 启停
- `DELETE /merchant/recharge-activity/:activityId` 软删除
- `GET /merchant/recharge-activity/list`
- `GET /merchant/recharge-activity/:activityId`

### 6.2 商户侧：现金充值（新增）
- `POST /merchant/recharge-record` 现金充值录单
  - 入参：`userId`、`storeId`、`cashAmount`、可选 `activityId`+`tierId`、`remark`
  - 校验：门店归属当前账号数据权限；活动有效性；档位金额匹配；每人限充；会员存在
  - 事务：创建 record → 建/锁 account → 建本金/赠送桶 → 写流水 → 更新 account.total_balance → 活动 used_count+1 → 发放赠券/赠次卡（失败进 `recharge_gift_issue_record` 待补发）
- `GET /merchant/recharge-record/list` 记录列表（门店/会员/时间/状态筛选）
- `GET /merchant/recharge-record/:recordId` 详情（含桶与流水）
- `POST /merchant/recharge-record/:recordId/revoke` 撤销（仅 status=1）
- `GET /merchant/member/:userId/balance` 会员余额（账户 + 桶列表）
- `GET /merchant/member/:userId/flow/list` 会员余额流水
- `POST /merchant/member/:userId/adjust` 调账（type 4/5，必填原因）

### 6.3 C 端：只读
- `GET /app/recharge-activity/list?storeId=` 可参与活动
- `GET /app/member/card` 商户会员卡
- `GET /app/member/balance` 我的余额
- `GET /app/member/flow` 我的余额流水

### 6.4 次卡（改造）
- `POST /merchant/times-card/sell` 现金售卡（userId/productId/quantity/payAmount/remark）
- `GET /merchant/times-card/list`、`GET /merchant/times-card/:cardId`
- `POST /merchant/times-card/:cardId/verify` 核销
- `POST /merchant/times-card/:cardId/refund-record` 线下退款登记
- C 端仅查询持卡与流水

### 6.5 必须删除的接口
`/app/recharge/order`、`/app/recharge/pay`、`/pay/**`、支付回调、退款申请、结算、提现、对账、分账相关全部删除，README 与 openapi.yaml 同步。

## 7. 流程文档要点

### 7.1 现金充值入账
店员选会员 → 输入现金额 → 命中活动档位（可选）→ 校验 → 事务录单/建桶/写流水/发赠品 → 返回记录号与入账明细。

### 7.2 撤销充值
仅已确认记录；校验权限与状态 → 事务：桶作废或扣回 remain、写 `flow_type=7` 负流水、账户汇总回退、活动 used_count 回退、赠品作废/回收 → 记录 status=2 + 审计字段。
若桶已被部分消费，需按「先撤销剩余、已消费部分转调账挂账」的策略明确写出，不允许 remain 为负。

### 7.3 过期清零
每日 01:00 扫描 `status=1 AND expire_at < NOW()`，remain 清零、status=2、写 `flow_type=6` 负流水、账户汇总回退。

### 7.4 余额消费抵扣
店员在门店录消费单 → 校验 scope 覆盖当前门店 → 按抵扣顺序扣桶 → 写 `flow_type=3` 负流水 → 同步账户余额。**无冻结、无支付确认环节**。

### 7.5 次卡现金售卡
门店收款 → 录单 → 生成 `member_times_card` + `times_card_flow(发卡)`；核销/退款登记沿用现有逻辑，去除支付关联。

## 8. 文件级变更清单

| # | 文件 | 动作 | 关键内容 |
|---|---|---|---|
| 1 | `.trae/docs/README.md` | 重写 | 新定位、真实目录树、阅读顺序、删除不存在文件引用 |
| 2 | `.trae/docs/00-overview/01-项目背景与业务定位.md` | 重写 | 去支付；现金充值/次卡售卡/开店缴费边界 |
| 3 | `.trae/docs/00-overview/02-术语表.md` | 重写 | 新增现金充值记录、会员卡、储值桶；删除支付/冻结/对账术语 |
| 4 | `.trae/docs/00-overview/03-角色与权限矩阵.md` | 编辑 | 校核录单/撤销/调账权限，去除支付相关权限 |
| 5 | `.trae/docs/01-architecture/01-系统架构与技术栈.md` | 新增 | Node/Express/Sequelize/Redis、分层、无支付网关 |
| 6 | `.trae/docs/01-architecture/02-领域划分与模块边界.md` | 新增 | 组织/会员/储值/次卡/营销/统计六域 |
| 7 | `.trae/docs/01-architecture/03-总览ER图.md` | 重写 | 按 5.8 重画 |
| 8 | `.trae/docs/02-database/05-会员余额域DDL.md` | 重写（保留文件名） | 标题改「会员储值与现金充值域 DDL」，写 account/bucket/flow/recharge_record + 活动表 |
| 9 | `.trae/docs/02-database/06-会员档案与会员卡DDL.md` | 新增 | merchant_member / merchant_member_card |
| 10 | `.trae/docs/03-api/05-充值活动与充值接口.md` | 重写 | 按第 6 节 |
| 11 | `.trae/docs/03-api/12-项目与次卡接口.md` | 重写购买段 | 现金售卡，删除支付/回调参数 |
| 12 | `.trae/docs/03-api/14-会员与会员卡接口.md` | 新增 | 会员卡 CRUD、会员档案、余额/流水查询 |
| 13 | `.trae/docs/03-api/00-接口规范.md` | 编辑 | 错误码表改为第 4 节；删除支付签名/回调规范 |
| 14 | `.trae/docs/03-api/openapi.yaml` | 编辑 | 删除支付/退款/结算/对账路径，补现金充值路径 |
| 15 | `.trae/docs/04-flow/03-充值入账流程.md` | 重写 | 现金入账/撤销/过期 |
| 16 | `.trae/docs/04-flow/09-次卡核销流程.md` | 编辑 | 购买改现金售卡，去除支付 |
| 17 | `.trae/docs/04-flow/01-开店流程.md` | 编辑 | 缴费改线下说明 |
| 18 | `.trae/docs/05-rules/04-余额扣减算法.md` | 重写 | 去冻结，按桶扣减 + 撤销回滚 |
| 19 | `.trae/docs/05-rules/05-金额与费率计算.md` | 编辑 | 删除手续费/费率支付计算，保留金额分单位规范 |
| 20 | `.trae/docs/05-rules/01-状态机定义.md` | 编辑 | 删除支付/退款/结算状态机，新增充值记录状态机 |
| 21 | `.trae/docs/05-rules/02-幂等规则.md` | 编辑 | 幂等键改为 record_no/biz_no，删支付回调幂等 |
| 22 | `.trae/docs/06-dev/01-开发任务拆解.md` | 重写 | 按代码改造顺序列任务 |
| 23 | `.trae/docs/06-dev/02-接口Mock示例.md` | 编辑 | 支付示例替换为现金充值示例 |
| 24 | `.trae/docs/06-dev/04-遗留与待补缺清单.md` | 重写 | 列出代码待改项与优先级 |

## 9. 验证步骤（文档完成后执行）

1. **失效引用检查**
   ```bash
   # 提取 README 中所有 /docs 路径，逐个校验文件存在
   grep -oE '\.?/?docs/[A-Za-z0-9_./\u4e00-\u9fa5-]+\.md' .trae/docs/README.md | ...
   ```
   要求：README 中每个引用路径都真实存在。
2. **支付术语残留检查**
   ```bash
   rg -n "第三方支付|支付回调|组合支付|冻结|解冻|结算|提现|分账|对账|pay_order|recharge_order|frozen_amount|REFUND_ORDER|SETTLE_|WITHDRAW_|RECON_" .trae/docs
   ```
   允许残留仅限「明确不做」边界章节；其余必须为 0。
3. **错误码一致性**
   ```bash
   rg -n "7002[3-9]|7003[0-5]|70014|70015" .trae/docs
   ```
   要求：同一 code 全文含义一致，无「活动未开始=70024」。
4. **ER 图实体检查**：ER 文档不得出现第 5.8 节黑名单实体。
5. **术语一致性**：全文只使用「现金充值记录 / 储值余额 / 会员卡 / 次卡」，禁止「充值订单」指代现金录单。
6. **接口一致性**：openapi.yaml 路径集合与第 6 节一致，无支付类路径。
7. **人工确认**：由用户确认文档口径后再进入代码改造。

## 10. 后续代码改造映射（本 Spec 不执行）

| 顺序 | 代码改造 | 依赖文档 |
|---|---|---|
| 1 | 新增 `recharge_record`、`member_account`、`member_balance_bucket`、`member_flow` 迁移与模型 | 02-database/05 |
| 2 | 新增现金充值录单/撤销/余额/调账 service 与 controller | 03-api/05 |
| 3 | `recharge_gift_issue_record.recharge_order_no` 改 `recharge_record_no` | 02-database/05 |
| 4 | 错误码调整（70024/70025~70030/70035） | 03-api/00 |
| 5 | 次卡购买改现金售卡，移除支付依赖 | 03-api/12、04-flow/09 |
| 6 | 删除支付/对账/结算遗留代码与依赖 | README、01-architecture |

## 11. 待用户确认

1. 错误码新表（第 4 节）是否认可，尤其是 70025~70030 后移一位。
2. 撤销充值时「桶已被部分消费」的处理策略：建议「已消费部分不追回，仅撤销剩余余额并标记记录已撤销，差额在备注中说明」；是否需要改为「允许负余额挂账」（不推荐）。
3. 新增文档编号：`02-database/06-会员档案与会员卡DDL.md`、`03-api/14-会员与会员卡接口.md` 是否接受。
