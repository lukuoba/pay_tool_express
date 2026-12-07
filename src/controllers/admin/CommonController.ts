import { Request, Response } from 'express';
import response from '@/utils/response';
import config from '../../../config/config.json';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

const env = process.env.NODE_ENV || 'development';
const jdcOssConfig = (config as any)[env].jdcOss;

// 初始化 S3 客户端 (京东云 OSS 兼容 S3 协议)
const s3Client = new S3Client({
  region: 'cn-south-1', // 京东云华南区
  endpoint: `https://${jdcOssConfig?.endpoint}`,
  credentials: {
    accessKeyId: jdcOssConfig?.accessKeyId || '',
    secretAccessKey: jdcOssConfig?.accessKeySecret || '',
  },
  forcePathStyle: true, // 京东云 OSS 建议开启
  // 关闭 SDK 默认的 CRC32 柔性校验: 否则预签名 URL 会带上
  // x-amz-checksum-crc32 (空文件的校验值), 实际上传内容后校验不通过, 京东云 OSS 返回 403
  requestChecksumCalculation: 'WHEN_REQUIRED',
  responseChecksumValidation: 'WHEN_REQUIRED',
});

class CommonController {
  /**
   * 获取京东云 OSS 公共配置（不含敏感密钥）
   */
  public async getOssConfig(req: Request, res: Response) {
    try {
      if (!jdcOssConfig) {
        return response.error(res, '后台 OSS 配置缺失', 500);
      }

      return response.success(
        res,
        {
          bucket: jdcOssConfig.bucket,
          endpoint: jdcOssConfig.endpoint,
          targetFolder: jdcOssConfig.targetFolder,
          domain: `https://${jdcOssConfig.bucket}.${jdcOssConfig.endpoint}`,
        },
        '获取成功',
      );
    } catch (error: any) {
      console.error('Get OSS config error:', error);
      return response.error(res, '获取配置失败', 500, error.message);
    }
  }

  /**
   * 生成预签名上传 URL (后端签名方案)
   * 前端拿到此 URL 后，可直接使用 PUT 请求上传文件，无需 Secret
   */
  public async getPresignedUrl(req: Request, res: Response) {
    try {
      if (!jdcOssConfig) {
        return response.error(res, '后台 OSS 配置缺失', 500);
      }

      const { filename, contentType } = req.query;

      if (!filename) {
        return response.error(res, '文件名不能为空', 400);
      }

      // 获取文件后缀名
      const ext = (filename as string).split('.').pop();
      // 构造存储路径: auto_wifi/timestamp_random.ext
      const timestamp = Date.now();
      const randomStr = Math.random().toString(36).substring(2, 8);
      const key = `${jdcOssConfig.targetFolder}/${timestamp}_${randomStr}.${ext}`;

      const command = new PutObjectCommand({
        Bucket: jdcOssConfig.bucket,
        Key: key,
        ContentType: (contentType as string) || 'application/octet-stream',
      });

      // 生成签名 URL，有效期默认 1 小时 (3600秒)
      const signedUrl = await getSignedUrl(s3Client, command, { expiresIn: 3600 });

      // 组装最终访问 URL
      // 京东云 OSS 默认访问域名格式: {bucket}.{endpoint}/{key}
      const fileUrl = `https://${jdcOssConfig.bucket}.${jdcOssConfig.endpoint}/${key}`;

      return response.success(
        res,
        {
          uploadUrl: signedUrl,
          fileUrl: fileUrl,
          key: key,
        },
        '签名生成成功',
      );
    } catch (error: any) {
      console.error('Generate presigned URL error:', error);
      return response.error(res, '生成签名失败', 500, error.message);
    }
  }
}

export default new CommonController();
