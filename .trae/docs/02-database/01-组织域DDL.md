<!--
file: 01-组织域DDL.md
depends: [00-数据库规范.md]
depended_by: [02-用户域DDL.md, 05-会员余额域DDL.md, 06-交易域DDL.md, 03-项目与次卡域DDL.md, 04-优惠券与营销域DDL.md]
scope: sys_user/store/merchant_admin/merchant_salesperson
note: 账号统一使用手机号登录; merchant 表已删除, store 为唯一经营主体
-->
# 组织域 DDL

> 单店模型说明：原 `merchant` 表已物理删除，`store` 吸收原 `merchant` 的 `owner_type`/`owner_id`、`contact_name`/`contact_phone`、`status` 字段，成为唯一经营主体。表名 `merchant_admin` / `merchant_salesperson` 与 `principalType='MERCHANT_ADMIN'` 均为历史命名保留（见 00-overview/02-术语表.md「历史命名说明」）。

## sys_user 平台账号 (超管/代理商)
### DDL
```sql
CREATE TABLE sys_user (
  id              BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  user_no         VARCHAR(32) NOT NULL COMMENT '平台账号编号, 例: U0001',
  phone           VARCHAR(20) NOT NULL COMMENT '手机号, 同时作为登录账号',
  password_hash   VARCHAR(128) NOT NULL COMMENT 'bcrypt 加密密码',
  real_name       VARCHAR(64) COMMENT '真实姓名/昵称',
  user_type       TINYINT NOT NULL COMMENT '1超级管理员 2代理商',
  status          TINYINT NOT NULL DEFAULT 1 COMMENT '1正常 2禁用',
  must_change_pwd TINYINT NOT NULL DEFAULT 0 COMMENT '1首次/重置密码后需强制修改',
  province_code   VARCHAR(12) COMMENT '省编码 GB/T 2260 (代理商资料)',
  city_code       VARCHAR(12) COMMENT '市编码 GB/T 2260 (代理商资料)',
  district_code   VARCHAR(12) COMMENT '区/县编码 GB/T 2260 (代理商资料)',
  last_login_at   DATETIME COMMENT '最后登录时间',
  created_by      BIGINT UNSIGNED DEFAULT 0 COMMENT '创建者 sys_user.id',
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_phone (phone),
  UNIQUE KEY uk_user_no (user_no),
  KEY idx_type (user_type),
  KEY idx_status (status)
) COMMENT='平台账号(超管/代理商)';
```

### 字段注释

| 字段 | 类型 | 说明 |
|---|---|---|
| id | BIGINT UNSIGNED | 主键自增 |
| user_no | VARCHAR(32) | 平台账号编号, 系统生成, 格式 `U` + 4位自增序号, 唯一 |
| phone | VARCHAR(20) | **登录账号, 全局唯一**, 11位手机号, 正则 `/^1[3-9]\d{9}$/` |
| password_hash | VARCHAR(128) | bcrypt 加密后的密码, 60位 |
| real_name | VARCHAR(64) | 真实姓名, 超管必填, 代理商必填; 接口字段为 `realName`, 不再提供 `nickname` 别名 |
| user_type | TINYINT | 1=超级管理员(SUPER_ADMIN) 2=代理商(内部编码 SALESPERSON, 接口展示 `userTypeName=AGENT`) |
| status | TINYINT | 1=正常 2=禁用 |
| must_change_pwd | TINYINT | 1=首次登录或密码被重置后需强制修改 |
| province_code | VARCHAR(12) | 省编码 GB/T 2260, 超管与代理商均必填(接口层), 可空 |
| city_code | VARCHAR(12) | 市编码 GB/T 2260, 超管与代理商均必填(接口层), 可空 |
| district_code | VARCHAR(12) | 区/县编码 GB/T 2260, 超管与代理商均必填(接口层), 可空 |
| last_login_at | DATETIME | 最后一次登录时间 |
| created_by | BIGINT UNSIGNED | 创建此账号的 sys_user.id, 超管创建代理商时填写; 0 表示系统初始化 |

### 业务规则
- **统一手机号登录**: 不单独设 username 字段, phone 即登录账号
- **至少保留 1 个超管**: 禁用超管时校验, 若剩余超管数=1 则拒绝禁用
- **禁用代理商连锁动作**: 代理商禁用后, 其名下门店自动归属超管(store.owner_type=1, owner_id=操作人), merchant_salesperson 关联状态置 0
- **密码强度**: 长度 8-20, 需包含字母和数字

