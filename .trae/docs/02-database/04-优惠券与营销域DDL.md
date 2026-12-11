<!--
file: 04-优惠券与营销域DDL.md
depends: [00-数据规范.md, 01-组织域DDL.md, 02-用户域DDL.md, 03-项目与次卡域DDL.md]
depended_by: [03-api/13-优惠券接口.md, 04-flow/10-优惠券核销流程.md]
scope: coupon/coupon_product/member_coupon/coupon_use_record
note: 优惠券只抵扣消费金额或兑换项目, 不涉及任何资金操作, 无线上退款
-->
# 优惠券与营销域 DDL

> 通用规则:
> - 金额一律 **分**; 折扣一律 **万分比**(8000=8折, 10000=不打折)
> - 适用范围 `scope_type` 与项目/次卡完全一致: 2=仅本门店(默认) 3=指定门店；旧值 1(ALL_STORE) 已废除，后端静默归一化为 2
> - 门店侧优惠券接口仅允许 MERCHANT_ADMIN（门店老板/门店员工）调用，创建的券**强制** `scope_type=2` 且 `scope_store_id=0`；SUPER_ADMIN、SALESPERSON 均返回 403，平台管理需求后续单独提供接口
> - 券核销只抵扣金额/兑换权益, **不产生资金流水, 不提供线上退款**

## 枚举总表

### coupon_type 券类型
| 值 | 编码 | 含义 | 必填字段 |
|---|---|---|---|
| 1 | FULL_REDUCTION | 满减券(代金券) | face_value, threshold_amount |
| 2 | DISCOUNT | 折扣券 | discount_rate, max_discount |
| 3 | EXCHANGE | 兑换券(免费兑换指定项目1次) | face_value, apply_scope=2 |

### status 券状态 (模板与用户券分开定义)

模板 `coupon.status`:
| 值 | 含义 |
|---|---|
| 1 | 启用(可领取/可用) |
| 2 | 停用(不可领取, 已领出的仍可用) |
| 3 | 已删除(软删) |

用户券 `member_coupon.status`:
| 值 | 含义 |
|---|---|
| 1 | 未使用 |
| 2 | 已使用 |
| 3 | 已过期 |
| 4 | 已作废(门店主动作废/风控) |

---

## coupon 优惠券模板

### DDL
```sql
CREATE TABLE coupon (
  id               BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  coupon_no        VARCHAR(32) NOT NULL COMMENT '券模板编号, 例: CP0001',
  store_id      BIGINT UNSIGNED NOT NULL COMMENT '所属门店ID',
  scope_type       TINYINT NOT NULL DEFAULT 2 COMMENT '适用范围:2仅本门店(默认) 3指定门店',
  scope_store_id   BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'scope_type=3时的门店ID, 其他=0',
  coupon_name      VARCHAR(128) NOT NULL COMMENT '优惠券名称, 例: 满200减30',
  coupon_type      TINYINT NOT NULL COMMENT '券类型:1满减券 2折扣券 3兑换券',
  face_value       BIGINT NOT NULL DEFAULT 0 COMMENT '券面额, 单位:分; 满减券/兑换券使用',
  discount_rate    INT NOT NULL DEFAULT 10000 COMMENT '折扣率, 万分比; 8000=8折, 10000=不打折',
  max_discount     BIGINT NOT NULL DEFAULT 0 COMMENT '折扣券最高抵扣金额, 单位:分; 0=不封顶',
  threshold_amount BIGINT NOT NULL DEFAULT 0 COMMENT '使用门槛, 单位:分; 0=无门槛',
  apply_scope      TINYINT NOT NULL DEFAULT 1 COMMENT '适用项目范围:1全部项目 2指定项目',
  issue_type       TINYINT NOT NULL DEFAULT 1 COMMENT '发放方式:1用户可主动领取 2仅后台/充值发放',
  total_count      INT NOT NULL DEFAULT -1 COMMENT '发行总量, -1=不限量',
  received_count   INT NOT NULL DEFAULT 0 COMMENT '已领取数量',
  used_count       INT NOT NULL DEFAULT 0 COMMENT '已核销数量',
  per_user_limit   INT NOT NULL DEFAULT 1 COMMENT '每人限领张数, 0=不限',
  valid_type       TINYINT NOT NULL DEFAULT 1 COMMENT '有效期类型:1固定日期区间 2领取后N天有效',
  valid_start_at   DATETIME DEFAULT NULL COMMENT '固定有效期开始时间, valid_type=1时必填',
  valid_end_at     DATETIME DEFAULT NULL COMMENT '固定有效期结束时间, valid_type=1时必填',
  valid_days       INT DEFAULT NULL COMMENT '领取后有效天数, valid_type=2时必填',
  start_at         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '领取开始时间, 默认创建时刻',
  end_at           DATETIME DEFAULT NULL COMMENT '领取结束时间, NULL=不限',
  status           TINYINT NOT NULL DEFAULT 1 COMMENT '状态:1启用 2停用 3已删除',
  description      VARCHAR(512) COMMENT '使用说明(展示给用户)',
  sort             INT NOT NULL DEFAULT 0 COMMENT '排序值, 越大越靠前',
  version          INT NOT NULL DEFAULT 0 COMMENT '乐观锁版本号, 领取/核销计数用',
  created_by       BIGINT UNSIGNED DEFAULT 0 COMMENT '创建者ID',
  created_by_type  TINYINT NOT NULL DEFAULT 2 COMMENT '创建者类型:1平台账号 2门店管理员',
  created_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_coupon_no (coupon_no),
  KEY idx_status (store_id, status),
  KEY idx_scope (store_id, scope_type, scope_store_id),
  KEY idx_time (start_at, end_at)
) COMMENT='优惠券模板(门店发放的活动券)';
```

