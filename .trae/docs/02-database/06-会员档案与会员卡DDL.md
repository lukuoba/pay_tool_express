<!--
file: 06-会员档案与会员卡DDL.md
depends: [00-数据规范.md, 01-组织域DDL.md, 02-用户域DDL.md]
depended_by: [03-api/14-会员与会员卡接口.md, 04-flow/03-充值入账流程.md]
scope: merchant_member 会员档案 / merchant_member_card 门店会员卡
-->
# 会员档案与会员卡 DDL

> 会员档案解决「这个会员属于哪个门店」，会员卡解决「这个门店给会员展示什么」。
> 两者都不涉及支付、余额、券的实际发放。

## 一、merchant_member 会员档案

### 1.1 用途
C 端用户首次接触某门店（扫码进入小程序、门店页、分享链接、后台导入）即建立绑定关系。之后该门店可查看此会员，会员也可看到该门店的会员卡、余额、券、次卡。

### 1.2 DDL
```sql
CREATE TABLE merchant_member (
  id             BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  store_id    BIGINT UNSIGNED NOT NULL COMMENT '门店ID',
  user_id        BIGINT UNSIGNED NOT NULL COMMENT 'C端用户ID',
  source         TINYINT NOT NULL DEFAULT 1 COMMENT '绑定来源:1扫码 2搜索 3分享 4后台导入',
  bound_at       DATETIME NOT NULL COMMENT '绑定时间',
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_store_user (store_id, user_id),
  KEY idx_user (user_id),
  KEY idx_store (store_id)
) COMMENT='门店-会员绑定关系(首次接触即绑定, 不跨店)';
```

### 1.3 字段说明

| 字段 | 类型 | 说明 |
|---|---|---|
| id | BIGINT UNSIGNED | 主键 |
| store_id | BIGINT UNSIGNED | 门店（已删除 first_store_id 列） |
| user_id | BIGINT UNSIGNED | C 端用户 `app_user.id` |
| source | TINYINT | 1扫码 2搜索 3分享 4后台导入 |
| bound_at | DATETIME | 绑定时间 |

### 1.4 业务规则

| 规则 | 说明 |
|---|---|
| 首次接触即绑定 | 会员扫码进入门店即写入，重复进入不重复插入（`uk_store_user`） |
| 一门店一档案 | 同一会员在同一门店只有一条档案 |
| 跨门店独立 | 同一会员可在多个门店各有档案 |
| 历史回填 | 迁移时从 `member_coupon` / `member_times_card` / `coupon_use_record` 提取已有关系，`source=4` |
| 不做删除 | 会员与门店解绑不在本表物理删除，只做业务标记（如需） |

---

## 二、merchant_member_card 门店会员卡

### 2.1 用途
每个门店有且只有一张会员卡，用于 C 端展示门店品牌、使用须知与功能入口（余额/优惠券/次卡）。创建充值活动、优惠券、次卡项目前必须先创建会员卡。

### 2.2 DDL
```sql
CREATE TABLE merchant_member_card (
  id              BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  store_id     BIGINT UNSIGNED NOT NULL COMMENT '所属门店ID, 每门店唯一',
  card_name       VARCHAR(128) NOT NULL COMMENT '会员卡名称',
  description     VARCHAR(512) COMMENT '会员卡描述',
  card_image      VARCHAR(512) COMMENT '会员卡图片URL',
  usage_notice    TEXT COMMENT '使用须知',
  menu_config     JSON COMMENT '菜单配置, JSON数组, 可选值: balance/coupon/timesCard',
  created_by      BIGINT UNSIGNED DEFAULT 0 COMMENT '创建者ID',
  created_by_type TINYINT NOT NULL DEFAULT 2 COMMENT '1平台账号 2门店管理员',
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_store (store_id)
) COMMENT='门店会员卡(每门店唯一)';
```

### 2.3 字段说明

| 字段 | 类型 | 说明 |
|---|---|---|
| store_id | BIGINT UNSIGNED | 所属门店，唯一 |
| card_name | VARCHAR(128) | 会员卡名称，必填 |
| description | VARCHAR(512) | 描述 |
| card_image | VARCHAR(512) | 卡面图片 URL |
| usage_notice | TEXT | 使用须知 |
| menu_config | JSON | 菜单开关数组，取值 `balance` / `coupon` / `timesCard` |
| created_by | BIGINT UNSIGNED | 创建者 ID |
| created_by_type | TINYINT | 1平台账号 2门店管理员 |

### 2.4 menu_config 说明

| 值 | 含义 | 关闭后 C 端表现 |
|---|---|---|
| `balance` | 储值余额入口 | 隐藏余额页与余额流水 |
| `coupon` | 优惠券入口 | 隐藏我的券 |
| `timesCard` | 次卡入口 | 隐藏我的次卡 |

- 存储为 JSON 数组，例如 `["balance","coupon","timesCard"]`
- 未配置或空数组时，默认全部不展示（由前端兜底）
- 取值必须来自枚举，非法值拒绝

### 2.5 业务规则

| 规则 | 说明 |
|---|---|
| 每门店一张 | `uk_store` 唯一；已存在时再创建报 `70024` |
| 前置条件 | 创建充值活动、优惠券、次卡项目前必须已有会员卡，否则 `70024` |
| 创建权限 | 仅门店老板（is_owner=1）与超管；门店员工 / 代理商不可 |
| 编辑权限 | 仅门店老板（is_owner=1）与超管 |
| 删除 | 不提供物理删除；如需停用由前端不展示或后台标记（后续扩展） |
| C 端查询 | 按 `storeId` 找到所属门店，再返回该门店会员卡 |

### 2.6 与会员档案的关系

```
app_user (C端用户)
   │ 1:N
merchant_member (会员档案, 按门店)
   │ N:1
store (门店)
   │ 1:1
merchant_member_card (会员卡)
```

- 会员档案决定「会员是否属于该门店」
- 会员卡决定「该门店给会员看什么」
- 二者都没有余额字段，余额在储值域
