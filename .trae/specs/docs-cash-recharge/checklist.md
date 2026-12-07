# Checklist：.trae 文档去支付化改造验收

## 一、索引与路径

- [x] `.trae/docs/README.md` 目录树与实际文件一一对应，无缺失项
- [x] README 阅读顺序中的路径均真实存在（00-overview / 01-architecture / 02-database / 03-api / 04-flow / 05-rules / 06-dev）
- [x] 文档间交叉引用无指向不存在文件（含 03-api/13 对「组合支付」旧文档的引用）

## 二、支付残留

- [x] `第三方支付|支付回调|pay_order|recharge_order|frozen_amount|pay_params|out_trade_no` 仅出现在「明确不做 / 边界 / 遗留清理」段落
- [x] 次卡域 DDL 无「未激活 / 支付成功即生效」描述，`status` 默认 2
- [x] 优惠券文档差额说明改为「线下现金 / 储值余额」，无第三方实付
- [x] 开店流程缴费改为线下说明，DDL 与接口示例移除 `pay_fee_rate` / `payFeeRate`

## 三、错误码一致性

- [x] `70014` / `70015` 仅表示次卡语义（不可核销 / 已有核销记录不可退款）
- [x] `70024` 仅表示会员卡已存在，不再表示活动未开始
- [x] `70025~70035` 在「03-api/00-接口规范」「03-api/05-充值活动与充值接口」及流程文档中含义一致
- [x] 「余额不足」统一为 `70028`，`70027` 仅表示超出限充次数

## 四、领域模型

- [x] `01-architecture/03-总览ER图.md` 无 `PAY_ORDER|SETTLE_|WITHDRAW_|RECON_|NOTIFY_LOG` 实体
- [x] 会员储值域仅 `member_account` / `member_balance_bucket` / `member_flow` / `recharge_record`，无冻结字段
- [x] `member_flow` 7 种类型与 spec 5.3 一致
- [x] 会员卡 `merchant_member_card` 每商户唯一约束已写明

## 五、接口与机器可读定义

- [x] `openapi.yaml` YAML 语法合法（ruby YAML 解析通过）
- [x] `openapi.yaml` 所有 `$ref` 均有对应定义（含 `MemberCardRequest`）
- [x] `openapi.yaml` 含现金充值录单/列表/详情/撤销、余额、流水、调账、会员卡、现金售卡、C 端会员卡/余额/流水共 12 个关键路径
- [x] `openapi.yaml` 使用的 tag 均已声明

## 六、术语

- [x] 全文统一使用「现金充值记录」「储值余额」「余额桶」「会员卡」
- [x] 「充值订单 / 第三方支付 / 冻结」仅出现在术语表的废弃对照行