### 字段注释

| 字段 | 类型 | 说明 |
|---|---|---|
| id | BIGINT UNSIGNED | 主键自增 |
| coupon_no | VARCHAR(32) | 模板编号 `CP` + 4位序号, 全局唯一 |
| store_id | BIGINT UNSIGNED | 所属门店ID |
| scope_type | TINYINT | 2=仅本门店(默认) 3=指定门店; 门店管理员创建强制=2 |
| scope_store_id | BIGINT UNSIGNED | scope_type=3 时的门店ID, 其余为 0 |
| coupon_name | VARCHAR(128) | 券名称, 必填 |
| coupon_type | TINYINT | 1=满减券 2=折扣券 3=兑换券 |
| face_value | BIGINT | 券面额(分)。满减券=抵扣金额; 兑换券=项目参考价(仅展示) |
| discount_rate | INT | 折扣率(万分比)。8000=8折; 仅折扣券使用 |
| max_discount | BIGINT | 折扣券最高抵扣(分), 0=不封顶 |
| threshold_amount | BIGINT | 使用门槛(分), 0=无门槛, 须满足「订单金额≥门槛」 |
| apply_scope | TINYINT | 1=全部项目 2=指定项目(见 coupon_product) |
| issue_type | TINYINT | 1=用户可主动领取 2=仅后台/充值活动发放 |
| total_count | INT | 发行总量, -1=不限量 |
| received_count | INT | 已领取数, 领取时原子 +1 |
| used_count | INT | 已核销数, 核销时原子 +1 |
| per_user_limit | INT | 每人限领张数, 0=不限 |
| valid_type | TINYINT | 1=固定日期区间 2=领取后 N 天 |
| valid_start_at | DATETIME | 固定有效期开始, valid_type=1 必填 |
| valid_end_at | DATETIME | 固定有效期结束, valid_type=1 必填 |
| valid_days | INT | 领取后有效天数, valid_type=2 必填 |
| start_at | DATETIME | 领取开始时间, 默认创建时刻 |
| end_at | DATETIME | 领取结束时间, NULL=不限 |
| status | TINYINT | 1=启用 2=停用 3=已删除 |
| description | VARCHAR(512) | 使用说明 |
| sort | INT | 排序值 |
| version | INT | 乐观锁版本 |
| created_by | BIGINT UNSIGNED | 创建者ID |
| created_by_type | TINYINT | 1=平台账号 2=门店管理员 |

