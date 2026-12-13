import { Op, Transaction } from 'sequelize';
import sequelize from '@/db';
import Product from '@/models/Product';
import ProductImage from '@/models/ProductImage';
import TrackEvent from '@/models/TrackEvent';
import Store from '@/models/Store';
import MemberCardService from '@/services/MemberCardService';
import TimesCardFlow from '@/models/TimesCardFlow';
import MemberTimesCard from '@/models/MemberTimesCard';
import MemberFlow from '@/models/MemberFlow';
import { genNo } from '@/utils/genNo';
import { parseDateTime } from '@/utils/datetime';
import { BizError } from '@/utils/error';
import { JwtPayload } from '@/middlewares/auth';
import { STORE_ACTIVE_STATUSES } from '@/constants/storeStatus';

export interface ProductBody {
  productName?: string;
  productType?: number;// 项目类型 (1: 单次服务项目, 2: 次卡项目)
  price?: number;
  validDays?: number | null; // 有效天数 (0: 无制)
  timesCount?: number | null;// 次卡项目: 次数限制 (0: 不限次)
  startAt?: string | Date;// 上架时间
  endAt?: string | Date | null;// 下架时间
  stock?: number;
  purchaseLimit?: number;// 购买限制 (0: 无制)
  sort?: number; // 排序
  description?: string;
  coverImage?: string; // 封面图 URL, 有且仅有 1 张
  detailImages?: string[] | string; // 详情图 URL 列表, 最多 9 张
}

const SCOPE_TYPE_NAME: Record<number, string> = { 2: '仅本门店', 3: '指定门店' };
const PRODUCT_TYPE_NAME: Record<number, string> = { 1: '单次服务项目', 2: '次卡项目' };
const STATUS_NAME: Record<number, string> = { 1: '上架', 2: '下架', 3: '已删除' };

class ProductService {
  /** 门店侧接口仅允许门店账号, 门店ID固定取Token */
  private resolveStoreId(user: JwtPayload): number {
    if (user.principalType !== 'MERCHANT_ADMIN') throw new BizError(10003, '仅门店账号可操作项目');
    if (!user.storeId) throw new BizError(10002, '缺少门店信息');
    return user.storeId;
  }

