import { Op, Transaction } from 'sequelize';
import sequelize from '@/db';
import Product from '@/models/Product';
import ProductImage from '@/models/ProductImage';
import Store from '@/models/Store';
import MerchantSalesperson from '@/models/MerchantSalesperson';
import MemberCardService from '@/services/MemberCardService';
import TimesCardFlow from '@/models/TimesCardFlow';
import { genNo } from '@/utils/genNo';
import { parseDateTime } from '@/utils/datetime';
import { BizError } from '@/utils/error';
import { JwtPayload } from '@/middlewares/auth';
import { STORE_ACTIVE_STATUSES } from '@/constants/storeStatus';

export interface ProductImageInput {
  imageUrl: string;
  isCover?: number;
  sort?: number;
}

export interface ProductBody {
  productName?: string;
  productType?: number;// 项目类型 (1: 单次服务项目, 2: 次卡项目)
  price?: number;
  validDays?: number | null; // 有效天数 (0: 无制)
  timesCount?: number | null;// 次卡项目: 次数限制 (0: 不限次)
  scopeType?: number;// 适用范围: 2 仅本门店, 3 指定门店
  scopeStoreId?: number; // 作用域门店ID
  startAt?: string | Date;// 上架时间
  endAt?: string | Date | null;// 下架时间
  stock?: number;
  purchaseLimit?: number;// 购买限制 (0: 无制)
  sort?: number; // 排序
  description?: string;
  images?: ProductImageInput[];
  storeId?: number; // 平台账号创建时必传
}

const SCOPE_TYPE_NAME: Record<number, string> = { 2: '仅本门店', 3: '指定门店' };
const PRODUCT_TYPE_NAME: Record<number, string> = { 1: '单次服务项目', 2: '次卡项目' };
const STATUS_NAME: Record<number, string> = { 1: '上架', 2: '下架', 3: '已删除' };

class ProductService {
  /**
   * 解析目标商户ID并校验数据权限
   * - 商户管理员: 固定 token.storeId
   * - 超管: body.storeId 必传
   * - 代理商: body.storeId 必传且必须归属其名下
   */
  private async resolveStoreId(user: JwtPayload, bodyStoreId?: number): Promise<number> {
    if (user.principalType === 'MERCHANT_ADMIN') {
      if (!user.storeId) throw new BizError(10002, '缺少商户信息');
      return user.storeId;
    }
    if (!bodyStoreId) throw new BizError(10002, '缺少商户ID');
    if (user.principalType === 'SALESPERSON') {
      const rel = await MerchantSalesperson.findOne({
        where: { salespersonId: user.principalId, storeId: bodyStoreId, status: 1 },
      });
      if (!rel) throw new BizError(10003, '无权操作该商户');
    }
    return bodyStoreId;
  }