### 业务规则

| 规则 | 说明 |
|---|---|
| 名称必填 | coupon_name 非空 |
| 数量校验 | 满减券 face_value>0; 折扣券 0<discount_rate<10000; 兑换券必须 apply_scope=2 |
| 门槛校验 | threshold_amount ≥ 0; 折扣券门槛可为 0 |
| 发行量 | total_count=-1 不限; 领取时 `received_count+1` 原子更新且不超总量 |
| 限领 | per_user_limit 按 user_id 统计已领张数 |
| 有效期 | valid_type=1 用固定区间; =2 领取时按 valid_days 计算并写入用户券 |
| 停用 | status=2 后不可新领取, 已领取的券仍可用 |
| 门店限制 | 门店管理员创建时后端强制 scope_type=2, scope_store_id=0, 忽略客户端传参 |
| 范围选择 | 当前门店侧接口固定 scope_type=2；历史 scope_type=3 数据保持有效，后续平台专用接口另行定义 |
| 资金 | 券仅抵扣金额/兑换权益, **不产生资金流水, 不提供线上退款** |

---

## coupon_product 券适用项目

### DDL
```sql
CREATE TABLE coupon_product (
  id          BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  coupon_id   BIGINT UNSIGNED NOT NULL COMMENT '优惠券模板ID',
  product_id  BIGINT UNSIGNED NOT NULL COMMENT '适用项目ID',
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uk_coupon_product (coupon_id, product_id),
  KEY idx_product (product_id)
) COMMENT='优惠券适用项目(多对多)';
```

### 字段注释
| 字段 | 类型 | 说明 |
|---|---|---|
| coupon_id | BIGINT UNSIGNED | 优惠券模板ID |
| product_id | BIGINT UNSIGNED | 项目ID; 必须属于同一门店且状态未删除 |

### 业务规则
- `coupon.apply_scope=2` 时至少配置 1 个项目
- `apply_scope=1` 时本表无数据, 表示全部项目可用
- 项目删除后, 已领取的券仍可用? → **不可用**: 兑换券按快照项目失效, 满减/折扣券若指定项目已删除则仅对剩余项目可用

---

## member_coupon 用户优惠券

### DDL
```sql
CREATE TABLE member_coupon (
  id               BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  user_coupon_no   VARCHAR(32) NOT NULL COMMENT '用户券码, 例: UC2026110600012345',
  coupon_id        BIGINT UNSIGNED NOT NULL COMMENT '来源券模板ID',
  user_id          BIGINT UNSIGNED NOT NULL COMMENT 'C端用户ID',
  store_id      BIGINT UNSIGNED NOT NULL COMMENT '门店ID',
  coupon_name      VARCHAR(128) NOT NULL COMMENT '券名称快照',
  coupon_type      TINYINT NOT NULL COMMENT '券类型快照:1满减 2折扣 3兑换',
  face_value       BIGINT NOT NULL DEFAULT 0 COMMENT '面额快照, 单位:分',
  discount_rate    INT NOT NULL DEFAULT 10000 COMMENT '折扣率快照, 万分比',
  max_discount     BIGINT NOT NULL DEFAULT 0 COMMENT '最高抵扣快照, 单位:分',
  threshold_amount BIGINT NOT NULL DEFAULT 0 COMMENT '使用门槛快照, 单位:分',
  scope_type       TINYINT NOT NULL DEFAULT 2 COMMENT '适用范围快照:2仅本门店 3指定门店',
  scope_store_id   BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'scope_type=3时的门店ID快照',
  apply_scope      TINYINT NOT NULL DEFAULT 1 COMMENT '适用项目范围快照:1全部项目 2指定项目',
  applicable_product_ids VARCHAR(512) COMMENT '适用项目ID列表快照(JSON数组), apply_scope=2时使用',
  valid_start_at   DATETIME NOT NULL COMMENT '生效时间',
  valid_end_at     DATETIME NOT NULL COMMENT '失效时间, 到此时间后不可用',
  source           TINYINT NOT NULL DEFAULT 1 COMMENT '来源:1主动领取 2后台发放 3充值赠送 4活动赠送',
  status           TINYINT NOT NULL DEFAULT 1 COMMENT '状态:1未使用 2已使用 3已过期 4已作废',
  received_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '领取时间',
  used_at          DATETIME DEFAULT NULL COMMENT '使用时间',
  used_store_id    BIGINT UNSIGNED DEFAULT 0 COMMENT '使用门店ID',
  used_product_id  BIGINT UNSIGNED DEFAULT 0 COMMENT '使用项目ID',
  used_order_no    VARCHAR(32) DEFAULT NULL COMMENT '关联订单号(消费抵扣时)',
  version          INT NOT NULL DEFAULT 0 COMMENT '乐观锁版本号',
  created_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_user_coupon_no (user_coupon_no),
  KEY idx_user (user_id, status),
  KEY idx_user_store (user_id, store_id, status),
  KEY idx_coupon (coupon_id),
  KEY idx_expire (status, valid_end_at)
) COMMENT='用户优惠券(一个用户可持有多张不同门店的券)';
```

