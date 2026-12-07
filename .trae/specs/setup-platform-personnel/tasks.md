# Tasks：平台人员体系完善（业务员→代理商 + 代理商创建接口）

> 范围：代码 + 必要文档同步；先改代码，再同步文档，最后编译核查。

---

## [x] T1 sys_user 新增省市区列
**文件**
- 新增 `migrations/<时间戳>-add-region-to-sys-user.js`
- `src/models/SysUser.ts`

**要求**
- 迁移给 `sys_user` 新增 `province_code` / `city_code` / `district_code`（VARCHAR(12)，可空，注释「省/市/区编码 GB/T 2260」）
- 模型 `SysUserAttributes` 增加三个可选字段，`init` 中定义，类型 `STRING(12)`、`allowNull: true`
- 注释 `user_type` 由「2业务员」改为「2代理商」；表 comment 改为「平台账号(超管/代理商)」

**验收**
- `npx sequelize-cli db:migrate` 不报错（库可用时）
- `tsc` 编译通过

---

## [x] T2 超级管理员种子更新
**文件**
- `seeders/20261106000001-sys-admin-user.js`
- 新增 `migrations/<时间戳>-upsert-super-admin.js`

**要求**
- 种子改为 phone=`15778182465`、password=`123456`、real_name=`陆酷巴`、user_type=1、status=1、must_change_pwd=0（默认不强制改密，用户未要求）、created_by=0
- 新增幂等迁移：存在 18888888888 则删除；按 phone upsert 15778182465（不存在则插入，存在则更新密码/昵称/status=1）
- 迁移使用 `bcryptjs` 生成 hash（与种子一致）

**验收**
- 全新库 seed 后仅一条超管，phone=15778182465，可用密码 123456 登录
- 旧库执行迁移后同样满足

---

## [x] T3 SysUserService：代理商创建 + 展示改名 + 省市区返回
**文件**
- `src/services/SysUserService.ts`

**要求**
- `USER_TYPE_NAME[2]` 从 `'SALESPERSON'` 改为 `'AGENT'`
- 新增 `createAgent(params)`：phone/nickname/provinceCode/cityCode/districtCode/status?
  - 校验 phone 格式、唯一性（复用 `assertPhoneAvailable`）、nickname ≤64
  - 复用 `MerchantService` 的省市区层级校验逻辑，或在本服务内实现等价校验（省=level1/市 parent=省/区县 parent=市），不合法抛 `BizError(10002,...)`
  - 密码 = phone，`must_change_pwd=1`，`user_type=2`，`status` 入参或默认 1
  - 事务内创建 + 更新 `user_no`，写入 `real_name=nickname`、三个 region 字段
  - 返回含 `nickname`、`userTypeName: 'AGENT'`，并附带 `defaultPassword`（=phone）仅创建成功响应里提示一次
- `getUserList` / `getUserDetail` 返回增加 `nickname`（=realName）、`provinceCode/cityCode/districtCode`
- 中文注释/消息里「业务员」→「代理商」（如 resetPassword 消息「业务员不存在」→「代理商不存在」、toggle 注释「业务员离职」→「代理商离职」等）；但 **JWT principalType 常量 `'SALESPERSON'` 不改**
- `updateUser` 支持更新 nickname（real_name）与省市区字段

**验收**
- 非超管（principalType≠SUPER_ADMIN）调用 createAgent 在控制器层被拦截，本服务不做重复角色判断
- `tsc` 编译通过

---

## [x] T4 控制器与路由：POST /admin/agents
**文件**
- `src/controllers/admin/SysUserController.ts`
- `src/routes/admin/auth.ts`

**要求**
- 新增 `createAgent` 方法：取 `phone/nickname/provinceCode/cityCode/districtCode/status`，必填校验 phone/nickname/省市区，调 `SysUserService.createAgent`
- 路由新增 `router.post('/agents', authenticate, superAdminAuth, SysUserController.createAgent)`
- 注释说明仅超管可创建代理商

**验收**
- 代理商/商户管理员 token 调用返回 403
- 合法入参返回 200，data 含 defaultPassword 提示

---

## [x] T5 全局中文文案「业务员→代理商」
**文件**
- `src/` 下所有含「业务员」的 `.ts`（services/controllers/utils 等）

**要求**
- 把面向用户/前端的中文「业务员」改为「代理商」；技术变量名（salesperson 等）不改
- `src/utils/scope.ts`、各 service 中涉及数据权限归属的注释同步

**验收**
- `rg "业务员" src/` 无匹配（或仅保留在明确的「历史说明」处，本项目应无）

---

## [x] T6 文档同步
**文件**
- `.trae/docs/00-overview/02-术语表.md`、`03-角色与权限矩阵.md`、`01-项目背景与业务定位.md`
- `.trae/docs/02-database/01-组织域DDL.md`
- `.trae/docs/03-api/01-认证与账号接口.md`、`02-商户与门店接口.md`
- `.trae/docs/03-api/openapi.yaml`
- `.trae/docs/04-flow/01-开店流程.md`
- `.trae/docs/05-rules/03-数据权限规则.md`

**要求**
- 术语表新增/修订「代理商」条目，标注内部标识仍为 SALESPERSON
- 角色矩阵：角色名 业务员 → 代理商；编码 SALESPERSON 不变（加注释说明展示名 AGENT）
- DDL 01：sys_user 补充三列；merchant_salesperson 表注释不改（内部）但文档描述 业务员→代理商
- 接口文档 01：新增 `POST /admin/agents` 接口定义（入参/响应/权限/错误码）；`/admin/users` 返回补充省市区与 nickname；userTypeName 示例 SALESPERSON→AGENT
- openapi.yaml：补 `/admin/agents` 路径与请求 schema，`AdminUserCreate` 相关示例更新 AGENT
- 开店流程、数据权限规则中的「业务员」文案改为「代理商」

**验收**
- `rg "业务员" .trae/docs/` 仅剩「内部标识说明 / 历史对照」类语境，无业务称呼残留

---

## [x] T7 编译与一致性核查
**要求**
- `npm run build`（tsc）无错误
- `rg "业务员" src/` 无残留
- openapi.yaml 用 ruby YAML 解析通过、`$ref` 无悬空
- `/admin/agents` 路径存在且挂在 superAdminAuth 下
- sys_user 模型与迁移字段一致

**验收**
- 上述全部通过，输出核查结论

---

## 执行顺序与门禁
1. T1 → T2 → T3 → T4 → T5 → T6 → T7
2. T1/T2 无依赖可并行；T3 依赖 T1（模型字段）
3. T7 必须全部通过方可交付
