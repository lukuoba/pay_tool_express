import { Request, Response } from 'express';
import { Carousel } from '@/models';
import response from '@/utils/response';
import { catchAsync } from '@/utils/catchAsync';
import { getKey, setKey } from '@/utils/redis';

/**
 * 轮播图相关
 */
class CarouselAppController {
  /**
   * 获取轮播图列表
   * 缓存策略：缓存 1 小时 (3600秒)
   */
  getCarouselList = catchAsync(async (req: Request, res: Response) => {
    const cacheKey = 'app:carousel:list';

    // 1. 尝试从缓存获取
    const cachedData = await getKey(cacheKey);
    if (cachedData) {
      return response.success(res, cachedData, '轮播图列表获取成功(Cache)');
    }

    // 2. 缓存未命中，查询数据库
    // 只查询启用的轮播图，并按 sortOrder 排序
    const carousels = await Carousel.findAll({
      where: { isActive: true },
      order: [['sortOrder', 'ASC']],
    });

    // 3. 写入缓存
    if (carousels.length > 0) {
      await setKey(cacheKey, carousels, 3600);
    }

    response.success(res, carousels, '轮播图列表获取成功');
  });
}

export default new CarouselAppController();
