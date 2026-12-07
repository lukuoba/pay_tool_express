### 核心区别

1. src/models/Carousel.ts (模型)
   - 给代码看的 ：这是我们在业务逻辑中使用的类（用于增删改查）。
   - 真理之源 ：在当前项目配置中（使用 sequelize.sync({ alter: true }) ），这个文件定义了数据库应该长什么样。Sequelize 会读取这个文件并自动更新数据库表结构。

2. migrations/xxx-create-carousel.ts (迁移)
   - 给数据库看的 ：这是一次性的脚本，记录了数据库随时间的变化（版本控制）。
   - 手动控制 ：如果你禁用了自动同步（ sync ），你就必须运行迁移脚本来创建或修改表。

### 我们的项目现状

目前在 src/index.ts 中，我们启用了自动同步：

```
// 这里的 alter: true 意味着 Sequelize 会自
动根据 Model 更新数据库表
await sequelize.sync({ alter: true });
```

这意味着 你目前不需要 Migration 文件 。 src/models/Carousel.ts 已经足够让数据库自动创建表了。

### 什么时候需要 Migration？

如果项目进入生产环境，通常会关闭 sync （因为它可能会意外删除数据或锁定表），转而使用 Migrations。
那时，流程会变成：

1. 修改 src/models/Carousel.ts （为了代码能用）。
2. 创建一个新的 Migration 文件（为了升级数据库）。
3. 运行 sequelize db:migrate 。
   结论 ：在当前开发阶段，你不需要生成 Migration 文件，专注于维护 src/models 下的模型即可。如果生成了，确实是冗余的，而且如果不小心运行了旧的迁移脚本，可能会覆盖你新的模型修改。

### 首次部署时需要做的动作
1. 第一步：建数据表
`npx sequelize-cli db:migrate`

2. 执行全部种子脚本
`npx sequelize-cli db:seed:all`

### 远程服务器操作步骤

1. 登录远程服务器
2. 切换到项目目录
3. 拉取最新代码
4. 执行数据库迁移 (关键步骤)
   `npx sequelize-cli db:migrate --env production`
5. 安装依赖
   `npm install`
   `npm run build`
6. 重启项目
7. 服务器 Redis 里有旧缓存,部署后手动清一下，避免 APP 端继续拿到旧格式：```redis‑cli FLUSHALL```


以后每次本地改了模型字段约束（allowNull / defaultValue 等），都要在服务器上同步 ALTER TABLE，因为项目 sequelize.sync({ alter: false }) 不会自动改表结构。

```mysql -u root -p'36e53b7c329e83bc' shoppin_database_production -e "ALTER TABLE Products MODIFY COLUMN price DECIMAL(10,2) NULL DEFAULT NULL;"```执行完立即生效，不需要重启服务。



#### 有字段模型发生变更

1. 服务器备份数据库
```mysqldump -uroot -p'36e53b7c329e83bc' shoppin_database_production > /root/db_backup_$(date +%Y%m%d_%H%M).sql```
2. 拉取代码
4. 数据库迁移 · 阶段一（旧代码仍在运行，安全）
```
mysql -uroot -p'36e53b7c329e83bc' shoppin_database_production -e "
ALTER TABLE ProductSkus ADD COLUMN specValue VARCHAR(255) NULL AFTER productId;
UPDATE ProductSkus SET specValue = name WHERE specValue IS NULL;
ALTER TABLE ProductSkus MODIFY COLUMN specValue VARCHAR(255) NOT NULL;
ALTER TABLE ProductSkus MODIFY COLUMN specs JSON NULL;
ALTER TABLE ProductSkus MODIFY COLUMN name VARCHAR(255) NULL;
ALTER TABLE Products ADD COLUMN specName VARCHAR(255) NULL AFTER sales;
"

```
5. 编译并重启
6. 验证数据库表结构是否更新(可调用接口验证)
7. 数据库迁移 · 阶段二（旧代码已停用，安全）
```mysql -uroot -p'36e53b7c329e83bc' shoppin_database_production -e "
ALTER TABLE ProductSkus DROP COLUMN specs, DROP COLUMN name, DROP COLUMN code, DROP COLUMN sortOrder;
```
