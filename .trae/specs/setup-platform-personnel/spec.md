# 平台人员体系完善（业务员→代理商 + 代理商创建接口）Spec

## Why
当前平台人员里「业务员」的业务定位实际是发展商户的渠道方，业务上统一称呼「代理商」；同时需要固化一个超级管理员账号、并为平台增加可填写省市区的代理商创建能力，使代理商资料完整、与商户归属逻辑保持一致。

## What Changes
- **BREAKING（接口展示）**：`sys_user.user_type=2` 的展示标签从 `SALESPERSON` 改为 `AGENT`，中文文案「业务员」改为「代理商」。JWT `principalType`、数据库表 `merchant_salesperson`、字段 `salesperson_id` / `owner_type=2` 等内部标识保持不变。
- `sys_user` 表新增 `province_code` / `city_code` / `district_code`（可空），用于记录代理商所在省市区。
- 种子超级管理员账号更新为：手机号 `15778182465`、密码 `123456`、昵称 `陆酷巴`（覆盖旧种子 `18888888888`），并通过幂等迁移保证已执行过迁移的库也存在该账号。
- 新增平台接口 `POST /admin/agents`（仅超级管理员）创建代理商：入参 `phone`、`nickname`、`provinceCode`、`cityCode`、`districtCode`、`status`；密码默认取手机号，首次登录需改密。
- 现有 `/admin/users` 列表/详情返回补充 `provinceCode/cityCode/districtCode`，并对 `user_type=2` 返回 `nickname`（值同 `real_name`）。
- 仅超级管理员可创建代理商（路由层 `superAdminAuth` 强制）。
- 同步更新 `.trae/docs` 中术语、角色矩阵、接口文档与 openapi 的「业务员→代理商」表述及新字段/新接口。

## Impact
- 受影响代码：
  - 迁移：新增 `migrations/<ts>-add-region-to-sys-user.js`、`migrations/<ts>-upsert-super-admin.js`
  - 模型：`src/models/SysUser.ts`
  - 服务：`src/services/SysUserService.ts`
  - 控制器：`src/controllers/admin/SysUserController.ts`
  - 路由：`src/routes/admin/auth.ts`
  - 种子：`seeders/20261106000001-sys-admin-user.js`
  - 中文文案：`src/` 下含「业务员」的服务/控制器注释与消息
- 受影响文档：`.trae/docs/00-overview/*`、`.trae/docs/02-database/01-组织域DDL.md`、`.trae/docs/03-api/01-认证与账号接口.md`、`.trae/docs/03-api/02-商户与门店接口.md`、`.trae/docs/03-api/openapi.yaml`、`.trae/docs/04-flow/01-开店流程.md`、`.trae/docs/05-rules/03-数据权限规则.md` 等。

## ADDED Requirements

### Requirement: sys_user 支持省市区
系统 SHALL 在 `sys_user` 表提供 `province_code`、`city_code`、`district_code` 三个可空 VARCHAR 列（长度 12），记录平台账号（主要是代理商）的所在行政区划编码。

#### Scenario: 新增列可空
- **WHEN** 迁移执行
- **THEN** `sys_user` 增加三列且默认 NULL，既有行不受影响

### Requirement: 新增代理商接口
系统 SHALL 提供 `POST /admin/agents`，仅 `principalType=SUPER_ADMIN` 可调用，创建一个 `user_type=2` 的代理商账号。

入参：
| 字段 | 类型 | 必填 | 说明 |
|---|---|---|---|
| phone | string | 是 | 手机号，登录账号，全局唯一（sys_user + merchant_admin） |
| nickname | string | 是 | 代理商昵称（写入 `real_name`），≤64 字符 |
| provinceCode | string | 是 | 省编码 GB/T 2260 |
| cityCode | string | 是 | 市编码 |
| districtCode | string | 是 | 区县编码 |
| status | number | 否 | 1=正常 2=禁用，默认 1 |

业务规则：
- 密码默认取 `phone`，`must_change_pwd=1`（首次登录强制改密）。
- 省市区编码须通过层级校验（省 level=1 / 市 parent=省 / 区县 parent=市），不合法报参数错误。
- 手机号已被 sys_user 或 merchant_admin 占用时报 `20002`。
- 生成 `user_no` = `U` + 4 位自增序号（与现有 createUser 一致）。

#### Scenario: 超管创建代理商成功
- **WHEN** 超管传入合法 phone/nickname/省市区
- **THEN** 创建 user_type=2 账号，返回 id/userNo/nickname/phone(脱敏)/userType=2/userTypeName=AGENT/status/默认密码提示

#### Scenario: 非超管调用被拒
- **WHEN** 代理商或商户管理员调用 `POST /admin/agents`
- **THEN** 返回 403 无权限

#### Scenario: 省市区不合法
- **WHEN** cityCode 的 parentCode 不等于 provinceCode
- **THEN** 返回 400 参数错误，不创建账号

### Requirement: 列表/详情返回省市区与昵称
系统 SHALL 在 `/admin/users` 列表与 `/admin/users/:userId` 详情中返回 `provinceCode/cityCode/districtCode`，并对所有账号返回 `nickname`（值等于 `real_name`）。

## MODIFIED Requirements

### Requirement: 代理商展示命名
系统 SHALL 将所有对用户可见的「业务员」文案改为「代理商」，并将 `user_type=2` 的 `userTypeName` 从 `SALESPERSON` 改为 `AGENT`。JWT `principalType=SALESPERSON`、数据库表/列名等内部技术标识保持不变。

#### Scenario: 代理商登录
- **WHEN** user_type=2 账号登录
- **THEN** 返回 token 的 `principalType` 仍为 `SALESPERSON`（旧 token 不失效），但 `user.userTypeName` / 列表 `userTypeName` 展示为 `AGENT`

### Requirement: 超级管理员种子
系统 SHALL 将初始超级管理员账号设为手机号 `15778182465`、密码 `123456`、`real_name=陆酷巴`、`user_type=1`、`status=1`，并移除旧种子 `18888888888`。对已存在旧库，通过幂等迁移 upsert 确保新账号存在、旧账号被清理。

#### Scenario: 全新库执行 seed
- **WHEN** 运行 `sequelize db:seed:all`
- **THEN** sys_user 仅含一条 user_type=1 的超管，phone=15778182465

#### Scenario: 已迁移旧库补迁移
- **WHEN** 运行新迁移（库中已有 18888888888）
- **THEN** 写入/更新 15778182465 为超管，删除 18888888888
