# Checklist：去除商户维度（门店单一主体）验收

## 一、数据层
- [ ] `merchant` 表迁移文件已删除，`db:migrate` 不再建 merchant 表
- [ ] `store` 表无 `merchant_id` / `is_head_store`，含 `owner_type` / `owner_id` / `contact_name` / `contact_phone`
- [ ] `merchant_admin` 无 `merchant_id`，`store_id` 必填，`is_owner` 语义为门店老板/员工
- [ ] `merchant_salesperson` 以 `store_id` 归属
- [ ] 所有业务表（product/coupon/member_coupon/coupon_use_record/member_times_card/times_card_flow/times_card_refund_record/recharge_activity/recharge_gift_issue_record/verify_code）无 `merchant_id` 列
- [ ] `merchant_member` 唯一键为 `(store_id, user_id)`；`merchant_member_card` 唯一键为 `store_id`
- [ ] `recharge_activity.scope_type` 不含「全商户」取值
- [ ] `src/models/Merchant.ts` 已删除，`models/index.ts` 无 Merchant 注册

## 二、鉴权与权限
- [ ] JWT payload 无 `merchantId` 字段
- [ ] `resolveRole` 仅返回 STORE_OWNER / STORE_STAFF（MERCHANT_ADMIN 下），无 MERCHANT_OWNER / MERCHANT_SUB_ADMIN
- [ ] `withScope` 无 `merchantField`，门店管理员一律按 `store_id` 过滤
- [ ] `rg "merchantId" src/middlewares src/utils` 无匹配
- [ ] `rg "isHeadStore" src/` 无匹配

## 三、服务与控制器
- [ ] 所有 `user.merchantId` 已改为 `user.storeId`
- [ ] 查询无 `merchant_id` 条件残留
- [ ] 开店流程创建 store + 门店老板 + 代理商关系，不创建 merchant
- [ ] `rg "merchantId\|\.merchant_id" src/services src/controllers` 无匹配
- [ ] `rg "MERCHANT_OWNER\|MERCHANT_SUB_ADMIN" src/` 无匹配

## 四、路由与种子
- [ ] 路由可正常挂载，启动无 500
- [ ] demo seed（若有）不再创建 merchant

## 五、文档
- [ ] ER 图无 merchant 实体，store 为顶层主体
- [ ] 角色矩阵为 超管/代理商/门店老板/门店员工/C端用户
- [ ] DDL 与接口示例无 merchant_id、无总店/分店、无跨店会员
- [ ] openapi.yaml 解析通过、`$ref` 无悬空
- [ ] `rg "merchant_id\|总店\|分店\|跨店" .trae/docs/` 仅余废弃/历史说明

## 六、编译
- [ ] `npm run build` 无 TS 错误
- [ ] 所有迁移文件 `node --check` 通过
- [ ] 空库 `db:migrate && db:seed:all` 成功（库可用时）
