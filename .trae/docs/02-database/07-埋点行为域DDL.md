<!--
file: 07-埋点行为域DDL.md
depends: [00-数据规范.md, 01-组织域DDL.md, 02-用户域DDL.md]
depended_by: [03-api/15-埋点与行为统计接口.md, 03-api/12-项目与次卡接口.md]
scope: track_event C端行为埋点事件表
-->
# 埋点行为域 DDL

> 统一记录 C 端用户与游客的行为事件，用于首页/商品/门店/券/充值页的访问与转化分析。
> 本表只追加、不更新、不删除；原 `product_view_log` 已并入本表（`event_type=2`）。

## 一、track_event 行为埋点事件

### 1.1 用途
替代原 `product_view_log` 单表方案，支持页面浏览、商品浏览、门店浏览、领券、购买、核销、分享等可扩展事件；登录用户按 `user_id` 识别，游客按 `anonymous_id` 识别。

### 1.2 DDL
```sql
CREATE TABLE track_event (
  id            BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  event_type    TINYINT UNSIGNED NOT NULL COMMENT '事件类型:1页面浏览 2商品浏览 3门店浏览 4次卡浏览 5优惠券浏览 6充值活动浏览 7领券 8购买 9核销 10分享',
  store_id      BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '门店ID, 0=未关联门店',
  user_id       BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'C端用户ID, 0=游客',
  anonymous_id  VARCHAR(64) NOT NULL DEFAULT '' COMMENT '游客标识(前端生成UUID), 登录用户可为空',
  target_id     BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '目标对象ID(商品/券/次卡等), 0=无',
  page_path     VARCHAR(128) NOT NULL DEFAULT '' COMMENT '页面路径',
  source        VARCHAR(32) NOT NULL DEFAULT '' COMMENT '来源渠道: home/search/share/scan/...',
  device_type   TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '设备类型:0未知 1iOS 2Android 3H5 4小程序',
  occurred_at   DATETIME NOT NULL COMMENT '前端事件发生时间',
  extra         JSON NULL COMMENT '扩展参数(序列化后不超过2048字节)',
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '入库时间',
  KEY idx_type_time (event_type, created_at),
  KEY idx_store_type_time (store_id, event_type, created_at),
  KEY idx_target (event_type, target_id),
  KEY idx_user (user_id),
  KEY idx_anonymous (anonymous_id)
) COMMENT='C端行为埋点事件(只追加)';
```

### 1.3 字段说明

| 字段 | 类型 | 说明 |
|---|---|---|
| id | BIGINT UNSIGNED | 主键 |
| event_type | TINYINT UNSIGNED | 事件类型，见 1.4 |
| store_id | BIGINT UNSIGNED | 归属门店，无法确定时写 0 |
| user_id | BIGINT UNSIGNED | 登录用户 `app_user.id`，游客写 0 |
| anonymous_id | VARCHAR(64) | 游客标识，前端首次进入生成并持久化（localStorage） |
| target_id | BIGINT UNSIGNED | 事件目标 ID：商品 ID / 券 ID / 次卡 ID 等 |
| page_path | VARCHAR(128) | 页面路径，如 `/pages/product/detail` |
| source | VARCHAR(32) | 来源渠道，如 `home` / `search` / `share` / `scan` |
| device_type | TINYINT UNSIGNED | 0未知 1iOS 2Android 3H5 4小程序 |
| occurred_at | DATETIME | 前端记录的事件发生时间（UTC+8） |
| extra | JSON | 扩展字段，序列化后上限 2048 字节 |
| created_at | DATETIME | 入库时间 |

### 1.4 事件类型枚举

| event_type | 编码 | 名称 | 典型 target_id |
|---|---|---|---|
| 1 | page_view | 页面浏览 | 0 |
| 2 | product_view | 商品浏览 | product.id |
| 3 | store_view | 门店浏览 | store.id |
| 4 | times_card_view | 次卡浏览 | member_times_card.id |
| 5 | coupon_view | 优惠券浏览 | coupon.id |
| 6 | recharge_view | 充值活动浏览 | recharge_activity.id |
| 7 | coupon_receive | 领券 | coupon.id |
| 8 | purchase | 购买 | product.id / recharge_activity.id |
| 9 | verify | 核销 | product.id |
| 10 | share | 分享 | 业务对象 ID |

### 1.5 统计口径

| 指标 | 口径 |
|---|---|
| PV | `COUNT(*)`，满足筛选条件的全部事件数 |
| UV | `COUNT(DISTINCT 身份)`：登录用户取 `u{user_id}`，游客取 `a{anonymous_id}`，跨身份不去重 |
| 按日趋势 | 以 `occurred_at` 的 UTC+8 日历日分组（`DATE(occurred_at)`） |

### 1.6 业务规则

| 规则 | 说明 |
|---|---|
| 只追加 | 不做更新与物理删除；数据清理由定时任务按保留期删除（默认 180 天） |
| 登录优先 | 同一请求同时带 `user_id` 与 `anonymous_id` 时，UV 以 `user_id` 为准 |
| 游客可上报 | 未登录也可上报，必须携带 `anonymous_id`，否则事件被丢弃 |
| 批量上限 | 单次上报最多 20 条，超出报 `10002` |
| 事件时间 | `occurred_at` 不传时取服务端当前时间；前端时间超前 5 分钟以上时按服务端时间落库 |
| 历史迁移 | `product_view_log` 数据迁移为本表 `event_type=2`，`occurred_at=created_at`，迁移后原表删除 |