  /**
   * 创建项目
   * 事务: 校验 → INSERT product → INSERT product_image
   */
  public async create(user: JwtPayload, body: ProductBody) {
    const productType = Number(body.productType) || 1;
    const productName = body.productName;
    const coverImage = this.normalizeCoverImage(body.coverImage);
    const detailImages = this.normalizeDetailImages(body.detailImages);

    if (!productName || !productName.trim()) throw new BizError(10002, '项目标题不能为空');
    if (productName.length > 128) throw new BizError(10002, '项目标题不能超过128字');
    if (![1, 2].includes(productType)) throw new BizError(10002, '项目类型不合法');
    const timesCount = Number(body.timesCount);
    if (productType === 2 && (!Number.isFinite(timesCount) || timesCount < 0)) {
      throw new BizError(10002, '次卡项目总次数必须为不小于 0 的整数 (0 表示不限次)');
    }
    if (!coverImage) throw new BizError(10002, '请上传项目封面图');
    if (coverImage.length > 512) throw new BizError(10002, '封面图URL不能超过512字符');
    if (detailImages.length > 9) throw new BizError(10002, '详情图最多9张');
    if (detailImages.some((url) => url.length > 512)) {
      throw new BizError(10002, '详情图URL不能超过512字符');
    }

    const storeId = this.resolveStoreId(user);
    if (productType === 2) {
      await MemberCardService.assertExists(storeId, '次卡项目');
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

      await this.replaceImages(product.id, coverImage, detailImages, t);

      return this.toDetail(product, t);
    });
  }

  /**
   * 编辑项目 (全量字段可选, coverImage/detailImages 传入则图片全量覆盖)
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

      await product.update(patch, { transaction: t });

      if (body.coverImage !== undefined || body.detailImages !== undefined) {
        const currentCover = await ProductImage.findOne({
          where: { productId: product.id, isCover: 1 },
          transaction: t,
        });
        const coverImage = body.coverImage !== undefined
          ? this.normalizeCoverImage(body.coverImage)
          : currentCover?.imageUrl || '';
        const detailImages = body.detailImages !== undefined ? this.normalizeDetailImages(body.detailImages) : [];
        if (!coverImage) throw new BizError(10002, '请上传项目封面图');
        if (coverImage.length > 512) throw new BizError(10002, '封面图URL不能超过512字符');
        if (detailImages.length > 9) throw new BizError(10002, '详情图最多9张');
        if (detailImages.some((url) => url.length > 512)) {
          throw new BizError(10002, '详情图URL不能超过512字符');
        }
        await ProductImage.destroy({ where: { productId: product.id }, transaction: t });
        await this.replaceImages(product.id, coverImage, detailImages, t);
      }
    });
  }

  /**
   * 上架/下架
   * 上架前置校验: 必须已有封面图 / 标题非空 / 次卡 timesCount>=0 / 库存!=0
   */
  public async toggleStatus(user: JwtPayload, productId: number, status: number, _reason?: string) {
    status = Number(status);
    if (![1, 2].includes(status)) throw new BizError(10002, '状态不合法');
    const product = await this.getAndCheckPermission(user, productId);
    if (product.status === 3) throw new BizError(70013, '项目已删除');

    if (status === 1) {
      const coverCount = await ProductImage.count({ where: { productId: product.id, isCover: 1 } });
      if (coverCount < 1) throw new BizError(10002, '请先上传项目封面图才能上架');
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
   * 删除项目 (软删除) - 仅门店老板
   */
  public async remove(user: JwtPayload, productId: number) {
    const isOwner = user.principalType === 'MERCHANT_ADMIN' && user.isOwner === 1;
    if (!isOwner) throw new BizError(10003, '仅门店老板可删除项目');
    const product = await this.getAndCheckPermission(user, productId);
    if (product.status === 3) return; // 幂等: 已删除直接返回
    await product.update({ status: 3 });
  }

  /**
   * 项目列表 (商户侧, 自动注入数据权限)
   */
  public async list(user: JwtPayload, query: {
    page?: number; pageSize?: number; productType?: number; status?: number; keyword?: string; storeId?: number;
  }) {
    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 10));

    const where: Record<string, any> = { status: { [Op.ne]: 3 } };
    if (query.productType) where.productType = query.productType;
    if (query.status) where.status = query.status;
    if (query.keyword) where.productName = { [Op.like]: `%${query.keyword}%` };

    Object.assign(where, await this.scopeWhere(user));

    // 单店模型: 不再存在适用门店概念, 数据仅归属本门店
    const storeId = Number(query.storeId);
    if (Number.isInteger(storeId) && storeId > 0 && storeId !== user.storeId) {
      throw new BizError(10003, '无权查看该门店的项目');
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
   * 新增 stats: 已购买人数 / 使用次数总和 / 余额支付订单数 / 现金购买人数 / 访问人数
   */
  public async detail(user: JwtPayload, productId: number) {
    const product = await this.getAndCheckPermission(user, productId);
    const detail = await this.toDetail(product);
    const stats = await this.getProductStats(product.id, product.storeId, product.usedTimes);
    return { ...detail, stats };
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
        soldCount: p.soldCount,
      })),
    };
  }

  /**
   * C端: 项目详情 (含封面图/详情图 + 所属门店)
   * 带 userId 时异步记录访问埋点, 不阻塞主流程
   */
  public async appProductDetail(productId: number, userId?: number | null) {
    const product = await Product.findOne({ where: { id: productId, status: { [Op.ne]: 3 } } });
    if (!product) throw new BizError(70013, '项目不存在或已删除');

    const store = await Store.findOne({
      where: { id: product.storeId, status: { [Op.in]: STORE_ACTIVE_STATUSES } },
      attributes: ['id', 'storeName', 'address'],
    });

    // 异步记录访问埋点 (event_type=2 商品浏览), 失败不影响主流程
    if (userId) {
      TrackEvent.create({
        eventType: 2,
        storeId: product.storeId,
        userId,
        anonymousId: '',
        targetId: product.id,
        pagePath: `/pages/product/detail`,
        occurredAt: new Date(),
      }).catch(() => {});
    }

    return {
      ...(await this.toDetail(product)),
      store: store ? { storeId: store.id, storeName: store.storeName, address: store.address } : null,
    };
  }

  // ---------- 私有方法 ----------

  /**
   * 项目统计数据 (5 个指标)
   * - 已购买人数: member_times_card 按 productId 去重 userId
   * - 使用次数总和: product.usedTimes (已有累计字段)
   * - 余额支付订单数: member_flow flowType=3(消费) 且 bizNo 关联次卡订单
   * - 现金购买人数: 已购买人数 - 余额支付人数
   * - 访问人数: product_view_log 按 productId 去重 userId
   */
  private async getProductStats(productId: number, storeId: number, usedTimes: number) {
    // 已购买人数
    const buyerRows = await MemberTimesCard.findAll({
      where: { productId, storeId },
      attributes: [[sequelize.fn('COUNT', sequelize.fn('DISTINCT', sequelize.col('user_id'))), 'cnt']],
      raw: true,
    }) as unknown as { cnt: string }[];
    const buyerCount = Number(buyerRows[0]?.cnt || 0);

    // 余额支付订单数 + 余额支付人数 (通过 member_flow 反查)
    const balanceRows = await MemberFlow.findAll({
      where: {
        flowType: 3,
        storeId,
        bizNo: {
          [Op.in]: sequelize.literal(`(SELECT buy_order_no FROM member_times_card WHERE product_id=${Number(productId)} AND store_id=${Number(storeId)} AND buy_order_no IS NOT NULL AND buy_order_no != '')`),
        },
      },
      attributes: [
        [sequelize.fn('COUNT', sequelize.col('id')), 'orderCnt'],
        [sequelize.fn('COUNT', sequelize.fn('DISTINCT', sequelize.col('user_id'))), 'userCnt'],
      ],
      raw: true,
    }) as unknown as { orderCnt: string; userCnt: string }[];
    const balancePayOrderCount = Number(balanceRows[0]?.orderCnt || 0);
    const balancePayUserCount = Number(balanceRows[0]?.userCnt || 0);

    // 现金购买人数 = 已购买人数 - 余额支付人数
    const cashPayUserCount = Math.max(0, buyerCount - balancePayUserCount);

    // 访问人数 (track_event event_type=2 商品浏览, 仅统计登录用户)
    const viewRows = await TrackEvent.findAll({
      where: { eventType: 2, targetId: productId, userId: { [Op.gt]: 0 } },
      attributes: [[sequelize.fn('COUNT', sequelize.fn('DISTINCT', sequelize.col('user_id'))), 'cnt']],
      raw: true,
    }) as unknown as { cnt: string }[];
    const viewUserCount = Number(viewRows[0]?.cnt || 0);

    return {
      buyerCount,
      totalUsedTimes: usedTimes,
      balancePayOrderCount,
      cashPayUserCount,
      viewUserCount,
    };
  }

  /**
   * 列表数据权限 WHERE
   */
  private async scopeWhere(user: JwtPayload): Promise<Record<string, any>> {
    if (user.principalType !== 'MERCHANT_ADMIN') throw new BizError(10003, '仅门店账号可查询项目');
    return { storeId: user.storeId };
  }

  /**
   * 查询项目并校验操作权限
   * 单店模型: 门店管理员仅能操作本门店的项目
   */
  private async getAndCheckPermission(user: JwtPayload, productId: number): Promise<Product> {
    const product = await Product.findByPk(productId);
    if (!product || product.status === 3) throw new BizError(70013, '项目不存在或已删除');

    if (user.principalType !== 'MERCHANT_ADMIN') throw new BizError(10003, '仅门店账号可操作项目');
    if (product.storeId !== user.storeId) throw new BizError(30002, '无权操作其他门店数据');
    return product;
  }

  /**
   * 归一化封面图: 仅接受单个 URL 字符串
   */
  private normalizeCoverImage(raw: any): string {
    if (typeof raw !== 'string') return '';
    return raw.trim();
  }

  /**
   * 归一化详情图: 兼容字符串数组与单个字符串, 过滤空值
   */
  private normalizeDetailImages(raw: any): string[] {
    if (raw === undefined || raw === null) return [];
    if (typeof raw === 'string') {
      const trimmed = raw.trim();
      return trimmed ? [trimmed] : [];
    }
    if (!Array.isArray(raw)) return [];
    return raw
      .map((item: any) => (typeof item === 'string' ? item.trim() : ''))
      .filter((url) => Boolean(url));
  }

  /** 重建项目图片: 封面 1 条 isCover=1, 详情图 isCover=0 */
  private async replaceImages(productId: number, coverImage: string, detailImages: string[], t: Transaction) {
    const rows = [
      { productId, imageUrl: coverImage, isCover: 1, sort: detailImages.length + 1 },
      ...detailImages.map((imageUrl, idx) => ({
        productId,
        imageUrl,
        isCover: 0,
        sort: detailImages.length - idx,
      })),
    ];
    await ProductImage.bulkCreate(rows, { transaction: t });
  }

  /** transaction 传入时用于读取事务内未提交的图片 */
  private async toDetail(product: Product, transaction?: Transaction) {
    const images = await ProductImage.findAll({
      where: { productId: product.id },
      order: [['isCover', 'DESC'], ['sort', 'DESC'], ['id', 'ASC']],
      transaction,
    });
    const coverImage = images.find((i) => i.isCover === 1)?.imageUrl || null;
    const detailImages = images.filter((i) => i.isCover !== 1).map((i) => i.imageUrl);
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
      coverImage,
      detailImages,
      createdAt: product.createdAt,
    };
  }
}

export default new ProductService();
