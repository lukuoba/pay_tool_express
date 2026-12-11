<!--
file: 03-项目与次卡域DDL.md
depends: [00-数据规范.md, 01-组织域DDL.md, 02-用户域DDL.md]
depended_by: [03-api/12-项目与次卡接口.md, 04-flow/09-次卡核销流程.md, 06-交易域DDL.md, 04-优惠券与营销域DDL.md]
scope: product/product_image/member_times_card/times_card_flow/verify_code
-->
# 项目与次卡域 DDL

> 设计原则: 金额单位统一为 **分**; 次数为整数; 有效期为空表示 **不限期**;
> 单店模型下门店平级独立，无 `is_head_store`；项目适用范围由 `scope_type` 控制，2 = 仅本门店（默认），3 = 指定门店（以代码 `SCOPE_TYPE_NAME` 为准）。

## 适用范围枚举 scope_type (全模块统一)

| 值 | 编码 | 含义 | 谁能创建 | 可用门店 |
|---|---|---|---|---|
| 2 | HEAD_ONLY | 仅本门店（**默认值**） | 门店老板 / 门店员工（门店侧接口强制） | 本门店 |
| 3 | SINGLE_STORE | 指定门店 | 历史数据及后续平台专用接口；当前门店侧接口不可创建 | 仅 scope_store_id 指向的门店 |

> 旧前端若传 `1`（原 ALL_STORE 枚举，已废除），后端静默归一化为 `2`；`1` 已不是有效枚举值。

**核心业务约束**
- 项目上架: `scope_type=2` 核销门店 = 项目所属门店；`scope_type=3` 核销门店 = `scope_store_id`
- 门店管理员（MERCHANT_ADMIN）创建项目时: **后端强制** `scope_type=2` 且 `scope_store_id=0`，忽略客户端传参（防伪造）
- 门店侧项目与次卡相关接口仅允许 MERCHANT_ADMIN（门店老板/门店员工）调用；SUPER_ADMIN、SALESPERSON 均返回 403，平台管理需求后续单独提供接口
- 历史 `scope_type=3` 数据仍按快照正常查询与核销，不因权限调整失效

---

## product 项目

### DDL
```sql
CREATE TABLE product (
  id              BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  product_no      VARCHAR(32) NOT NULL COMMENT '项目编号, 例: P0001',
  store_id     BIGINT UNSIGNED NOT NULL COMMENT '所属门店ID',
  scope_type      TINYINT NOT NULL DEFAULT 2 COMMENT '适用范围:2仅本门店(默认) 3指定门店',
  scope_store_id  BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'scope_type=3时的门店ID, 其他情况=0',
  product_name    VARCHAR(128) NOT NULL COMMENT '项目标题, 必填',
  product_type    TINYINT NOT NULL DEFAULT 1 COMMENT '项目类型:1单次服务项目 2次卡项目',
  price           BIGINT NOT NULL DEFAULT 0 COMMENT '售价, 单位:分; 0=免费',
  valid_days      INT DEFAULT NULL COMMENT '有效期天数, NULL=不限期; 次卡自购买成功起算',
  times_count     INT DEFAULT NULL COMMENT '次卡总次数, product_type=2时必填; 单次项目为NULL',
  stock           INT NOT NULL DEFAULT -1 COMMENT '可售库存, 单位:份; -1=不限量',
  sold_count      INT NOT NULL DEFAULT 0 COMMENT '累计销量(现金售卡成功的份数)',
  used_times      INT NOT NULL DEFAULT 0 COMMENT '累计核销次数(统计用, 由流水累加)',
  start_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '活动开始时间, 默认创建时刻',
  end_at          DATETIME DEFAULT NULL COMMENT '活动结束时间, NULL=不限',
  status          TINYINT NOT NULL DEFAULT 1 COMMENT '状态:1上架 2下架 3已删除(软删)',
  description     TEXT COMMENT '项目详情描述',
  sort            INT NOT NULL DEFAULT 0 COMMENT '排序值, 越大越靠前',
  purchase_limit  INT NOT NULL DEFAULT 0 COMMENT '每人限购份数, 0=不限购',
  version         INT NOT NULL DEFAULT 0 COMMENT '乐观锁版本号',
  created_by      BIGINT UNSIGNED DEFAULT 0 COMMENT '创建者ID',
  created_by_type TINYINT NOT NULL DEFAULT 2 COMMENT '创建者类型:1平台账号 2门店管理员',
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_product_no (product_no),
  KEY idx_store (store_id),
  KEY idx_scope (store_id, scope_type, scope_store_id),
  KEY idx_status (store_id, status),
  KEY idx_start_end (start_at, end_at)
) COMMENT='项目(服务项目/次卡模板)';
```

