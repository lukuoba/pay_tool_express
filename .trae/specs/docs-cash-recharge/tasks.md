# Tasks：.trae 文档去支付化改造（门店现金充值 + 次卡现金售卡）

> 依赖：`spec.md` 已获用户确认后执行
> 原则：只改文档，不改代码；每完成任务后自检，不批量收尾

---

## [x] T1 基础定位与索引（对应 todo #1）
**文件**
- `.trae/docs/README.md`（重写）
- `.trae/docs/00-overview/01-项目背景与业务定位.md`（重写）
- `.trae/docs/00-overview/02-术语表.md`（重写）
- `.trae/docs/01-architecture/03-总览ER图.md`（重写）

**要求**
- README 目录树只列真实文件；阅读顺序与文件一一对应；删除所有支付/对账/结算文档引用
- 业务定位写清：现金充值记录、次卡现金售卡、开店缴费线下完成、余额不可提现
- 术语表删除「充值订单/第三方支付/冻结/对账」，新增「现金充值记录/储值余额/余额桶/会员卡」
- ER 图按 spec 5.8 实体清单重画，禁止支付类实体

**完成标准**
- README 所有路径存在
- ER 文档 grep 不到 `PAY_ORDER|SETTLE_|WITHDRAW_|RECON_|NOTIFY_LOG`

---

## [x] T2 会员储值与现金充值域 DDL（todo #2）
**文件**
- `.trae/docs/02-database/05-会员余额域DDL.md`（重写，保留文件名）

**要求**
- 标题改为「会员储值与现金充值域 DDL」
- 完整 DDL + 字段表 + 业务规则：`member_account`（无 frozen）、`member_balance_bucket`（total/used/remain，无 frozen，scope 快照）、`member_flow`（7 种 type）、`recharge_record`（RC 前缀、pay_method=1 现金、status 1/2、operater 审计、撤销字段）
- 保留并说明 `recharge_activity` 系列表；标注 `recharge_gift_issue_record.recharge_order_no → recharge_record_no` 为待改代码项
- 删除 `recharge_order`、支付回调、frozen 相关全部内容
- 明确 scope 枚举、抵扣顺序、过期、撤销回滚规则

**完成标准**
- 文档内 `frozen|recharge_order|支付` 仅出现在「已废弃说明」中
- 7 种 flow_type 与 spec 5.3 完全一致

---

## [x] T3 充值活动与现金充值接口（todo #3）
**文件**
- `.trae/docs/03-api/05-充值活动与充值接口.md`（重写）
- `.trae/docs/03-api/00-接口规范.md`（编辑错误码与删除支付规范）

**要求**
- 活动管理 6 个接口保留（创建/编辑/启停/删除/列表/详情）
- 新增现金充值录单、记录列表、记录详情、撤销、余额查询、流水列表、调账接口，含请求/响应示例、权限、错误码
- C 端仅保留活动列表、会员卡、我的余额/流水
- 错误码按 spec 第 4 节全量替换
- 删除下单/支付参数/回调/验签章节

**完成标准**
- 文档中不出现 `out_trade_no|pay_params|回调验签|notify`
- 每个接口都有权限、入参、响应、错误码四项

---

## [x] T4 流程与规则（todo #4）
**文件**
- `.trae/docs/04-flow/03-充值入账流程.md`（重写）
- `.trae/docs/05-rules/04-余额扣减算法.md`（重写）
- `.trae/docs/05-rules/05-金额与费率计算.md`（编辑）

**要求**
- 流程文档覆盖：现金入账、撤销、过期清零、消费抵扣、赠品发放失败补偿
- 给出事务边界、锁顺序、并发控制、异常回滚
- 余额扣减算法去掉冻结，写清选桶排序、条件 UPDATE、撤销回滚
- 金额规则保留「分/万分比」，删除支付手续费

**完成标准**
- 流程中无「先冻结后支付确认」
- 撤销流程明确「不产生负余额」的处理策略

---

## [x] T5 架构与会员卡文档（todo #5）
**文件**
- `.trae/docs/01-architecture/01-系统架构与技术栈.md`（新增）
- `.trae/docs/01-architecture/02-领域划分与模块边界.md`（新增）
- `.trae/docs/02-database/06-会员档案与会员卡DDL.md`（新增）
- `.trae/docs/03-api/14-会员与会员卡接口.md`（新增）

**要求**
- 架构文档说明 Express 分层、中间件、鉴权、无支付网关
- 领域划分：组织、会员、储值、次卡、营销、统计
- DDL 与代码 `MerchantMember`、`MerchantMemberCard` 字段逐一对齐
- 接口文档含会员卡新增/编辑/详情/查询，会员档案查询

**完成标准**
- DDL 字段名/类型/默认值与 `src/models` 一致
- 文档中 merchant_member_card 唯一性约束写明

---

## [x] T6 次卡改造（todo #6）
**文件**
- `.trae/docs/03-api/12-项目与次卡接口.md`（重写购买段）
- `.trae/docs/04-flow/09-次卡核销流程.md`（编辑）

**要求**
- 购买改为 `POST /merchant/times-card/sell` 现金售卡
- 删除 C 端下单、支付、回调、支付状态
- 核销/退款登记/过期流程保留，去除支付关联字段
- 发卡写 `times_card_flow`

**完成标准**
- 文档中无 `pay_order|支付成功|支付回调`
- 售卡入参/出参与 spec 6.4 一致

---

## [x] T7 开发任务与遗留（todo #7）
**文件**
- `.trae/docs/06-dev/01-开发任务拆解.md`（重写）
- `.trae/docs/06-dev/04-遗留与待补缺清单.md`（重写）
- `.trae/docs/06-dev/02-接口Mock示例.md`（编辑）

**要求**
- 任务按「DDL → 模型 → service → controller → 路由 → 错误码 → 次卡 → 清理」排序
- 每项任务标注依赖文档章节与验收标准
- 遗留清单列出现有代码与文档差异：错误码、recharge_order_no、支付残留依赖、frozen 字段
- Mock 示例替换支付为现金充值

**完成标准**
- 任务项可逐条执行，无「待定」
- 每个遗留项都有目标状态

---

## [x] T8 全量核查（todo #8）
**文件**
- 全部 `.trae/docs/**`、`.trae/docs/03-api/openapi.yaml`

**要求**
- 执行 spec 第 9 节 6 项检查
- 修正所有失效路径、错误码冲突、术语混用
- README 与目录树最终一致

**完成标准**
- 支付类关键词仅存在于「明确不做」边界章节
- 同一错误码全文唯一含义
- openapi 路径与文档接口清单一致
- 输出一份核查结果给用户

---

## 执行顺序与门禁

1. T1 → T2 → T3 → T4 → T5 → T6 → T7 → T8
2. 每个 Task 完成后立即自检并更新 todo 状态
3. T2 完成后需用户确认 DDL 口径，再继续 T3
4. T8 完成后需用户确认，才可进入代码改造阶段