  /**
   * 创建项目
   * 事务: 校验 → INSERT product → INSERT product_image
   */
  public async create(user: JwtPayload, body: ProductBody) {
    const productType = Number(body.productType) || 1;
    const productName = body.productName;
    const images = this.normalizeImages(body.images);

    if (!productName || !productName.trim()) throw new BizError(10002, '项目标题不能为空');
    if (productName.length > 128) throw new BizError(10002, '项目标题不能超过128字');
    if (![1, 2].includes(productType)) throw new BizError(10002, '项目类型不合法');
    const timesCount = Number(body.timesCount);
    if (productType === 2 && (!Number.isFinite(timesCount) || timesCount < 0)) {
      throw new BizError(10002, '次卡项目总次数必须为不小于 0 的整数 (0 表示不限次)');
    }
    // 单次服务项目必须有图片; 次卡项目图片可选
    if (productType === 1 && images.length < 1) throw new BizError(10002, '至少需要上传1张图片');
    if (images.length > 9) throw new BizError(10002, '图片最多9张');
    if (images.some((i) => !i.imageUrl || typeof i.imageUrl !== 'string')) {
      throw new BizError(10002, '图片URL格式错误');
    }

    const storeId = await this.resolveStoreId(user, body.storeId);
    if (productType === 2) {
      await MemberCardService.assertExists(storeId, '次卡项目');
    }

    // 适用范围: 门店管理员强制仅本店, 忽略客户端传参
    let scopeType = Number(body.scopeType) || 2;
    if (scopeType === 1) scopeType = 2; // 兼容旧前端入参
    let scopeStoreId = Number(body.scopeStoreId) || 0;
    if (user.principalType === 'MERCHANT_ADMIN' && user.storeId > 0) {
      scopeType = 2;
      scopeStoreId = 0;
    }
    if (![2, 3].includes(scopeType)) throw new BizError(10002, '适用范围不合法');
    if (scopeType === 3) {
      if (!scopeStoreId) throw new BizError(10002, '请指定适用门店');
      const store = await Store.findOne({ where: { id: scopeStoreId, status: { [Op.in]: STORE_ACTIVE_STATUSES } } });
      if (!store) throw new BizError(30005, '门店不存在');
      if (scopeStoreId !== storeId) throw new BizError(30005, '门店不存在或不属于本门店');
    } else {
      scopeStoreId = 0;
    }

    const price = Number(body.price) || 0;
    const validDays = body.validDays !== undefined && body.validDays !== null ? Number(body.validDays) : null;
    const stock = Number(body.stock);
    const purchaseLimit = Number(body.purchaseLimit) || 0;

    return sequelize.transaction(async (t) => {
      const product = await Product.create(
        {
          productNo: genNo('P'),
          storeId,
          scopeType,
          scopeStoreId,
          productName: productName.trim(),
          productType,
          price,
          validDays,
          timesCount: productType === 2 ? timesCount : null,
          stock: stock || -1,
          purchaseLimit,
          sort: Number(body.sort) || 0,
          description: body.description,
          startAt: parseDateTime(body.startAt) ?? new Date(),
          endAt: parseDateTime(body.endAt),
          status: 1,
          createdBy: user.principalId,
          createdByType: user.principalType === 'MERCHANT_ADMIN' ? 2 : 1,
        },
        { transaction: t }
      );

      await this.replaceImages(product.id, images, t);

      return this.toDetail(product);
    });
  }

  /**
   * 编辑项目 (全量字段可选, images 传入则全量覆盖)
   * 已有销量的次卡项目 timesCount 不可修改 (70002)
   */
  public async update(user: JwtPayload, productId: number, body: ProductBody) {
    const product = await this.getAndCheckPermission(user, productId);

    if (body.productName !== undefined && !body.productName.trim()) {
      throw new BizError(10002, '项目标题不能为空');
    }
    const timesCount = body.timesCount !== undefined ? Number(body.timesCount) : undefined;
    if (timesCount !== undefined && timesCount !== product.timesCount) {
      if (product.productType === 2 && product.soldCount > 0) {
        throw new BizError(70002, '已有销量的次卡项目不可修改总次数');
      }
      if (product.productType === 2 && (!Number.isFinite(timesCount) || timesCount < 0)) {
        throw new BizError(10002, '次卡项目总次数必须为不小于 0 的整数 (0 表示不限次)');
      }
    }

    return sequelize.transaction(async (t) => {
      const patch: Record<string, any> = {};
      if (body.productName !== undefined) patch.productName = body.productName.trim();
      if (body.price !== undefined) patch.price = Number(body.price);
      if (body.validDays !== undefined) patch.validDays = body.validDays === null ? null : Number(body.validDays);
      if (timesCount !== undefined) patch.timesCount = timesCount;
      if (body.startAt !== undefined) patch.startAt = parseDateTime(body.startAt) ?? new Date();
      if (body.endAt !== undefined) patch.endAt = parseDateTime(body.endAt);
      if (body.stock !== undefined) patch.stock = Number(body.stock);
      if (body.purchaseLimit !== undefined) patch.purchaseLimit = Number(body.purchaseLimit);
      if (body.sort !== undefined) patch.sort = Number(body.sort);
      if (body.description !== undefined) patch.description = body.description;

      // 适用范围修改: 门店管理员不可改(恒为本店); 平台账号可改
      const isStoreAdmin = user.principalType === 'MERCHANT_ADMIN' && user.storeId > 0;
      if (!isStoreAdmin && body.scopeType !== undefined) {
        const scopeType = Number(body.scopeType) === 1 ? 2 : Number(body.scopeType);
        if (![2, 3].includes(scopeType)) throw new BizError(10002, '适用范围不合法');
        if (scopeType === 3) {
          const sid = Number(body.scopeStoreId ?? product.scopeStoreId);
          if (!sid) throw new BizError(10002, '请指定适用门店');
          const store = await Store.findOne({ where: { id: sid, status: { [Op.in]: STORE_ACTIVE_STATUSES } }, transaction: t });
          if (!store) throw new BizError(30005, '门店不存在');
          if (sid !== product.storeId) throw new BizError(30005, '门店不存在或不属于本门店');
          patch.scopeType = 3;
          patch.scopeStoreId = sid;
        } else {
          patch.scopeType = scopeType;
          patch.scopeStoreId = 0;
        }
      }

      await product.update(patch, { transaction: t });

      if (body.images !== undefined) {
        const images = this.normalizeImages(body.images);
        if (images.length < 1 && product.productType === 1) throw new BizError(10002, '至少需要1张图片');
        if (images.length > 9) throw new BizError(10002, '图片最多9张');
        await ProductImage.destroy({ where: { productId: product.id }, transaction: t });
        await this.replaceImages(product.id, images, t);
      }
    });
  }