### 字段注释

| 字段 | 类型 | 说明 |
|---|---|---|
| id | BIGINT UNSIGNED | 主键自增 |
| user_coupon_no | VARCHAR(32) | 用户券码 `UC` + yyyyMMdd + 8位雪花, 全局唯一 |
| coupon_id | BIGINT UNSIGNED | 来源模板ID, 便于统计 |
| user_id | BIGINT UNSIGNED | 持券用户ID |
| store_id | BIGINT UNSIGNED | 门店ID |
| coupon_name | VARCHAR(128) | 券名快照, 模板改名不影响已领券 |
| coupon_type | TINYINT | 券类型快照 |
| face_value | BIGINT | 面额快照(分) |
| discount_rate | INT | 折扣率快照(万分比) |
| max_discount | BIGINT | 折扣封顶快照(分) |
| threshold_amount | BIGINT | 门槛快照(分) |
| scope_type | TINYINT | 适用范围快照, 领取时固化 |
| scope_store_id | BIGINT UNSIGNED | 指定门店快照 |
| apply_scope | TINYINT | 适用项目范围快照 |
| applicable_product_ids | VARCHAR(512) | 适用项目ID的 JSON 数组快照, 如 `[1,2,3]` |
| valid_start_at | DATETIME | 生效时间; 固定区间=模板开始时间, 领取后N天=领取时刻 |
| valid_end_at | DATETIME | 失效时间; 领取后N天=领取时刻+N天 |
| source | TINYINT | 1=主动领取 2=后台发放 3=充值赠送 4=活动赠送 |
| status | TINYINT | 1=未使用 2=已使用 3=已过期 4=已作废 |
| received_at | DATETIME | 领取时间 |
| used_at | DATETIME | 使用时间 |
| used_store_id | BIGINT UNSIGNED | 核销/抵扣门店ID |
| used_product_id | BIGINT UNSIGNED | 使用的项目ID |
| used_order_no | VARCHAR(32) | 关联消费订单号 |
| version | INT | 乐观锁版本 |

### 状态机
```
未使用(1) --核销/抵扣成功--> 已使用(2)
未使用(1) --valid_end_at<now--> 已过期(3)
未使用(1) --门店作废/风控--> 已作废(4)
已使用/已过期/已作废 → 终态
```

### 业务规则

| 规则 | 说明 |
|---|---|
| 一用户多券 | 可持有多家门店的券, 查询按 user_id 过滤 |
| 快照固化 | 领取时把券类型/面额/门槛/范围全部快照, 模板后续修改不影响已领券 |
| 不找零 | 抵扣金额不超过订单应付金额, 超出部分不退还、不折现 |
| 一单一张 | 同一笔订单最多使用 1 张券 |
| 过期 | 定时任务把 `status=1 AND valid_end_at<now` 置为 3 |
| 线下退款 | 券已核销后线下退款时**不退还券**, 如需补券由门店另行发放 |
| 作废 | 门店可批量作废未使用的券(需记录原因) |
| 不可转赠 | 券仅限领取人本人使用 |

