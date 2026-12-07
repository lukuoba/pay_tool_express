
---

## 文件 6：`/docs/02-database/02-用户域DDL.md`

```markdown
<!--
file: 02-用户域DDL.md
depends: [00-数据库规范.md]
depended_by: [03-项目与次卡域DDL.md, 04-优惠券与营销域DDL.md, 05-会员余额域DDL.md, 06-交易域DDL.md]
scope: app_user/member_level_config
-->
# 用户域 DDL

## app_user C端用户
### DDL
```sql
CREATE TABLE app_user (
  id            BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  user_no       VARCHAR(32) NOT NULL,
  phone         VARCHAR(20) COMMENT '注册后必填',
  nickname      VARCHAR(64),
  avatar        VARCHAR(255),
  gender        TINYINT NOT NULL DEFAULT 0 COMMENT '0未知 1男 2女',
  birthday      DATE COMMENT '生日 YYYY-MM-DD',
  openid        VARCHAR(64) COMMENT '微信小程序openid',
  unionid       VARCHAR(64) COMMENT '微信unionid(多端打通)',
  platform      TINYINT NOT NULL DEFAULT 1 COMMENT '1微信 2支付宝',
  is_guest      TINYINT NOT NULL DEFAULT 1 COMMENT '1游客(未注册) 0已注册',
  member_level  TINYINT NOT NULL DEFAULT 0 COMMENT '0普通(游客/仅普通支付) 1VIP(注册) 2超级VIP(充值过)',
  has_recharged TINYINT NOT NULL DEFAULT 0 COMMENT '是否充值过',
  status        TINYINT NOT NULL DEFAULT 1,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_user_no (user_no),
  KEY idx_phone (phone),
  KEY idx_level (member_level),
  KEY idx_guest (is_guest),
  KEY idx_openid (openid)
) COMMENT='C端用户';
```

### 多端身份
微信小程序与支付宝小程序按手机号合并为同一账号, 身份表如下:

```sql
CREATE TABLE app_user_identity (
  id         BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  user_id    BIGINT UNSIGNED NOT NULL COMMENT 'C端用户ID',
  platform   TINYINT NOT NULL COMMENT '1微信 2支付宝',
  open_id    VARCHAR(64) NOT NULL COMMENT '微信openid/支付宝open_id',
  union_id   VARCHAR(64) COMMENT '第三方unionid',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_platform_openid (platform, open_id),
  KEY idx_user (user_id)
) COMMENT='C端用户第三方身份';
```
### 等级流转(只升不降,无有效期)
游客扫码支付 -> is_guest=1, member_level=0
注册(绑手机) -> is_guest=0, member_level=1(VIP)
充值成功     -> member_level=2(超级VIP), has_recharged=1

### 规则
游客落库: 每次匿名支付建一条 is_guest=1 记录(或用设备/临时标识)

注册合并: 游客注册时, 若有历史游客记录按手机号合并(可选), 至少 is_guest=0 且 level=1

等级只升不降: 变更仅允许 0->1->2

### Sequelize 注意
memberLevel 字段名 member_level

生成 user_no: 雪花/号段/时间戳

## member_level_config 用户等级配置
### DDL
```sql
CREATE TABLE member_level_config (
  id          BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  level       TINYINT NOT NULL,
  level_name  VARCHAR(32) NOT NULL,
  discount_rate INT NOT NULL DEFAULT 10000 COMMENT '消费折扣万分比,10000=不打折',
  recharge_gift_rate INT NOT NULL DEFAULT 0 COMMENT '充值赠送加成万分比',
  UNIQUE KEY uk_level (level)
) COMMENT='会员等级权益';
```
### 初始数据

| level | level_name | discount_rate | recharge_gift_rate |
| --- | --- | --- | --- |
| 0 | 普通用户 | 10000 | 0 |
| 1 | VIP用户 | 9500 | 0 |
| 2 | 超级VIP | 9000 | 500 |


