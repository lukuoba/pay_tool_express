<!--
file: README.md
scope: 文档索引与AI阅读顺序
-->
# 门店活动与会员储值系统 - 文档索引

## 一句话定位
面向线下连锁门店的「会员运营 + 活动 + 储值 + 次卡」工具：门店通过充值送活动拉新，店员收取现金为会员储值，会员到店用储值余额抵扣或核销次卡。

## 技术栈
- 后端: Node.js + Express + TypeScript
- ORM: Sequelize (MySQL 8.0)
- 缓存/锁: Redis
- 响应结构: `{ code: number, message: string, data?: T }`

## 三条资金红线
1. **不接支付通道**：无在线下单、无支付参数、无支付回调、无第三方账单。
2. **不做结算/提现/分账/线上退款**：钱不经过系统，退款只在门店线下处理，系统仅登记留痕。
3. **只记账不碰钱**：现金充值记录、储值余额、次卡发卡都是门店线下交易的系统留痕。

## 阅读顺序（供 AI 按序加载）
1. `/docs/00-overview/*` 业务背景、术语、角色权限矩阵
2. `/docs/01-architecture/*` 系统架构、领域划分、总览 ER 图
3. `/docs/02-database/00-数据规范.md` 建表前必读
4. `/docs/02-database/01~06-DDL.md` 分域建表
5. `/docs/05-rules/*` 状态机、幂等、权限、余额算法、金额规范
6. `/docs/03-api/00-接口规范.md` 再读各接口
7. `/docs/04-flow/*` 业务流程与定时任务
8. `/docs/06-dev/03-AI开发约定.md` 生成代码前必读

## 目录结构

```
/docs
├── README.md                          # 项目总览、文档索引、阅读顺序
├── 00-overview/
│   ├── 01-项目背景与业务定位.md
│   ├── 02-术语表.md                    # 统一命名(门店/门店/会员/余额桶/现金充值记录)
│   └── 03-角色与权限矩阵.md
├── 01-architecture/
│   ├── 01-系统架构与技术栈.md
│   ├── 02-领域划分与模块边界.md
│   └── 03-总览ER图.md                  # Mermaid 全局实体关系
├── 02-database/
│   ├── 00-数据规范.md                  # 命名/金额/索引/字符集/时间约定
│   ├── 01-组织域DDL.md                 # sys_user/merchant/store/merchant_admin/merchant_salesperson
│   ├── 02-用户域DDL.md                 # app_user/app_user_identity/member_level_config/region
│   ├── 03-项目与次卡域DDL.md           # product/product_image/member_times_card/times_card_flow/verify_code/times_card_refund_record
│   ├── 04-优惠券与营销域DDL.md         # coupon/coupon_product/member_coupon/coupon_use_record
│   ├── 05-会员余额域DDL.md             # member_account/member_balance_bucket/member_flow/recharge_record/recharge_activity*
│   └── 06-会员档案与会员卡DDL.md       # merchant_member/merchant_member_card
├── 03-api/
│   ├── 00-接口规范.md                  # 统一响应/错误码/鉴权/幂等/分页
│   ├── 01-认证与账号接口.md
│   ├── 02-门店接口.md
│   ├── 03-门店管理员接口.md
│   ├── 04-C端用户与等级接口.md
│   ├── 05-充值活动与充值接口.md        # 活动管理 + 现金充值录单/撤销 + 余额/流水/调账
│   ├── 12-项目与次卡接口.md            # 项目上下架 + 现金售卡 + 核销
│   ├── 13-优惠券接口.md                # 券模板管理/发放/统计 + 领券/抵扣/核销
│   ├── 14-会员与会员卡接口.md          # 会员档案、会员卡配置、C端余额/流水
│   └── openapi.yaml                    # 机器可读接口定义
├── 04-flow/
│   ├── 01-开店流程.md
│   ├── 03-充值入账流程.md              # 现金充值/撤销/过期/消费抵扣
│   ├── 09-次卡核销流程.md              # 现金售卡/核销/过期/线下退款登记
│   └── 10-优惠券核销流程.md            # 创建/领取/抵扣/扫码核销/过期/作废
├── 05-rules/
│   ├── 01-状态机定义.md                # 充值记录/余额桶/次卡/券/活动状态机
│   ├── 02-幂等规则.md                  # 各业务幂等键
│   ├── 03-数据权限规则.md              # 四类身份行级过滤
│   ├── 04-余额扣减算法.md              # 多桶选择/赠送优先/撤销/过期
│   └── 05-金额与费率计算.md            # 分/万分比/赠额计算
└── 06-dev/
    ├── 01-开发任务拆解.md              # 按代码改造顺序拆 issue 级任务
    ├── 02-接口Mock示例.md              # 每接口 request/response 样例
    ├── 03-AI开发约定.md                # 给AI的约束:命名/事务/异常/测试
    └── 04-遗留与待补缺清单.md          # 代码与文档差异、待改造项
```

> 说明：不存在支付、退款、结算、提现、对账、分账相关文档，因为这些能力系统不提供。
