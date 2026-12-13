import { BadRequestException, Injectable } from '@nestjs/common';
import { v2 as cloudinary, UploadApiResponse } from 'cloudinary';
import { Readable } from 'stream';

const IMAGE_MIME = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
export const MAX_COVER_BYTES = 8 * 1024 * 1024;

@Injectable()
export class FilesService {
  private configured = false;

  private ensureConfigured() {
    if (this.configured) return;
    const cloud_name = process.env.CLOUDINARY_CLOUD_NAME;
    const api_key = process.env.CLOUDINARY_API_KEY;
    const api_secret = process.env.CLOUDINARY_API_SECRET;
    if (!cloud_name || !api_key || !api_secret) {
      throw new BadRequestException(
        'Cloudinary is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET.',
      );
    }
    cloudinary.config({ cloud_name, api_key, api_secret, secure: true });
    this.configured = true;
  }

  async uploadImage(file: Express.Multer.File, folder = 'fanaye/covers') {
    this.ensureConfigured();
    if (!file?.buffer?.length) throw new BadRequestException('No file was uploaded');
    const mime = (file.mimetype || '').split(';')[0].trim().toLowerCase();
    if (!IMAGE_MIME.has(mime)) throw new BadRequestException('Only JPEG, PNG, WebP or GIF images are allowed');
    if (file.size > MAX_COVER_BYTES) throw new BadRequestException('Image must be 8 MB or smaller');

    const result = await new Promise<UploadApiResponse>((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder,
          resource_type: 'image',
          overwrite: false,
          unique_filename: true,
        },
        (err, res) => {
          if (err || !res) reject(err ?? new Error('Cloudinary upload failed'));
          else resolve(res);
        },
      );
      Readable.from(file.buffer).pipe(stream);
    });

    return {
      url: result.secure_url,
      publicId: result.public_id,
      width: result.width,
      height: result.height,
      bytes: result.bytes,
      format: result.format,
    };
  }
}
