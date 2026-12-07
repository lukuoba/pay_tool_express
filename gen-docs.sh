#!/usr/bin/env bash
# 自动创建 docs 目录结构
mkdir -p docs/00-overview docs/01-architecture docs/02-database docs/03-api docs/04-flow docs/05-rules

# 1. README
cat > docs/README.md <<'EOF'
<!--
file: README.md
scope: 文档索引与AI阅读顺序
-->
# 第三方支付服务平台 - 文档索引

## 技术栈
- 后端: Node.js + Express
- ORM: Sequelize (MySQL 8.0)
- 缓存/锁: Redis
- 响应结构: { code: number, message: string, data?: T }

## 阅读顺序(供AI按序加载)
1. /docs/00-overview/*            业务背景、术语、角色权限矩阵
2. /docs/01-architecture/03-总览ER图.md   全局实体关系
3. /docs/02-database/00-数据库规范.md     建表前必读
4. /docs/02-database/01~07-DDL.md         分域建表
5. /docs/05-rules/*               状态机、幂等、权限、余额算法
6. /docs/03-api/00-接口规范.md     再读各接口
7. /docs/04-flow/*                业务流程与定时任务
8. /docs/06-dev/03-AI开发约定.md   生成代码前必读
EOF

# 2. 术语表
cat > docs/00-overview/02-术语表.md <<'EOF'
<!--
file: 02-术语表.md
depends: []
depended_by: [全部]
scope: 统一命名,AI生成代码/注释/字段必须用此术语
-->
# 术语表

| 术语 | 英文/字段 | 定义 |
|---|---|---|
| 平台账号 | sys_user | 超级管理员、业务员，平台内部账号 |
| 超级管理员 | SUPER_ADMIN | 平台最高权限，管理业务员与全部商户 |
| 业务员 | SALESPERSON | 地推拓展商户，可管多个商户，离职商户归超管 |
| 商户 | merchant | 收款主体，资金进持牌机构分配的商户号 |
| 门店 | store | 商户下的经营场所，1商户:N门店(连锁) |
| 总管理员 | merchant_admin.is_owner=1 | 每商户唯一，管本商户所有门店 |
| 门店管理员 | merchant_admin.is_owner=0 & store_id>0 | 只管指定门店 |
| 商户级子管理员 | merchant_admin.is_owner=0 & store_id=0 | 管本商户所有门店(弱于总管理员) |
| C端用户 | app_user | 消费者，分游客/注册/充值三态 |
| 游客 | app_user.is_guest=1, member_level=0 | 未注册直接支付 |
| VIP | member_level=1 | 注册即得 |
| 超级VIP | member_level=2 | 充值成功过，永久，只升不降 |
| 会员账户 | member_account | 按(merchant_id,user_id)维度 |
| 余额桶 | member_balance_bucket | 按活动/适用范围分桶，本金与赠送分开记 |
| 适用范围 | scope_type | 1=MERCHANT全商户(总店活动) 2=STORE指定门店(分店活动) |
| 组合支付 | pay_order.balance_amount + pay_amount | 余额抵扣 + 第三方实付 |
| 冻结 | frozen_principal/frozen_gift | 下单时冻结，支付成功扣减，失败解冻 |
| 结算单 | settle_bill | T+0准实时(每小时)按商户批次生成 |
| 分账结果 | channel_split_result | 持牌方回传，只读展示 |
| 持牌机构 | - | 负责开户/审核/清算/分账落地 |

## 金额与费率约定
- 金额: BIGINT 存"分"
- 费率/折扣: INT 万分比 (60=0.6%, 10000=不打折)
- 时间: DATETIME UTC+8, 接口 ISO8601
EOF

# 3. ER图
cat > docs/01-architecture/03-总览ER图.md <<'EOF'
<!--
file: 03-总览ER图.md
depends: []
depended_by: [02-database/*, 03-api/*]
scope: 全局实体关系,不含字段细节
-->
# 总览 ER 图

## 组织与用户
```mermaid
erDiagram
  SYS_USER ||--o{ MERCHANT : "owner(owner_type=2)"
  SYS_USER ||--o{ MERCHANT_SALESPERSON : expands
  MERCHANT ||--o{ MERCHANT_SALESPERSON : has
  MERCHANT ||--o{ STORE : contains
  MERCHANT ||--o{ MERCHANT_ADMIN : has
  STORE ||--o{ MERCHANT_ADMIN : assigned
  APP_USER ||--o{ MEMBER_ACCOUNT : holds
  MEMBER_ACCOUNT ||--o{ MEMBER_BALANCE_BUCKET : contains
  MEMBER_BALANCE_BUCKET ||--o{ MEMBER_FLOW : logs
  MERCHANT ||--o{ RECHARGE_ACTIVITY : publishes
  APP_USER ||--o{ RECHARGE_ORDER : recharges
  MERCHANT ||--o{ RECHARGE_ORDER : receives
  APP_USER ||--o{ PAY_ORDER : places
  MERCHANT ||--o{ PAY_ORDER : receives
  PAY_ORDER ||--o{ REFUND_ORDER : refunds
  PAY_ORDER ||--o{ CHANNEL_TRADE : generates
  PAY_ORDER ||--o{ SETTLE_DETAIL : settled
  MERCHANT ||--o{ SETTLE_BILL : settles
  SETTLE_BILL ||--o{ SETTLE_DETAIL : contains
  SETTLE_BILL ||--o{ WITHDRAW_ORDER : pays
  CHANNEL_SPLIT_RESULT }o--|| MERCHANT : shows
  RECON_BILL ||--o{ RECON_DIFF : has
  NOTIFY_LOG }o--|| PAY_ORDER : notifies