### 字段注释

| 字段 | 类型 | 说明 |
|---|---|---|
| id | BIGINT UNSIGNED | 主键自增 |
| product_no | VARCHAR(32) | 项目编号, 系统生成 `P` + 4位序号, 全局唯一 |
| store_id | BIGINT UNSIGNED | 所属门店ID |
| scope_type | TINYINT | 适用范围: 2=仅本门店(默认) 3=指定门店 |
| scope_store_id | BIGINT UNSIGNED | scope_type=3 时指向 store.id, 其余为 0 |
| product_name | VARCHAR(128) | 项目标题, **必填** |
| product_type | TINYINT | 1=单次服务项目(现场消费, 无次数) 2=次卡项目(预付多次) |
| price | BIGINT | 售价, 单位分; 次卡为购买价; 单次项目为单次价 |
| valid_days | INT | 有效期天数, NULL=不限期; 次卡有效期 = 售卡时间 + valid_days |
| times_count | INT | 次卡总次数, product_type=2 必填且 >0; 单次项目为 NULL |
| stock | INT | 可售库存份数, -1=不限量; 购买时原子扣减 |
| sold_count | INT | 累计销量, 现金售卡成功后 +1 |
| used_times | INT | 累计核销次数, 每次核销 +1, 用于项目使用统计 |
| start_at | DATETIME | 活动开始时间, 默认创建时刻, 可预约未来上架 |
| end_at | DATETIME | 活动结束时间, NULL=永久; 到期后不可购买 |
| status | TINYINT | 1=上架 2=下架 3=已删除 |
| description | TEXT | 项目详情描述, 可含 HTML/纯文本 |
| sort | INT | 排序值, 越大越靠前 |
| purchase_limit | INT | 每人限购份数, 0=不限购 |
| version | INT | 乐观锁版本, 并发购买/编辑用 |
| created_by | BIGINT UNSIGNED | 创建者ID, 配合 created_by_type |
| created_by_type | TINYINT | 1=平台账号(sys_user) 2=门店管理员(merchant_admin) |

### 业务规则

| 规则 | 说明 |
|---|---|
| 标题必填 | product_name NOT NULL, 空字符串拒绝 |
| **图片必填(至少1张)** | 上架前校验 product_image 至少存在 1 条, 否则拒绝上架(10002) |
| 价钱可空 | price=0 表示免费项目 |
| 有效期可空 | valid_days=NULL 表示不限期 |
| 次数可空 | product_type=1 时 times_count=NULL; product_type=2 时必填 >0 |
| 活动开始时间 | start_at 默认创建时刻; 可设未来时间, 到点自动可售 |
| 上架下架 | status 1↔2 切换; status=3 为软删除不可恢复 |
| 库存 | stock=-1 不限量; 有限库存时购买需原子扣减, 库存不足返回 70007 |
| 销量 | sold_count 仅在现金售卡成功后 +1, 取消/退款不回滚(另计 refund_count) |
| 门店创建限制 | 门店管理员创建时强制 scope_type=2, scope_store_id=0 |
| 范围判定 | scope_type=2 要求核销门店=项目所属门店；scope_type=3 要求核销门店=scope_store_id |
| 单次项目核销 | product_type=1 不生成次卡, 走消费订单扣款(交易域), 不计入次卡流水 |

---

## product_image 项目图片