  /**
   * 上架/下架
   * 上架前置校验: 图片>=1(仅单次服务项目) / 标题非空 / 次卡 timesCount>=0 / 库存!=0
   */
  public async toggleStatus(user: JwtPayload, productId: number, status: number, _reason?: string) {
    status = Number(status);
    if (![1, 2].includes(status)) throw new BizError(10002, '状态不合法');
    const product = await this.getAndCheckPermission(user, productId);
    if (product.status === 3) throw new BizError(70013, '项目已删除');

    if (status === 1) {
      const imgCount = await ProductImage.count({ where: { productId: product.id } });
      if (product.productType === 1 && imgCount < 1) {
        throw new BizError(10002, '至少需要1张图片才能上架');
      }
      if (!product.productName?.trim()) throw new BizError(10002, '项目标题不能为空');
      if (product.productType === 2 && (product.timesCount == null || product.timesCount < 0)) {
        throw new BizError(10002, '次卡项目总次数不合法');
      }
      if (product.stock === 0) throw new BizError(70007, '库存不足, 无法上架');
    }

    const [affected] = await Product.update(
      { status },
      { where: { id: product.id, status: { [Op.in]: [1, 2] } } }
    );
    if (affected === 0) throw new BizError(70013, '项目状态已变化, 请刷新');
  }

  /**
   * 删除项目 (软删除) - 仅 MERCHANT_OWNER / SUPER_ADMIN
   */
  public async remove(user: JwtPayload, productId: number) {
    const isOwner = user.principalType === 'MERCHANT_ADMIN' && user.isOwner === 1 && user.storeId === 0;
    if (user.principalType !== 'SUPER_ADMIN' && !isOwner) {
      throw new BizError(10003, '仅商户总管理员可删除项目');
    }
    const product = await this.getAndCheckPermission(user, productId);
    if (product.status === 3) return; // 幂等: 已删除直接返回
    await product.update({ status: 3 });
  }