---

## store 门店（唯一经营主体）
### DDL
```sql
CREATE TABLE store (
  id                BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  store_no          VARCHAR(32) NOT NULL COMMENT '门店编号, 例: S0001',
  owner_type        TINYINT NOT NULL DEFAULT 2 COMMENT '归属类型:1超管 2代理商',
  owner_id          BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '归属者ID(sys_user.id)',
  store_name        VARCHAR(128) NOT NULL COMMENT '门店名称',
  landline          VARCHAR(20) COMMENT '门店固定电话',
  contact_name      VARCHAR(64) COMMENT '联系人姓名',
  contact_phone     VARCHAR(20) COMMENT '联系人手机号',
  province_code     VARCHAR(12) NOT NULL COMMENT '省编码(GB/T 2260)',
  city_code         VARCHAR(12) NOT NULL COMMENT '市编码(GB/T 2260)',
  district_code     VARCHAR(12) NOT NULL COMMENT '区/县编码(GB/T 2260)',
  address           VARCHAR(255) COMMENT '详细地址',
  store_photo       VARCHAR(512) COMMENT '门店照片URL',
  front_photo       VARCHAR(512) COMMENT '前台照片URL',
  environment_photo VARCHAR(512) COMMENT '店内环境照片URL',
  status            TINYINT NOT NULL DEFAULT 3 COMMENT '1营业 2禁用 3待缴费 4即将到期 5暂停使用',
  expires_at        DATETIME COMMENT '年费到期时间(一年后的第二天 00:00:00, UTC+8), NULL=未设置',
  deleted_at        DATETIME COMMENT '软删除时间, NULL=未删除',
  created_by        BIGINT UNSIGNED DEFAULT 0 COMMENT '创建者 sys_user.id 或 merchant_admin.id',
  created_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_store_no (store_no),
  KEY idx_store_owner (owner_type, owner_id),
  KEY idx_store_status (status)
) COMMENT='门店(唯一经营主体)';
```

### 字段注释

| 字段 | 类型 | 说明 |
|---|---|---|
| id | BIGINT UNSIGNED | 主键自增 |
| store_no | VARCHAR(32) | 门店编号, 系统生成, 格式 `S` + 4位自增序号, 全局唯一 |
| owner_type | TINYINT | 归属者类型: 1=超级管理员 2=代理商（吸收原 merchant.owner_type） |
| owner_id | BIGINT UNSIGNED | 归属者的 sys_user.id, 配合 owner_type 使用（吸收原 merchant.owner_id） |
| store_name | VARCHAR(128) | 门店名称 |
| landline | VARCHAR(20) | 门店固定电话, 支持区号-号码/分机号及 400/800 号码, 非必填 |
| contact_name | VARCHAR(64) | 联系人姓名（吸收原 merchant.contact_name） |
| contact_phone | VARCHAR(20) | 联系人手机号（吸收原 merchant.contact_phone） |
| province_code | VARCHAR(12) | 省编码 (GB/T 2260), 例: "110000", 只存编码不存名称 |
| city_code | VARCHAR(12) | 市编码 (GB/T 2260), 例: "110100", 只存编码不存名称 |
| district_code | VARCHAR(12) | 区/县编码 (GB/T 2260), 例: "110108", 只存编码不存名称 |
| address | VARCHAR(255) | 详细地址, 例: "中关村大街1号" |
| store_photo | VARCHAR(512) | 门店照片 URL, 非必填 |
| front_photo | VARCHAR(512) | 前台照片 URL, 非必填 |
| environment_photo | VARCHAR(512) | 店内环境照片 URL, 非必填 |
| status | TINYINT | 1=营业 2=禁用 3=待缴费 4=即将到期 5=暂停使用（吸收原 merchant.status） |
| expires_at | DATETIME | 年费到期时间, `YYYY-MM-DD HH:mm:ss`（UTC+8）；新建门店时自动写入「一年后的第二天 00:00:00」（例: 2026-12-08 开店 → `2027-12-09 00:00:00`）；历史门店为 NULL 表示未设置 |
| deleted_at | DATETIME | 软删除时间, **只有平台超级管理员有权操作**, NULL 表示未删除 |
| created_by | BIGINT UNSIGNED | 创建者 sys_user.id 或 merchant_admin.id |

