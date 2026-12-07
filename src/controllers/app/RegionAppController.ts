import { Request, Response } from 'express';
import { Region } from '@/models';
import response from '@/utils/response';
import { catchAsync } from '@/utils/catchAsync';
import { getKey, setKey } from '@/utils/redis';

const CACHE_KEY = 'app:region:tree';
const CACHE_TTL = 86400; // 24 小时, 行政区划几乎不变

/**
 * APP 端省市区数据
 */
class RegionAppController {
  /**
   * 获取省市区三级树 (一次性返回, 小程序本地缓存)
   * GET /app/region/tree
   * 返回: [{ code, name, children: [{ code, name, children: [{ code, name }] }] }]
   */
  getRegionTree = catchAsync(async (req: Request, res: Response) => {
    const cached = await getKey(CACHE_KEY);
    if (cached) {
      return response.success(res, cached, '获取成功(Cache)');
    }

    const regions = await Region.findAll({
      attributes: ['code', 'name', 'level', 'parentCode'],
      order: [['code', 'ASC']],
    });

    // 组装三级树: 省(level=1) → 市(level=2) → 区县(level=3)
    const provinces: any[] = [];
    const cityMap = new Map<string, any[]>();

    for (const r of regions) {
      const node = { code: r.code, name: r.name, children: [] as any[] };
      if (r.level === 1) {
        provinces.push(node);
        cityMap.set(r.code, node.children);
      }
    }
    const districtMap = new Map<string, any[]>();
    for (const r of regions) {
      if (r.level === 2) {
        const cityNode = { code: r.code, name: r.name, children: [] as any[] };
        const cities = cityMap.get(r.parentCode);
        if (cities) {
          cities.push(cityNode);
          districtMap.set(r.code, cityNode.children);
        }
      }
    }
    for (const r of regions) {
      if (r.level === 3) {
        const districts = districtMap.get(r.parentCode);
        if (districts) {
          districts.push({ code: r.code, name: r.name });
        }
      }
    }

    // 仅在非空时缓存, 避免一次故障污染缓存 24h
    if (provinces.length > 0) {
      await setKey(CACHE_KEY, provinces, CACHE_TTL);
    }

    response.success(res, provinces, '获取成功');
  });
}

export default new RegionAppController();