### DDL
```sql
CREATE TABLE product_image (
  id          BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  product_id  BIGINT UNSIGNED NOT NULL COMMENT '所属项目ID',
  image_url   VARCHAR(512) NOT NULL COMMENT '图片URL(CDN绝对地址)',
  is_cover    TINYINT NOT NULL DEFAULT 0 COMMENT '1=封面图 0=详情图, 每项目仅一张封面',
  sort        INT NOT NULL DEFAULT 0 COMMENT '排序值, 越大越靠前',
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_product (product_id, sort),
  KEY idx_cover (product_id, is_cover)
) COMMENT='项目图片';
```

### 字段注释

| 字段 | 类型 | 说明 |
|---|---|---|
| id | BIGINT UNSIGNED | 主键自增 |
| product_id | BIGINT UNSIGNED | 项目ID |
| image_url | VARCHAR(512) | 图片完整URL, 必须是可公网访问的绝对地址 |
| is_cover | TINYINT | 1=封面(列表展示用) 0=详情图 |
| sort | INT | 排序值 |

### 业务规则
- 每项目最多 9 张图
- 封面图必须有且仅有一张: 新增时若首张自动设为封面; 切换封面需事务内先清零再置 1
- 删除项目时图片仅为软保留(不物理删)

---

## member_times_card 用户次卡

### DDL
```sql
CREATE TABLE member_times_card (
  id              BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  card_no         VARCHAR(32) NOT NULL COMMENT '次卡编号, 例: TC2026110600012345',
  user_id         BIGINT UNSIGNED NOT NULL COMMENT 'C端用户ID app_user.id',
  store_id        BIGINT UNSIGNED NOT NULL COMMENT '所属/购买门店ID(核销范围判定的默认门店)',
  product_id      BIGINT UNSIGNED NOT NULL COMMENT '来源项目ID',
  product_name    VARCHAR(128) NOT NULL COMMENT '项目标题快照(售卡时冗余)',
  product_image   VARCHAR(512) COMMENT '封面图快照URL(售卡时冗余)',
  scope_type      TINYINT NOT NULL DEFAULT 2 COMMENT '适用范围快照:2仅本门店 3指定门店',
  scope_store_id  BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'scope_type=3时的门店ID快照',
  total_times     INT NOT NULL COMMENT '总次数(购买时确定, 不可变)',
  used_times      INT NOT NULL DEFAULT 0 COMMENT '已核销次数',
  remain_times    INT NOT NULL COMMENT '剩余次数 = total_times - used_times',
  pay_amount      BIGINT NOT NULL DEFAULT 0 COMMENT '实付金额, 单位:分',
  buy_order_no    VARCHAR(32) COMMENT '售卡单号(现金售卡内部流水号, 无支付含义)',
  expire_at       DATETIME DEFAULT NULL COMMENT '失效时间, NULL=不限期',
  status          TINYINT NOT NULL DEFAULT 2 COMMENT '状态:2生效中 3已用完 4已过期 5已退款 6已冻结',
  version         INT NOT NULL DEFAULT 0 COMMENT '乐观锁版本号, 防并发超扣',
  remark          VARCHAR(255) COMMENT '备注',
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_card_no (card_no),
  KEY idx_user (user_id, status),
  KEY idx_user_store (user_id, store_id),
  KEY idx_store (store_id),
  KEY idx_product (product_id),
  KEY idx_expire (status, expire_at)
) COMMENT='用户次卡(一个用户可持有多家门店的多个次卡)';
```

### 字段注释