### 业务规则

| 规则 | 说明 |
|---|---|
| 门店平级独立 | 无总店/分店/总公司，无 `is_head_store`；所有 store 互不隶属 |
| 归属代理商 | `owner_type=2, owner_id=代理商sys_user.id`；代理商离职后超管改回 owner_type=1 |
| 只有超管可删除门店 | deleted_at 的写操作仅限 SUPER_ADMIN |
| 门店不可物理删除 | 所有删除都是软删除, 查询时统一加 `WHERE deleted_at IS NULL` |
| 开店即创建 | `MerchantService.openStore` 开店时 INSERT store，同时创建门店老板(is_owner=1) 与该门店会员卡 |
| 年费到期时间 | 开店事务内写入 `expires_at` = 开店日(UTC+8) + 1年 + 1天 00:00:00（即一年后的第二天零点）；新建门店 `status` 固定写 3=待缴费，缴费后转 1=营业；距到期 ≤30 天由定时任务置 4=即将到期，到期后置 5=暂停使用（详见 05-rules/01-状态机定义.md） |
| 业务数据全部按 store_id 归属 | product/coupon/member_coupon/member_times_card/recharge_activity/verify_code 等均带 store_id |

### 关系
```
store 1 ──N merchant_admin (门店管理员: 老板/员工)
store 1 ──1 merchant_member_card (每门店一张会员卡)
store 1 ──N merchant_member (会员档案, 唯一键 store_id+user_id)
store 1 ──N recharge_activity / coupon / product / member_times_card / verify_code (按 store_id 归属)
```

---

## merchant_admin 门店管理员
> 表名 `merchant_admin` 与 `principalType='MERCHANT_ADMIN'` 为历史命名。角色仅由 `is_owner` 区分：1=门店老板(STORE_OWNER)，0=门店员工(STORE_STAFF)；`store_id` 必填且 >0，无 store_id=0 的概念。

### DDL
```sql
CREATE TABLE merchant_admin (
  id              BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  admin_no        VARCHAR(32) NOT NULL COMMENT '管理员编号, 例: A0001',
  store_id        BIGINT UNSIGNED NOT NULL COMMENT '所属门店ID(store.id)',
  phone           VARCHAR(20) NOT NULL COMMENT '手机号, 同时作为登录账号',
  password_hash   VARCHAR(128) NOT NULL COMMENT 'bcrypt 加密密码',
  real_name       VARCHAR(64) COMMENT '真实姓名',
  is_owner        TINYINT NOT NULL DEFAULT 0 COMMENT '1门店老板(每门店唯一) 0门店员工',
  status          TINYINT NOT NULL DEFAULT 1 COMMENT '1正常 2禁用',
  must_change_pwd TINYINT NOT NULL DEFAULT 0 COMMENT '1首次/重置密码后需强制修改',
  last_login_at   DATETIME COMMENT '最后登录时间',
  created_by      BIGINT UNSIGNED DEFAULT 0 COMMENT '创建者ID',
  created_by_type TINYINT DEFAULT 1 COMMENT '创建者类型:1平台账号 2门店老板',
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  owner_uk        BIGINT UNSIGNED GENERATED ALWAYS AS (IF(is_owner=1, store_id, NULL)) STORED,
  UNIQUE KEY uk_admin_no (admin_no),
  UNIQUE KEY uk_store_phone (store_id, phone),
  UNIQUE KEY uk_store_owner (owner_uk),
  KEY idx_store_status (store_id, status)
) COMMENT='门店管理员(老板/员工)';
```

### 字段注释

| 字段 | 类型 | 说明 |
|---|---|---|
| id | BIGINT UNSIGNED | 主键自增 |
| admin_no | VARCHAR(32) | 管理员编号, 系统生成, 格式 `A` + 4位自增序号 |
| store_id | BIGINT UNSIGNED | 所属门店 ID, 指向 store.id, **必填且 >0** |
| phone | VARCHAR(20) | **登录账号**, 门店内唯一(`uk_store_phone`), 全局可重复(一人可管多店) |
| password_hash | VARCHAR(128) | bcrypt 加密后的密码 |
| real_name | VARCHAR(64) | 真实姓名, 可为空 |
| is_owner | TINYINT | 1=门店老板(每门店唯一) 0=门店员工 |
| status | TINYINT | 1=正常 2=禁用 |
| must_change_pwd | TINYINT | 1=首次登录或密码被重置后需强制修改 |
| last_login_at | DATETIME | 最后一次登录时间 |
| created_by | BIGINT UNSIGNED | 创建者 ID, 配合 created_by_type 使用 |
| created_by_type | TINYINT | 1=由平台账号(sys_user)创建 2=由门店老板(merchant_admin)创建 |
| owner_uk | BIGINT UNSIGNED | 生成列 `IF(is_owner=1, store_id, NULL)`，唯一索引 `uk_store_owner` 保证每门店仅一个老板 |

