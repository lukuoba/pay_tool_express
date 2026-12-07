import { Request, Response } from 'express';
import { Carousel } from '@/models';
import response from '@/utils/response';
import { catchAsync } from '@/utils/catchAsync';
import { delKey } from '@/utils/redis';

class CarouselController {
  /**
   * 获取轮播图列表
   */
  getCarouselList = catchAsync(async (req: Request, res: Response) => {
    const carousels = await Carousel.findAll();
    response.success(res, carousels, '轮播图列表获取成功');
  });

  /**
   * 创建轮播图
   */
  createCarousel = catchAsync(async (req: Request, res: Response) => {
    const carousel = await Carousel.create(req.body);

    // 清除 APP 端缓存
    await delKey('app:carousel:list');

    response.success(res, carousel, '轮播图创建成功');
  });
  /**
   * 更新轮播图
   */
  updateCarousel = catchAsync(async (req: Request, res: Response) => {
    const { id } = req.params;
    const [updated] = await Carousel.update(req.body, {
      where: { id: Number(id) },
    });
    if (updated) {
      const carousel = await Carousel.findByPk(Number(id));

      // 清除 APP 端缓存
      await delKey('app:carousel:list');

      response.success(res, carousel, '轮播图更新成功');
    } else {
      response.error(res, '轮播图不存在');
    }
  });
  /**
   * 删除轮播图
   */
  deleteCarousel = catchAsync(async (req: Request, res: Response) => {
    const { id } = req.params;
    const deleted = await Carousel.destroy({
      where: { id: Number(id) },
    });
    if (deleted) {
      // 清除 APP 端缓存
      await delKey('app:carousel:list');

      response.success(res, {}, '轮播图删除成功');
    } else {
      response.error(res, '轮播图不存在');
    }
  });
}

export default new CarouselController();