| 字段 | 类型 | 说明 |
|---|---|---|
| id | BIGINT UNSIGNED | 主键自增 |
| card_no | VARCHAR(32) | 次卡编号, `TC` + yyyyMMdd + 雪花后8位, 唯一 |
| user_id | BIGINT UNSIGNED | C端用户ID, 一个用户可有多张不同门店的卡 |
| store_id | BIGINT UNSIGNED | 所属/购买门店ID(在哪个门店买的) |
| product_id | BIGINT UNSIGNED | 来源项目ID |
| product_name | VARCHAR(128) | 项目标题快照, 项目改名不影响已购卡展示 |
| product_image | VARCHAR(512) | 封面图快照 |
| scope_type | TINYINT | 适用范围快照, **售卡时固化**, 后续项目改范围不影响已购卡 |
| scope_store_id | BIGINT UNSIGNED | scope_type=3 的门店快照 |
| total_times | INT | 总次数, 购买时确定 |
| used_times | INT | 已核销次数 |
| remain_times | INT | 剩余次数, 冗余字段便于原子扣减 |
| pay_amount | BIGINT | 实付金额, 单位分 |
| buy_order_no | VARCHAR(32) | 售卡单号, 现金售卡内部流水号, 与支付无关 |
| expire_at | DATETIME | 失效时间, NULL=不限期; = 售卡时间 + product.valid_days |
| status | TINYINT | 2=生效中 3=已用完 4=已过期 5=已退款 6=已冻结 |
| version | INT | 乐观锁版本号 |
| remark | VARCHAR(255) | 备注 |

### 状态机
```
售卡提交 --> 生效中(2)
生效中(2) --remain=0--> 已用完(3)
生效中(2) --expire_at<now--> 已过期(4)
生效中(2) --线下退款登记--> 已退款(5)
生效中(2) --门店冻结--> 已冻结(6)
已冻结(6) --解冻--> 生效中(2)
```
> 次卡售出即生效，无「未激活/待支付」状态。

### 业务规则

| 规则 | 说明 |
|---|---|
| 一用户多卡 | 同一用户可购买多个门店的次卡; 同一门店同一项目受 purchase_limit 限制 |
| 次数不可变 | total_times 购买后不可修改, 只能通过流水增减 used/remain |
| 剩余次数原子扣减 | `UPDATE ... SET used_times=used_times+1, remain_times=remain_times-1 WHERE id=? AND remain_times>0 AND status=2` |
| 生效时间 | 现金售卡事务提交即生效(status=2), 不发卡则无记录 |
| 过期 | valid_days=NULL 且 expire_at=NULL 表示永久有效 |
| 退款 | **无线上退款**; 仅支持门店老板录入「线下退款登记」(客户与门店线下处理), 且仅未核销(used_times=0)可登记 |
| 转赠 | 暂不支持 |

---

## times_card_flow 次卡流水

### DDL
```sql
CREATE TABLE times_card_flow (
  id            BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  flow_no       VARCHAR(32) NOT NULL COMMENT '流水号, 例: TF2026110600012345',
  card_id       BIGINT UNSIGNED NOT NULL COMMENT '次卡ID',
  user_id       BIGINT UNSIGNED NOT NULL COMMENT 'C端用户ID',
  store_id      BIGINT UNSIGNED NOT NULL COMMENT '核销门店ID',
  product_id    BIGINT UNSIGNED NOT NULL COMMENT '项目ID',
  flow_type     TINYINT NOT NULL COMMENT '流水类型:1购买发放 2核销扣次 3线下退款扣减 4过期清零 5人工调整 6系统赠送',
  change_times  INT NOT NULL COMMENT '次数变动: 正数=增加, 负数=减少',
  before_times  INT NOT NULL COMMENT '变动前剩余次数',
  after_times   INT NOT NULL COMMENT '变动后剩余次数',
  biz_no        VARCHAR(32) COMMENT '关联业务单号(核销凭证号/线下退款登记单号)',
  operator_type TINYINT NOT NULL DEFAULT 1 COMMENT '操作者类型:1用户 2门店管理员 3平台账号 4系统定时任务',
  operator_id   BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '操作者ID',
  remark        VARCHAR(255) COMMENT '备注(核销时可填服务人员/工位)',
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uk_flow_no (flow_no),
  KEY idx_card (card_id, created_at),
  KEY idx_user (user_id, created_at),
  KEY idx_store_product (store_id, product_id, flow_type)
) COMMENT='次卡流水(不可修改, 只追加)';
```

### 字段注释