### 角色矩阵 (is_owner 一维判断)

| is_owner | 角色编码 | 角色名称 | 数据范围 | 谁能创建 |
|---|---|---|---|---|
| 1 | STORE_OWNER | 门店老板 | 本门店全部数据 | **开店时自动创建**(openStore), 超管也可手动补建 |
| 0 | STORE_STAFF | 门店员工 | 本门店全部数据(权限弱于老板) | 门店老板 |

### 生成列说明
`owner_uk` 生成列, 值为 `IF(is_owner=1, store_id, NULL)`，唯一索引 `uk_store_owner` 保证**每门店仅一个门店老板**。

### 唯一约束说明
| 约束 | 含义 |
|---|---|
| uk_store_phone (store_id, phone) | **同一门店内手机号不可重复**, 但不同门店可以共用(一人管多店) |
| uk_store_owner (owner_uk) | **每门店仅一个门店老板** |

### 业务规则

| 规则 | 说明 |
|---|---|
| 门店老板每门店唯一 | owner_uk 生成列 + UNIQUE KEY 保证 |
| 手机号门店内唯一 | 同一 store 下 phone 不可重复, 但不同 store 下可相同(一人兼任多店管理) |
| 手机号已是某门店老板时不可重用 | 新开/新增时校验: phone 作为 is_owner=1 的老板已存在, 拒绝 |
| 所有数据带 store_id 过滤 | MERCHANT_ADMIN 的 `store_id` 一律取 token, 客户端传参**忽略**, 强制本门店 |

---

## merchant_salesperson 代理商-门店关系
### DDL
```sql
CREATE TABLE merchant_salesperson (
  id              BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  store_id        BIGINT UNSIGNED NOT NULL COMMENT '门店ID(store.id)',
  salesperson_id  BIGINT UNSIGNED NOT NULL COMMENT '代理商 sys_user.id, user_type=2',
  relation_type   TINYINT NOT NULL DEFAULT 1 COMMENT '1拓展(代理商开发) 2维护(后续跟进)',
  status          TINYINT NOT NULL DEFAULT 1 COMMENT '1有效 0失效',
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uk_store_salesperson (store_id, salesperson_id),
  KEY idx_salesperson (salesperson_id, status)
) COMMENT='代理商-门店关系';
```

### 字段注释

| 字段 | 类型 | 说明 |
|---|---|---|
| id | BIGINT UNSIGNED | 主键自增 |
| store_id | BIGINT UNSIGNED | 门店 ID, 指向 store.id |
| salesperson_id | BIGINT UNSIGNED | 代理商 sys_user.id, 必须是 user_type=2 的账号 |
| relation_type | TINYINT | 1=拓展(此代理商开发了这个门店) 2=维护(后续跟进) |
| status | TINYINT | 1=有效 0=失效(代理商离职/门店归属变更) |

### 业务规则
- **代理商开店时自动写入**: relation_type=1, status=1
- **代理商离职**: 所有 relation_type=1 的记录 status 置 0, 同时 store.owner_type 改为 1(超管), owner_id 改为操作超管的 sys_user.id
- **超管手动调整归属**: 可追加 relation_type=2 的维护关系

---

## 初始化数据

### 超级管理员 (必须存在)

```sql
INSERT INTO sys_user (user_no, phone, password_hash, real_name, user_type, status, must_change_pwd)
VALUES (
  'U0001',
  '18888888888',
  '$2a$10$2Wv...bcrypt hash of 1223456...',
  '超级管理员',
  1,
  1,
  1
);
```

| 字段 | 值 |
|---|---|
| user_no | U0001 |
| phone (登录账号) | **18888888888** |
| password | **1223456** |
| user_type | 1 (超级管理员) |
| must_change_pwd | 1 (首次登录强制修改) |