---

## coupon_use_record 优惠券核销记录

### DDL
```sql
CREATE TABLE coupon_use_record (
  id               BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  record_no        VARCHAR(32) NOT NULL COMMENT '核销记录号, 例: CR2026110600012345',
  user_coupon_id   BIGINT UNSIGNED NOT NULL COMMENT '用户券ID',
  user_coupon_no   VARCHAR(32) NOT NULL COMMENT '用户券码快照',
  coupon_id        BIGINT UNSIGNED NOT NULL COMMENT '券模板ID',
  user_id          BIGINT UNSIGNED NOT NULL COMMENT '用户ID',
  store_id         BIGINT UNSIGNED NOT NULL COMMENT '使用门店ID',
  product_id       BIGINT UNSIGNED DEFAULT 0 COMMENT '使用项目ID, 0=未指定',
  order_no         VARCHAR(32) DEFAULT NULL COMMENT '关联消费订单号',
  use_type         TINYINT NOT NULL DEFAULT 1 COMMENT '使用方式:1消费下单抵扣 2到店扫码核销',
  order_amount     BIGINT NOT NULL DEFAULT 0 COMMENT '订单原始金额, 单位:分',
  discount_amount  BIGINT NOT NULL DEFAULT 0 COMMENT '实际抵扣金额, 单位:分',
  operator_type    TINYINT NOT NULL DEFAULT 2 COMMENT '操作者类型:1用户 2门店管理员 3平台账号 4系统',
  operator_id      BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '操作者ID',
  remark           VARCHAR(255) COMMENT '备注',
  created_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uk_record_no (record_no),
  UNIQUE KEY uk_user_coupon (user_coupon_id),
  KEY idx_user (user_id, created_at),
  KEY idx_store_product (store_id, product_id, created_at),
  KEY idx_coupon (coupon_id)
) COMMENT='优惠券核销记录(只追加, 不修改)';
```

### 字段注释

| 字段 | 类型 | 说明 |
|---|---|---|
| record_no | VARCHAR(32) | 记录号 `CR` + yyyyMMdd + 8位雪花 |
| user_coupon_id | BIGINT UNSIGNED | 用户券ID; `uk_user_coupon` 保证一张券只能核销一次 |
| user_coupon_no | VARCHAR(32) | 用户券码快照 |
| coupon_id | BIGINT UNSIGNED | 券模板ID |
| user_id | BIGINT UNSIGNED | 用户ID |
| store_id | BIGINT UNSIGNED | 使用门店ID |
| product_id | BIGINT UNSIGNED | 使用项目ID |
| order_no | VARCHAR(32) | 关联消费订单号 |
| use_type | TINYINT | 1=消费下单抵扣 2=到店扫码核销 |
| order_amount | BIGINT | 订单原始金额(分) |
| discount_amount | BIGINT | 实际抵扣金额(分) |
| operator_type | TINYINT | 操作者类型 |
| operator_id | BIGINT UNSIGNED | 操作者ID |
| remark | VARCHAR(255) | 备注 |

### 业务规则
- **只追加**, 禁止 UPDATE/DELETE
- 与 `member_coupon.status=2` 的更新在同一事务
- **券统计口径**: 领取数=COUNT(member_coupon), 使用数=COUNT(coupon_use_record), 抵扣总额=SUM(discount_amount)

---

## 表间关系
```
store 1 ──N coupon 1 ──N coupon_product
                  │
                  └──N member_coupon 1 ──1 coupon_use_record
                             │
                             └──N verify_code (biz_type=2, biz_id=member_coupon.id)

app_user 1 ──N member_coupon (一个用户可持多门店券)
store 1 ──N coupon (scope_type=3 时为指定门店)
```

## 编号规则
| 对象 | 格式 | 示例 |
|---|---|---|
| 券模板编号 | `CP` + 4位序号 | CP0001 |
| 用户券码 | `UC` + yyyyMMdd + 8位雪花 | UC2026110600012345 |
| 核销记录号 | `CR` + yyyyMMdd + 8位雪花 | CR2026110600012345 |
