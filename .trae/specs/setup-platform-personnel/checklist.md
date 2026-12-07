# Checklist：平台人员体系完善验收

## 一、数据层
- [x] `sys_user` 存在 `province_code` / `city_code` / `district_code` 三列（可空），迁移可执行
- [x] `src/models/SysUser.ts` 模型字段与迁移一致，注释 user_type=2 为「代理商」
- [x] 超级管理员种子为 15778182465 / 123456 / 陆酷巴
- [x] 幂等迁移对已存在旧库（18888888888）能清理并写入新超管

## 二、接口
- [x] `POST /admin/agents` 存在，挂 `authenticate + superAdminAuth`
- [x] 入参 phone/nickname/provinceCode/cityCode/districtCode 必填，status 可选默认 1
- [x] 密码默认 = phone，must_change_pwd=1
- [x] 省市区层级校验不合法返回 400，手机号占用返回 20002
- [x] 非超管调用返回 403
- [x] `/admin/users` 列表/详情返回 nickname、provinceCode、cityCode、districtCode

## 三、命名
- [x] 接口返回 `userTypeName`：user_type=2 为 `AGENT`，user_type=1 为 `SUPER_ADMIN`
- [x] JWT `principalType` 仍为 `SALESPERSON`（未改名，旧 token 有效）
- [x] `rg "业务员" src/` 无残留

## 四、文档
- [x] 术语表含「代理商」并说明内部标识 SALESPERSON
- [x] 角色矩阵角色名改为代理商
- [x] 接口文档与 openapi 含 `/admin/agents` 定义，`/admin/users` 返回含新字段
- [x] `rg "业务员" .trae/docs/` 仅余内部标识/历史对照说明

## 五、编译
- [x] `npm run build` 无 TS 错误
- [x] openapi.yaml YAML 解析通过，`$ref` 无悬空
