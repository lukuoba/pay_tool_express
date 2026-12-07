<!--
file: 02-接口Mock示例.md
depends: [03-api/*, 02-database/*]
depended_by: []
scope: 关键接口的 request/response 样例, 供前端联调与 AI 生成参考
note: 金额单位为分; 时间入参 ISO8601 UTC+8, 出参 YYYY-MM-DD 或 YYYY-MM-DD HH:mm:ss; 仅列核心接口, 完整接口见 03-api/*
-->
# 接口 Mock 示例

> 统一响应: `{ code: number, message: string, data?: T }`
> 鉴权头: `Authorization: Bearer <token>`
> 金额单位: **分** (整数)

---

## 1. 认证

### 1.1 平台登录
`POST /admin/auth/login`
```json
// Request
{ "phone": "18888888888", "password": "1223456", "captchaId": "xxx", "captchaCode": "1234" }
```
```json
// Response 200
{
  "code": 200,
  "message": "Success",
  "data": {
    "token": "eyJhbGci...",
    "user": {
      "id": 1,
      "phone": "18888888888",
      "realName": "超级管理员",
      "userType": 1,
      "mustChangePwd": 1
    }
  }
}
```

### 1.2 门店管理员登录
`POST /merchant/auth/login`
```json
{ "phone": "13900000001", "password": "12345678" }
```
```json
{
  "code": 200,
  "data": {
    "token": "eyJ...",
    "user": {
      "id": 10,
      "storeId": 1,
      "isOwner": 1,
      "role": "STORE_OWNER",
      "realName": "张总"
    }
  }
}
```

---

## 2. 门店

### 2.1 代理商开店
`POST /admin/merchant/open-store`
```json
{
  "storeName": "美丽人生美容连锁",
  "phone": "13900000001",
  "password": "12345678",
  "smsCode": "1234",
  "provinceCode": "110000",
  "cityCode": "110100",
  "districtCode": "110108",
  "address": "中关村大街1号"
}
```
```json
{
  "code": 200,
  "data": {
    "storeId": 1,
    "adminId": 10
  }
}
```

---

## 3. 项目与次卡

### 3.1 上架项目
`POST /merchant/product`
```json
{
  "productName": "深层清洁洗脸",
  "productType": 2,
  "price": 5000,
  "validDays": 90,
  "timesCount": 10,
  "scopeType": 2,
  "scopeStoreId": 0,
  "stock": -1,
  "images": [
    { "imageUrl": "https://cdn/xxx.jpg", "isCover": 1 },
    { "imageUrl": "https://cdn/yyy.jpg", "isCover": 0 }
  ]
}
```

### 3.2 次卡核销 (商家扫码)
`POST /merchant/times-card/verify`
```json
{ "codeNo": "VC2026110600012345", "storeId": 1, "remark": "" }
```
```json
{
  "code": 200,
  "data": {
    "cardNo": "TC2026110600012345",
    "productName": "深层清洁洗脸",
    "beforeTimes": 7,
    "afterTimes": 6
  }
}
```

---

## 4. 优惠券

### 4.1 创建券模板
`POST /merchant/coupon`
```json
{
  "couponName": "满100减20",
  "couponType": 1,
  "faceValue": 2000,
  "thresholdAmount": 10000,
  "scopeType": 2,
  "scopeStoreId": 0,
  "applyScope": 1,
  "issueType": 1,
  "totalCount": 1000,
  "perUserLimit": 1,
  "validType": 1,
  "validStartAt": "2026-11-06 00:00:00",
  "validEndAt": "2026-12-31 23:59:59"
}
```

### 4.2 C 端领券
`POST /app/coupon/12/receive`
```json
{ "code": 200, "data": { "userCouponNo": "UC2026110600012345" } }
```

### 4.3 券核销
`POST /merchant/coupon/verify`
```json
{
  "codeNo": "VC2026110600012346",
  "storeId": 1,
  "productId": 5,
  "orderAmount": 15000,
  "remark": ""
}
```
```json
{
  "code": 200,
  "data": {
    "userCouponNo": "UC...",
    "couponName": "满100减20",
    "discountAmount": 2000
  }
}
```

---

## 5. 充值与余额

### 5.1 创建充值活动
`POST /merchant/recharge-activity`
```json
{
  "activityName": "充50送10",
  "scopeType": 2,
  "tiers": [{ "rechargeAmount": 5000, "giftAmount": 1000, "giftValidDays": 30 }]
}
```

### 5.2 现金充值录单
`POST /merchant/recharge-record`
```json
{
  "userId": 1001,
  "storeId": 1,
  "cashAmount": 5000,
  "activityId": 12,
  "tierId": 1,
  "remark": "开业活动，现金收讫"
}
```
```json
{
  "code": 200,
  "data": {
    "recordNo": "RC2026112500012345",
    "cashAmount": 5000,
    "giftAmount": 1000,
    "creditAmount": 6000,
    "buckets": [
      { "bucketNo": "BB...", "bucketType": 1, "totalAmount": 5000, "remainAmount": 5000 },
      { "bucketNo": "BB...", "bucketType": 2, "totalAmount": 1000, "remainAmount": 1000, "expireAt": "2026-12-25 23:59:59" }
    ]
  }
}
```

### 5.3 我的余额
`GET /app/member/balance`
```json
{
  "code": 200,
  "data": {
    "totalBalance": 6000,
    "buckets": [
      { "bucketNo": "BB...", "bucketType": 1, "scopeType": 2, "remainAmount": 5000, "expireAt": null },
      { "bucketNo": "BB...", "bucketType": 2, "scopeType": 2, "remainAmount": 1000, "expireAt": "2026-12-25 23:59:59" }
    ]
  }
}
```

### 5.4 管理员调账
`POST /merchant/member/1001/adjust`
```json
{
  "storeId": 1,
  "adjustType": 4,
  "amount": 1000,
  "reason": "系统故障补偿"
}
```
```json
{ "code": 200, "data": { "flowNo": "MF2026112500012999", "flowType": 4, "changeAmount": 1000, "totalBalance": 7000 } }
```

### 5.5 撤销充值
`POST /merchant/recharge-record/88/revoke`
```json
{ "reason": "会员取消充值，现金已退还" }
```
```json
{ "code": 200, "data": { "recordNo": "RC2026112500012345", "status": 2, "revokedAmount": 6000, "consumedAmount": 0 } }
```

---

## 6. 储值消费抵扣

### 6.1 门店录消费单
`POST /merchant/consume-record`
```json
{
  "userId": 1001,
  "storeId": 1,
  "productId": 5,
  "orderAmount": 8000,
  "useBalance": 6000,
  "couponId": 0,
  "remark": "会员消费"
}
```
```json
{
  "code": 200,
  "data": {
    "consumeNo": "CU202611250001",
    "orderAmount": 8000,
    "balanceAmount": 6000,
    "offlineAmount": 2000,
    "deductions": [
      { "bucketId": 2, "bucketType": 2, "amount": 1000 },
      { "bucketId": 1, "bucketType": 1, "amount": 5000 }
    ],
    "totalBalance": 0
  }
}
```

> `offlineAmount` 为会员线下另行支付给门店的差额，系统不生成支付单、不记录支付方式。

---

## 7. 错误响应示例

```json
{ "code": 70028, "message": "余额不足" }
```
```json
{ "code": 403, "message": "无权限操作该数据" }
```
```json
{ "code": 70009, "message": "核销码无效或已过期" }
```

---

## 8. 分页响应

```json
{
  "code": 200,
  "data": {
    "list": [ /* items */ ],
    "total": 100,
    "page": 1,
    "pageSize": 10
  }
}
```