| 字段 | 类型 | 说明 |
|---|---|---|
| flow_no | VARCHAR(32) | 流水号, `TF` + yyyyMMdd + 雪花后8位 |
| card_id | BIGINT UNSIGNED | 次卡ID |
| user_id | BIGINT UNSIGNED | 持卡用户ID |
| store_id | BIGINT UNSIGNED | **核销发生的门店ID**(统计门店使用次数靠这个字段) |
| product_id | BIGINT UNSIGNED | 项目ID |
| flow_type | TINYINT | 1购买发放 2核销扣次 3线下退款扣减 4过期清零 5人工调整 6系统赠送 |
| change_times | INT | 次数变动值, 核销为 -1 |
| before_times | INT | 变动前剩余 |
| after_times | INT | 变动后剩余 |
| biz_no | VARCHAR(32) | 关联业务单号 |
| operator_type | TINYINT | 操作者类型 |
| operator_id | BIGINT UNSIGNED | 操作者ID |
| remark | VARCHAR(255) | 备注 |

### 业务规则
- **只追加不修改**: 流水表禁止 UPDATE/DELETE
- 每次核销必须写一条 flow_type=2 的流水, 且与次数扣减在同一事务
- **项目使用次数统计** = `SELECT COUNT(*) FROM times_card_flow WHERE product_id=? AND store_id=? AND flow_type=2`
- **门店总核销次数** = 按 store_id 聚合

---

## verify_code 核销凭证 (通用, 次卡与优惠券共用)

### DDL
```sql
CREATE TABLE verify_code (
  id               BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  code_no          VARCHAR(64) NOT NULL COMMENT '一次性核销凭证串(32位随机)',
  biz_type         TINYINT NOT NULL COMMENT '业务类型:1次卡 2优惠券',
  biz_id           BIGINT UNSIGNED NOT NULL COMMENT '业务对象ID: biz_type=1时为次卡ID, =2时为用户券ID',
  code_type        TINYINT NOT NULL DEFAULT 1 COMMENT '凭证类型:1用户出示(商家扫) 2商家出示(用户扫)',
  user_id          BIGINT UNSIGNED NOT NULL COMMENT 'C端用户ID',
  store_id         BIGINT UNSIGNED NOT NULL COMMENT '门店ID',
  status           TINYINT NOT NULL DEFAULT 1 COMMENT '状态:1待核销 2已核销 3已失效(过期/作废)',
  expire_at        DATETIME NOT NULL COMMENT '凭证过期时间, 默认生成后120秒',
  used_at          DATETIME DEFAULT NULL COMMENT '核销时间',
  used_by_admin_id BIGINT UNSIGNED DEFAULT 0 COMMENT '核销操作的管理员ID',
  created_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uk_code_no (code_no),
  KEY idx_user_status (user_id, biz_type, status),
  KEY idx_biz (biz_type, biz_id, status),
  KEY idx_expire (status, expire_at)
) COMMENT='核销凭证(一次性动态码, 次卡/优惠券通用)';
```

### 字段注释

| 字段 | 类型 | 说明 |
|---|---|---|
| code_no | VARCHAR(64) | 32位随机串, 作为二维码内容, 全局唯一 |
| biz_type | TINYINT | 1=次卡 2=优惠券 |
| biz_id | BIGINT UNSIGNED | biz_type=1 时为 member_times_card.id; biz_type=2 时为 member_coupon.id |
| code_type | TINYINT | 1=用户出示(商家扫码, 推荐) 2=商家出示(用户扫码) |
| user_id | BIGINT UNSIGNED | 持卡/持券用户ID |
| store_id | BIGINT UNSIGNED | 核销门店ID; 用户出示模式下可为默认门店 |
| status | TINYINT | 1=待核销 2=已核销 3=已失效 |
| expire_at | DATETIME | 过期时间, 默认 120 秒, 过期即失效 |
| used_at | DATETIME | 实际核销时间 |
| used_by_admin_id | BIGINT UNSIGNED | 核销操作的管理员ID, 用于追责与统计 |

### 业务规则
- 一次一码: 核销成功后 status=2, **不可复用**
- 有效期 120 秒, 过期自动失效; 定时任务/惰性校验处理 status=3
- 同一用户同一业务对象同一时间只保留最近 1 个有效码(生成新码时旧码置失效)

---

## times_card_refund_record 线下退款登记

> 仅登记「客户与门店线下已完成退款」的事实, **不产生任何资金流水, 不调用第三方退款接口**。