  /**
   * 项目列表 (商户侧, 自动注入数据权限)
   */
  public async list(user: JwtPayload, query: {
    page?: number; pageSize?: number; productType?: number; status?: number; scopeType?: number; scopeStoreId?: number; keyword?: string; storeId?: number;
  }) {
    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 10));

    const where: Record<string, any> = { status: { [Op.ne]: 3 } };
    if (query.productType) where.productType = query.productType;
    if (query.status) where.status = query.status;
    if (query.keyword) where.productName = { [Op.like]: `%${query.keyword}%` };

    Object.assign(where, await this.scopeWhere(user));

    // 门店可用范围筛选: 优先按 storeId 构造 scope OR (与 CouponService / RechargeActivityService 口径一致)
    const storeId = Number(query.storeId);
    if (Number.isInteger(storeId) && storeId > 0) {
      const store = await Store.findOne({
        where: { id: storeId, deletedAt: { [Op.is]: null } } as any,
        attributes: ['id'],
      });
      if (!store) throw new BizError(30005, '门店不存在');
      if (user.principalType === 'MERCHANT_ADMIN') {
        if (user.storeId !== storeId) throw new BizError(10003, '无权查看该门店的项目');
      }
      // 单店模型: 门店可用范围 = 仅本门店(2) 或 指定门店且为该店(3)
      const scopeConds: any[] = [{ scopeType: 2 }, { [Op.and]: [{ scopeType: 3 }, { scopeStoreId: storeId }] }];
      // 与 scopeWhere 已有的 scope OR (门店管理员场景) 做 AND 合并
      const existingOr = (where as any)[Op.or];
      if (existingOr) {
        delete (where as any)[Op.or];
        const existingSet = new Set(existingOr.map((c: any) => JSON.stringify(c)));
        const merged = scopeConds.filter((c) => !existingSet.has(JSON.stringify(c)));
        Object.assign(where, { [Op.and]: [{ [Op.or]: merged }, { [Op.or]: existingOr }] });
      } else {
        Object.assign(where, { [Op.or]: scopeConds });
      }
    } else {
      // 不传 storeId 时才支持 scopeType / scopeStoreId 精确筛选
      const scopeType = Number(query.scopeType);
      if (scopeType === 2) {
        Object.assign(where, { scopeType: 2 });
      } else if (scopeType === 3) {
        const scopeStoreId = Number(query.scopeStoreId);
        if (!scopeStoreId) throw new BizError(10002, '请指定适用门店');
        Object.assign(where, { scopeType: 3, scopeStoreId });
      }
    }

    const { rows, count } = await Product.findAndCountAll({
      where,
      order: [['sort', 'DESC'], ['id', 'DESC']],
      limit: pageSize,
      offset: (page - 1) * pageSize,
    });

    const ids = rows.map((p) => p.id);
    const covers = ids.length
      ? await ProductImage.findAll({ where: { productId: { [Op.in]: ids }, isCover: 1 } })
      : [];
    const coverMap = new Map(covers.map((c) => [c.productId, c.imageUrl]));

    const storeIds = [...new Set(rows.filter((p) => p.scopeType === 3).map((p) => p.scopeStoreId))];
    const stores = storeIds.length
      ? await Store.findAll({ where: { id: { [Op.in]: storeIds } }, attributes: ['id', 'storeName'] })
      : [];
    const storeMap = new Map(stores.map((s) => [s.id, s.storeName]));

    return {
      total: count,
      page,
      pageSize,
      list: rows.map((p) => ({
        productId: p.id,
        productNo: p.productNo,
        productName: p.productName,
        coverImage: coverMap.get(p.id) || null,
        productType: p.productType,
        productTypeName: PRODUCT_TYPE_NAME[p.productType],
        price: p.price,
        timesCount: p.timesCount,
        validDays: p.validDays,
        scopeType: p.scopeType,
        scopeTypeName: SCOPE_TYPE_NAME[p.scopeType],
        scopeStoreName: p.scopeType === 3 ? storeMap.get(p.scopeStoreId) || null : null,
        stock: p.stock,
        soldCount: p.soldCount,
        usedTimes: p.usedTimes,
        status: p.status,
        statusName: STATUS_NAME[p.status],
        startAt: p.startAt,
        endAt: p.endAt,
        createdAt: p.createdAt,
      })),
    };
  }

  /**
   * 项目详情 (商户侧)
   */
  public async detail(user: JwtPayload, productId: number) {
    const product = await this.getAndCheckPermission(user, productId);
    return this.toDetail(product);
  }

  /**
   * 项目使用统计 (商户/门店维度)
   * 口径: times_card_flow(flow_type=2) 按 store_id 聚合
   */
  public async stat(user: JwtPayload, productId: number, query: { startDate?: string; endDate?: string; storeId?: number }) {
    const product = await this.getAndCheckPermission(user, productId);

    const where: Record<string, any> = { productId: product.id, storeId: product.storeId, flowType: 2 };
    if (query.startDate || query.endDate) {
      where.createdAt = {};
      if (query.startDate) where.createdAt[Op.gte] = parseDateTime(query.startDate);
      if (query.endDate) {
        // 纯日期视为含当日全天; 已带时分秒则按原值
        const endRaw = String(query.endDate).trim();
        where.createdAt[Op.lte] = parseDateTime(/^\d{4}-\d{2}-\d{2}$/.test(endRaw) ? `${endRaw} 23:59:59` : endRaw);
      }
    }
    // 门店管理员强制本店; 总/子管理员可按 storeId 过滤
    if (user.principalType === 'MERCHANT_ADMIN' && user.storeId > 0) {
      where.storeId = user.storeId;
    } else if (query.storeId) {
      where.storeId = query.storeId;
    }

    const rows = await TimesCardFlow.findAll({
      where,
      attributes: ['storeId', [sequelize.fn('COUNT', sequelize.col('id')), 'usedTimes']],
      group: ['storeId'],
      raw: true,
    }) as unknown as { storeId: number; usedTimes: string }[];

    const storeIds = rows.map((r) => r.storeId);
    const stores = storeIds.length
      ? await Store.findAll({ where: { id: { [Op.in]: storeIds } }, attributes: ['id', 'storeName'] })
      : [];
    const storeMap = new Map(stores.map((s) => [s.id, s]));

    const totalUsed = rows.reduce((sum, r) => sum + Number(r.usedTimes), 0);

    return {
      productId: product.id,
      productName: product.productName,
      totalSold: product.soldCount,
      totalUsed,
      storeStats: rows.map((r) => ({
        storeId: r.storeId,
        storeName: storeMap.get(r.storeId)?.storeName || '',
        usedTimes: Number(r.usedTimes),
        verifyCount: Number(r.usedTimes),
      })),
    };
  }

  /**
   * C端: 门店可购项目列表 (无需鉴权)
   * 可见: 上架 + 活动时间窗内 + 适用范围含该门店 + 有库存
   */
  public async appStoreProductList(storeId: number, query: { page?: number; pageSize?: number; productType?: number }) {
    const store = await Store.findOne({ where: { id: storeId, status: { [Op.in]: STORE_ACTIVE_STATUSES } } });
    if (!store) throw new BizError(30005, '门店不存在或已停业');

    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(50, Math.max(1, Number(query.pageSize) || 10));
    const now = new Date();

    const where: Record<string, any> = {
      storeId: store.id,
      status: 1,
      startAt: { [Op.lte]: now },
      [Op.and]: [
        { [Op.or]: [{ endAt: null }, { endAt: { [Op.gt]: now } }] },
        { [Op.or]: [{ stock: -1 }, { stock: { [Op.gt]: 0 } }] },
        {
          [Op.or]: [
            { scopeType: 2 },
            { [Op.and]: [{ scopeType: 3 }, { scopeStoreId: storeId }] },
          ],
        },
      ],
    };
    if (query.productType) where.productType = query.productType;

    const { rows, count } = await Product.findAndCountAll({
      where,
      order: [['sort', 'DESC'], ['id', 'DESC']],
      limit: pageSize,
      offset: (page - 1) * pageSize,
    });

    const ids = rows.map((p) => p.id);
    const covers = ids.length
      ? await ProductImage.findAll({ where: { productId: { [Op.in]: ids }, isCover: 1 } })
      : [];
    const coverMap = new Map(covers.map((c) => [c.productId, c.imageUrl]));

    return {
      total: count,
      page,
      pageSize,
      list: rows.map((p) => ({
        productId: p.id,
        productName: p.productName,
        coverImage: coverMap.get(p.id) || null,
        productType: p.productType,
        price: p.price,
        timesCount: p.timesCount,
        validDays: p.validDays,
        scopeType: p.scopeType,
        scopeTypeName: SCOPE_TYPE_NAME[p.scopeType],
        soldCount: p.soldCount,
      })),
    };
  }

  /**
   * C端: 项目详情 (含图片列表 + 适用门店列表)
   */
  public async appProductDetail(productId: number) {
    const product = await Product.findOne({ where: { id: productId, status: { [Op.ne]: 3 } } });
    if (!product) throw new BizError(70013, '项目不存在或已删除');

    const images = await ProductImage.findAll({
      where: { productId: product.id },
      order: [['isCover', 'DESC'], ['sort', 'DESC'], ['id', 'ASC']],
    });

    // 适用门店列表: 单店模型下 仅本门店=本店; 指定门店=该门店
    const storeWhere: Record<string, any> = { id: product.storeId, status: { [Op.in]: STORE_ACTIVE_STATUSES } };
    if (product.scopeType === 3) storeWhere.id = product.scopeStoreId;
    const stores = await Store.findAll({ where: storeWhere, attributes: ['id', 'storeName', 'address'] });

    return {
      ...(await this.toDetail(product)),
      images: images.map((i) => ({ imageUrl: i.imageUrl, isCover: i.isCover })),
      availableStores: stores.map((s) => ({ storeId: s.id, storeName: s.storeName, address: s.address })),
    };
  }

  // ---------- 私有方法 ----------

  /**
   * 列表数据权限 WHERE
   */
  private async scopeWhere(user: JwtPayload): Promise<Record<string, any>> {
    switch (user.principalType) {
      case 'SUPER_ADMIN':
        return {};
      case 'SALESPERSON': {
        const rels = await MerchantSalesperson.findAll({
          where: { salespersonId: user.principalId, status: 1 },
          attributes: ['storeId'],
        });
        return { storeId: { [Op.in]: rels.map((r) => r.storeId) } };
      }
      case 'MERCHANT_ADMIN': {
        // 单店模型: 门店管理员可见 本门店(2) + 指定本店(3)
        const orConds: any[] = [
          { scopeType: 2 },
          { [Op.and]: [{ scopeType: 3 }, { scopeStoreId: user.storeId }] },
        ];
        return { storeId: user.storeId, [Op.or]: orConds };
      }
      default:
        return { storeId: 0 };
    }
  }

  /**
   * 查询项目并校验操作权限
   * 单店模型: 门店管理员仅能操作本门店的项目
   */
  private async getAndCheckPermission(user: JwtPayload, productId: number): Promise<Product> {
    const product = await Product.findByPk(productId);
    if (!product || product.status === 3) throw new BizError(70013, '项目不存在或已删除');

    if (user.principalType === 'MERCHANT_ADMIN') {
      if (product.storeId !== user.storeId) throw new BizError(30002, '无权操作其他门店数据');
    } else if (user.principalType === 'SALESPERSON') {
      const rel = await MerchantSalesperson.findOne({
        where: { salespersonId: user.principalId, storeId: product.storeId, status: 1 },
      });
      if (!rel) throw new BizError(10003, '无权操作该商户');
    }
    // SUPER_ADMIN 不限
    return product;
  }

  /**
   * 兼容 Apifox / 前端各种传参形式, 统一归一成 ProductImageInput[]
   * 支持: 单个字符串 / 字符串数组 / 对象数组
   */
  private normalizeImages(raw: any): ProductImageInput[] {
    if (raw === undefined || raw === null) return [];
    if (typeof raw === 'string') {
      const trimmed = raw.trim();
      return trimmed ? [{ imageUrl: trimmed }] : [];
    }
    if (!Array.isArray(raw)) return [];
    return raw
      .map((item: any) => {
        if (typeof item === 'string') {
          const trimmed = item.trim();
          return trimmed ? { imageUrl: trimmed } : null;
        }
        if (item && typeof item === 'object' && typeof item.imageUrl === 'string') {
          return { imageUrl: item.imageUrl.trim(), isCover: item.isCover, sort: item.sort };
        }
        return null;
      })
      .filter(Boolean) as ProductImageInput[];
  }

  private async replaceImages(productId: number, images: ProductImageInput[], t: Transaction) {
    const hasCover = images.some((i) => i.isCover === 1);
    const rows = images.map((img, idx) => ({
      productId,
      imageUrl: img.imageUrl,
      isCover: img.isCover === 1 ? 1 : idx === 0 && !hasCover ? 1 : 0,
      sort: img.sort ?? images.length - idx,
    }));
    await ProductImage.bulkCreate(rows, { transaction: t });
  }

  private async toDetail(product: Product) {
    const images = await ProductImage.findAll({
      where: { productId: product.id },
      order: [['isCover', 'DESC'], ['sort', 'DESC'], ['id', 'ASC']],
    });
    return {
      productId: product.id,
      productNo: product.productNo,
      storeId: product.storeId,
      productName: product.productName,
      productType: product.productType,
      productTypeName: PRODUCT_TYPE_NAME[product.productType],
      price: product.price,
      timesCount: product.timesCount,
      validDays: product.validDays,
      scopeType: product.scopeType,
      scopeTypeName: SCOPE_TYPE_NAME[product.scopeType],
      scopeStoreId: product.scopeStoreId,
      stock: product.stock,
      soldCount: product.soldCount,
      usedTimes: product.usedTimes,
      purchaseLimit: product.purchaseLimit,
      sort: product.sort,
      status: product.status,
      statusName: STATUS_NAME[product.status],
      description: product.description,
      startAt: product.startAt,
      endAt: product.endAt,
      images: images.map((i) => ({ imageUrl: i.imageUrl, isCover: i.isCover, sort: i.sort })),
      createdAt: product.createdAt,
    };
  }
}

export default new ProductService();