### DDL
```sql
CREATE TABLE times_card_refund_record (
  id               BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  refund_no        VARCHAR(32) NOT NULL COMMENT '线下退款登记单号, 例: RF2026110600012345',
  card_id          BIGINT UNSIGNED NOT NULL COMMENT '次卡ID',
  card_no          VARCHAR(32) NOT NULL COMMENT '次卡编号快照',
  user_id          BIGINT UNSIGNED NOT NULL COMMENT 'C端用户ID',
  store_id         BIGINT UNSIGNED NOT NULL COMMENT '办理门店ID',
  product_id       BIGINT UNSIGNED NOT NULL COMMENT '项目ID',
  total_times      INT NOT NULL COMMENT '购买时总次数',
  used_times       INT NOT NULL COMMENT '登记时已核销次数(必须为0)',
  refund_times     INT NOT NULL COMMENT '本次作废的剩余次数',
  refund_amount    BIGINT NOT NULL DEFAULT 0 COMMENT '线下实际退还金额, 单位:分(仅记录, 非资金流水)',
  refund_method    TINYINT NOT NULL DEFAULT 1 COMMENT '线下退款方式:1现金 2微信/支付宝转账 3其他',
  operator_admin_id BIGINT UNSIGNED NOT NULL COMMENT '录入人 merchant_admin.id',
  operator_name    VARCHAR(64) COMMENT '门店经办人姓名',
  remark           VARCHAR(255) COMMENT '退款说明/凭证备注',
  created_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uk_refund_no (refund_no),
  UNIQUE KEY uk_card (card_id),
  KEY idx_user (user_id)
) COMMENT='次卡线下退款登记(资金由门店线下处理)';
```

### 字段注释

| 字段 | 类型 | 说明 |
|---|---|---|
| refund_no | VARCHAR(32) | 登记单号 `RF` + yyyyMMdd + 8位雪花, 唯一 |
| card_id | BIGINT UNSIGNED | 次卡ID; `uk_card` 保证一张卡只能登记一次 |
| card_no | VARCHAR(32) | 次卡编号快照 |
| user_id | BIGINT UNSIGNED | 持卡用户ID |
| store_id | BIGINT UNSIGNED | 办理门店ID |
| product_id | BIGINT UNSIGNED | 项目ID |
| total_times | INT | 购买时总次数 |
| used_times | INT | 登记时已核销次数, 必须为 0 |
| refund_times | INT | 本次作废的剩余次数 |
| refund_amount | BIGINT | 线下实际退还金额, 单位分, **仅记录不产生资金流水** |
| refund_method | TINYINT | 1=现金 2=微信/支付宝转账 3=其他 |
| operator_admin_id | BIGINT UNSIGNED | 录入人(门店老板) |
| operator_name | VARCHAR(64) | 门店实际经办人姓名 |
| remark | VARCHAR(255) | 退款说明/凭证备注 |

### 业务规则
- **无线上退款**: 系统不提供退款申请、审批、打款、退款回调等任何线上资金能力
- 仅 STORE_OWNER 可录入登记
- 仅 `used_times=0` 可登记; 已核销过拒绝(70015)
- 登记后次卡 status=5 已退款, remain_times=0, 不可再核销
- 同时写入 `times_card_flow(flow_type=3)` 一条流水, `biz_no=refund_no`

---

## 表间关系
```
store 1 ──N product 1 ──N product_image
              │
              └──N member_times_card 1 ──N times_card_flow
                        │
                        └──N verify_code

app_user 1 ──N member_times_card (一个用户可持多门店次卡)
store 1 ──N product (scope_type=3 时为指定门店)
```

---

## 初始化与编号规则

| 对象 | 格式 | 示例 |
|---|---|---|
| 项目编号 | `P` + 4位序号 | P0001 |
| 次卡编号 | `TC` + yyyyMMdd + 8位雪花 | TC2026110600012345 |
| 次卡流水号 | `TF` + yyyyMMdd + 8位雪花 | TF2026110600012345 |
| 核销凭证 | 32位随机串 | 9f3a...（不出现在业务单号体系） |
